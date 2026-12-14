"""CRM de los planes que lo incluyen (Plan.crm_enabled): embudo de ventas
(trabajos por etapa), cobros y señas, historial de contacto y seguimientos.

Cada registro cuelga de un cliente del usuario (misma regla que /clients: el
cliente es de quien lo creó). /crm/access dice si el plan del usuario tiene
CRM y, si no, qué planes lo incluyen (botón "Subir de nivel")."""

import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_user, resolve_owner_id
from app.core.exceptions import NotFoundError
from app.models.client import Client
from app.models.crm import Deal, DealPayment, ClientActivity, FollowUp, DEAL_STAGES, ACTIVITY_KINDS
from app.models.plan import Plan
from app.models.project import Project
from app.models.user import User
from app.services.plan_service import valid_subscription

router = APIRouter(prefix="/api/v1/crm", tags=["crm"])


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


async def _current_plan(db: AsyncSession, user: User) -> Plan | None:
    sub = await valid_subscription(db, resolve_owner_id(user))
    if sub is None:
        return None
    return await db.scalar(select(Plan).where(Plan.code == sub.plan))


async def require_crm(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> User:
    if user.role == "admin":
        return user
    plan = await _current_plan(db, user)
    if plan is None or not plan.crm_enabled:
        raise HTTPException(status_code=403, detail="El CRM está incluido en planes superiores — subí de nivel desde Mi Plan.")
    return user


# ---------- Esquemas ----------

class AccessOut(BaseModel):
    enabled: bool
    plan_name: str | None = None
    upgrade_plans: list[dict] = []


class DealIn(BaseModel):
    client_id: uuid.UUID
    title: str
    stage: str = "contacto"
    amount: Decimal = Decimal("0")
    currency: str = "Gs"
    project_id: uuid.UUID | None = None
    expected_date: date | None = None
    notes: str | None = None


class DealUpdate(BaseModel):
    title: str | None = None
    stage: str | None = None
    position: int | None = None
    amount: Decimal | None = None
    currency: str | None = None
    project_id: uuid.UUID | None = None
    expected_date: date | None = None
    lost_reason: str | None = None
    notes: str | None = None


class DealOut(BaseModel):
    id: uuid.UUID
    client_id: uuid.UUID
    client_name: str
    client_phone: str | None = None
    project_id: uuid.UUID | None
    project_name: str | None = None
    title: str
    stage: str
    position: int
    amount: Decimal
    currency: str
    paid: Decimal
    balance: Decimal
    expected_date: date | None
    lost_reason: str | None
    notes: str | None
    next_followup: date | None = None
    created_at: datetime
    updated_at: datetime


class ReorderIn(BaseModel):
    stage: str
    ids: list[uuid.UUID]


class PaymentIn(BaseModel):
    amount: Decimal
    paid_on: date | None = None
    method: str | None = None
    is_deposit: bool = False
    note: str | None = None


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    deal_id: uuid.UUID
    amount: Decimal
    paid_on: date
    method: str | None
    is_deposit: bool
    note: str | None
    created_at: datetime


class ActivityIn(BaseModel):
    client_id: uuid.UUID
    kind: str = "nota"
    note: str = ""
    deal_id: uuid.UUID | None = None
    happened_at: datetime | None = None


class ActivityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    client_id: uuid.UUID
    deal_id: uuid.UUID | None
    kind: str
    note: str
    happened_at: datetime
    created_at: datetime


class FollowUpIn(BaseModel):
    client_id: uuid.UUID
    title: str
    due_on: date
    deal_id: uuid.UUID | None = None


class FollowUpUpdate(BaseModel):
    title: str | None = None
    due_on: date | None = None
    done: bool | None = None


class FollowUpOut(BaseModel):
    id: uuid.UUID
    client_id: uuid.UUID
    client_name: str
    client_phone: str | None = None
    deal_id: uuid.UUID | None
    title: str
    due_on: date
    done: bool
    done_at: datetime | None
    created_at: datetime


# ---------- Ayudantes de pertenencia ----------

async def _own_client(db: AsyncSession, user: User, client_id: uuid.UUID) -> Client:
    c = await db.get(Client, client_id)
    if c is None or c.user_id != user.id:
        raise NotFoundError("Cliente")
    return c


async def _own_deal(db: AsyncSession, user: User, deal_id: uuid.UUID) -> Deal:
    d = await db.get(Deal, deal_id)
    if d is None or d.user_id != user.id:
        raise NotFoundError("Trabajo")
    return d


async def _check_project(db: AsyncSession, user: User, project_id: uuid.UUID | None):
    if project_id is None:
        return
    p = await db.get(Project, project_id)
    if p is None or p.user_id != user.id:
        raise NotFoundError("Proyecto")


def _check_stage(stage: str | None):
    if stage is not None and stage not in DEAL_STAGES:
        raise HTTPException(status_code=422, detail="Etapa inválida")


async def _deals_out(db: AsyncSession, deals: list[Deal]) -> list[DealOut]:
    if not deals:
        return []
    ids = [d.id for d in deals]
    paid = dict((await db.execute(
        select(DealPayment.deal_id, func.coalesce(func.sum(DealPayment.amount), 0))
        .where(DealPayment.deal_id.in_(ids)).group_by(DealPayment.deal_id)
    )).all())
    nxt = dict((await db.execute(
        select(FollowUp.deal_id, func.min(FollowUp.due_on))
        .where(FollowUp.deal_id.in_(ids), FollowUp.done.is_(False)).group_by(FollowUp.deal_id)
    )).all())
    clients = {c.id: c for c in await db.scalars(select(Client).where(Client.id.in_({d.client_id for d in deals})))}
    pids = {d.project_id for d in deals if d.project_id}
    projects = {p.id: p.name for p in await db.scalars(select(Project).where(Project.id.in_(pids)))} if pids else {}
    out = []
    for d in deals:
        p = Decimal(paid.get(d.id, 0) or 0)
        c = clients.get(d.client_id)
        out.append(DealOut(
            id=d.id, client_id=d.client_id, client_name=c.name if c else "—", client_phone=c.phone if c else None,
            project_id=d.project_id, project_name=projects.get(d.project_id),
            title=d.title, stage=d.stage, position=d.position, amount=d.amount, currency=d.currency,
            paid=p, balance=max(Decimal("0"), Decimal(d.amount) - p),
            expected_date=d.expected_date, lost_reason=d.lost_reason, notes=d.notes,
            next_followup=nxt.get(d.id), created_at=d.created_at, updated_at=d.updated_at,
        ))
    return out


# ---------- Acceso ----------

@router.get("/access", response_model=AccessOut)
async def crm_access(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    upgrade = [
        {"code": p.code, "name": p.name, "price_usd": float(p.price_usd)}
        for p in await db.scalars(select(Plan).where(Plan.active, Plan.crm_enabled).order_by(Plan.sort_order))
    ]
    if user.role == "admin":
        return AccessOut(enabled=True, plan_name="Admin", upgrade_plans=upgrade)
    plan = await _current_plan(db, user)
    return AccessOut(enabled=bool(plan and plan.crm_enabled), plan_name=plan.name if plan else None, upgrade_plans=upgrade)


# ---------- Resumen ----------

@router.get("/summary")
async def crm_summary(user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    deals = list(await db.scalars(select(Deal).where(Deal.user_id == user.id)))
    rows = await _deals_out(db, deals)
    by_stage = {s: {"count": 0, "amount": Decimal("0")} for s in DEAL_STAGES}
    for r in rows:
        by_stage[r.stage]["count"] += 1
        by_stage[r.stage]["amount"] += Decimal(r.amount)
    # Por cobrar: saldo de los trabajos ya aprobados (de "aprobado" en adelante, sin perdidos).
    won_stages = {"aprobado", "produccion", "instalado", "cobrado"}
    receivable = sum((r.balance for r in rows if r.stage in won_stages), Decimal("0"))
    today = date.today()
    month_start = today.replace(day=1)
    collected_month = await db.scalar(
        select(func.coalesce(func.sum(DealPayment.amount), 0))
        .join(Deal, DealPayment.deal_id == Deal.id)
        .where(Deal.user_id == user.id, DealPayment.paid_on >= month_start)
    )
    overdue = await db.scalar(select(func.count(FollowUp.id)).where(
        FollowUp.user_id == user.id, FollowUp.done.is_(False), FollowUp.due_on < today))
    due_today = await db.scalar(select(func.count(FollowUp.id)).where(
        FollowUp.user_id == user.id, FollowUp.done.is_(False), FollowUp.due_on == today))
    closed = [r for r in rows if r.stage in won_stages or r.stage == "perdido"]
    won = [r for r in closed if r.stage != "perdido"]
    return {
        "by_stage": by_stage,
        "open_amount": sum((by_stage[s]["amount"] for s in ("contacto", "presupuesto", "negociacion")), Decimal("0")),
        "receivable": receivable,
        "collected_month": Decimal(collected_month or 0),
        "followups_overdue": overdue or 0,
        "followups_today": due_today or 0,
        "win_rate": round(len(won) / len(closed) * 100) if closed else None,
    }


# ---------- Trabajos (embudo) ----------

@router.get("/deals", response_model=list[DealOut])
async def list_deals(client_id: uuid.UUID | None = None, project_id: uuid.UUID | None = None,
                     user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    q = select(Deal).where(Deal.user_id == user.id)
    if client_id:
        q = q.where(Deal.client_id == client_id)
    if project_id:
        q = q.where(Deal.project_id == project_id)
    deals = list(await db.scalars(q.order_by(Deal.stage, Deal.position, Deal.created_at)))
    return await _deals_out(db, deals)


@router.post("/deals", response_model=DealOut, status_code=201)
async def create_deal(body: DealIn, user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    await _own_client(db, user, body.client_id)
    await _check_project(db, user, body.project_id)
    _check_stage(body.stage)
    if not body.title.strip():
        raise HTTPException(status_code=422, detail="El trabajo necesita un nombre")
    last = await db.scalar(select(func.max(Deal.position)).where(Deal.user_id == user.id, Deal.stage == body.stage))
    d = Deal(user_id=user.id, **{**body.model_dump(), "title": body.title.strip()}, position=(last or 0) + 1)
    d.amount = max(Decimal("0"), d.amount)
    db.add(d)
    await db.commit()
    await db.refresh(d)
    return (await _deals_out(db, [d]))[0]


@router.put("/deals/{deal_id}", response_model=DealOut)
async def update_deal(deal_id: uuid.UUID, body: DealUpdate, user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    d = await _own_deal(db, user, deal_id)
    data = body.model_dump(exclude_unset=True)
    _check_stage(data.get("stage"))
    if "project_id" in data:
        await _check_project(db, user, data["project_id"])
    if "amount" in data and data["amount"] is not None:
        data["amount"] = max(Decimal("0"), data["amount"])
    if "title" in data and not (data["title"] or "").strip():
        raise HTTPException(status_code=422, detail="El trabajo necesita un nombre")
    for k, v in data.items():
        setattr(d, k, v)
    d.updated_at = _now()
    await db.commit()
    await db.refresh(d)
    return (await _deals_out(db, [d]))[0]


@router.post("/deals/reorder")
async def reorder_deals(body: ReorderIn, user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    """Arrastrar en el tablero: deja esos trabajos en la etapa, en ese orden."""
    _check_stage(body.stage)
    for i, did in enumerate(body.ids):
        d = await _own_deal(db, user, did)
        if d.stage != body.stage:
            d.updated_at = _now()
        d.stage = body.stage
        d.position = i + 1
    await db.commit()
    return {"ok": True}


@router.delete("/deals/{deal_id}", status_code=204)
async def delete_deal(deal_id: uuid.UUID, user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    d = await _own_deal(db, user, deal_id)
    await db.delete(d)
    await db.commit()


# ---------- Cobros y señas ----------

@router.get("/deals/{deal_id}/payments", response_model=list[PaymentOut])
async def list_payments(deal_id: uuid.UUID, user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    await _own_deal(db, user, deal_id)
    return list(await db.scalars(select(DealPayment).where(DealPayment.deal_id == deal_id).order_by(DealPayment.paid_on, DealPayment.created_at)))


@router.post("/deals/{deal_id}/payments", response_model=PaymentOut, status_code=201)
async def add_payment(deal_id: uuid.UUID, body: PaymentIn, user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    await _own_deal(db, user, deal_id)
    if body.amount <= 0:
        raise HTTPException(status_code=422, detail="El monto tiene que ser mayor a 0")
    p = DealPayment(deal_id=deal_id, amount=body.amount, paid_on=body.paid_on or date.today(),
                    method=body.method, is_deposit=body.is_deposit, note=body.note)
    db.add(p)
    await db.commit()
    await db.refresh(p)
    return p


@router.delete("/payments/{payment_id}", status_code=204)
async def delete_payment(payment_id: uuid.UUID, user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    p = await db.get(DealPayment, payment_id)
    if p is None:
        raise NotFoundError("Pago")
    await _own_deal(db, user, p.deal_id)
    await db.delete(p)
    await db.commit()


# ---------- Historial de contacto ----------

@router.get("/activities", response_model=list[ActivityOut])
async def list_activities(client_id: uuid.UUID | None = None, deal_id: uuid.UUID | None = None, limit: int = 100,
                          user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    q = select(ClientActivity).where(ClientActivity.user_id == user.id)
    if client_id:
        q = q.where(ClientActivity.client_id == client_id)
    if deal_id:
        q = q.where(ClientActivity.deal_id == deal_id)
    return list(await db.scalars(q.order_by(ClientActivity.happened_at.desc()).limit(min(limit, 500))))


@router.post("/activities", response_model=ActivityOut, status_code=201)
async def add_activity(body: ActivityIn, user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    await _own_client(db, user, body.client_id)
    if body.deal_id:
        await _own_deal(db, user, body.deal_id)
    if body.kind not in ACTIVITY_KINDS:
        raise HTTPException(status_code=422, detail="Tipo de contacto inválido")
    a = ClientActivity(user_id=user.id, client_id=body.client_id, deal_id=body.deal_id, kind=body.kind,
                       note=body.note.strip(), happened_at=(body.happened_at.replace(tzinfo=None) if body.happened_at else _now()))
    db.add(a)
    await db.commit()
    await db.refresh(a)
    return a


@router.delete("/activities/{activity_id}", status_code=204)
async def delete_activity(activity_id: uuid.UUID, user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    a = await db.get(ClientActivity, activity_id)
    if a is None or a.user_id != user.id:
        raise NotFoundError("Registro")
    await db.delete(a)
    await db.commit()


# ---------- Seguimientos ----------

async def _followups_out(db: AsyncSession, items: list[FollowUp]) -> list[FollowUpOut]:
    clients = {c.id: c for c in await db.scalars(select(Client).where(Client.id.in_({f.client_id for f in items})))} if items else {}
    return [FollowUpOut(
        id=f.id, client_id=f.client_id, client_name=clients[f.client_id].name if f.client_id in clients else "—",
        client_phone=clients[f.client_id].phone if f.client_id in clients else None,
        deal_id=f.deal_id, title=f.title, due_on=f.due_on, done=f.done, done_at=f.done_at, created_at=f.created_at,
    ) for f in items]


@router.get("/followups", response_model=list[FollowUpOut])
async def list_followups(status: str = "open", client_id: uuid.UUID | None = None, deal_id: uuid.UUID | None = None,
                         user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    q = select(FollowUp).where(FollowUp.user_id == user.id)
    if status == "open":
        q = q.where(FollowUp.done.is_(False))
    elif status == "done":
        q = q.where(FollowUp.done.is_(True))
    if client_id:
        q = q.where(FollowUp.client_id == client_id)
    if deal_id:
        q = q.where(FollowUp.deal_id == deal_id)
    items = list(await db.scalars(q.order_by(FollowUp.done, FollowUp.due_on, FollowUp.created_at).limit(500)))
    return await _followups_out(db, items)


@router.post("/followups", response_model=FollowUpOut, status_code=201)
async def add_followup(body: FollowUpIn, user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    await _own_client(db, user, body.client_id)
    if body.deal_id:
        await _own_deal(db, user, body.deal_id)
    if not body.title.strip():
        raise HTTPException(status_code=422, detail="Escribí qué hay que hacer")
    f = FollowUp(user_id=user.id, client_id=body.client_id, deal_id=body.deal_id, title=body.title.strip(), due_on=body.due_on)
    db.add(f)
    await db.commit()
    await db.refresh(f)
    return (await _followups_out(db, [f]))[0]


@router.put("/followups/{followup_id}", response_model=FollowUpOut)
async def update_followup(followup_id: uuid.UUID, body: FollowUpUpdate, user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    f = await db.get(FollowUp, followup_id)
    if f is None or f.user_id != user.id:
        raise NotFoundError("Seguimiento")
    data = body.model_dump(exclude_unset=True)
    if "done" in data:
        f.done = bool(data.pop("done"))
        f.done_at = _now() if f.done else None
    for k, v in data.items():
        setattr(f, k, v)
    await db.commit()
    await db.refresh(f)
    return (await _followups_out(db, [f]))[0]


@router.delete("/followups/{followup_id}", status_code=204)
async def delete_followup(followup_id: uuid.UUID, user: User = Depends(require_crm), db: AsyncSession = Depends(get_db)):
    f = await db.get(FollowUp, followup_id)
    if f is None or f.user_id != user.id:
        raise NotFoundError("Seguimiento")
    await db.delete(f)
    await db.commit()
