"""Pedidos a proveedores aliados (Maveq S.A. y los partners con pedidos habilitados).

- Carpintero (/api/v1/orders): manda el pedido de un proyecto (CSV de corte y
  mecanizado, CSV para Corte Certo con los códigos de placa del proveedor, lista
  de materiales, dibujo del proyecto y PDF, generados en la app), ve sus pedidos y su estado, y puede
  cancelarlo mientras el proveedor no lo empezó.
- Proveedor (/api/v1/supplier, usuarios con role "supplier"): ve SOLO los pedidos
  que le mandaron, sus clientes (los carpinteros que le pidieron) y proyectos,
  cambia el estado, cotiza y descarga los archivos.
- Admin (/api/v1/admin/partners/{id}/users): crea los usuarios del proveedor.
"""

import json
import uuid
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_user, get_db, require_active_plan, require_admin, resolve_owner_id
from app.core.security import hash_password
from app.models.partner import Partner
from app.models.project import Project
from app.models.supplier_order import SupplierOrder
from app.models.user import User
from app.services import email_templates, machine_export, storage
from app.services.email import send_template
from app.services.official_prices import official_for
from app.services.order_quote import clean_prices, editable_prices, price_labels, DEFAULT_PRICES, LABELS, MAVEQ_PRICE_MARK, PRICE_DICTS, clean_items, corte_certo_csv, items_from_summary, materials_csv, merged_prices, quote

router = APIRouter(prefix="/api/v1/orders", tags=["orders"])
supplier_router = APIRouter(prefix="/api/v1/supplier", tags=["supplier"])
admin_router = APIRouter(prefix="/api/v1/admin/partners", tags=["admin"], dependencies=[Depends(require_admin)])

STATUSES = {
    "enviado": "Enviado",
    "recibido": "Recibido",
    "cotizado": "Cotizado",
    "en_produccion": "En producción",
    "listo": "Listo para retirar/enviar",
    "entregado": "Entregado",
    "cancelado": "Cancelado",
}
# Hasta dónde el carpintero puede cancelar por su cuenta (después, lo habla con el proveedor).
CANCELABLE = {"enviado", "recibido", "cotizado"}
_MAX_CSV = 5 * 1024 * 1024
_MAX_PDF = 25 * 1024 * 1024
_MAX_IMG = 3 * 1024 * 1024
_MAX_META = 2 * 1024 * 1024
# Archivos extra del pedido: tipo -> (nombre, extensión, content type)
EXTRA_FILES = {
    "corte_certo": ("corte-certo.csv", "csv", "text/csv; charset=iso-8859-1"),
    "materiales": ("materiales.csv", "csv", "text/csv; charset=iso-8859-1"),
    "imagen": ("proyecto.jpg", "jpg", "image/jpeg"),
}


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _iso(dt: datetime | None) -> str | None:
    return dt.isoformat() if dt else None


def _shop(u: User | None) -> dict:
    if u is None:
        return {}
    return {
        "id": str(u.id), "name": u.business_name or u.full_name or u.email, "email": u.email,
        "phone": u.phone or "", "city": u.city or "", "ruc": u.ruc or "",
    }


# Partes pesadas del resumen (lista de piezas y de materiales): solo en el detalle del pedido.
_HEAVY_SUMMARY = ("pieces_list", "materials_list")


def _client_of(o: SupplierOrder, owner: User | None) -> dict | None:
    # Pedido cargado a mano por el proveedor: el cliente es el que escribió, no una cuenta.
    s = o.summary or {}
    if s.get("manual"):
        return {"id": None, "name": s.get("client_name") or "Cliente", "email": s.get("client_email") or "",
                "phone": o.contact_phone or "", "city": "", "ruc": s.get("client_ruc") or "", "manual": True}
    return _shop(owner) if owner else None


