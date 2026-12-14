import uuid
from decimal import Decimal
from typing import Any

from fastapi import Response, APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.builtin_catalog import AUTO_HARDWARE, DEFAULT_CANTOS, merge_defaults
from app.services.account_prices import apply_account_maveq_prices
from app.services.official_prices import account_country, lock_defaults, official_for, unlock_defaults
from app.core.dependencies import get_db, get_current_user
from app.models.catalog import CatalogMaterial, CatalogHardware
from app.models.user import User
from app.models.user_catalog import UserCatalog

router = APIRouter(prefix="/api/v1/catalog", tags=["catalog"])


class MaterialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    name: str
    thickness_mm: Decimal | None
    color_hex: str | None
    type: str | None
    has_grain: bool


class HardwareOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    name: str
    type: str | None
    brand: str | None
    dimensions: dict[str, Any] | None
    price: Decimal | None


@router.get("/materials", response_model=list[MaterialOut])
async def list_materials(db: AsyncSession = Depends(get_db)):
    result = await db.scalars(select(CatalogMaterial).where(CatalogMaterial.is_active))
    return list(result)


@router.get("/hardware", response_model=list[HardwareOut])
async def list_hardware(db: AsyncSession = Depends(get_db)):
    result = await db.scalars(select(CatalogHardware).where(CatalogHardware.is_active))
    return list(result)


# Catálogo propio de la cuenta (tableros, tapacantos, ferretería y módulos creados
# por el usuario). La PWA guarda la lista completa de cada tipo en cada cambio.
class MyCatalog(BaseModel):
    materials: list[dict[str, Any]] = []
    hardware: list[dict[str, Any]] = []
    cantos: list[dict[str, Any]] = []
    templates: list[dict[str, Any]] = []
    # Configuración por defecto de la cuenta: moneda, margen, canteado, placa/
    # tapacanto/fondos para muebles nuevos y precios de placas, tapacantos y
    # ferretería que usa el presupuesto de todos los proyectos. En el PUT puede
    # faltar (None): se conserva la guardada (se cambia con PATCH /mine/defaults,
    # así el editor y el panel web no se pisan).
    defaults: dict[str, Any] | None = None


class MyCatalogOut(MyCatalog):
    user_id: uuid.UUID


