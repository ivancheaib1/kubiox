"""Partners: empresas con las que trabajamos directamente (placas, cortes,
herrajes, accesorios). Público: lista y logos. Admin: alta, edición, orden,
logo y baja. Más adelante: enviarles los cortes en el formato de cada uno."""

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, require_admin
from app.models.partner import Partner
from app.services import storage
from app.services.official_prices import COUNTRIES
from app.services.order_quote import DEFAULT_PRICES, clean_prices, editable_prices, price_labels

router = APIRouter(prefix="/api/v1/partners", tags=["partners"])
admin_router = APIRouter(prefix="/api/v1/admin/partners", tags=["admin"], dependencies=[Depends(require_admin)])

CATEGORIES = {
    "placas": "Placas", "corte": "Corte y optimización", "tapacantos": "Tapacantos y canteado", "herrajes": "Herrajes",
    "accesorios": "Accesorios", "flete": "Flete y envíos", "maquinaria": "Maquinaria", "herramientas": "Herramientas",
    "servicios": "Servicios", "otros": "Otros",
}
_LOGO_TYPES = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg"}
_MAX_LOGO = 2 * 1024 * 1024


def _out(p: Partner) -> dict:
    stamp = int((p.updated_at or p.created_at or datetime.now()).timestamp())
    return {
        "id": str(p.id), "name": p.name, "url": p.url, "description": p.description,
        "category": p.category, "category_label": CATEGORIES.get(p.category, "Otros"),
        "categories": _cats(p), "category_labels": [CATEGORIES.get(c, "Otros") for c in _cats(p)],
        "active": p.active, "sort_order": p.sort_order,
        "logo_url": f"/api/v1/partners/{p.id}/logo?v={stamp}" if p.logo_key else None,
        "orders_enabled": p.orders_enabled,
        "official_country": p.official_country,
        "official_country_name": COUNTRIES.get(p.official_country or "", None),
    }


def _cats(p: Partner) -> list[str]:
    return [c for c in (p.categories or []) if c in CATEGORIES] or [p.category]


def _clean_url(url: str) -> str:
    url = (url or "").strip()
    if url and not url.startswith(("http://", "https://")):
        url = "https://" + url
    return url[:500]


@router.get("")
async def list_partners(db: AsyncSession = Depends(get_db)):
    rows = await db.scalars(select(Partner).where(Partner.active).order_by(Partner.sort_order, Partner.name))
    return [_out(p) for p in rows]


@router.get("/{partner_id}/logo")
async def partner_logo(partner_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, partner_id)
    if p is None or not p.logo_key:
        raise HTTPException(status_code=404, detail="Logo no encontrado")
    result = storage.get_object(p.logo_key)
    if result is None:
        raise HTTPException(status_code=404, detail="Logo no encontrado")
    data, content_type = result
    return Response(content=data, media_type=content_type, headers={"Cache-Control": "public, max-age=86400"})


