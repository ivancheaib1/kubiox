import math
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.countries import COUNTRIES
from app.core.dependencies import get_db, get_current_user, resolve_owner_id
from app.core.payment_methods import PAYMENT_METHODS, PAYMENT_METHODS_BY_CODE
from app.models.payment import Payment
from app.models.plan import Plan, BillingSettings
from app.models.platform_settings import PlatformSettings
from app.models.subscription import Subscription
from app.models.user import User
from app.schemas.platform_settings import PlatformSettingsOut
from app.schemas.subscription import PlanOut, SubscriptionOut, SubscriptionStatusOut, BillingSettingsOut
from app.services import stripe_service
from app.services import email_templates as tpl
from app.services.email import send_template
from app.services.plan_service import valid_subscription, latest_subscription, last_subscription_any, is_expired

router = APIRouter(prefix="/api/v1/subscriptions", tags=["subscriptions"])

DASHBOARD_URL = settings.PUBLIC_URL.rstrip("/")


class CheckoutRequest(BaseModel):
    plan: str
    payment_method: str = "stripe"


class CheckoutResult(BaseModel):
    # Stripe: checkout_url para redirigir. Métodos manuales (transferencia/
    # efectivo): pending=True + detail, sin checkout_url — el frontend
    # muestra el mensaje en vez de redirigir.
    checkout_url: str | None = None
    pending: bool = False
    payment_id: uuid.UUID | None = None
    detail: str | None = None


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


async def _get_rate(db: AsyncSession) -> Decimal:
    row = await db.get(BillingSettings, True)
    return row.usd_to_gs_rate if row else Decimal("0")


@router.get("/plans", response_model=list[PlanOut])
async def list_plans(db: AsyncSession = Depends(get_db)):
    rate = await _get_rate(db)
    result = await db.scalars(select(Plan).where(Plan.active).order_by(Plan.sort_order))
    return [PlanOut.from_plan(p, rate) for p in result]


# Público — LandingPlanes.vue lo usa para el texto de disponibilidad,
# LandingFaq.vue para los países habilitados (nombres/banderas se resuelven
# con /countries, acá solo van los códigos elegidos por el admin),
# WhatsAppFloat.vue para el número de ventas y MyPlan.vue para los datos
# bancarios de la transferencia.
@router.get("/billing-settings", response_model=BillingSettingsOut)
async def public_billing_settings(db: AsyncSession = Depends(get_db)):
    return BillingSettingsOut.from_row(await db.get(BillingSettings, True))


# Público — catálogo fijo de países, para que LandingFaq.vue resuelva
# nombre/región de los códigos que devuelve /billing-settings.
@router.get("/countries")
async def public_countries():
    return COUNTRIES


# Público — MyPlan.vue lo usa para mostrar las etiquetas de los métodos que
# cada plan tiene habilitados (Plan.enabled_payment_methods son solo códigos).
@router.get("/payment-methods")
async def public_payment_methods():
    return PAYMENT_METHODS


# Público (sin auth) — la landing lo usa para decidir si mostrar la sección
# de Planes, y Register.vue para avisar que el registro requiere invitación.
@router.get("/platform-settings", response_model=PlatformSettingsOut)
async def public_platform_settings(db: AsyncSession = Depends(get_db)):
    row = await db.get(PlatformSettings, True)
    return PlatformSettingsOut(invite_only_enabled=row.invite_only_enabled if row else False)


