import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_user, require_active_plan, resolve_owner_id
from app.core.exceptions import NotFoundError
from app.models.client import Client
from app.models.plan import Plan
from app.models.subscription import Subscription
from app.models.user import User
from app.schemas.client import ClientCreate, ClientUpdate, ClientOut
from app.services.plan_service import valid_subscription

router = APIRouter(prefix="/api/v1/clients", tags=["clients"], dependencies=[Depends(require_active_plan)])


async def _get_owned(client_id: uuid.UUID, user: User, db: AsyncSession, allow_admin: bool = False) -> Client:
    client = await db.get(Client, client_id)
    if client is None or (client.user_id != user.id and not (allow_admin and user.role == "admin")):
        raise NotFoundError("Cliente")
    return client


@router.get("/", response_model=list[ClientOut])
async def list_clients(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.scalars(select(Client).where(Client.user_id == user.id).order_by(Client.name))
    return list(result)


@router.post("/", response_model=ClientOut, status_code=201)
async def create_client(body: ClientCreate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if user.role != "admin":
        owner_id = resolve_owner_id(user)
        sub = await valid_subscription(db, owner_id)
        plan = await db.scalar(select(Plan).where(Plan.code == sub.plan)) if sub else None
        if plan and plan.max_clients is not None:
            count = await db.scalar(
                select(func.count(Client.id)).where(
                    or_(Client.user_id == owner_id, Client.user_id.in_(
                        select(User.id).where(User.team_owner_id == owner_id)
                    ))
                )
            )
            if count >= plan.max_clients:
                raise HTTPException(
                    status_code=403,
                    detail=f"Límite de {plan.max_clients} clientes activos alcanzado para tu equipo. Borrá alguno o pasate a un plan mayor.",
                )
    client = Client(user_id=user.id, **body.model_dump())
    db.add(client)
    await db.commit()
    await db.refresh(client)
    return client


@router.get("/{client_id}", response_model=ClientOut)
async def get_client(client_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await _get_owned(client_id, user, db, allow_admin=True)


@router.put("/{client_id}", response_model=ClientOut)
async def update_client(
    client_id: uuid.UUID, body: ClientUpdate,
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db),
):
    client = await _get_owned(client_id, user, db, allow_admin=True)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(client, field, value)
    await db.commit()
    await db.refresh(client)
    return client


@router.delete("/{client_id}", status_code=204)
async def delete_client(client_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    client = await _get_owned(client_id, user, db, allow_admin=True)
    await db.delete(client)
    await db.commit()
