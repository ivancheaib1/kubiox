import secrets
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Response
from pydantic import BaseModel
from sqlalchemy import select, func, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, require_admin, get_current_user
from app.services import storage
from app.services import email_templates as tpl
from app.services.email import send_template, is_configured as email_configured
from app.services.plan_service import renew_plan
from app.core.exceptions import NotFoundError
from app.core.countries import COUNTRIES, VALID_COUNTRY_CODES
from app.core.payment_methods import PAYMENT_METHODS, VALID_PAYMENT_METHOD_CODES
from app.models.catalog import CatalogMaterial, CatalogHardware
from app.models.client import Client
from app.models.payment import Payment
from app.models.plan import Plan, BillingSettings
from app.models.ai_settings import AiSettings
from app.models.platform_settings import PlatformSettings
from app.models.project import Project
from app.models.signup_invitation import SignupInvitation
from app.models.subscription import Subscription
from app.models.user import User
from app.schemas.platform_settings import PlatformSettingsOut, PlatformSettingsUpdate
from app.schemas.signup_invitation import SignupInvitationCreate, SignupInvitationOut
from app.schemas.subscription import PlanOut, PlanCreate, PlanUpdate, BillingSettingsOut, BillingSettingsUpdate
from app.schemas.user import UserOut

router = APIRouter(prefix="/api/v1/admin", tags=["admin"], dependencies=[Depends(require_admin)])

SIGNUP_INVITATION_TTL_DAYS = 30


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


async def _get_rate(db: AsyncSession) -> Decimal:
    row = await db.get(BillingSettings, True)
    return row.usd_to_gs_rate if row else Decimal("0")


@router.get("/stats")
async def stats(db: AsyncSession = Depends(get_db)):
    total_users = await db.scalar(select(func.count(User.id)))
    total_projects = await db.scalar(select(func.count(Project.id)))
    new_this_month = await db.scalar(
        select(func.count(User.id)).where(User.created_at >= func.date_trunc("month", func.now()))
    )
    plan_counts_result = await db.execute(select(User.plan, func.count(User.id)).group_by(User.plan))
    plan_counts = {plan: count for plan, count in plan_counts_result}
    prices = {p.code: p.price_usd for p in await db.scalars(select(Plan))}
    mrr = sum(prices.get(plan, 0) * count for plan, count in plan_counts.items())
    paying = sum(count for plan, count in plan_counts.items() if plan)
    return {
        "total_users": total_users,
        "total_projects": total_projects,
        "new_users_this_month": new_this_month,
        "mrr_usd": mrr,
        "conversion_rate": round(paying / total_users * 100, 1) if total_users else 0,
        "users_by_plan": plan_counts,
    }


@router.get("/stats/series")
async def stats_series(months: int = 12, db: AsyncSession = Depends(get_db)):
    """Series mensuales para los gráficos del resumen (agrupadas en la base, no en el
    navegador): altas de usuarios, proyectos creados e ingresos cobrados (USD), más
    el reparto de usuarios por estado y de pagos por estado."""
    months = max(3, min(24, months))
    now = datetime.now(timezone.utc)
    first = datetime(now.year, now.month, 1, tzinfo=timezone.utc)
    keys = []
    y, m = first.year, first.month
    for _ in range(months):
        keys.append(f"{y:04d}-{m:02d}")
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    keys.reverse()
    start = datetime(int(keys[0][:4]), int(keys[0][5:]), 1)  # las columnas son timestamp sin zona

    async def monthly(col, *where, value=None):
        month = func.to_char(func.date_trunc("month", col), "YYYY-MM")
        agg = func.count() if value is None else func.coalesce(func.sum(value), 0)
        rows = await db.execute(select(month, agg).where(col >= start, *where).group_by(month))
        got = {k: (float(v) if value is not None else int(v)) for k, v in rows}
        return [got.get(k, 0) for k in keys]

    signups = await monthly(User.created_at)
    projects = await monthly(Project.created_at)
    revenue = await monthly(Payment.paid_at, Payment.status == "paid", Payment.currency == "USD", value=Payment.amount)
    users_status = {k: v for k, v in await db.execute(select(User.status, func.count(User.id)).group_by(User.status))}
    payments_status = {k: v for k, v in await db.execute(select(Payment.status, func.count(Payment.id)).group_by(Payment.status))}
    return {
        "months": keys,
        "signups": signups,
        "projects": projects,
        "revenue_usd": revenue,
        "users_by_status": users_status,
        "payments_by_status": payments_status,
    }


