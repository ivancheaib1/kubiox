import secrets
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_user, resolve_owner_id
from app.core.exceptions import NotFoundError, ConflictError
from app.core.security import hash_password
from app.models.client import Client
from app.models.plan import Plan
from app.services.plan_service import valid_subscription
from app.models.project import Project
from app.models.subscription import Subscription
from app.models.team_invitation import TeamInvitation
from app.models.user import User
from app.schemas.client import ClientOut
from app.schemas.project import ProjectOut
from app.schemas.team import (
    TeamStatusOut, TeamMemberOut, InviteCreate, InvitationOut, InvitationPublicOut, AcceptInvitationRequest,
)
from app.schemas.user import UserOut

router = APIRouter(prefix="/api/v1/team", tags=["team"])

INVITATION_TTL_DAYS = 7


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


async def _current_plan(db: AsyncSession, owner_id: uuid.UUID) -> Plan | None:
    sub = await valid_subscription(db, owner_id)
    if sub is None:
        return None
    return await db.scalar(select(Plan).where(Plan.code == sub.plan))


@router.get("", response_model=TeamStatusOut)
async def team_status(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    owner_id = resolve_owner_id(user)
    is_owner = user.team_owner_id is None
    plan = await _current_plan(db, owner_id)
    max_team_users = plan.max_team_users if plan else 1

    members = list(await db.scalars(select(User).where(User.team_owner_id == owner_id)))
    pending = list(await db.scalars(
        select(TeamInvitation).where(TeamInvitation.owner_id == owner_id, TeamInvitation.status == "pending")
    ))
    return TeamStatusOut(
        is_owner=is_owner,
        max_team_users=max_team_users,
        used_slots=1 + len(members) + len(pending),
        members=[TeamMemberOut.model_validate(m) for m in members],
        pending_invitations=[InvitationOut.model_validate(i) for i in pending],
    )


@router.post("/invitations", response_model=InvitationOut, status_code=201)
async def create_invitation(body: InviteCreate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if user.team_owner_id is not None:
        raise HTTPException(status_code=403, detail="Un miembro del equipo no puede invitar a otros")
    plan = await _current_plan(db, user.id)
    max_team_users = plan.max_team_users if plan else 1
    members_count = await db.scalar(select(func.count(User.id)).where(User.team_owner_id == user.id))
    pending_count = await db.scalar(
        select(func.count(TeamInvitation.id)).where(TeamInvitation.owner_id == user.id, TeamInvitation.status == "pending")
    )
    if 1 + members_count + pending_count >= max_team_users:
        raise HTTPException(status_code=403, detail="Llegaste al límite de usuarios de tu plan")
    existing = await db.scalar(select(User).where(User.email == body.email))
    if existing:
        raise ConflictError("Ese email ya tiene una cuenta en Kubapp")
    inv = TeamInvitation(
        owner_id=user.id,
        email=body.email,
        token=secrets.token_urlsafe(32),
        expires_at=_now() + timedelta(days=INVITATION_TTL_DAYS),
    )
    db.add(inv)
    await db.commit()
    await db.refresh(inv)
    return inv


@router.delete("/invitations/{invitation_id}")
async def revoke_invitation(invitation_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Cancela una invitación pendiente del dueño (libera el cupo del plan)."""
    inv = await db.get(TeamInvitation, invitation_id)
    if inv is None or inv.owner_id != user.id or inv.status != "pending":
        raise NotFoundError("Invitación")
    inv.status = "revoked"
    await db.commit()
    return {"detail": "Invitación cancelada"}


@router.get("/invitations/{token}", response_model=InvitationPublicOut)
async def get_invitation(token: str, db: AsyncSession = Depends(get_db)):
    inv = await db.scalar(select(TeamInvitation).where(TeamInvitation.token == token))
    if inv is None or inv.status != "pending" or inv.expires_at < _now():
        raise HTTPException(status_code=404, detail="Este link ya no es válido, pedile uno nuevo a tu administrador")
    owner = await db.get(User, inv.owner_id)
    return InvitationPublicOut(email=inv.email, owner_name=owner.full_name if owner else None)


@router.post("/invitations/{token}/accept", response_model=UserOut, status_code=201)
async def accept_invitation(token: str, body: AcceptInvitationRequest, db: AsyncSession = Depends(get_db)):
    inv = await db.scalar(select(TeamInvitation).where(TeamInvitation.token == token))
    if inv is None or inv.status != "pending" or inv.expires_at < _now():
        raise HTTPException(status_code=404, detail="Este link ya no es válido, pedile uno nuevo a tu administrador")
    existing = await db.scalar(select(User).where(User.email == inv.email))
    if existing:
        raise ConflictError("Ese email ya tiene una cuenta en Kubapp")
    new_user = User(
        email=inv.email,
        password_hash=hash_password(body.password),
        full_name=body.full_name,
        team_owner_id=inv.owner_id,
    )
    db.add(new_user)
    inv.status = "accepted"
    await db.commit()
    await db.refresh(new_user)
    return new_user


async def _owned_member(user: User, member_id: uuid.UUID, db: AsyncSession) -> User:
    member = await db.get(User, member_id)
    if member is None or member.team_owner_id != user.id:
        raise NotFoundError("Miembro del equipo")
    return member


@router.delete("/members/{member_id}")
async def remove_member(member_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    member = await _owned_member(user, member_id, db)
    member.team_owner_id = None
    await db.commit()
    return {"detail": "Miembro quitado del equipo"}


@router.get("/members/{member_id}/clients", response_model=list[ClientOut])
async def member_clients(member_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    await _owned_member(user, member_id, db)
    return list(await db.scalars(select(Client).where(Client.user_id == member_id).order_by(Client.created_at.desc())))


@router.get("/members/{member_id}/projects", response_model=list[ProjectOut])
async def member_projects(member_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    await _owned_member(user, member_id, db)
    return list(await db.scalars(select(Project).where(Project.user_id == member_id).order_by(Project.updated_at.desc())))
