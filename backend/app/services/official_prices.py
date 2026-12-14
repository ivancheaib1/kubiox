"""Precios únicos del partner oficial de cada país.

En un país con partner oficial (Partner.official_country, hoy MAVEQ S.A. en PY)
las cuentas no cargan precios: placas, tapacantos, servicio de canteado y
ferretería salen de la lista de precios de ese partner (Partner.prices, que se
edita en Admin → Partners → Lista de precios) y los pedidos van a él. Lo que no
tiene precio en esa lista no se ofrece en el editor hasta que se le cargue uno.

La lista del partner usa las claves de la cotización de pedidos
(services/order_quote.py); acá se pasa a las claves del presupuesto de la app
(pwa/src/engine/Budget.js):
    placas      "<código>"        → "MV-<código>"
    tapacantos  "espesor|tono"    → "Tapacanto <tono> <espesor>mm"
                "espesor" (canto) → "Tapacanto <espesor>mm" (tono sin precio propio)
    canteado    edging "espesor"  → edging_by_thickness
    ferretería  código            → nombre de la fila del despiece (HARDWARE_NAMES)
"""

from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import resolve_owner_id
from app.models.partner import Partner
from app.models.user import User

COUNTRIES = {"PY": "Paraguay", "AR": "Argentina", "BR": "Brasil", "UY": "Uruguay", "BO": "Bolivia", "CL": "Chile"}

# Código de la ferretería → nombre de la fila del despiece. Mismo contenido que
# pwa/src/engine/BOM.js (HARDWARE_DEFS: catalogCode → name): si se cambia uno, cambiar el otro.
HARDWARE_NAMES = {
    "BIS-CAZ-35": "Bisagra cazoleta 35mm", "TIR-BAR-128": "Tirador barra 128mm",
    "PUSH-OPEN-01": "Sistema push open (cajón)", "GUIA-TEL-450": "Guía telescópica",
    "GUIA-OCU": "Guía oculta bajo cajón", "GUIA-OCU-PUSH": "Guía oculta bajo cajón con expulsor",
    "TORN-CONF-50": "Tornillo confirmat 7×50mm", "PATA-REG-100": "Pata regulable 100mm",
    "PATA-CAN-CUAD": "Pata caño cuadrado de hierro", "PATA-CAN-RED": "Pata caño redondo de hierro",
    "RIEL-SUP-STD": "Riel superior corrediza", "RIEL-SUP-FRENO": "Riel superior corrediza c/freno",
    "RIEL-INF-STD": "Riel inferior guía", "ROD-CORR-01": "Rodamiento puerta corrediza",
    "PERF-GOLA-U": "Perfil tirador U/gola aluminio", "PERF-TIR-PLACA-15": "Perfil tirador p/ placa 15mm",
    "PERF-TIR-PLACA-18": "Perfil tirador p/ placa 18mm", "PERF-TIR-VERSATILE": "Perfil tirador Versatile",
    "MESADA-GRANITO": "Mesada de granito", "CANO-ESTRUCT-40": "Caño estructural de hierro",
    "BANQUETA-ALTA": "Banqueta alta", "TIRA-LED-12V": "Tira LED 12V",
    "PERF-LED-ALA": "Perfil de aluminio LED con ala", "PERF-LED-PLANO": "Perfil de aluminio LED sin ala",
    "FUENTE-LED-12V": "Fuente LED 12V", "PISTON-ABAT": "Pistón / compás para puerta abatible",
    "BIS-160": "Bisagra gran apertura 160° (codo curvo)", "BIS-UNION-L": "Bisagra doble de unión (puerta en L)",
    "ESCUADRA-30": "Escuadra metálica (angulito)",
}


def _price(v: Any) -> float | None:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if f > 0 else None


def _th(key: Any) -> str:
    """'0.45' / '1' / '2' (como los arma cantoRowName en la app)."""
    try:
        f = float(str(key).replace(",", "."))
    except ValueError:
        return str(key)
    return str(int(f)) if f == int(f) else str(f)