@router.get("/users", response_model=list[UserOut])
async def all_users(skip: int = Query(0, ge=0), limit: int = Query(5000, ge=1, le=5000), db: AsyncSession = Depends(get_db)):
    # El panel filtra y busca en el navegador: trae la lista completa (antes cortaba en 50).
    result = await db.scalars(select(User).order_by(User.created_at.desc()).offset(skip).limit(limit))
    return list(result)


@router.get("/users/{user_id}/export")
async def export_user(user_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    """Bundle JSON con todos los datos de un usuario (para descargar desde el panel)."""
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("Usuario")

    projects = list(await db.scalars(select(Project).where(Project.user_id == user_id).order_by(Project.updated_at.desc())))
    clients = list(await db.scalars(select(Client).where(Client.user_id == user_id).order_by(Client.created_at.desc())))
    subscriptions = list(await db.scalars(select(Subscription).where(Subscription.user_id == user_id).order_by(Subscription.created_at.desc())))
    payments = list(await db.scalars(select(Payment).where(Payment.user_id == user_id).order_by(Payment.created_at.desc())))

    def iso(dt):
        return dt.isoformat() if dt else None

    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user": {
            "id": str(user.id),
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role,
            "status": user.status,
            "plan": user.plan,
            "business_name": user.business_name, "phone": user.phone, "address": user.address,
            "website": user.website, "ruc": user.ruc, "city": user.city, "country": user.country, "has_logo": bool(user.logo_key),
            "team_owner_id": str(user.team_owner_id) if user.team_owner_id else None,
            "created_at": iso(user.created_at),
            "updated_at": iso(getattr(user, "updated_at", None)),
        },
        "projects": [
            {"id": str(p.id), "name": p.name, "client_id": str(p.client_id) if p.client_id else None,
             "is_template": p.is_template, "created_at": iso(p.created_at), "updated_at": iso(p.updated_at)}
            for p in projects
        ],
        "clients": [
            {"id": str(c.id), "name": c.name, "email": c.email, "phone": c.phone,
             "address": c.address, "ruc": c.ruc, "city": c.city, "notes": c.notes, "created_at": iso(c.created_at)}
            for c in clients
        ],
        "subscriptions": [
            {"id": str(s.id), "plan": s.plan, "price": float(s.price) if s.price is not None else None,
             "currency": s.currency, "status": s.status, "starts_at": iso(s.starts_at),
             "ends_at": iso(s.ends_at), "created_at": iso(s.created_at)}
            for s in subscriptions
        ],
        "payments": [
            {"id": str(pay.id), "amount": float(pay.amount), "currency": pay.currency,
             "status": pay.status, "paid_at": iso(pay.paid_at), "invoice_url": pay.invoice_url,
             "created_at": iso(pay.created_at)}
            for pay in payments
        ],
    }


@router.get("/payments")
async def all_payments(skip: int = 0, limit: int = 50, status: str | None = None, db: AsyncSession = Depends(get_db)):
    """Quién pidió qué plan, con qué método, cuánto, y si ya subió el comprobante."""
    query = select(Payment, User).join(User, Payment.user_id == User.id)
    if status:
        query = query.where(Payment.status == status)
    result = await db.execute(query.order_by(Payment.created_at.desc()).offset(skip).limit(limit))
    rate = await _get_rate(db)
    plan_names = {p.code: p.name for p in await db.scalars(select(Plan))}
    return [
        {"id": p.id, "user_id": u.id, "user_email": u.email, "user_name": u.full_name,
         "user_phone": u.phone, "business_name": u.business_name,
         "plan_code": p.plan_code, "plan_name": plan_names.get(p.plan_code, p.plan_code),
         "amount": p.amount, "currency": p.currency,
         "amount_gs": (p.amount * rate).quantize(Decimal("1")) if p.currency == "USD" else None,
         "payment_method": p.payment_method, "status": p.status, "paid_at": p.paid_at,
         "kind": p.kind, "due_at": p.due_at,
         "has_proof": bool(p.proof_key), "proof_uploaded_at": p.proof_uploaded_at,
         "created_at": p.created_at}
        for p, u in result
    ]