def _out(o: SupplierOrder, partner: Partner | None = None, owner: User | None = None, full: bool = True,
         supplier_partner: Partner | None = None) -> dict:
    summary = o.summary or {}
    if not full:
        summary = {k: v for k, v in summary.items() if k not in _HEAVY_SUMMARY}
    extra = {}
    if supplier_partner is not None:
        # Solo el proveedor: partidas editables y su cotización automática.
        items = o.items if (o.items or {}).get("pieces") is not None else items_from_summary(o.summary or {})
        own = supplier_partner.prices or {}
        extra = {"items": items, "auto_quote": quote(items, supplier_partner.prices),
                 # códigos precargados (MAVEQ + los que agregó) para elegir al editar
                 "codes": {k: {**{c: "" for c in (own.get(k) or {})}, **LABELS[k]} for k in ("boards", "hardware")}}
    return {**extra,
        "id": str(o.id), "number": o.number, "status": o.status, "status_label": STATUSES.get(o.status, o.status),
        "partner": {"id": str(o.partner_id), "name": partner.name} if partner else {"id": str(o.partner_id)},
        "shop": _client_of(o, owner),
        "manual": bool((o.summary or {}).get("manual")),
        "project_id": str(o.project_id) if o.project_id else None, "project_name": o.project_name,
        "note": o.note, "delivery": o.delivery, "delivery_address": o.delivery_address, "contact_phone": o.contact_phone,
        "supplier_note": o.supplier_note,
        "quote_amount": float(o.quote_amount) if o.quote_amount is not None else None, "currency": o.currency,
        "summary": summary, "has_csv": bool(o.csv_key), "has_pdf": bool(o.pdf_key),
        "files": sorted((o.files or {}).keys()),
        "history": o.history or [],
        "created_at": _iso(o.created_at), "updated_at": _iso(o.updated_at),
    }


