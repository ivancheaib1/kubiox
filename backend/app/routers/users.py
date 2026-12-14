import uuid

from app.services.official_prices import COUNTRIES
from fastapi import APIRouter, Depends, HTTPException, UploadFile, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_user, require_admin
from app.core.exceptions import NotFoundError
from app.core.security import hash_password
from app.models.user import User
from app.services import storage
from app.services.plan_service import assign_plan, renew_plan
from app.schemas.user import (
    UserOut, UserUpdate, UserStatusUpdate, UserPlanUpdate,
    AdminUserUpdate, AdminUserCreate, UserPasswordUpdate,
)

router = APIRouter(prefix="/api/v1/users", tags=["users"])

_ROLES = {"user", "admin", "supplier"}
_STATUSES = {"active", "suspended"}


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)):
    return user


@router.put("/me", response_model=UserOut)
async def update_me(body: UserUpdate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if body.full_name is not None:
        user.full_name = body.full_name
    if body.business_name is not None:
        user.business_name = body.business_name
    if body.phone is not None:
        user.phone = body.phone
    if body.address is not None:
        user.address = body.address
    if body.website is not None:
        user.website = body.website
    if body.ruc is not None:
        user.ruc = body.ruc
    if body.city is not None:
        user.city = body.city
    await db.merge(user)
    await db.commit()
    return user


_ALLOWED_LOGO_TYPES = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}
_MAX_LOGO_BYTES = 2 * 1024 * 1024  # 2MB
_UPLOAD_CHUNK_BYTES = 64 * 1024


async def _read_chunks(file: UploadFile):
    while True:
        chunk = await file.read(_UPLOAD_CHUNK_BYTES)
        if not chunk:
            break
        yield chunk


async def _store_logo(user: User, file: UploadFile, db: AsyncSession) -> User:
    if file.content_type not in _ALLOWED_LOGO_TYPES:
        raise HTTPException(status_code=422, detail="Formato de imagen no soportado (PNG, JPEG o WEBP)")
    data = bytearray()
    async for chunk in _read_chunks(file):
        data.extend(chunk)
        if len(data) > _MAX_LOGO_BYTES:
            raise HTTPException(status_code=422, detail="El logo no puede superar 2MB")
    data = bytes(data)
    ext = _ALLOWED_LOGO_TYPES[file.content_type]
    old_key = user.logo_key
    key = storage.upload_logo(str(user.id), data, file.content_type, ext)
    if old_key and old_key != key:
        try:
            storage.delete_object(old_key)
        except Exception:
            pass
    user.logo_key = key
    await db.merge(user)
    await db.commit()
    return user