@router.get("/payments/pending-count")
async def pending_payments_count(db: AsyncSession = Depends(get_db)):
    """Para el contador del menú lateral del panel."""
    count = await db.scalar(select(func.count(Payment.id)).where(Payment.status == "pending"))
    return {"count": count}


@router.get("/payments/{payment_id}/proof")
async def get_payment_proof(payment_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    payment = await db.get(Payment, payment_id)
    if payment is None or not payment.proof_key:
        raise NotFoundError("Comprobante")
    result = storage.get_object(payment.proof_key)
    if result is None:
        raise NotFoundError("Comprobante")
    data, content_type = result
    return Response(content=data, media_type=content_type)


@router.post("/payments/{payment_id}/reject")
async def reject_payment(payment_id: uuid.UUID, background: BackgroundTasks, db: AsyncSession = Depends(get_db)):
    """Rechaza una solicitud manual (comprobante inválido, no llegó la plata):
    no toca el plan del usuario, que puede volver a pedirlo desde Mi Plan."""
    payment = await db.get(Payment, payment_id)
    if payment is None:
        raise NotFoundError("Pago")
    if payment.status != "pending":
        raise HTTPException(status_code=409, detail="Ese pago ya no está pendiente")
    payment.status = "rejected"
    await db.commit()
    user = await db.get(User, payment.user_id)
    if user:
        background.add_task(send_template, user.email, tpl.payment_rejected(user.full_name))
    return {"detail": "Pago rechazado"}


@router.get("/payment-methods")
async def list_payment_methods():
    """Catálogo fijo (no editable) — Plans.vue lo usa para armar los
    checkboxes de métodos habilitados por plan."""
    return PAYMENT_METHODS


@router.post("/payments/{payment_id}/confirm")
async def confirm_payment(payment_id: uuid.UUID, background: BackgroundTasks, db: AsyncSession = Depends(get_db)):
    """Confirma a mano un pago pendiente (transferencia/efectivo): lo marca
    pagado y le asigna el plan al usuario — mismo efecto que logra el
    webhook de Stripe para un pago automático (subscriptions.py), pero sin
    trial (ya se cobró) y sin vencimiento (no hay ciclo de facturación
    automático detrás de un pago manual)."""
    payment = await db.get(Payment, payment_id)
    if payment is None:
        raise NotFoundError("Pago")
    if payment.status == "paid":
        raise HTTPException(status_code=409, detail="Ese pago ya estaba confirmado")
    user = await db.get(User, payment.user_id)
    if user is None:
        raise NotFoundError("Usuario del pago")
    payment.status = "paid"
    payment.paid_at = _now()
    plan = None
    if payment.plan_code:
        plan = await db.scalar(select(Plan).where(Plan.code == payment.plan_code))
        if plan is not None:
            # Mismo plan = renovación: suma 1 mes desde el vencimiento actual.
            sub = await renew_plan(db, user, plan.code, billing_method=payment.payment_method)
            payment.subscription_id = sub.id
    await db.commit()
    plan_name = plan.name if plan is not None else (payment.plan_code or "")
    background.add_task(send_template, user.email, tpl.payment_approved(user.full_name, plan_name))
    return {"detail": "Pago confirmado", "user_email": user.email}


@router.get("/projects")
async def all_projects(
    skip: int = Query(0, ge=0), limit: int = Query(5000, ge=1, le=5000),
    user_id: uuid.UUID | None = None, db: AsyncSession = Depends(get_db),
):
    query = (
        select(Project, User.email, User.full_name, Client.name)
        .join(User, Project.user_id == User.id)
        .outerjoin(Client, Project.client_id == Client.id)
    )
    if user_id is not None:
        query = query.where(Project.user_id == user_id)
    result = await db.execute(query.order_by(Project.updated_at.desc()).offset(skip).limit(limit))
    return [
        {"id": p.id, "name": p.name, "user_id": p.user_id, "user_email": email, "user_name": full_name,
         "client_id": p.client_id, "client_name": client_name, "is_template": p.is_template,
         "thumbnail_path": p.thumbnail_path, "created_at": p.created_at, "updated_at": p.updated_at}
        for p, email, full_name, client_name in result
    ]


@router.get("/plans", response_model=list[PlanOut])
async def admin_list_plans(db: AsyncSession = Depends(get_db)):
    rate = await _get_rate(db)
    result = await db.scalars(select(Plan).order_by(Plan.sort_order))
    return [PlanOut.from_plan(p, rate) for p in result]


def _check_payment_method_codes(codes: list[str] | None):
    if codes is None:
        return
    unknown = set(codes) - VALID_PAYMENT_METHOD_CODES
    if unknown:
        raise HTTPException(status_code=422, detail=f"Método(s) de pago desconocido(s): {', '.join(sorted(unknown))}")


@router.post("/plans", response_model=PlanOut, status_code=201)
async def admin_create_plan(body: PlanCreate, db: AsyncSession = Depends(get_db)):
    _check_payment_method_codes(body.enabled_payment_methods)
    plan = Plan(**body.model_dump())
    db.add(plan)
    await db.flush()
    if plan.featured:
        # "Más elegido" es único: apagar el flag en todos los demás
        await db.execute(update(Plan).where(Plan.id != plan.id).values(featured=False))
    await db.commit()
    await db.refresh(plan)
    rate = await _get_rate(db)
    return PlanOut.from_plan(plan, rate)


@router.put("/plans/{plan_id}", response_model=PlanOut)
async def admin_update_plan(plan_id: uuid.UUID, body: PlanUpdate, db: AsyncSession = Depends(get_db)):
    _check_payment_method_codes(body.enabled_payment_methods)
    plan = await db.get(Plan, plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Plan no encontrado")
    data = body.model_dump(exclude_unset=True)
    # Cambio de código: tiene que seguir siendo único, y lo que lo referencia por
    # código (usuarios, suscripciones y pagos) pasa al código nuevo.
    new_code = (data.pop("code", None) or "").strip()
    if new_code and new_code != plan.code:
        if len(new_code) > 50:
            raise HTTPException(status_code=422, detail="El código puede tener hasta 50 caracteres")
        if await db.scalar(select(Plan.id).where(Plan.code == new_code, Plan.id != plan.id)):
            raise HTTPException(status_code=409, detail=f"Ya hay otro plan con el código «{new_code}»")
        old = plan.code
        await db.execute(update(User).where(User.plan == old).values(plan=new_code))
        await db.execute(update(Subscription).where(Subscription.plan == old).values(plan=new_code))
        await db.execute(update(Payment).where(Payment.plan_code == old).values(plan_code=new_code))
        plan.code = new_code
    for field, value in data.items():
        setattr(plan, field, value)
    if plan.featured:
        # "Más elegido" es único: apagar el flag en todos los demás
        await db.execute(update(Plan).where(Plan.id != plan.id).values(featured=False))
    await db.commit()
    await db.refresh(plan)
    rate = await _get_rate(db)
    return PlanOut.from_plan(plan, rate)


@router.delete("/plans/{plan_id}", status_code=204)
async def admin_delete_plan(plan_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    """Borra un plan que nadie usa. Si tiene usuarios, suscripciones o pagos, 409:
    conviene ocultarlo de la landing en vez de borrarlo (el historial lo referencia por código)."""
    plan = await db.get(Plan, plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Plan no encontrado")
    in_use = (
        await db.scalar(select(func.count(User.id)).where(User.plan == plan.code))
        or await db.scalar(select(func.count(Subscription.id)).where(Subscription.plan == plan.code))
        or await db.scalar(select(func.count(Payment.id)).where(Payment.plan_code == plan.code))
    )
    if in_use:
        raise HTTPException(status_code=409, detail="Ese plan tiene usuarios o pagos asociados: ocultalo de la landing en vez de borrarlo")
    await db.delete(plan)
    await db.commit()
    return Response(status_code=204)


@router.get("/billing-settings", response_model=BillingSettingsOut)
async def admin_get_billing_settings(db: AsyncSession = Depends(get_db)):
    return BillingSettingsOut.from_row(await db.get(BillingSettings, True))


@router.put("/billing-settings", response_model=BillingSettingsOut)
async def admin_update_billing_settings(body: BillingSettingsUpdate, db: AsyncSession = Depends(get_db)):
    row = await db.get(BillingSettings, True)
    fields = body.model_dump(exclude_unset=True)
    if "available_countries" in fields:
        unknown = set(fields["available_countries"]) - VALID_COUNTRY_CODES
        if unknown:
            raise HTTPException(status_code=422, detail=f"País(es) desconocido(s): {', '.join(sorted(unknown))}")
    if "whatsapp_number" in fields:
        # Solo dígitos (con código de país, ej. 595981123456): así arma el link wa.me
        fields["whatsapp_number"] = "".join(ch for ch in fields["whatsapp_number"] or "" if ch.isdigit())
    if "carpenter_whatsapp" in fields:
        fields["carpenter_whatsapp"] = "".join(ch for ch in fields["carpenter_whatsapp"] or "" if ch.isdigit())
    if "carpenters" in fields:
        # Cada carpintero: nombre, ciudad y WhatsApp (solo dígitos); sin número no sirve.
        clean = []
        for c in (fields["carpenters"] or [])[:50]:
            wa = "".join(ch for ch in str((c or {}).get("whatsapp") or "") if ch.isdigit())[:20]
            if wa:
                clean.append({"name": str(c.get("name") or "").strip()[:80], "city": str(c.get("city") or "").strip()[:60], "whatsapp": wa})
        fields["carpenters"] = clean
    for field, value in fields.items():
        setattr(row, field, value)
    await db.commit()
    return BillingSettingsOut.from_row(row)


@router.get("/countries")
async def admin_list_countries():
    """Catálogo fijo (no editable) — Plans.vue lo usa para armar el checklist
    de países habilitados para la FAQ de la landing."""
    return COUNTRIES


@router.get("/platform-settings", response_model=PlatformSettingsOut)
async def admin_get_platform_settings(db: AsyncSession = Depends(get_db)):
    row = await db.get(PlatformSettings, True)
    return PlatformSettingsOut(invite_only_enabled=row.invite_only_enabled if row else False)


@router.put("/platform-settings", response_model=PlatformSettingsOut)
async def admin_update_platform_settings(body: PlatformSettingsUpdate, db: AsyncSession = Depends(get_db)):
    row = await db.get(PlatformSettings, True)
    if row is None:
        row = PlatformSettings(id=True, invite_only_enabled=body.invite_only_enabled)
        db.add(row)
    else:
        row.invite_only_enabled = body.invite_only_enabled
    await db.commit()
    return PlatformSettingsOut(invite_only_enabled=row.invite_only_enabled)


@router.get("/invitations", response_model=list[SignupInvitationOut])
async def admin_list_invitations(db: AsyncSession = Depends(get_db)):
    result = await db.scalars(select(SignupInvitation).order_by(SignupInvitation.created_at.desc()))
    return list(result)


@router.post("/invitations", response_model=SignupInvitationOut, status_code=201)
async def admin_create_invitation(
    body: SignupInvitationCreate,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    existing_user = await db.scalar(select(User).where(User.email == body.email))
    if existing_user:
        raise HTTPException(status_code=409, detail="Ese email ya tiene una cuenta en Kubapp")
    existing_pending = await db.scalar(
        select(SignupInvitation).where(SignupInvitation.email == body.email, SignupInvitation.status == "pending")
    )
    if existing_pending:
        raise HTTPException(status_code=409, detail="Ya hay una invitación pendiente para ese email — revocala primero si querés generar otra")
    inv = SignupInvitation(
        email=body.email,
        token=secrets.token_urlsafe(32),
        created_by=admin.id,
        expires_at=_now() + timedelta(days=SIGNUP_INVITATION_TTL_DAYS),
    )
    db.add(inv)
    await db.commit()
    await db.refresh(inv)
    return inv


@router.post("/invitations/{invitation_id}/revoke", response_model=SignupInvitationOut)
async def admin_revoke_invitation(invitation_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    inv = await db.get(SignupInvitation, invitation_id)
    if inv is None:
        raise NotFoundError("Invitación")
    if inv.status != "pending":
        raise HTTPException(status_code=409, detail="Esa invitación ya no está pendiente")
    inv.status = "revoked"
    await db.commit()
    await db.refresh(inv)
    return inv


@router.delete("/invitations/{invitation_id}", status_code=204)
async def admin_delete_invitation(invitation_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    """Borra la invitación (si estaba pendiente, el link deja de servir)."""
    inv = await db.get(SignupInvitation, invitation_id)
    if inv is None:
        raise NotFoundError("Invitación")
    await db.delete(inv)
    await db.commit()
    return Response(status_code=204)


# Catálogo global (materiales/ferretería): compartido por todas las cuentas,
# sin scope por usuario — por eso el borrado queda atrás de require_admin.
# Borrado físico a pedido: no hay ninguna FK hacia estas tablas en el schema,
# así que no puede dejar huérfano nada a nivel de base de datos.
@router.delete("/catalog/materials/{material_id}", status_code=204)
async def admin_delete_catalog_material(material_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    mat = await db.get(CatalogMaterial, material_id)
    if mat is None:
        raise NotFoundError("Material")
    await db.delete(mat)
    await db.commit()


@router.delete("/catalog/hardware/{hardware_id}", status_code=204)
async def admin_delete_catalog_hardware(hardware_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    hw = await db.get(CatalogHardware, hardware_id)
    if hw is None:
        raise NotFoundError("Ferretería")
    await db.delete(hw)
    await db.commit()


class EmailTestIn(BaseModel):
    to: str


@router.post("/email/test")
async def send_test_email(body: EmailTestIn, db: AsyncSession = Depends(get_db)):
    """Prueba del correo (panel admin → Planes → Contacto): envía el correo REAL de
    instrucciones de pago por transferencia, con los datos bancarios, WhatsApp y
    email de ventas cargados ahora, usando el primer plan activo como ejemplo."""
    if not email_configured():
        raise HTTPException(status_code=503, detail="El correo saliente no está configurado (SMTP_* en el .env del servidor).")
    billing = await db.get(BillingSettings, True)
    plan = await db.scalar(select(Plan).where(Plan.active).order_by(Plan.sort_order))
    rate = billing.usd_to_gs_rate if billing else 0
    price = plan.price_usd if plan else Decimal("0")
    sales_email = (billing.sales_email if billing else "") or "ventas@kubiox.com"
    subject, text, html = tpl.payment_instructions(
        "Cliente de ejemplo", plan.name if plan else "Plan", "Transferencia bancaria", "transfer",
        price, (price * rate) if rate else None,
        billing.transfer_instructions if billing else "", billing.whatsapp_number if billing else "", sales_email,
    )
    try:
        await send_template(body.to, (f"[PRUEBA] {subject}", text, html), reply_to=sales_email, raise_errors=True)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"No se pudo enviar: {e}")
    return {"detail": f"Correo de ejemplo (instrucciones de pago) enviado a {body.to}"}


@router.post("/billing/run")
async def run_billing_now(db: AsyncSession = Depends(get_db)):
    """Corre el ciclo de cobro ya (avisos, cobros del mes, suspensiones), sin esperar la vuelta horaria."""
    from app.services.billing import run_billing_cycle
    summary = await run_billing_cycle(db)
    return {"detail": "Ciclo de cobro ejecutado", **summary}


# ---------- Diseñador con IA (configuración completa) ----------

AI_MODELS = [
    {"id": "claude-sonnet-5-5", "label": "Claude Sonnet 5.5 (recomendado: rápido y preciso)"},
    {"id": "claude-opus-5-5", "label": "Claude Opus 5.5 (el más capaz, más caro)"},
    {"id": "claude-haiku-5-5", "label": "Claude Haiku 5.5 (el más económico)"},
]


def _key_hint(key: str) -> str:
    return f"{key[:7]}…{key[-4:]}" if len(key) > 12 else ("…" if key else "")


class AiSettingsUpdate(BaseModel):
    enabled: bool | None = None
    api_key: str | None = None  # "" = borrar la clave guardada
    model: str | None = None
    daily_limit: int | None = None


async def _ai_settings_out(db: AsyncSession) -> dict:
    from app.core.redis_client import redis_client
    from app.config import settings as app_settings
    row = await db.get(AiSettings, True)
    today = datetime.now(timezone.utc).date().isoformat()
    try:
        used = int(await redis_client.get(f"ai:total:{today}") or 0)
    except Exception:
        used = None
    plans = [{"id": str(p.id), "name": p.name, "code": p.code, "ai_enabled": bool(p.ai_enabled)}
             for p in await db.scalars(select(Plan).order_by(Plan.sort_order))]
    return {
        "enabled": bool(row.enabled), "has_key": bool(row.api_key), "key_hint": _key_hint(row.api_key),
        "env_key": bool(app_settings.ANTHROPIC_API_KEY), "model": row.model, "daily_limit": row.daily_limit,
        "models": AI_MODELS, "used_today": used, "plans": plans,
    }


@router.get("/ai-settings")
async def admin_get_ai_settings(db: AsyncSession = Depends(get_db)):
    return await _ai_settings_out(db)


@router.put("/ai-settings")
async def admin_update_ai_settings(body: AiSettingsUpdate, db: AsyncSession = Depends(get_db)):
    row = await db.get(AiSettings, True)
    fields = body.model_dump(exclude_unset=True)
    if "api_key" in fields:
        key = (fields.pop("api_key") or "").strip()
        if key and not key.startswith("sk-ant-"):
            raise HTTPException(status_code=422, detail="La clave de Anthropic empieza con sk-ant-")
        row.api_key = key
    if "daily_limit" in fields:
        fields["daily_limit"] = max(1, min(1000, int(fields["daily_limit"])))
    if "model" in fields and not str(fields["model"]).startswith("claude-"):
        raise HTTPException(status_code=422, detail="Modelo inválido")
    for field, value in fields.items():
        setattr(row, field, value)
    row.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    await db.commit()
    return await _ai_settings_out(db)


@router.post("/ai-settings/test")
async def admin_test_ai(db: AsyncSession = Depends(get_db)):
    """Prueba la clave con un pedido mínimo al modelo elegido."""
    import httpx
    from app.routers.ai import load_ai_config
    cfg = await load_ai_config(db)
    if not cfg.api_key:
        return {"ok": False, "detail": "No hay clave cargada."}
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            res = await client.post("https://api.anthropic.com/v1/messages", headers={
                "x-api-key": cfg.api_key, "anthropic-version": "2023-06-01", "content-type": "application/json",
            }, json={"model": cfg.model, "max_tokens": 5, "messages": [{"role": "user", "content": "Hola"}]})
    except httpx.HTTPError:
        return {"ok": False, "detail": "No se pudo conectar con Anthropic desde el servidor."}
    if res.status_code == 200:
        return {"ok": True, "detail": f"Conexión correcta con {cfg.model}."}
    msg = (res.json().get("error", {}) or {}).get("message", "") if res.headers.get("content-type", "").startswith("application/json") else ""
    return {"ok": False, "detail": f"Anthropic respondió {res.status_code}. {msg}".strip()}
