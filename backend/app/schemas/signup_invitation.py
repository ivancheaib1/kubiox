import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr


class SignupInvitationCreate(BaseModel):
    email: EmailStr


class SignupInvitationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    token: str
    status: str
    expires_at: datetime | None
    used_at: datetime | None
    created_at: datetime