@router.get("/current", response_model=SubscriptionOut | None)
async def current_subscription(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    # Solo la vigente (no vencida): el editor la usa para dejar entrar.
    return await valid_subscription(db, user.id)


@router.post("/checkout", response_model=CheckoutResult)
async def checkout(body: CheckoutRequest, background: BackgroundTasks, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    plan = await db.scalar(select(Plan).where(Plan.code == body.plan, Plan.active))
    if plan is None or not plan.checkout_enabled:
        raise HTTPException(status_code=422, detail="Plan inválido")

    method = body.payment_method
    if method not in (plan.enabled_payment_methods or []):
        raise HTTPException(status_code=422, detail="Ese método de pago no está habilitado para este plan")
    method_meta = PAYMENT_METHODS_BY_CODE.get(method)
    if method_meta is None:
        raise HTTPException(status_code=422, detail="Método de pago desconocido")
    if not method_meta["implemented"]:
        raise HTTPException(status_code=503, detail=f"{method_meta['label']} todavía no está disponible para pagar — probá con otro método")

    if method == "stripe":
        current = await latest_subscription(db, user.id)
        if current and current.plan == plan.code and current.stripe_subscription_id and not is_expired(current):
            raise HTTPException(status_code=409, detail="Tu plan ya se renueva automáticamente con la tarjeta")
        if not stripe_service.is_configured():
            raise HTTPException(
                status_code=503,
                detail="Stripe no configurado. Agregar STRIPE_SECRET_KEY en .env (un admin puede cambiar el plan manualmente).",
            )
        url = stripe_service.create_checkout_session(
            user, plan,
            success_url=f"{DASHBOARD_URL}/me/plan?checkout=success",
            cancel_url=f"{DASHBOARD_URL}/me/plan?checkout=cancel",
        )
        return CheckoutResult(checkout_url=url)

    # Métodos manuales (transferencia/efectivo): se registra un pago pendiente,
    # el usuario sube la captura del comprobante (POST /payments/{id}/proof) o
    # la manda por WhatsApp/correo, y un admin lo confirma a mano desde el panel
    # (POST /admin/payments/{id}/confirm), que asigna el plan igual que el webhook de Stripe.
    # Una sola solicitud pendiente por cuenta: si cambia de plan o de método, la anterior se cancela.
    # Si ya tiene ese plan (renovación anticipada, o el cobro del mes vencido en
    # margen/suspendido), el pago es una renovación: se reusa el pendiente del mes si existe.
    current = await last_subscription_any(db, user.id)
    renewing = current is not None and current.plan == plan.code and current.status in ("active", "past_due", "suspended")
    payment = None
    if renewing:
        payment = await db.scalar(select(Payment).where(
            Payment.user_id == user.id, Payment.status == "pending", Payment.kind == "renewal", Payment.plan_code == plan.code))
        if payment is not None:
            payment.payment_method = method
    if payment is None:
        previous = await db.scalars(select(Payment).where(Payment.user_id == user.id, Payment.status == "pending"))
        for old in previous:
            old.status = "canceled"
        payment = Payment(user_id=user.id, amount=plan.price_usd, currency="USD", payment_method=method,
                          plan_code=plan.code, status="pending", kind="renewal" if renewing else "initial")
        db.add(payment)
    await db.commit()
    await db.refresh(payment)
    # Al cliente: cómo pagar (con los datos bancarios cargados en el panel admin).
    # A ventas: aviso de la solicitud nueva para revisar.
    billing = await db.get(BillingSettings, True)
    sales_email = (billing.sales_email if billing else "") or "ventas@kubiox.com"
    rate = billing.usd_to_gs_rate if billing else 0
    background.add_task(send_template, user.email, tpl.payment_instructions(
        user.full_name, plan.name, method_meta["label"], method, plan.price_usd,
        (plan.price_usd * rate) if rate else None,
        billing.transfer_instructions if billing else "", billing.whatsapp_number if billing else "", sales_email,
    ), reply_to=sales_email)
    background.add_task(send_template, sales_email, tpl.sales_notice(
        f"Nueva solicitud: {plan.name} ({method_meta['label']})",
        [f"{user.full_name or user.email} ({user.email}{' · ' + user.phone if user.phone else ''}) pidió el plan {plan.name}.",
         f"Forma de pago: {method_meta['label']} · Monto: USD {plan.price_usd}"],
    ), reply_to=user.email)
    return CheckoutResult(
        pending=True,
        payment_id=payment.id,
        detail=f"Tu solicitud para {plan.name} quedó registrada. Enviá la captura del comprobante y tu cuenta se habilita en el día (máximo 24 hs) una vez aprobado el pago.",
    )


@router.post("/cancel")
async def cancel(background: BackgroundTasks, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Baja del plan:
      - en prueba o al día: no se cobra nada más; sigue con acceso hasta el fin del
        período (o de la prueba) y ahí termina (services/billing.py);
      - con el cobro del mes ya vencido (past_due): la baja corta el acceso ya, y
        el pago pendiente de ese período QUEDA (llegó la fecha de cobro: primero se cobra)."""
    sub = await latest_subscription(db, user.id)
    if sub is None:
        raise HTTPException(status_code=404, detail="No hay suscripción activa")
    plan = await db.scalar(select(Plan).where(Plan.code == sub.plan))
    plan_name = plan.name if plan else sub.plan
    if sub.status == "past_due":
        pending = await db.scalar(select(Payment).where(
            Payment.user_id == user.id, Payment.status == "pending", Payment.kind == "renewal"))
        sub.status = "canceled"
        sub.canceled_at = _now()
        db_user = await db.get(User, user.id)
        db_user.plan = ""
        await db.commit()
        owed = f" Queda pendiente el pago de USD {pending.amount} del período que ya empezó." if pending else ""
        return {"detail": f"Baja registrada.{owed}", "ends_at": None}
    if sub.cancel_at_period_end:
        return {"detail": "Tu plan ya estaba dado de baja.", "ends_at": sub.ends_at}
    sub.cancel_at_period_end = True
    sub.canceled_at = _now()
    await db.commit()
    trial = sub.status == "trialing"
    if sub.ends_at:
        background.add_task(send_template, user.email, tpl.cancel_scheduled(user.full_name, plan_name, sub.ends_at, trial=trial))
    when = sub.ends_at.strftime("%d/%m/%Y") if sub.ends_at else ""
    detail = (f"Baja registrada: tu prueba sigue hasta el {when} y no se te cobra nada." if trial
              else f"Baja registrada: seguís usando Kubiox hasta el {when} y no se te cobra nada más.")
    return {"detail": detail, "ends_at": sub.ends_at}


@router.post("/resume")
async def resume(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Arrepentirse de la baja antes de la fecha: el plan sigue normal."""
    sub = await latest_subscription(db, user.id)
    if sub is None or not sub.cancel_at_period_end or sub.status not in ("trialing", "active"):
        raise HTTPException(status_code=409, detail="No hay una baja programada para cancelar")
    sub.cancel_at_period_end = False
    sub.canceled_at = None
    await db.commit()
    return {"detail": "¡Listo! Tu plan sigue activo."}


@router.post("/webhook")
async def stripe_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    if not stripe_service.is_configured():
        raise HTTPException(status_code=503, detail="Stripe no configurado")
    payload = await request.body()
    signature = request.headers.get("stripe-signature", "")
    try:
        event = stripe_service.verify_webhook(payload, signature)
    except Exception:
        raise HTTPException(status_code=400, detail="Firma inválida")

    obj = event["data"]["object"]

    if event["type"] == "checkout.session.completed":
        user_id = obj.get("metadata", {}).get("user_id")
        plan_code = obj.get("metadata", {}).get("plan")
        user = await db.get(User, uuid.UUID(user_id)) if user_id else None
        plan = await db.scalar(select(Plan).where(Plan.code == plan_code)) if plan_code else None
        if user and plan:
            sub_status = "trialing" if plan.trial_days > 0 else "active"
            user.plan = plan.code
            sub = Subscription(
                user_id=user.id, plan=plan.code,
                price=plan.price_usd,
                status=sub_status, starts_at=_now(),
                ends_at=_now() + timedelta(days=plan.trial_days) if plan.trial_days > 0 else None,
                stripe_subscription_id=obj.get("subscription"),
            )
            db.add(sub)
            await db.flush()
            db.add(Payment(
                user_id=user.id, subscription_id=sub.id,
                amount=plan.price_usd,
                status="paid", paid_at=_now(),
                stripe_payment_intent_id=obj.get("payment_intent"),
            ))
            await db.commit()

    elif event["type"] == "customer.subscription.updated":
        sub = await db.scalar(select(Subscription).where(Subscription.stripe_subscription_id == obj["id"]))
        if sub:
            new_status = obj.get("status", sub.status)  # trialing|active|past_due|unpaid|canceled
            sub.status = new_status
            period_end = obj.get("current_period_end")
            if period_end:
                sub.ends_at = datetime.fromtimestamp(period_end, tz=timezone.utc).replace(tzinfo=None)
            user = await db.get(User, sub.user_id)
            if user:
                user.plan = sub.plan if new_status in ("trialing", "active") else ""
            await db.commit()

    elif event["type"] == "customer.subscription.deleted":
        sub = await db.scalar(select(Subscription).where(Subscription.stripe_subscription_id == obj["id"]))
        if sub:
            sub.status = "canceled"
            sub.ends_at = _now()
            user = await db.get(User, sub.user_id)
            if user:
                user.plan = ""
            await db.commit()

    return {"received": True}


@router.get("/status", response_model=SubscriptionStatusOut)
async def subscription_status(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Estado del plan para Mi Plan y el aviso de vencimiento: incluye el plan
    vencido (expired) para poder mostrar la fecha y ofrecer renovarlo."""
    if user.role == "admin":
        return SubscriptionStatusOut(has_subscription=False)
    owner_id = resolve_owner_id(user)
    sub = await latest_subscription(db, owner_id)
    owner = await db.get(User, owner_id) if user.team_owner_id else None
    pending = await db.scalar(
        select(Payment).where(Payment.user_id == owner_id, Payment.status == "pending").order_by(Payment.created_at.desc())
    )
    base = dict(
        is_owner=user.team_owner_id is None,
        owner_name=owner.full_name if owner else None,
        owner_email=owner.email if owner else None,
        pending_payment_plan=pending.plan_code if pending else None,
        pending_payment_method=pending.payment_method if pending else None,
        pending_payment_id=pending.id if pending else None,
        pending_payment_amount=pending.amount if pending else None,
        pending_payment_created_at=pending.created_at if pending else None,
        pending_payment_has_proof=bool(pending and pending.proof_key),
        pending_payment_kind=pending.kind if pending else None,
    )
    if sub is None:
        # Sin plan vigente: si quedó suspendido por falta de pago, se muestra como tal.
        last = await last_subscription_any(db, owner_id)
        if last is not None and last.status == "suspended":
            plan = await db.scalar(select(Plan).where(Plan.code == last.plan))
            return SubscriptionStatusOut(has_subscription=False, status="suspended", plan=last.plan,
                                         plan_name=plan.name if plan else last.plan, ends_at=last.ends_at, **base)
        return SubscriptionStatusOut(has_subscription=False, **base)
    plan = await db.scalar(select(Plan).where(Plan.code == sub.plan))
    return SubscriptionStatusOut(
        has_subscription=True,
        # Redondeo hacia arriba: asignado hoy por 1 mes = "faltan 30 días", no 29.
        days_left=math.ceil((sub.ends_at - _now()).total_seconds() / 86400) if sub.ends_at else None,
        starts_at=sub.starts_at,
        ends_at=sub.ends_at,
        plan=sub.plan,
        plan_name=plan.name if plan else sub.plan,
        status=sub.status,
        expired=is_expired(sub),
        auto_renew=bool(sub.stripe_subscription_id),
        cancel_at_period_end=bool(sub.cancel_at_period_end),
        grace_until=sub.grace_until,
        **base,
    )
