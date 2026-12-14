import calendar
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.plan import Plan
from app.models.subscription import Subscription
from app.models.user import User

# past_due: venció el período y hay un cobro pendiente; tiene acceso hasta grace_until.
ACTIVE_STATUSES = ("trialing", "active", "past_due")
# Margen para pagar la renovación antes de suspender, y aviso previo al vencimiento.
GRACE_DAYS = 3
REMINDER_DAYS = 3
# Stripe renueva solo y avisa por webhook: margen por si ese aviso se demora,
# para no cortarle el acceso a alguien que sí pagó.
STRIPE_GRACE = timedelta(days=3)


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def add_months(dt: datetime, months: int = 1) -> datetime:
    """Mismo día del mes siguiente (el 31/1 + 1 mes = 28 o 29/2)."""
    m = dt.month - 1 + months
    year, month = dt.year + m // 12, m % 12 + 1
    day = min(dt.day, calendar.monthrange(year, month)[1])
    return dt.replace(year=year, month=month, day=day)


def is_expired(sub: Subscription, now: datetime | None = None) -> bool:
    now = now or _now()
    if sub.status == "past_due":
        limit = sub.grace_until or ((sub.ends_at or now) + timedelta(days=GRACE_DAYS))
        return now >= limit
    if sub.ends_at is None:
        return False
    limit = sub.ends_at + (STRIPE_GRACE if sub.stripe_subscription_id else timedelta(0))
    return now >= limit


async def latest_subscription(db: AsyncSession, owner_id) -> Subscription | None:
    """Última suscripción activa/prueba, esté vencida o no (para mostrar y renovar)."""
    return await db.scalar(
        select(Subscription)
        .where(Subscription.user_id == owner_id, Subscription.status.in_(ACTIVE_STATUSES))
        .order_by(Subscription.created_at.desc())
    )


async def valid_subscription(db: AsyncSession, owner_id) -> Subscription | None:
    """La suscripción que da acceso: activa/prueba y no vencida."""
    sub = await latest_subscription(db, owner_id)
    return None if sub is None or is_expired(sub) else sub


async def assign_plan(db: AsyncSession, user: User, plan_code: str) -> None:
    """Plan asignado por el admin: además de user.plan crea la suscripción
    activa por 1 mes, que es lo que verifica todo el sistema (require_active_plan,
    límites de clientes y de equipo). Sin plan ('') cancela las suscripciones
    vigentes. Si el plan no cambió no toca nada. No hace commit."""
    plan_code = plan_code or ""
    current = list(await db.scalars(
        select(Subscription)
        .where(Subscription.user_id == user.id, Subscription.status.in_(ACTIVE_STATUSES + ("suspended",)))
        .order_by(Subscription.created_at.desc())
    ))
    if plan_code:
        plan = await db.scalar(select(Plan).where(Plan.code == plan_code))
        if plan is None:
            raise HTTPException(status_code=422, detail="Plan inválido")
        if current and current[0].plan == plan_code:
            user.plan = plan_code
            return  # ya tiene ese plan (ej. guardar el perfil sin cambiar el plan)
    for sub in current:
        sub.status = "canceled"
        sub.canceled_at = _now()
        if sub.ends_at is None or sub.ends_at > _now():
            sub.ends_at = _now()
    user.plan = plan_code
    if plan_code:
        now = _now()
        db.add(Subscription(
            user_id=user.id, plan=plan.code, price=plan.price_usd,
            status="active", starts_at=now, ends_at=add_months(now),
        ))


async def renew_plan(db: AsyncSession, user: User, plan_code: str, billing_method: str | None = None) -> Subscription:
    """Renovación mensual (pago confirmado o botón del admin). Si ya tiene ese
    plan vigente:
      - pagó dentro del margen (past_due): el mes nuevo se cuenta desde su FECHA
        DE COBRO (no desde el día que pagó), así no se corre el ciclo;
      - pagó por adelantado (active): suma 1 mes desde su vencimiento, sin perder días.
    Sin plan vigente (suspendido, vencido, otro plan): 1 mes desde hoy.
    No hace commit."""
    sub = await latest_subscription(db, user.id)
    if sub is not None and sub.plan == plan_code and not sub.stripe_subscription_id:
        if sub.status == "past_due" and sub.ends_at:
            base = sub.ends_at
        else:
            base = max(sub.ends_at or _now(), _now())
        sub.ends_at = add_months(base)
        sub.status = "active"
        sub.grace_until = None
        sub.cancel_at_period_end = False
        sub.canceled_at = None
        sub.reminder_sent_for = None
        if billing_method:
            sub.billing_method = billing_method
        user.plan = plan_code
        return sub
    await assign_plan(db, user, "")  # cancela lo vigente
    await assign_plan(db, user, plan_code)
    await db.flush()
    new_sub = await latest_subscription(db, user.id)
    if new_sub is not None and billing_method:
        new_sub.billing_method = billing_method
    return new_sub


async def last_subscription_any(db: AsyncSession, owner_id) -> Subscription | None:
    """La última suscripción en cualquier estado (para mostrar 'suspendido' o 'dado de baja')."""
    return await db.scalar(
        select(Subscription).where(Subscription.user_id == owner_id).order_by(Subscription.created_at.desc())
    )


async def check_project_slot(db, user, client_id, exclude_project_id=None) -> None:
    """Proyectos por cliente según el plan (Plan.max_projects_per_client). Con límite,
    cada proyecto tiene que ser de un cliente y ese cliente no puede pasar del límite
    (contando los de todo el equipo). Los admin no tienen límite. Lanza 403 con
    detail = {code, message} para que la app sepa qué pedir."""
    from fastapi import HTTPException
    from sqlalchemy import func, select, or_
    from app.models.plan import Plan
    from app.models.project import Project
    from app.models.user import User
    from app.core.dependencies import resolve_owner_id
    if user.role == "admin":
        return
    owner_id = resolve_owner_id(user)
    sub = await valid_subscription(db, owner_id)
    plan = await db.scalar(select(Plan).where(Plan.code == sub.plan)) if sub else None
    limit = plan.max_projects_per_client if plan else None
    if limit is None:
        return
    if client_id is None:
        raise HTTPException(status_code=403, detail={
            "code": "needs_client",
            "message": "En tu plan cada proyecto es de un cliente: elegí o creá el cliente de este proyecto.",
        })
    team = select(User.id).where(or_(User.id == owner_id, User.team_owner_id == owner_id))
    q = select(func.count(Project.id)).where(Project.client_id == client_id, Project.user_id.in_(team), Project.is_template.is_(False))
    if exclude_project_id is not None:
        q = q.where(Project.id != exclude_project_id)
    if (await db.scalar(q)) >= limit:
        n = "su proyecto" if limit == 1 else f"sus {limit} proyectos"
        raise HTTPException(status_code=403, detail={
            "code": "client_full",
            "message": f"Este cliente ya tiene {n}. En tu plan cada cliente tiene {limit} proyecto{'s' if limit != 1 else ''}: "
                       "abrí el que ya tiene, elegí otro cliente o pasate a un plan mayor.",
        })
