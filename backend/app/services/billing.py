"""Ciclo de cobro de las suscripciones (corre cada hora, ver main.py).

Reglas (definidas con el negocio):
  - Prueba gratis: solo con tarjeta registrada (Bancard). Con transferencia/
    efectivo se paga desde el día 1 (no hay prueba).
  - Aviso REMINDER_DAYS antes del vencimiento (planes con pago manual).
  - El día del vencimiento: si pidió la baja → termina sin cobrar nada. Si no →
    se cobra: con tarjeta guardada se cobraría sola (Bancard, pendiente de
    integrar); con transferencia/efectivo se genera el pago pendiente del mes,
    se avisa por correo y queda en margen (past_due) GRACE_DAYS días con acceso.
  - Margen vencido sin pagar → suspended (sin acceso, sin borrar nada).
  - El pago confirmado (panel admin) renueva desde la fecha de cobro (plan_service.renew_plan).
"""

import logging
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.payment_methods import PAYMENT_METHODS_BY_CODE
from app.models.payment import Payment
from app.models.plan import Plan, BillingSettings
from app.models.subscription import Subscription
from app.models.user import User
from app.services import email_templates as tpl
from app.services.email import send_template
from app.services.plan_service import GRACE_DAYS, REMINDER_DAYS

log = logging.getLogger("kubiox.billing")


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


async def charge_saved_card(db: AsyncSession, sub: Subscription, plan: Plan) -> bool:
    """Cobro automático con la tarjeta guardada del cliente (Bancard vPOS).
    Pendiente de integrar con las credenciales del comercio: hoy devuelve False
    y el cobro sigue el camino manual (pago pendiente + correo)."""
    return False


async def _context(db: AsyncSession):
    billing = await db.get(BillingSettings, True)
    rate = billing.usd_to_gs_rate if billing else Decimal("0")
    return {
        "rate": rate,
        "bank": billing.transfer_instructions if billing else "",
        "sales": (billing.sales_email if billing else "") or "ventas@kubiox.com",
    }


async def run_billing_cycle(db: AsyncSession, now: datetime | None = None) -> dict:
    """Procesa vencimientos, avisos y suspensiones. Devuelve un resumen."""
    now = now or _now()
    ctx = await _context(db)
    plans = {p.code: p for p in await db.scalars(select(Plan))}
    summary = {"reminders": 0, "ended": 0, "invoiced": 0, "charged": 0, "suspended": 0}
    emails: list[tuple[str, tuple, str | None]] = []

    def gs(usd):
        return (Decimal(usd) * ctx["rate"]) if ctx["rate"] else None

    subs = list(await db.scalars(
        select(Subscription).where(Subscription.status.in_(("trialing", "active", "past_due")))
    ))
    for sub in subs:
        user = await db.get(User, sub.user_id)
        if user is None:
            continue
        plan = plans.get(sub.plan)
        plan_name = plan.name if plan else sub.plan
        price = (plan.price_usd if plan else sub.price) or Decimal("0")
        method = sub.billing_method or "transfer"
        manual = PAYMENT_METHODS_BY_CODE.get(method, {}).get("kind", "manual") == "manual"

        # 1) Aviso previo al vencimiento (solo pago manual, una vez por período)
        if (sub.status == "active" and sub.ends_at and not sub.cancel_at_period_end and manual
                and sub.ends_at - timedelta(days=REMINDER_DAYS) <= now < sub.ends_at
                and sub.reminder_sent_for != sub.ends_at):
            sub.reminder_sent_for = sub.ends_at
            emails.append((user.email, tpl.renewal_reminder(
                user.full_name, plan_name, sub.ends_at, price, gs(price), ctx["bank"], ctx["sales"]), ctx["sales"]))
            summary["reminders"] += 1
            continue

        # 2) Llegó la fecha de cobro (fin de prueba o de mes)
        if sub.status in ("trialing", "active") and sub.ends_at and now >= sub.ends_at:
            if sub.cancel_at_period_end:
                sub.status = "canceled"
                sub.canceled_at = sub.canceled_at or now
                user.plan = ""
                emails.append((user.email, tpl.plan_ended(user.full_name, plan_name), ctx["sales"]))
                summary["ended"] += 1
                continue
            first_charge = sub.status == "trialing"
            if not manual and plan is not None and await charge_saved_card(db, sub, plan):
                summary["charged"] += 1
                continue
            # Cobro manual: pago pendiente del período que empieza + margen
            sub.status = "past_due"
            sub.grace_until = sub.ends_at + timedelta(days=GRACE_DAYS)
            existing = await db.scalar(select(Payment).where(
                Payment.user_id == user.id, Payment.status == "pending", Payment.kind == "renewal",
                Payment.subscription_id == sub.id))
            if existing is None:
                for old in await db.scalars(select(Payment).where(Payment.user_id == user.id, Payment.status == "pending")):
                    old.status = "canceled"  # una sola solicitud pendiente por cuenta
                db.add(Payment(user_id=user.id, subscription_id=sub.id, amount=price, currency="USD",
                               payment_method=method if manual else "transfer", plan_code=sub.plan,
                               status="pending", kind="renewal", due_at=sub.grace_until))
            emails.append((user.email, tpl.renewal_due(
                user.full_name, plan_name, price, gs(price), sub.grace_until, ctx["bank"], ctx["sales"], first_charge), ctx["sales"]))
            summary["invoiced"] += 1
            continue

        # 3) Margen vencido sin pagar → suspendido
        if sub.status == "past_due" and sub.grace_until and now >= sub.grace_until:
            sub.status = "suspended"
            user.plan = ""
            emails.append((user.email, tpl.account_suspended(user.full_name, plan_name), ctx["sales"]))
            summary["suspended"] += 1

    await db.commit()
    for to, t, reply_to in emails:
        await send_template(to, t, reply_to=reply_to)
    if any(summary.values()):
        log.warning("Ciclo de cobro: %s", summary)
    return summary