def account_prices(prices: dict | None) -> dict[str, Any]:
    """Lista del partner → precios de la cuenta + lo que se ofrece en el editor."""
    p = prices or {}
    boards = {f"MV-{c}": v for c, raw in (p.get("boards") or {}).items() if (v := _price(raw))}
    canto: dict[str, float] = {}
    for key, raw in (p.get("canto_tone") or {}).items():
        th, _, tone = str(key).partition("|")
        if tone and (v := _price(raw)):
            canto[f"Tapacanto {tone} {_th(th)}mm"] = v
    for th, raw in (p.get("canto") or {}).items():
        if v := _price(raw):
            canto[f"Tapacanto {_th(th)}mm"] = v
    edging = {_th(th): v for th, raw in (p.get("edging") or {}).items() if (v := _price(raw))}
    products = p.get("products") or {}
    prod_boards, prod_hw = products.get("boards") or {}, products.get("hardware") or {}
    hardware: dict[str, float] = {}
    hardware_codes: list[str] = []
    hardware_items: list[dict] = []
    for code, raw in (p.get("hardware") or {}).items():
        if v := _price(raw):
            # La ferretería que calcula el diseño se busca por su nombre fijo; la propia, por el del producto.
            name = HARDWARE_NAMES.get(code) or (prod_hw.get(code) or {}).get("name") or code
            hardware[name] = v
            hardware_codes.append(code)
            if code not in HARDWARE_NAMES and code in prod_hw:
                hardware_items.append({"id": f"partner-hw-{code}", "code": code, "name": name, "type": "otro",
                                       "unit": prod_hw[code].get("unit") or "unidad", "dimensions": None, "partner": True})
    # Placas propias del proveedor: se suman al catálogo del editor (código MV-<código>).
    materials = [{
        "id": f"partner-mat-{code}", "code": f"MV-{code}", "name": it["name"], "thickness_mm": it.get("thickness") or 18,
        "color_hex": it.get("color") or "#e8e2d6", "type": it.get("type") or "melamina", "has_grain": bool(it.get("grain")),
        "board_w": it.get("w") or 2750, "board_h": it.get("h") or 1830, "partner": True,
    } for code, it in prod_boards.items() if f"MV-{code}" in boards]
    return {
        "prices": {"boards": boards, "canto": canto, "hardware": hardware},
        "edging_by_thickness": edging,
        "currency": p.get("currency") or "Gs",
        "hardware_codes": hardware_codes,
        "items": {"materials": materials, "hardware": hardware_items},
    }


async def account_country(user: User, db: AsyncSession) -> str:
    """País de la cuenta (el del dueño del equipo si es miembro)."""
    owner_id = resolve_owner_id(user)
    if owner_id == user.id:
        return (user.country or "PY").upper()
    owner = await db.get(User, owner_id)
    return ((owner.country if owner else user.country) or "PY").upper()


async def official_partner(db: AsyncSession, country: str) -> Partner | None:
    return await db.scalar(
        select(Partner).where(Partner.official_country == country.upper(), Partner.active)
        .order_by(Partner.sort_order, Partner.name).limit(1)
    )


async def official_for(user: User, db: AsyncSession) -> Partner | None:
    """Partner oficial que fija los precios de esta cuenta (None = precios propios)."""
    if user.role in ("supplier", "admin"):
        return None
    return await official_partner(db, await account_country(user, db))


def price_source(partner: Partner, country: str) -> dict[str, Any]:
    return {"partner_id": str(partner.id), "name": partner.name, "country": country,
            "country_name": COUNTRIES.get(country, country)}


def lock_defaults(defaults: dict | None, partner: Partner, country: str) -> dict[str, Any]:
    """Configuración de la cuenta con los precios del partner oficial (no se guardan:
    se calculan en cada lectura, así un cambio en Admin llega a todas las cuentas)."""
    view = account_prices(partner.prices)
    d = dict(defaults or {})
    d["prices"] = view["prices"]
    d["edging_by_thickness"] = view["edging_by_thickness"]
    d["edging_per_m"] = 0
    d["currency"] = view["currency"]
    d["price_source"] = {**price_source(partner, country), "hardware_codes": view["hardware_codes"]}
    d["partner_items"] = view["items"]
    return d


def unlock_defaults(defaults: dict | None) -> dict[str, Any]:
    """Saca lo que agrega lock_defaults antes de guardar la configuración."""
    d = dict(defaults or {})
    for k in ("price_source", "edging_by_thickness", "partner_items"):
        d.pop(k, None)
    return d