@router.post("/me/logo", response_model=UserOut)
async def upload_my_logo(
    file: UploadFile,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await _store_logo(user, file, db)


def _logo_response(user: User) -> Response:
    if not user.logo_key:
        raise NotFoundError("Logo")
    result = storage.get_object(user.logo_key)
    if result is None:
        raise NotFoundError("Logo")
    data, content_type = result
    return Response(content=data, media_type=content_type)


@router.get("/me/logo")
async def get_my_logo(user: User = Depends(get_current_user)):
    return _logo_response(user)


# Admin: ver/cambiar el logo de la empresa de cualquier usuario
@router.get("/{user_id}/logo", dependencies=[Depends(require_admin)])
async def admin_get_logo(user_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("Usuario")
    return _logo_response(user)


@router.post("/{user_id}/logo", response_model=UserOut, dependencies=[Depends(require_admin)])
async def admin_upload_logo(user_id: uuid.UUID, file: UploadFile, db: AsyncSession = Depends(get_db)):
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("Usuario")
    return await _store_logo(user, file, db)


@router.get("/", response_model=list[UserOut], dependencies=[Depends(require_admin)])
async def list_users(db: AsyncSession = Depends(get_db)):
    result = await db.scalars(select(User).order_by(User.created_at.desc()))
    return list(result)


@router.post("/", response_model=UserOut, status_code=201, dependencies=[Depends(require_admin)])
async def admin_create_user(body: AdminUserCreate, db: AsyncSession = Depends(get_db)):
    if body.role not in _ROLES:
        raise HTTPException(status_code=422, detail="Rol inválido")
    if body.status not in _STATUSES:
        raise HTTPException(status_code=422, detail="Estado inválido")
    user = User(
        email=body.email,
        password_hash=hash_password(body.password),
        full_name=body.full_name,
        role=body.role,
        status=body.status,
        plan="",
    )
    db.add(user)
    try:
        await db.flush()
        await assign_plan(db, user, body.plan or "")
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Ya existe una cuenta con ese email")
    await db.refresh(user)
    return user


@router.get("/{user_id}", response_model=UserOut, dependencies=[Depends(require_admin)])
async def get_user(user_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("Usuario")
    return user


@router.put("/{user_id}", response_model=UserOut, dependencies=[Depends(require_admin)])
async def admin_update_user(
    user_id: uuid.UUID,
    body: AdminUserUpdate,
    admin: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("Usuario")
    if body.full_name is not None:
        user.full_name = body.full_name
    if body.email is not None:
        user.email = body.email
    if body.role is not None:
        if body.role not in _ROLES:
            raise HTTPException(status_code=422, detail="Rol inválido")
        if user.id == admin.id and body.role != "admin":
            raise HTTPException(status_code=400, detail="No podés quitarte a vos mismo el rol admin")
        user.role = body.role
    if body.status is not None:
        if body.status not in _STATUSES:
            raise HTTPException(status_code=422, detail="Estado inválido")
        user.status = body.status
    if body.plan is not None:
        await assign_plan(db, user, body.plan)
    for field in ("business_name", "phone", "address", "website", "ruc", "city"):
        value = getattr(body, field)
        if value is not None:
            setattr(user, field, value)
    if body.country is not None:
        if body.country.upper() not in COUNTRIES:
            raise HTTPException(status_code=422, detail="País inválido")
        user.country = body.country.upper()
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Ese email ya está en uso por otra cuenta")
    await db.refresh(user)
    return user


@router.put("/{user_id}/status", response_model=UserOut, dependencies=[Depends(require_admin)])
async def set_status(user_id: uuid.UUID, body: UserStatusUpdate, db: AsyncSession = Depends(get_db)):
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("Usuario")
    user.status = body.status
    await db.commit()
    return user


@router.put("/{user_id}/plan", response_model=UserOut, dependencies=[Depends(require_admin)])
async def set_plan(user_id: uuid.UUID, body: UserPlanUpdate, db: AsyncSession = Depends(get_db)):
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("Usuario")
    await assign_plan(db, user, body.plan)
    await db.commit()
    return user


@router.post("/{user_id}/renew", response_model=UserOut, dependencies=[Depends(require_admin)])
async def admin_renew_plan(user_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    """Admin: renueva 1 mes el plan actual del usuario (ej. pagó en efectivo)."""
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("Usuario")
    if not user.plan:
        raise HTTPException(status_code=422, detail="El usuario no tiene plan para renovar")
    await renew_plan(db, user, user.plan)
    await db.commit()
    return user


@router.put("/{user_id}/password", dependencies=[Depends(require_admin)])
async def admin_reset_password(user_id: uuid.UUID, body: UserPasswordUpdate, db: AsyncSession = Depends(get_db)):
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("Usuario")
    user.password_hash = hash_password(body.password)
    await db.commit()
    return {"detail": "Contraseña actualizada"}


@router.delete("/{user_id}", status_code=204, dependencies=[Depends(require_admin)])
async def admin_delete_user(user_id: uuid.UUID, admin: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if user_id == admin.id:
        raise HTTPException(status_code=400, detail="No podés eliminar tu propia cuenta")
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("Usuario")
    if user.role == "admin":
        raise HTTPException(status_code=400, detail="No se puede eliminar una cuenta admin")
    await db.delete(user)
    await db.commit()