async def _file_response(o: SupplierOrder, kind: str, from_items: bool = False) -> Response:
    # Para el proveedor, los CSV de Corte Certo y de materiales salen de las partidas
    # (sin lo que desmarcó y con lo que editó).
    if from_items and kind in ("corte_certo", "materiales") and (o.items or {}).get("pieces") is not None:
        s = o.summary or {}
        data = corte_certo_csv(o.items, s.get("client_name") or o.project_name) if kind == "corte_certo" else materials_csv(o.items)
        return Response(content=data, media_type="text/csv; charset=iso-8859-1",
                        headers={"Content-Disposition": f'attachment; filename="pedido-{o.number}-{kind}.csv"'})
    key = o.csv_key if kind == "csv" else o.pdf_key if kind == "pdf" else (o.files or {}).get(kind) if kind in EXTRA_FILES else None
    if not key:
        raise HTTPException(status_code=404, detail="Archivo no encontrado")
    result = storage.get_object(key)
    if result is None:
        raise HTTPException(status_code=404, detail="Archivo no encontrado")
    data, content_type = result
    name = f"pedido-{o.number}-{kind}.{EXTRA_FILES[kind][1]}" if kind in EXTRA_FILES else f"pedido-{o.number}.{kind}"
    return Response(content=data, media_type=content_type,
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


# ---------------------------------------------------------------- carpintero

@router.get("/suppliers")
async def list_suppliers(user: User = Depends(require_active_plan), db: AsyncSession = Depends(get_db)):
    # País con partner oficial: los pedidos van solo a él.
    official = await official_for(user, db)
    if official is not None:
        rows = [official] if official.orders_enabled else []
    else:
        rows = await db.scalars(select(Partner).where(Partner.active, Partner.orders_enabled).order_by(Partner.sort_order, Partner.name))
    return [{
        "id": str(p.id), "name": p.name, "description": p.description,
        "logo_url": f"/api/v1/partners/{p.id}/logo" if p.logo_key else None,
    } for p in rows]


@router.post("", status_code=201)
async def create_order(
    meta: str = Form(...),
    csv: UploadFile = File(...),
    pdf: UploadFile | None = File(None),
    corte_certo: UploadFile | None = File(None),
    materiales: UploadFile | None = File(None),
    imagen: UploadFile | None = File(None),
    user: User = Depends(require_active_plan),
    db: AsyncSession = Depends(get_db),
):
    if len(meta) > _MAX_META:
        raise HTTPException(status_code=422, detail="El pedido es demasiado grande")
    try:
        m = json.loads(meta)
    except ValueError:
        raise HTTPException(status_code=422, detail="Datos del pedido inválidos")
    try:
        partner_id = uuid.UUID(str(m.get("partner_id")))
    except ValueError:
        raise HTTPException(status_code=422, detail="Elegí un proveedor")
    partner = await db.get(Partner, partner_id)
    official = await official_for(user, db)
    if official is not None and partner is not None and partner.id != official.id:
        raise HTTPException(status_code=422, detail=f"En tu país los pedidos van a {official.name}, el partner oficial")
    if partner is None or not partner.active or not partner.orders_enabled:
        raise HTTPException(status_code=422, detail="Ese proveedor no recibe pedidos")
    owner_id = resolve_owner_id(user)
    project_id = None
    if m.get("project_id"):
        try:
            pid = uuid.UUID(str(m["project_id"]))
            proj = await db.get(Project, pid)
            if proj is not None and proj.user_id == owner_id:
                project_id = pid
        except ValueError:
            pass
    csv_data = await csv.read(_MAX_CSV + 1)
    if not csv_data or len(csv_data) > _MAX_CSV:
        raise HTTPException(status_code=422, detail="La lista de cortes no puede superar 5 MB")
    pdf_data = await pdf.read(_MAX_PDF + 1) if pdf is not None else b""
    if len(pdf_data) > _MAX_PDF:
        raise HTTPException(status_code=422, detail="El PDF no puede superar 25 MB")
    if pdf_data and not pdf_data.startswith(b"%PDF"):
        raise HTTPException(status_code=422, detail="El PDF no es válido")
    extras: dict[str, bytes] = {}
    for kind, up in (("corte_certo", corte_certo), ("materiales", materiales), ("imagen", imagen)):
        if up is None:
            continue
        limit = _MAX_IMG if kind == "imagen" else _MAX_CSV
        data = await up.read(limit + 1)
        if not data:
            continue
        if len(data) > limit:
            raise HTTPException(status_code=422, detail="Un archivo del pedido es demasiado grande")
        if kind == "imagen" and not data.startswith(b"\xff\xd8"):
            raise HTTPException(status_code=422, detail="El dibujo del proyecto no es válido")
        extras[kind] = data
    delivery = m.get("delivery") if m.get("delivery") in ("retiro", "envio") else "retiro"
    summary = m.get("summary") if isinstance(m.get("summary"), dict) else {}
    o = SupplierOrder(
        partner_id=partner.id, owner_id=owner_id, sender_id=user.id, project_id=project_id,
        project_name=str(m.get("project_name") or "Proyecto")[:255],
        note=str(m.get("note") or "")[:4000], delivery=delivery,
        delivery_address=str(m.get("delivery_address") or "")[:500],
        contact_phone=str(m.get("contact_phone") or user.phone or "")[:50],
        currency=str(m.get("currency") or "Gs")[:10], summary=summary, items=items_from_summary(summary),
        history=[{"status": "enviado", "at": _now().isoformat(), "by": user.full_name or user.email}],
    )
    db.add(o)
    await db.flush()
    o.csv_key = storage.upload_order_file(str(o.id), "corte.csv", csv_data, "text/csv; charset=utf-8")
    if pdf_data:
        o.pdf_key = storage.upload_order_file(str(o.id), "pedido.pdf", pdf_data, "application/pdf")
    o.files = {kind: storage.upload_order_file(str(o.id), EXTRA_FILES[kind][0], data, EXTRA_FILES[kind][2]) for kind, data in extras.items()}
    await db.commit()
    await db.refresh(o)
    owner = await db.get(User, owner_id)
    shop = _shop(owner).get("name", "Un carpintero")
    lines = [f"Piezas: {summary.get('pieces', '—')}", f"Placas: {summary.get('boards_text', '—')}",
             f"Entrega: {'envío a ' + o.delivery_address if delivery == 'envio' else 'retira en el local'}"]
    if o.note:
        lines.append(f"Nota: {o.note}")
    to = partner.orders_email or None
    if not to:
        first = await db.scalar(select(User).where(User.partner_id == partner.id, User.role == "supplier", User.status == "active"))
        to = first.email if first else None
    await send_template(to, email_templates.order_received(partner.name, o.number, shop, o.project_name, lines),
                        reply_to=owner.email if owner else None)
    return _out(o, partner)


@router.get("")
async def my_orders(user: User = Depends(require_active_plan), db: AsyncSession = Depends(get_db)):
    owner_id = resolve_owner_id(user)
    rows = (await db.execute(
        select(SupplierOrder, Partner).join(Partner, Partner.id == SupplierOrder.partner_id)
        .where(SupplierOrder.owner_id == owner_id).order_by(SupplierOrder.created_at.desc())
    )).all()
    return [_out(o, p, full=False) for o, p in rows]


async def _my_order(order_id: uuid.UUID, user: User, db: AsyncSession) -> SupplierOrder:
    o = await db.get(SupplierOrder, order_id)
    if o is None or o.owner_id != resolve_owner_id(user):
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    return o


@router.post("/{order_id}/cancel")
async def cancel_order(order_id: uuid.UUID, user: User = Depends(require_active_plan), db: AsyncSession = Depends(get_db)):
    o = await _my_order(order_id, user, db)
    if o.status not in CANCELABLE:
        raise HTTPException(status_code=409, detail="El proveedor ya empezó el pedido: hablalo con él para cancelarlo")
    o.status = "cancelado"
    o.history = [*(o.history or []), {"status": "cancelado", "at": _now().isoformat(), "by": user.full_name or user.email}]
    o.updated_at = _now()
    await db.commit()
    return _out(o, await db.get(Partner, o.partner_id))


@router.get("/{order_id}/files/{kind}")
async def my_order_file(order_id: uuid.UUID, kind: str, user: User = Depends(require_active_plan), db: AsyncSession = Depends(get_db)):
    return await _file_response(await _my_order(order_id, user, db), kind)


# ---------------------------------------------------------------- proveedor

async def require_supplier(user: User = Depends(get_current_user)) -> User:
    if user.role != "supplier" or user.partner_id is None:
        raise HTTPException(status_code=403, detail="Solo para proveedores")
    return user


async def _supplier_order(order_id: uuid.UUID, user: User, db: AsyncSession) -> SupplierOrder:
    o = await db.get(SupplierOrder, order_id)
    if o is None or o.partner_id != user.partner_id:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    return o


@supplier_router.get("/me")
async def supplier_me(user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, user.partner_id)
    return {"partner": {"id": str(p.id), "name": p.name, "logo_url": f"/api/v1/partners/{p.id}/logo" if p.logo_key else None} if p else None,
            "statuses": STATUSES}


@supplier_router.get("/orders")
async def supplier_orders(status: str | None = None, owner_id: uuid.UUID | None = None,
                          user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    q = (select(SupplierOrder, User).join(User, User.id == SupplierOrder.owner_id)
         .where(SupplierOrder.partner_id == user.partner_id))
    if status:
        q = q.where(SupplierOrder.status == status)
    if owner_id:
        q = q.where(SupplierOrder.owner_id == owner_id)
    rows = (await db.execute(q.order_by(SupplierOrder.created_at.desc()).limit(500))).all()
    return [_out(o, owner=u, full=False) for o, u in rows]


@supplier_router.get("/orders/{order_id}")
async def supplier_order(order_id: uuid.UUID, user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    o = await _supplier_order(order_id, user, db)
    # Al abrirlo por primera vez queda "Recibido" (el carpintero ve que ya lo vieron).
    if o.status == "enviado":
        o.status = "recibido"
        o.history = [*(o.history or []), {"status": "recibido", "at": _now().isoformat(), "by": user.full_name or user.email}]
        o.updated_at = _now()
        await db.commit()
    return _out(o, owner=await db.get(User, o.owner_id), supplier_partner=await db.get(Partner, o.partner_id))


class OrderPatch(BaseModel):
    status: str | None = None
    quote_amount: float | None = None
    supplier_note: str | None = Field(default=None, max_length=4000)
    project_name: str | None = Field(default=None, min_length=1, max_length=255)
    note: str | None = Field(default=None, max_length=4000)
    delivery: str | None = None
    delivery_address: str | None = Field(default=None, max_length=500)
    contact_phone: str | None = Field(default=None, max_length=50)
    client_name: str | None = Field(default=None, max_length=255)


@supplier_router.patch("/orders/{order_id}")
async def supplier_update(order_id: uuid.UUID, body: OrderPatch, user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    o = await _supplier_order(order_id, user, db)
    fields = body.model_dump(exclude_unset=True)
    changed_status = None
    if "status" in fields and fields["status"] != o.status:
        if fields["status"] not in STATUSES:
            raise HTTPException(status_code=422, detail="Estado inválido")
        o.status = fields["status"]
        changed_status = o.status
        o.history = [*(o.history or []), {"status": o.status, "at": _now().isoformat(), "by": user.full_name or user.email}]
    if "quote_amount" in fields:
        try:
            v = fields["quote_amount"]
            o.quote_amount = None if v is None else Decimal(str(v)).quantize(Decimal("0.01"))
        except InvalidOperation:
            raise HTTPException(status_code=422, detail="Monto inválido")
        if o.quote_amount is not None and o.quote_amount < 0:
            raise HTTPException(status_code=422, detail="Monto inválido")
    if "supplier_note" in fields:
        o.supplier_note = fields["supplier_note"] or ""
    for k in ("project_name", "note", "delivery_address", "contact_phone"):
        if fields.get(k) is not None:
            setattr(o, k, fields[k])
    if fields.get("delivery") in ("retiro", "envio"):
        o.delivery = fields["delivery"]
    if fields.get("client_name") is not None and (o.summary or {}).get("manual"):
        o.summary = {**o.summary, "client_name": fields["client_name"]}
    o.updated_at = _now()
    await db.commit()
    owner = await db.get(User, o.owner_id)
    if (o.summary or {}).get("manual"):
        owner = None  # pedido cargado a mano: no hay carpintero a quien avisar
    if changed_status and owner:
        partner = await db.get(Partner, o.partner_id)
        extra = []
        if o.quote_amount is not None:
            extra.append(f"Cotización: {o.currency} {o.quote_amount:,.0f}".replace(",", "."))
        if o.supplier_note:
            extra.append(f"Nota de {partner.name if partner else 'el proveedor'}: {o.supplier_note}")
        await send_template(owner.email, email_templates.order_status(
            owner.full_name, partner.name if partner else "el proveedor", o.number, o.project_name, STATUSES[o.status], extra))
    return _out(o, owner=owner, supplier_partner=await db.get(Partner, o.partner_id))


class ItemsIn(BaseModel):
    pieces: list[dict] = Field(default_factory=list, max_length=2000)
    materials: list[dict] = Field(default_factory=list, max_length=500)


@supplier_router.put("/orders/{order_id}/items")
async def supplier_items(order_id: uuid.UUID, body: ItemsIn, user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    """Partidas editadas por el proveedor (medidas, cantidades, marcar/desmarcar, agregar, quitar)."""
    o = await _supplier_order(order_id, user, db)
    o.items = clean_items(body.model_dump())
    o.updated_at = _now()
    await db.commit()
    return _out(o, owner=await db.get(User, o.owner_id), supplier_partner=await db.get(Partner, o.partner_id))


class ManualOrderIn(BaseModel):
    client_name: str = Field(min_length=1, max_length=255)
    client_email: str = Field(default="", max_length=255)
    client_ruc: str = Field(default="", max_length=50)
    contact_phone: str = Field(default="", max_length=50)
    project_name: str = Field(min_length=1, max_length=255)
    note: str = Field(default="", max_length=4000)
    delivery: str = "retiro"
    delivery_address: str = Field(default="", max_length=500)
    items: ItemsIn = Field(default_factory=ItemsIn)


@supplier_router.post("/orders", status_code=201)
async def supplier_create_order(body: ManualOrderIn, user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    """Pedido cargado a mano por el proveedor (cliente de mostrador, por teléfono…)."""
    partner = await db.get(Partner, user.partner_id)
    o = SupplierOrder(
        partner_id=user.partner_id, owner_id=user.id, sender_id=user.id, project_name=body.project_name,
        note=body.note, delivery=body.delivery if body.delivery in ("retiro", "envio") else "retiro",
        delivery_address=body.delivery_address, contact_phone=body.contact_phone,
        currency=merged_prices(partner.prices if partner else None).get("currency") or "Gs",
        status="recibido", summary={"manual": True, "client_name": body.client_name, "client_email": body.client_email, "client_ruc": body.client_ruc},
        items=clean_items(body.items.model_dump()),
        history=[{"status": "recibido", "at": _now().isoformat(), "by": user.full_name or user.email}],
    )
    db.add(o)
    await db.commit()
    await db.refresh(o)
    return _out(o, supplier_partner=partner)


@supplier_router.delete("/orders/{order_id}", status_code=204)
async def supplier_delete_order(order_id: uuid.UUID, user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    o = await _supplier_order(order_id, user, db)
    for key in [o.csv_key, o.pdf_key, *(o.files or {}).values()]:
        if key:
            storage.delete_object(key)
    await db.delete(o)
    await db.commit()
    return Response(status_code=204)


@supplier_router.get("/prices")
async def supplier_prices(user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    """Lista de precios del proveedor (lo que no cargó sale de la de referencia)."""
    p = await db.get(Partner, user.partner_id)
    return {"prices": editable_prices(p) if p else merged_prices(None), "defaults": DEFAULT_PRICES,
            "labels": price_labels(p.prices if p else None), "official_country": p.official_country if p else None}


@supplier_router.put("/prices")
async def supplier_save_prices(body: dict, user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, user.partner_id)
    if p is None:
        raise HTTPException(status_code=404, detail="Proveedor no encontrado")
    p.prices = clean_prices(body, p.prices)
    p.updated_at = _now()
    await db.commit()
    return {"prices": editable_prices(p), "defaults": DEFAULT_PRICES, "labels": price_labels(p.prices), "official_country": p.official_country}


@supplier_router.get("/orders/{order_id}/files/{kind}")
async def supplier_file(order_id: uuid.UUID, kind: str, user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    return await _file_response(await _supplier_order(order_id, user, db), kind, from_items=True)


@supplier_router.get("/clients")
async def supplier_clients(user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    """Carpinteros que le mandaron pedidos a este proveedor (solo esos)."""
    rows = (await db.execute(
        select(User, func.count(SupplierOrder.id), func.max(SupplierOrder.created_at),
               func.coalesce(func.sum(SupplierOrder.quote_amount), 0))
        .join(SupplierOrder, SupplierOrder.owner_id == User.id)
        .where(SupplierOrder.partner_id == user.partner_id, SupplierOrder.status != "cancelado", SupplierOrder.owner_id != user.id)
        .group_by(User.id).order_by(func.max(SupplierOrder.created_at).desc())
    )).all()
    return [{**_shop(u), "orders": n, "last_order": _iso(last), "quoted_total": float(total)} for u, n, last, total in rows]


@supplier_router.get("/stats")
async def supplier_stats(user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(
        select(SupplierOrder.status, func.count(SupplierOrder.id), func.coalesce(func.sum(SupplierOrder.quote_amount), 0))
        .where(SupplierOrder.partner_id == user.partner_id).group_by(SupplierOrder.status)
    )).all()
    by_status = {s: {"label": STATUSES.get(s, s), "count": n, "amount": float(a)} for s, n, a in rows}
    month_start = _now().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    month = await db.scalar(select(func.count(SupplierOrder.id)).where(
        SupplierOrder.partner_id == user.partner_id, SupplierOrder.created_at >= month_start))
    shops = await db.scalar(select(func.count(func.distinct(SupplierOrder.owner_id))).where(
        SupplierOrder.partner_id == user.partner_id, SupplierOrder.owner_id != user.id))
    open_n = sum(v["count"] for k, v in by_status.items() if k not in ("entregado", "cancelado"))
    delivered = by_status.get("entregado", {}).get("amount", 0)
    return {"by_status": by_status, "orders_this_month": month or 0, "shops": shops or 0,
            "open_orders": open_n, "delivered_amount": delivered}


# ---------------------------------------------------------------- exportación a máquinas

class ProfilesIn(BaseModel):
    profiles: list[dict]


@supplier_router.get("/export-profiles")
async def supplier_export_profiles(user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, user.partner_id)
    return {"profiles": machine_export.all_profiles(p.export_profiles if p else []),
            "fields": machine_export.FIELDS, "edge_modes": machine_export.EDGE_MODES}


@supplier_router.put("/export-profiles")
async def supplier_save_profiles(body: ProfilesIn, user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, user.partner_id)
    if p is None:
        raise HTTPException(status_code=404, detail="Proveedor no encontrado")
    out, seen = [], set(machine_export.PRESET_IDS)
    for raw in body.profiles[:30]:
        try:
            prof = machine_export.clean_profile(raw)
        except ValueError as e:
            raise HTTPException(status_code=422, detail=f"{raw.get('name') or 'Perfil'}: {e}")
        base, i = prof["id"], 2
        while prof["id"] in seen:
            prof["id"] = f"{base}-{i}"
            i += 1
        seen.add(prof["id"])
        out.append(prof)
    p.export_profiles = out
    p.updated_at = _now()
    await db.commit()
    return {"profiles": machine_export.all_profiles(out)}


def _profile_of(p: Partner | None, profile_id: str) -> dict:
    for prof in machine_export.all_profiles(p.export_profiles if p else []):
        if prof["id"] == profile_id:
            return prof
    raise HTTPException(status_code=404, detail="Perfil de exportación no encontrado")


def _export_ctx(o: SupplierOrder) -> dict:
    s = o.summary or {}
    return {"client": s.get("client_name") or "", "project": o.project_name, "order": o.number}


@supplier_router.get("/orders/{order_id}/export/{profile_id}")
async def supplier_export_order(order_id: uuid.UUID, profile_id: str, user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    o = await _supplier_order(order_id, user, db)
    prof = _profile_of(await db.get(Partner, user.partner_id), profile_id)
    data = machine_export.render(o.items or {}, prof, **_export_ctx(o))
    charset = "iso-8859-1" if prof["encoding"] == "latin-1" else "utf-8"
    name = f"pedido-{o.number}-{prof['id']}.{prof['ext']}"
    return Response(content=data, media_type=f"text/csv; charset={charset}",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


class PreviewIn(BaseModel):
    profile: dict
    order_id: uuid.UUID | None = None


_SAMPLE_ITEMS = {"pieces": [
    {"qty": 2, "largo": 720, "ancho": 560, "espesor": 18, "material": "1002", "material_name": "MDP Blanco Tx 18mm",
     "banding": "¨@L1 ¨@R1 ¨@T1", "canto_esp": 0.45, "canto_m": 4.0, "piece": "LATERAL", "module": "Bajo 60"},
    {"qty": 1, "largo": 564, "ancho": 560, "espesor": 18, "material": "1007", "material_name": "MDP Roble Natural 18mm",
     "banding": "¨@L1", "canto_esp": 1, "canto_m": 0.6, "piece": "BASE", "module": "Bajo 60"},
]}


@supplier_router.post("/export-preview")
async def supplier_export_preview(body: PreviewIn, user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    """Primeras filas del archivo con un perfil (para ver el resultado mientras se edita)."""
    try:
        prof = machine_export.clean_profile(body.profile) if not body.profile.get("preset") else _profile_of(None, body.profile.get("id", ""))
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    items, ctx = _SAMPLE_ITEMS, {"client": "Carpintería Ejemplo", "project": "Cocina Ruiz", "order": 125}
    if body.order_id:
        o = await _supplier_order(body.order_id, user, db)
        items, ctx = o.items or {}, _export_ctx(o)
    rows = machine_export.build_rows({"pieces": (items.get("pieces") or [])[:12]}, prof, **ctx)
    return {"rows": rows, "sep": prof["sep"], "encoding": prof["encoding"]}


# ---------------------------------------------------------------- reportes y CRM

@supplier_router.get("/reports")
async def supplier_reports(months: int = 12, user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    """Series mensuales, mejores clientes, placas y herrajes más pedidos (últimos `months` meses)."""
    months = max(1, min(36, months))
    now = _now()
    y, m = now.year, now.month - (months - 1)
    while m <= 0:
        m += 12
        y -= 1
    start = datetime(y, m, 1)
    keys = []
    yy, mm = y, m
    for _ in range(months):
        keys.append(f"{yy:04d}-{mm:02d}")
        mm += 1
        if mm > 12:
            mm, yy = 1, yy + 1
    orders = list(await db.scalars(select(SupplierOrder).where(
        SupplierOrder.partner_id == user.partner_id, SupplierOrder.created_at >= start).order_by(SupplierOrder.created_at)))
    owner_ids = {o.owner_id for o in orders if o.owner_id and o.owner_id != user.id}
    owners = {u.id: u for u in await db.scalars(select(User).where(User.id.in_(owner_ids)))} if owner_ids else {}
    count = dict.fromkeys(keys, 0)
    quoted = dict.fromkeys(keys, 0.0)
    delivered = dict.fromkeys(keys, 0.0)
    status: dict[str, int] = {}
    shops: dict[str, dict] = {}
    boards: dict[str, dict] = {}
    hardware: dict[str, dict] = {}
    pieces_total = 0
    for o in orders:
        k = o.created_at.strftime("%Y-%m")
        status[o.status] = status.get(o.status, 0) + 1
        if o.status == "cancelado" or k not in count:
            continue
        amount = float(o.quote_amount or 0)
        count[k] += 1
        quoted[k] += amount
        if o.status == "entregado":
            delivered[k] += amount
        c = _client_of(o, owners.get(o.owner_id)) or {"name": "Cliente"}
        sk = c.get("id") or f"manual:{c.get('name')}"
        sh = shops.setdefault(sk, {"name": c.get("name") or "Cliente", "orders": 0, "amount": 0.0, "manual": bool(c.get("manual"))})
        sh["orders"] += 1
        sh["amount"] += amount
        items = o.items or {}
        for p in items.get("pieces") or []:
            if p.get("excluded"):
                continue
            q = _num_safe(p.get("qty"))
            pieces_total += int(q)
            name = p.get("material_name") or p.get("material") or "Sin código"
            b = boards.setdefault(name, {"name": name, "code": p.get("material") or "", "m2": 0.0, "pieces": 0})
            b["m2"] += q * _num_safe(p.get("largo")) * _num_safe(p.get("ancho")) / 1e6
            b["pieces"] += int(q)
        for r in items.get("materials") or []:
            if r.get("excluded") or (r.get("tipo") or "") == "Placa":
                continue
            name = r.get("descripcion") or r.get("codigo") or "Artículo"
            h = hardware.setdefault(name, {"name": name, "code": r.get("codigo") or "", "qty": 0.0, "unit": r.get("unidad") or ""})
            h["qty"] += _num_safe(r.get("cantidad"))
    active = [o for o in orders if o.status != "cancelado"]
    total_amount = sum(float(o.quote_amount or 0) for o in active)
    top = lambda d, key, n=8: sorted(d.values(), key=lambda x: x[key], reverse=True)[:n]  # noqa: E731
    for b in boards.values():
        b["m2"] = round(b["m2"], 2)
    return {
        "months": keys, "orders": [count[k] for k in keys], "quoted": [round(quoted[k]) for k in keys],
        "delivered": [round(delivered[k]) for k in keys], "by_status": status,
        "top_shops": top(shops, "amount"), "top_boards": top(boards, "m2"), "top_hardware": top(hardware, "qty"),
        "totals": {"orders": len(active), "amount": round(total_amount), "avg_ticket": round(total_amount / len(active)) if active else 0,
                   "pieces": pieces_total, "canceled": status.get("cancelado", 0), "shops": len(shops)},
    }


def _num_safe(v) -> float:
    try:
        f = float(v)
        return f if f == f else 0.0
    except (TypeError, ValueError):
        return 0.0


class CrmIn(BaseModel):
    notes: str = Field(default="", max_length=4000)
    tag: str = Field(default="", max_length=30)
    next_contact: str | None = Field(default=None, max_length=10)


@supplier_router.get("/crm")
async def supplier_crm(user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, user.partner_id)
    return (p.crm or {}) if p else {}


@supplier_router.put("/clients/{client_id}/crm")
async def supplier_save_crm(client_id: uuid.UUID, body: CrmIn, user: User = Depends(require_supplier), db: AsyncSession = Depends(get_db)):
    """Notas, etiqueta y próximo contacto del proveedor sobre un taller cliente (solo los que le pidieron)."""
    has_order = await db.scalar(select(SupplierOrder.id).where(
        SupplierOrder.partner_id == user.partner_id, SupplierOrder.owner_id == client_id).limit(1))
    if not has_order:
        raise HTTPException(status_code=404, detail="Ese cliente no te mandó pedidos")
    p = await db.get(Partner, user.partner_id)
    nc = body.next_contact if body.next_contact and len(body.next_contact) == 10 else None
    crm = dict(p.crm or {})
    crm[str(client_id)] = {"notes": body.notes.strip(), "tag": body.tag.strip(), "next_contact": nc, "updated_at": _iso(_now())}
    p.crm = crm
    await db.commit()
    return crm[str(client_id)]


# ---------------------------------------------------------------- admin

class SupplierUserIn(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=8, max_length=128)


class OrdersSettings(BaseModel):
    orders_enabled: bool | None = None
    orders_email: str | None = Field(default=None, max_length=255)


@admin_router.put("/{partner_id}/orders")
async def admin_orders_settings(partner_id: uuid.UUID, body: OrdersSettings, db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, partner_id)
    if p is None:
        raise HTTPException(status_code=404, detail="Partner no encontrado")
    if body.orders_enabled is not None:
        p.orders_enabled = body.orders_enabled
    if body.orders_email is not None:
        p.orders_email = body.orders_email.strip()
    p.updated_at = _now()
    await db.commit()
    return {"orders_enabled": p.orders_enabled, "orders_email": p.orders_email}


@admin_router.get("/{partner_id}/users")
async def admin_supplier_users(partner_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    rows = await db.scalars(select(User).where(User.partner_id == partner_id, User.role == "supplier").order_by(User.created_at))
    return [{"id": str(u.id), "email": u.email, "full_name": u.full_name, "status": u.status} for u in rows]


@admin_router.post("/{partner_id}/users", status_code=201)
async def admin_create_supplier_user(partner_id: uuid.UUID, body: SupplierUserIn, db: AsyncSession = Depends(get_db)):
    p = await db.get(Partner, partner_id)
    if p is None:
        raise HTTPException(status_code=404, detail="Partner no encontrado")
    u = User(email=body.email.lower(), password_hash=hash_password(body.password), full_name=body.full_name,
             role="supplier", status="active", plan="", partner_id=p.id, business_name=p.name)
    if await db.scalar(select(User.id).where(func.lower(User.email) == u.email)):
        raise HTTPException(status_code=409, detail="Ya existe una cuenta con ese email")
    db.add(u)
    # Con un usuario, el partner pasa a tener panel: se activa la recepción de pedidos.
    p.orders_enabled = True
    p.updated_at = _now()
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="No se pudo crear el usuario (¿email repetido?)")
    return {"id": str(u.id), "email": u.email, "full_name": u.full_name, "status": u.status, "orders_enabled": True}


@admin_router.put("/{partner_id}/users/{user_id}")
async def admin_toggle_supplier_user(partner_id: uuid.UUID, user_id: uuid.UUID, active: bool, db: AsyncSession = Depends(get_db)):
    u = await db.get(User, user_id)
    if u is None or u.partner_id != partner_id or u.role != "supplier":
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    u.status = "active" if active else "suspended"
    await db.commit()
    return {"id": str(u.id), "status": u.status}
