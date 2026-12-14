from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ConflictError
from app.core.security import hash_password, verify_password
from app.models.platform_settings import PlatformSettings
from app.models.signup_invitation import SignupInvitation
from app.models.user import User


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


async def _check_invite(db: AsyncSession, email: str, invite_token: str | None) -> SignupInvitation | None:
    """Si el modo invitación está activo, exige un invite_token válido, sin
    usar, sin vencer, y atado exactamente a ese email. Devuelve la invitación
    a marcar como usada (None si el modo está apagado — no hace falta nada)."""
    settings = await db.get(PlatformSettings, True)
    if settings is None or not settings.invite_only_enabled:
        return None
    if not invite_token:
        raise HTTPException(status_code=403, detail="Este registro requiere una invitación")
    inv = await db.scalar(select(SignupInvitation).where(SignupInvitation.token == invite_token))
    if inv is None or inv.status != "pending" or (inv.expires_at and inv.expires_at < _now()):
        raise HTTPException(status_code=403, detail="Esa invitación ya no es válida — pedí un link nuevo")
    if inv.email.lower() != email.lower():
        raise HTTPException(status_code=403, detail="Esta invitación es para otro email")
    return inv


async def register_user(db: AsyncSession, email: str, password: str, full_name: str | None, invite_token: str | None = None) -> User:
    existing = await db.scalar(select(User).where(User.email == email))
    if existing:
        raise ConflictError("El email ya está registrado")
    inv = await _check_invite(db, email, invite_token)
    user = User(email=email, password_hash=hash_password(password), full_name=full_name)
    db.add(user)
    if inv is not None:
        inv.status = "used"
        inv.used_at = _now()
    await db.commit()
    await db.refresh(user)
    return user


async def authenticate_user(db: AsyncSession, email: str, password: str) -> User | None:
    user = await db.scalar(select(User).where(User.email == email))
    if user and verify_password(password, user.password_hash):
        return user
    return None
