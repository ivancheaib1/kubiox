import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class TeamMemberOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    full_name: str | None
    created_at: datetime


class InviteCreate(BaseModel):
    email: EmailStr


class InvitationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    token: str
    status: str
    created_at: datetime
    expires_at: datetime


class InvitationPublicOut(BaseModel):
    """Lo que ve el invitado antes de loguearse: sin exponer nada del dueño más que el nombre."""
    email: str
    owner_name: str | None


class AcceptInvitationRequest(BaseModel):
    full_name: str | None = None
    password: str = Field(min_length=6)


class TeamStatusOut(BaseModel):
    is_owner: bool
    max_team_users: int
    used_slots: int  # dueño + miembros activos + invitaciones pendientes
    members: list[TeamMemberOut]
    pending_invitations: list[InvitationOut]