@router.get("/mine", response_model=MyCatalogOut)
async def get_my_catalog(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    row = await db.get(UserCatalog, user.id)
    data = MyCatalog(**(row.data if row else {})).model_dump()
    data["defaults"] = data["defaults"] or {}
    # País con partner oficial: los precios son los de su lista (no se guardan).
    official = await official_for(user, db)
    if official is not None:
        data["defaults"] = lock_defaults(data["defaults"], official, await account_country(user, db))
    # Precios de MAVEQ guardados en la cuenta (solo completa lo que falta).
    elif user.role != "supplier":
        data["defaults"], changed = apply_account_maveq_prices(data["defaults"])
        if changed:
            if row is None:
                db.add(UserCatalog(user_id=user.id, data=data))
            else:
                row.data = {**(row.data or {}), "defaults": data["defaults"]}
                row.updated_at = func.now()
            await db.commit()
    return MyCatalogOut(user_id=user.id, **data)


@router.put("/mine", response_model=MyCatalogOut)
async def save_my_catalog(body: MyCatalog, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    data = body.model_dump()
    row = await db.get(UserCatalog, user.id)
    saved = (row.data or {}).get("defaults", {}) if row else {}
    if data["defaults"] is None:
        data["defaults"] = saved
    official = await official_for(user, db)
    if official is not None:
        # Precios fijos del partner oficial: no se guardan los que mande la app ni ítems propios.
        data["defaults"] = {**unlock_defaults(data["defaults"]), "prices": saved.get("prices") or {}}
        for kind in ("materials", "hardware", "cantos"):
            data[kind] = ((row.data or {}).get(kind) or []) if row else []
    # Una app vieja (en caché) que guarda sin los precios de MAVEQ no los borra.
    elif user.role != "supplier":
        data["defaults"], _ = apply_account_maveq_prices(data["defaults"])
    if row is None:
        db.add(UserCatalog(user_id=user.id, data=data))
    else:
        row.data = data
        row.updated_at = func.now()
    await db.commit()
    if official is not None:
        data["defaults"] = lock_defaults(data["defaults"], official, await account_country(user, db))
    return MyCatalogOut(user_id=user.id, **data)


@router.get("/builtin")
async def builtin_catalog():
    """Tapacantos de fábrica y ferretería que calcula el diseño (para ponerles precio)."""
    return {"cantos": DEFAULT_CANTOS, "hardware": AUTO_HARDWARE}


async def _my_row(user: User, db: AsyncSession) -> UserCatalog:
    row = await db.get(UserCatalog, user.id)
    if row is None:
        row = UserCatalog(user_id=user.id, data={})
        db.add(row)
    return row


@router.patch("/mine/defaults")
async def patch_my_defaults(patch: dict[str, Any], user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Cambio parcial de Materiales y precios (ver merge_defaults)."""
    official = await official_for(user, db)
    if official is not None:
        # Con partner oficial los precios no se cambian desde la cuenta.
        patch = {k: v for k, v in unlock_defaults(patch).items() if k not in ("prices", "edging_per_m", "currency")}
    row = await _my_row(user, db)
    data = dict(row.data or {})
    data["defaults"] = merge_defaults(data.get("defaults") or {}, patch)
    row.data = data
    row.updated_at = func.now()
    await db.commit()
    if official is not None:
        return lock_defaults(data["defaults"], official, await account_country(user, db))
    return data["defaults"]


class NewItem(BaseModel):
    kind: str  # materials | hardware | cantos
    item: dict[str, Any]


@router.post("/mine/items", status_code=201)
async def add_my_item(body: NewItem, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Agrega una placa, tapacanto o artículo propio sin reescribir el resto del catálogo."""
    if body.kind not in ("materials", "hardware", "cantos"):
        raise HTTPException(status_code=422, detail="Tipo inválido")
    official = await official_for(user, db)
    if official is not None:
        raise HTTPException(status_code=403, detail=f"Los materiales y sus precios los provee {official.name}, el partner oficial de tu país")
    name = str(body.item.get("name") or "").strip()
    if not name:
        raise HTTPException(status_code=422, detail="Falta el nombre")
    stamp = uuid.uuid4().hex[:10]
    slug = "-".join(name.upper().split())[:20]
    item = dict(body.item, name=name)
    if body.kind == "materials":
        th = float(item.get("thickness_mm") or item.get("thickness") or 18)
        item = {
            "id": f"mat-{stamp}", "code": f"CUSTOM-{slug[:16]}-{round(th)}", "name": f"{name} {th:g}mm",
            "thickness_mm": th, "color_hex": item.get("color_hex") or "#e8e2d6", "type": "melamina",
            "has_grain": False, "board_w": item.get("board_w") or 2750, "board_h": item.get("board_h") or 1830,
            "price": item.get("price") or 0, "custom": True,
        }
    elif body.kind == "hardware":
        item = {"id": f"hw-{stamp}", "code": f"CUSTOM-{slug}", "name": name, "type": item.get("type") or "otro",
                "unit": item.get("unit") or "unidad", "dimensions": None, "price": item.get("price") or 0, "custom": True}
    else:
        item = {"id": f"canto-{stamp}", "name": name, "thickness": float(item.get("thickness") or 0.45),
                "color": item.get("color") or "#f5f5f0", "price": item.get("price") or 0, "profile": "flat"}
    row = await _my_row(user, db)
    data = dict(row.data or {})
    data[body.kind] = [*(data.get(body.kind) or []), item]
    row.data = data
    row.updated_at = func.now()
    await db.commit()
    return item


@router.delete("/mine/items/{kind}/{item_id}", status_code=204)
async def delete_my_item(kind: str, item_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Borra una placa, tapacanto o artículo propio (los de fábrica no se tocan)."""
    if kind not in ("materials", "hardware", "cantos"):
        raise HTTPException(status_code=422, detail="Tipo inválido")
    row = await db.get(UserCatalog, user.id)
    items = list(((row.data or {}).get(kind) or []) if row else [])
    left = [it for it in items if str(it.get("id")) != item_id]
    if len(left) == len(items):
        raise HTTPException(status_code=404, detail="Ese ítem no existe en tu catálogo")
    row.data = {**(row.data or {}), kind: left}
    row.updated_at = func.now()
    await db.commit()
    return Response(status_code=204)
