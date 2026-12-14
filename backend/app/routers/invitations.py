"""Endpoint público (sin auth) para que Register.vue pueda mostrar/prellenar
el email de una invitación antes de que la persona complete el formulario —
la creación/listado/revocación de invitaciones vive en admin.py (requiere
ser admin)."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db
from app.models.signup_invitation import SignupInvitation

router = APIRouter(prefix="/api/v1/invitations", tags=["invitations"])


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


@router.get("/{token}")
async def get_invitation(token: str, db: AsyncSession = Depends(get_db)):
    inv = await db.scalar(select(SignupInvitation).where(SignupInvitation.token == token))
    if inv is None or inv.status != "pending" or (inv.expires_at and inv.expires_at < _now()):
        raise HTTPException(status_code=404, detail="Este link ya no es válido, pedí uno nuevo")
    return {"email": inv.email}
