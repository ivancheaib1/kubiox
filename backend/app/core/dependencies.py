import uuid
from typing import AsyncGenerator

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import decode_token, is_token_blacklisted
from app.database import async_session
from app.models.user import User
from app.models.subscription import Subscription

bearer_scheme = HTTPBearer(auto_error=False)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with async_session() as session:
        yield session


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="No autenticado")
    if await is_token_blacklisted(credentials.credentials):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sesión cerrada")
    try:
        user_id = decode_token(credentials.credentials)
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido o expirado")
    user = await db.get(User, uuid.UUID(user_id))
    if user is None or user.status == "suspended":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Usuario no válido")
    return user


async def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Requiere rol admin")
    return user


def resolve_owner_id(user: User) -> uuid.UUID:
    """El dueño 'efectivo' del plan: uno mismo, o el dueño del equipo si es miembro."""
    return user.team_owner_id or user.id


async def require_active_plan(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> User:
    if user.role == "admin":
        return user
    from app.services.plan_service import valid_subscription  # evita import circular
    sub = await valid_subscription(db, resolve_owner_id(user))
    if sub is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Necesitás un plan activo para usar el sistema (o tu plan venció: renovalo en Mi Plan)")
    return user