class PartnerIn(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    url: str = ""
    description: str = Field(default="", max_length=1000)
    category: str = "placas"
    categories: list[str] | None = None
    active: bool = True
    sort_order: int = 0
    official_country: str | None = None


class PartnerPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    url: str | None = None
    description: str | None = Field(default=None, max_length=1000)
    category: str | None = None
    categories: list[str] | None = None
    active: bool | None = None
    sort_order: int | None = None
    official_country: str | None = None


async def _apply_official(fields: dict, db: AsyncSession, partner_id: uuid.UUID | None) -> None:
    """Un solo partner oficial por país: al marcar uno, el anterior deja de serlo."""
    if "official_country" not in fields:
        return
    c = (fields["official_country"] or "").strip().upper() or None
    if c is not None and c not in COUNTRIES:
        raise HTTPException(status_code=422, detail="País inválido")
    fields["official_country"] = c
    if c:
        for other in await db.scalars(select(Partner).where(Partner.official_country == c)):
            if other.id != partner_id:
                other.official_country = None


def _check_category(cat: str | None):
    if cat is not None and cat not in CATEGORIES:
        raise HTTPException(status_code=422, detail="Categoría inválida")


def _apply_categories(fields: dict) -> None:
    """Varios rubros: se validan, sin repetir; el primero queda como `category` (landing)."""
    cats = fields.get("categories")
    if cats is None:
        if fields.get("category"):
            fields["categories"] = [fields["category"]]
        return
    cats = list(dict.fromkeys(c for c in cats if c))
    for c in cats:
        _check_category(c)
    if not cats:
        raise HTTPException(status_code=422, detail="Elegí al menos un rubro")
    fields["categories"] = cats
    fields["category"] = cats[0]


@admin_router.get("")
async def admin_list(db: AsyncSession = Depends(get_db)):
    rows = await db.scalars(select(Partner).order_by(Partner.sort_order, Partner.name))
    return {"partners": [{**_out(p), "orders_email": p.orders_email} for p in rows], "categories": CATEGORIES, "countries": COUNTRIES}


@admin_router.post("", status_code=201)
async def admin_create(body: PartnerIn, db: AsyncSession = Depends(get_db)):
    _check_category(body.category)
    fields = body.model_dump()
    _apply_categories(fields)
    await _apply_official(fields, db, None)
    p = Partner(**{**fields, "url": _clean_url(body.url)})
    db.add(p)
    await db.commit()
    await db.refresh(p)
    return _out(p)


@admin_router.put("/{partner_id}")
async def admin_update(partner_id: uuid.UUID, body: PartnerPatch, db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, partner_id)
    if p is None:
        raise HTTPException(status_code=404, detail="Partner no encontrado")
    fields = body.model_dump(exclude_unset=True)
    _check_category(fields.get("category"))
    _apply_categories(fields)
    await _apply_official(fields, db, p.id)
    if "url" in fields:
        fields["url"] = _clean_url(fields["url"])
    for k, v in fields.items():
        setattr(p, k, v)
    p.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    await db.commit()
    return _out(p)


@admin_router.get("/{partner_id}/prices")
async def admin_prices(partner_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    """Lista de precios del partner (la del partner oficial es la que ven las cuentas de su país)."""
    p = await db.get(Partner, partner_id)
    if p is None:
        raise HTTPException(status_code=404, detail="Partner no encontrado")
    return {"prices": editable_prices(p), "defaults": DEFAULT_PRICES, "labels": price_labels(p.prices), "official_country": p.official_country,
            "partner": {"id": str(p.id), "name": p.name}}


@admin_router.put("/{partner_id}/prices")
async def admin_save_prices(partner_id: uuid.UUID, body: dict, db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, partner_id)
    if p is None:
        raise HTTPException(status_code=404, detail="Partner no encontrado")
    p.prices = clean_prices(body, p.prices)
    p.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    await db.commit()
    return await admin_prices(partner_id, db)


@admin_router.post("/{partner_id}/logo")
async def admin_logo(partner_id: uuid.UUID, file: UploadFile, db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, partner_id)
    if p is None:
        raise HTTPException(status_code=404, detail="Partner no encontrado")
    ext = _LOGO_TYPES.get(file.content_type)
    if not ext:
        raise HTTPException(status_code=422, detail="Formato no soportado (PNG, JPG, WEBP o SVG)")
    data = await file.read(_MAX_LOGO + 1)
    if len(data) > _MAX_LOGO:
        raise HTTPException(status_code=422, detail="El logo no puede superar 2 MB")
    old = p.logo_key
    p.logo_key = storage.upload_partner_logo(str(p.id), data, file.content_type, ext)
    if old and old != p.logo_key:
        try:
            storage.delete_object(old)
        except Exception:
            pass
    p.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    await db.commit()
    return _out(p)


@admin_router.delete("/{partner_id}", status_code=204)
async def admin_delete(partner_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, partner_id)
    if p is None:
        return Response(status_code=204)
    if p.logo_key:
        try:
            storage.delete_object(p.logo_key)
        except Exception:
            pass
    await db.delete(p)
    await db.commit()
    return Response(status_code=204)
