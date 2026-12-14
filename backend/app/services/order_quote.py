"""Cotización automática de los pedidos a proveedores (MAVEQ u otros) y archivos
para Corte Certo generados desde las partidas del pedido.

Partidas (SupplierOrder.items): lo que el proveedor ve, edita y cotiza.
    {"pieces": [{id, qty, largo, ancho, espesor, material, material_name, banding,
                 canto_m, piece, module, excluded}],
     "materials": [{id, tipo, codigo, descripcion, espesor, medida, cantidad, unidad, excluded}]}
`material` de una pieza es el código de la placa en el proveedor (o el nombre si no tiene).

Precios (Partner.prices, se editan en el panel del proveedor):
    boards: {código: precio por placa entera}, by_thickness: {espesor: precio por placa}
    (si la placa no tiene precio propio), cut_per_board, waste_pct, canto: {espesor: por metro},
    canto_default, canto_tone: {"espesor|tono": por metro} (tono del tapacanto o de la placa),
    edging: {espesor: servicio de canteado por metro}, by_tone: {"tono|espesor": placa sin código},
    hardware: {código: precio unitario}, currency.

Cálculo: por cada placa se suma el área de las piezas marcadas, se le agrega el
desperdicio y se redondea a placas enteras (si no se desmarcó nada de esa placa se usa
la cantidad que optimizó la app). El costo de las placas y del corte se reparte entre
las piezas según su área; el tapacanto va por metro; la ferretería por unidad.
"""

import math
import re
import unicodedata
from typing import Any

DEFAULT_BOARD = (2740.0, 1840.0)

# Precios de referencia (Gs) para arrancar: el proveedor los ajusta en su panel.
DEFAULT_PRICES: dict[str, Any] = {
    "currency": "Gs",
    "waste_pct": 12,
    "cut_per_board": 30000,
    # Precios de MAVEQ S.A. (nov 2026). Placas por código; las que no tienen código,
    # por tono y espesor (by_tone) y si no, solo por espesor (by_thickness).
    "boards": {
        "1": 520000, "2": 310000, "21": 420000,
        "1001": 279000, "1002": 310000, "1003": 445000, "1004": 445000, "1005": 445000,
        "1008": 85000, "1009": 124000, "1010": 190000, "1011": 230000, "1012": 270000, "1013": 310000,
        "1014": 175000, "1018": 360000, "1019": 330000, "1020": 380000, "1031": 430000,
        "1047": 390000, "1048": 430000, "1051": 445000, "1058": 190000, "1066": 445000, "1067": 445000,
    },
    "by_tone": {
        "blanco|3": 125000, "blanco|6": 175000, "blanco|15": 279000, "blanco|18": 310000, "blanco|25": 430000,
        "maderado|15": 390000, "maderado|18": 445000, "maderado|25": 595000,
        "negro|25": 519000, "natural|3": 77000, "natural|6": 124000,
    },
    "by_thickness": {"3": 90000, "6": 160000, "9": 190000, "12": 230000, "15": 279000, "18": 310000, "25": 520000},
    # Tapacanto 22mm por metro: por espesor y color ("espesor|tono"); otro color, por espesor.
    "canto_default": "0.45",
    "canto": {"0.45": 2500, "1": 4500, "2": 5000},
    "canto_tone": {
        "0.45|blanco": 900, "0.45|maderado": 2500,
        "1|blanco": 2000, "1|maderado": 4500, "1|negro": 3500,
        "2|blanco": 3500, "2|maderado": 5000,
    },
    # Servicio de canteado (pegar el tapacanto), por metro según el espesor del tapacanto.
    "edging": {"0.45": 2000, "1": 2600, "2": 3000},
    "hardware": {
        "BIS-CAZ-35": 8000, "BIS-160": 25000, "BIS-UNION-L": 15000,
        "TIR-BAR-128": 12000, "PUSH-OPEN-01": 22000, "PERF-GOLA-U": 55000,
        "GUIA-TEL-450": 38000, "GUIA-OCU": 120000, "GUIA-OCU-PUSH": 160000,
        "TORN-CONF-50": 400, "PATA-REG-100": 4500, "PATA-CAN-CUAD": 45000, "PATA-CAN-RED": 45000,
        "RIEL-SUP-STD": 35000, "RIEL-SUP-FRENO": 60000, "RIEL-INF-STD": 20000, "ROD-CORR-01": 15000,
        "TIRA-LED-12V": 25000, "PERF-LED-ALA": 40000, "PERF-LED-PLANO": 35000, "FUENTE-LED-12V": 85000,
        "PISTON-ABAT": 30000, "ESCUADRA-30": 1500, "MESADA-GRANITO": 900000, "CANO-ESTRUCT-40": 60000, "BANQUETA-ALTA": 350000,
    },
}


# Nombres para mostrar en la lista de precios del panel.
LABELS = {
    "boards": {
        "1": "MDF Blanco alto brillo 18mm (Eucatex)", "2": "MDP Blanco 18mm (Berneck)", "21": "MDP Gris Cubanita 18mm (Egger)",
        "1001": "MDP Blanco Tx 15mm BK", "1002": "MDP Blanco Tx 18mm BK", "1003": "MDP Nogal Sevilha 18mm",
        "1004": "MDP Carvalho Treviso 18mm", "1005": "MDP Italian Noce 18mm", "1008": "HDF Natural 2.8mm (Berneck)",
        "1009": "HDF Natural 6mm BK", "1010": "MDF Natural 9mm Berneck", "1011": "MDF Natural 12mm BK", "1012": "MDF Natural 15mm",
        "1013": "MDF Natural 18mm BK", "1014": "HDF Blanco Tx 6mm Berneck", "1018": "MDF Blanco 15mm 2 caras Berneck",
        "1019": "MDF Blanco 18mm 1 cara Berneck", "1020": "MDF Blanco 18mm 2 caras Berneck", "1031": "MDP Blanco 25mm Egger",
        "1047": "MDP Negro TX 15mm", "1048": "MDP Negro TX 18mm", "1051": "MDP Nogal Turin 18mm", "1058": "HDF Italian Noce 6mm 1 cara",
        "1066": "MDP Dakota 18mm", "1067": "MDP Peroba 18mm",
    },
    "hardware": {
        "BIS-CAZ-35": "Bisagra cazoleta 35mm", "BIS-160": "Bisagra 160° (esquineros)", "BIS-UNION-L": "Bisagra de unión (puerta en L)",
        "TIR-BAR-128": "Tirador barra 128mm", "PUSH-OPEN-01": "Push open (cajón)", "PERF-GOLA-U": "Perfil gola aluminio (m)",
        "GUIA-TEL-450": "Guía telescópica (par)", "GUIA-OCU": "Guía oculta (par)", "GUIA-OCU-PUSH": "Guía oculta con expulsor (par)",
        "TORN-CONF-50": "Tornillo confirmat 7×50", "PATA-REG-100": "Pata regulable 100mm", "PATA-CAN-CUAD": "Pata caño cuadrado",
        "PATA-CAN-RED": "Pata caño redondo", "RIEL-SUP-STD": "Riel superior corrediza (m)", "RIEL-SUP-FRENO": "Riel superior con freno (m)",
        "RIEL-INF-STD": "Riel inferior (m)", "ROD-CORR-01": "Rodamiento corrediza", "TIRA-LED-12V": "Tira LED 12V (m)",
        "PERF-LED-ALA": "Perfil LED con ala (m)", "PERF-LED-PLANO": "Perfil LED plano (m)", "FUENTE-LED-12V": "Fuente LED 12V",
        "PISTON-ABAT": "Pistón puerta abatible", "ESCUADRA-30": "Escuadra metálica (angulito) 30mm", "MESADA-GRANITO": "Mesada de granito (m²)", "CANO-ESTRUCT-40": "Caño estructural (m)",
        "BANQUETA-ALTA": "Banqueta alta",
    },
}


PRICE_DICTS = ("boards", "by_tone", "by_thickness", "canto", "canto_tone", "edging", "hardware")

# Tono de las placas MAVEQ por código (precio de placa sin código y de tapacanto).
TONE_CODES = {
    "maderado": {"1003", "1004", "1005", "1051", "1058", "1066", "1067"},
    "blanco": {"1", "2", "1001", "1002", "1014", "1018", "1019", "1020", "1031"},
    "negro": {"1047", "1048"},
    "natural": {"1008", "1009", "1010", "1011", "1012", "1013"},
}
_WOOD_WORDS = ("madera", "roble", "nogal", "carvalho", "peroba", "dakota", "noce", "cedro", "teca", "haya", "olmo", "fresno", "pino")


def _plain(text: str) -> str:
    return unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()


def board_tone(code: Any, name: Any = "") -> str | None:
    """'blanco' / 'maderado' / 'negro' / 'natural' / None según el código MAVEQ o el nombre."""
    c = re.sub(r"^MV-", "", str(code or "").strip())
    for tone, codes in TONE_CODES.items():
        if c in codes:
            return tone
    n = _plain(f"{code} {name}")
    if any(w in n for w in _WOOD_WORDS):
        return "maderado"
    for word, tone in (("blanc", "blanco"), ("negr", "negro"), ("natural", "natural"), ("crudo", "natural")):
        if word in n:
            return tone
    return None


def canto_tone(name: Any = "", color: Any = "") -> str | None:
    """Tono de un tapacanto por su nombre o color (#rrggbb): blanco, maderado, negro u otro."""
    n = _plain(str(name or ""))
    if any(w in n for w in _WOOD_WORDS):
        return "maderado"
    if "blanc" in n:
        return "blanco"
    if "negr" in n:
        return "negro"
    m = re.fullmatch(r"#?([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})", str(color or ""))
    if not m:
        return None
    r, g, b = (int(x, 16) for x in m.groups())
    if min(r, g, b) >= 225 and max(r, g, b) - min(r, g, b) <= 20:
        return "blanco"
    if max(r, g, b) <= 50:
        return "negro"
    if r > g > b and r - b >= 40 and r >= 90:
        return "maderado"
    return None


# Precios de MAVEQ que se aplican UNA vez a la lista que el proveedor ya guardó
# (al guardar, el panel congela todos los precios de referencia de ese momento).
MAVEQ_PRICE_MARK = "_maveq_2026_11"
MAVEQ_PRICE_UPDATE = {
    "boards": {c: DEFAULT_PRICES["boards"][c] for c in
               ("2", "1001", "1002", "1003", "1004", "1005", "1009", "1014", "1031", "1051", "1066", "1067")},
    "by_thickness": {"15": 279000, "18": 310000},
    "canto": {"1": 4500, "2": 5000},
}


def apply_maveq_prices(prices: dict | None) -> dict:
    p = dict(prices or {})
    if p.get(MAVEQ_PRICE_MARK):
        return p
    for k, vals in MAVEQ_PRICE_UPDATE.items():
        if k in p:
            p[k] = {**(p.get(k) or {}), **vals}
    for k in ("by_tone", "canto_tone", "edging"):
        p.pop(k, None)  # que salgan los nuevos de referencia
    p[MAVEQ_PRICE_MARK] = True
    return p


def _thick_mdf(name: Any, espesor: Any) -> bool:
    """MDF/HDF de 9mm o más: no se cotiza con la tabla por tono (es de MDP)."""
    n = _plain(str(name or ""))
    return ("mdf" in n or "hdf" in n) and _num(espesor) >= 9


def clean_prices(body: dict, current: dict | None) -> dict:
    """Lista de precios que se guarda (panel del proveedor o Admin): solo lo conocido.
    Un precio vacío se borra (en el partner oficial, eso oculta el ítem en el editor)."""
    clean: dict = {}
    if isinstance(body.get("currency"), str):
        clean["currency"] = body["currency"][:10]
    if isinstance(body.get("canto_default"), str):
        clean["canto_default"] = body["canto_default"][:10]
    if (current or {}).get(MAVEQ_PRICE_MARK):
        clean[MAVEQ_PRICE_MARK] = True
    for k in ("waste_pct", "cut_per_board"):
        try:
            clean[k] = max(0.0, float(body.get(k)))
        except (TypeError, ValueError):
            pass
    for k in PRICE_DICTS:
        d = body.get(k)
        if isinstance(d, dict):
            vals = {}
            for code, v in list(d.items())[:1000]:
                try:
                    if v not in (None, ""):
                        vals[str(code)[:50]] = max(0.0, float(v))
                except (TypeError, ValueError):
                    pass
            clean[k] = vals
    products = clean_products(body.get("products"))
    if products["boards"] or products["hardware"]:
        clean["products"] = products
    return clean


_UNITS = ("unidad", "par", "metro", "m²", "juego", "caja", "rollo", "kit")
_HEX = re.compile(r"#[0-9a-fA-F]{6}")


def clean_products(raw: Any) -> dict:
    """Productos propios del proveedor (placas y herrajes con nombre y datos), además
    de su precio: así aparecen en el editor de las cuentas de su país.
        boards:   {código: {name, thickness, color, type, grain, w, h}}
        hardware: {código: {name, unit}}"""
    out: dict = {"boards": {}, "hardware": {}}
    if not isinstance(raw, dict):
        return out
    for code, it in list((raw.get("boards") or {}).items())[:500]:
        if not isinstance(it, dict) or not str(it.get("name") or "").strip():
            continue
        th = min(max(_num(it.get("thickness"), 18), 1), 80)
        out["boards"][str(code).strip()[:50]] = {
            "name": str(it["name"]).strip()[:120],
            "thickness": round(th, 2),
            "color": it["color"] if _HEX.fullmatch(str(it.get("color") or "")) else "#e8e2d6",
            "type": it.get("type") if it.get("type") in ("melamina", "mdf") else "melamina",
            "grain": bool(it.get("grain")),
            "w": int(min(max(_num(it.get("w"), 2750), 300), 6000)),
            "h": int(min(max(_num(it.get("h"), 1830), 300), 3000)),
        }
    for code, it in list((raw.get("hardware") or {}).items())[:1000]:
        if not isinstance(it, dict) or not str(it.get("name") or "").strip():
            continue
        out["hardware"][str(code).strip()[:50]] = {
            "name": str(it["name"]).strip()[:120],
            "unit": it.get("unit") if it.get("unit") in _UNITS else "unidad",
        }
    return out


def price_labels(prices: dict | None) -> dict:
    """Nombres para mostrar: los de referencia y, encima, los de los productos propios."""
    prods = (prices or {}).get("products") or {}
    return {k: {**LABELS.get(k, {}), **{c: it["name"] for c, it in (prods.get(k) or {}).items()}} for k in ("boards", "hardware")}


def editable_prices(partner: Any) -> dict:
    """Lo que se muestra para editar: el partner oficial ve SU lista tal cual (lo que
    falta no se ofrece a las cuentas); el resto, sobre los precios de referencia."""
    if getattr(partner, "official_country", None):
        p = dict(partner.prices or {})
        for k in PRICE_DICTS:
            p[k] = dict(p.get(k) or {})
        p["products"] = clean_products(p.get("products"))
        return {**{k: v for k, v in DEFAULT_PRICES.items() if k not in PRICE_DICTS}, **p}
    return merged_prices(partner.prices if partner else None)


def merged_prices(prices: dict | None) -> dict:
    """Los precios del proveedor sobre los de referencia (lo que no cargó, sale del default)."""
    p = prices or {}
    out = {**DEFAULT_PRICES, **{k: v for k, v in p.items() if k not in PRICE_DICTS}}
    out["products"] = clean_products(p.get("products"))
    for k in PRICE_DICTS:
        out[k] = {**DEFAULT_PRICES[k], **(p.get(k) or {})}
    return out


def _num(v: Any, d: float = 0.0) -> float:
    try:
        f = float(str(v).replace(",", "."))
        return f if math.isfinite(f) else d
    except (TypeError, ValueError):
        return d


def _thk(v: Any) -> str:
    f = _num(v)
    return str(int(f)) if f == int(f) else str(f)


# ---------------------------------------------------------------- partidas

def _band_meters(banding: str, largo: float, ancho: float) -> float:
    """Metros de tapacanto por unidad desde los tokens ¨@L1 ¨@R1 ¨@T1 ¨@B1 (T/B = largo)."""
    sides = re.findall(r"@([LRTB])\d", banding or "")
    return round(sum(largo if s in "TB" else ancho for s in sides) / 1000, 3)


def items_from_summary(summary: dict) -> dict:
    """Partidas iniciales a partir de lo que mandó la app."""
    pieces = []
    for i, r in enumerate(summary.get("pieces_list") or []):
        largo, ancho = _num(r.get("largo")), _num(r.get("ancho"))
        pieces.append({
            "id": f"p{i + 1}", "qty": int(_num(r.get("qty"), 1)), "largo": largo, "ancho": ancho,
            "espesor": _num(r.get("espesor")), "material": str(r.get("material") or ""),
            "material_name": str(r.get("material_name") or r.get("material") or ""),
            "banding": str(r.get("banding") or ""),
            "canto_m": _num(r.get("canto_m"), _band_meters(str(r.get("banding") or ""), largo, ancho)),
            "canto_esp": _num(r.get("canto_esp")), "canto_tone": str(r.get("canto_tone") or "")[:20],
            "piece": str(r.get("piece") or ""), "module": str(r.get("module") or ""), "excluded": False,
        })
    materials = []
    for i, r in enumerate(summary.get("materials_list") or []):
        materials.append({
            "id": f"m{i + 1}", "tipo": str(r.get("tipo") or ""), "codigo": str(r.get("codigo") or ""),
            "descripcion": str(r.get("descripcion") or ""), "espesor": r.get("espesor") or "",
            "medida": str(r.get("medida") or ""), "cantidad": _num(r.get("cantidad")),
            "unidad": str(r.get("unidad") or ""), "excluded": False,
        })
    return {"pieces": pieces, "materials": materials}


_PIECE_KEYS = {"qty", "largo", "ancho", "espesor", "material", "material_name", "banding", "canto_m", "canto_esp", "canto_tone",
               "piece", "module", "excluded"}
_MAT_KEYS = {"tipo", "codigo", "descripcion", "espesor", "medida", "cantidad", "unidad", "excluded"}


def clean_items(items: dict) -> dict:
    """Partidas editadas por el proveedor: solo los campos conocidos, números acotados."""
    pieces, materials = [], []
    for i, r in enumerate((items or {}).get("pieces") or []):
        if not isinstance(r, dict):
            continue
        p = {k: r.get(k) for k in _PIECE_KEYS}
        p["id"] = str(r.get("id") or f"p{i + 1}")[:20]
        p["qty"] = max(0, min(10000, int(_num(p["qty"], 1))))
        for k in ("largo", "ancho"):
            p[k] = max(0.0, min(6000.0, round(_num(p[k]), 1)))
        p["espesor"] = max(0.0, min(100.0, _num(p["espesor"])))
        for k in ("material", "material_name", "banding", "piece", "module"):
            p[k] = str(p[k] or "")[:200]
        p["canto_esp"] = max(0.0, min(10.0, _num(p["canto_esp"])))
        p["canto_tone"] = str(p["canto_tone"] or "")[:20]
        p["canto_m"] = max(0.0, min(30.0, _num(p["canto_m"], _band_meters(p["banding"], p["largo"], p["ancho"]))))
        p["excluded"] = bool(p["excluded"])
        pieces.append(p)
    for i, r in enumerate((items or {}).get("materials") or []):
        if not isinstance(r, dict):
            continue
        m = {k: r.get(k) for k in _MAT_KEYS}
        m["id"] = str(r.get("id") or f"m{i + 1}")[:20]
        for k in ("tipo", "codigo", "descripcion", "medida", "unidad"):
            m[k] = str(m[k] or "")[:200]
        m["espesor"] = m["espesor"] if isinstance(m["espesor"], (int, float)) else str(m["espesor"] or "")[:10]
        m["cantidad"] = max(0.0, min(100000.0, round(_num(m["cantidad"]), 2)))
        m["excluded"] = bool(m["excluded"])
        materials.append(m)
    return {"pieces": pieces[:2000], "materials": materials[:500]}


# ---------------------------------------------------------------- cotización

def _board_size(medida: str) -> tuple[float, float]:
    nums = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", medida or "")]
    return (nums[0], nums[1]) if len(nums) >= 2 and nums[0] > 0 and nums[1] > 0 else DEFAULT_BOARD


def quote(items: dict, prices: dict | None) -> dict:
    P = merged_prices(prices)
    waste = max(0.0, _num(P.get("waste_pct"), 12)) / 100
    cut_price = _num(P.get("cut_per_board"))
    canto_price = _num(P["canto"].get(str(P.get("canto_default") or "0.45")))
    default_esp = str(P.get("canto_default") or "0.45")

    def piece_esp(p: dict) -> str:
        e = _num(p.get("canto_esp"))
        return _thk(e) if e > 0 else default_esp

    def piece_canto_price(p: dict) -> float:
        # tono del tapacanto (lo manda la app) o, si no vino, el de la placa
        tone = p.get("canto_tone") or board_tone(p.get("material"), p.get("material_name"))
        esp = piece_esp(p)
        v = P["canto_tone"].get(f"{esp}|{tone}")
        if v is None:
            v = P["canto"].get(esp)
        return canto_price if v is None else _num(v, canto_price)

    def piece_edging_price(p: dict) -> float:
        return _num(P["edging"].get(piece_esp(p), P["edging"].get(default_esp)))
    pieces = [p for p in items.get("pieces") or []]
    mats = [m for m in items.get("materials") or []]
    board_rows = {m["codigo"] or m["descripcion"]: m for m in mats if m.get("tipo") == "Placa"}
    board_rows.update({m["descripcion"]: m for m in mats if m.get("tipo") == "Placa"})

    # Placas: área de las piezas marcadas → placas enteras.
    groups: dict[str, dict] = {}
    for p in pieces:
        g = groups.setdefault(p["material"], {"material": p["material"], "name": p["material_name"], "espesor": p["espesor"],
                                             "area": 0.0, "any_excluded": False, "pieces": []})
        if p.get("excluded"):
            g["any_excluded"] = True
            continue
        g["area"] += p["largo"] * p["ancho"] * p["qty"] / 1e6
        g["pieces"].append(p)
    boards_out = []
    piece_cost: dict[str, float] = {}
    for key, g in groups.items():
        row = board_rows.get(key) or board_rows.get(g["name"])
        w, h = _board_size(row["medida"] if row else "")
        board_area = w * h / 1e6
        if g["area"] <= 0:
            n = 0
        elif row and not g["any_excluded"] and not row.get("excluded") and row.get("cantidad"):
            n = int(math.ceil(_num(row["cantidad"])))  # lo que optimizó la app
        else:
            n = int(math.ceil(g["area"] * (1 + waste) / board_area))
        price = P["boards"].get(key)
        priced = price is not None
        if price is None and not (_thick_mdf(g["name"], g["espesor"])):
            price = P["by_tone"].get(f'{board_tone(key, g["name"])}|{_thk(g["espesor"])}')
        if price is None:
            price = P["by_thickness"].get(_thk(g["espesor"]), 0)
        price = _num(price)
        boards_cost = n * price
        cut_cost = n * cut_price
        boards_out.append({"material": key, "name": g["name"], "espesor": g["espesor"], "size": f"{w:g} x {h:g}",
                           "area_m2": round(g["area"], 3), "boards": n, "unit_price": price, "has_price": priced,
                           "boards_cost": boards_cost, "cut_cost": cut_cost, "subtotal": boards_cost + cut_cost})
        for p in g["pieces"]:
            share = (p["largo"] * p["ancho"] * p["qty"] / 1e6) / g["area"] if g["area"] else 0
            piece_cost[p["id"]] = (boards_cost + cut_cost) * share

    pieces_out = []
    for p in pieces:
        if p.get("excluded"):
            pieces_out.append({**p, "board_cost": 0, "canto_cost": 0, "subtotal": 0})
            continue
        m = p["canto_m"] * p["qty"]
        canto = m * (piece_canto_price(p) + piece_edging_price(p))
        board = piece_cost.get(p["id"], 0)
        pieces_out.append({**p, "board_cost": round(board), "canto_cost": round(canto), "subtotal": round(board + canto),
                           "unit_price": round((board + canto) / p["qty"]) if p["qty"] else 0})

    hardware_out = []
    for m in mats:
        if m.get("tipo") != "Ferretería":
            continue
        unit = P["hardware"].get(m["codigo"])
        sub = 0 if m.get("excluded") else (_num(unit) * m["cantidad"])
        hardware_out.append({**m, "unit_price": _num(unit), "has_price": unit is not None, "subtotal": round(sub)})

    live = [p for p in pieces if not p.get("excluded")]
    canto_m = sum(p["canto_m"] * p["qty"] for p in live)
    t_boards = sum(b["boards_cost"] for b in boards_out)
    t_cut = sum(b["cut_cost"] for b in boards_out)
    t_canto = round(sum(p["canto_m"] * p["qty"] * piece_canto_price(p) for p in live))
    t_edging = round(sum(p["canto_m"] * p["qty"] * piece_edging_price(p) for p in live))
    t_hw = sum(h["subtotal"] for h in hardware_out)
    return {
        "currency": P.get("currency") or "Gs",
        "pieces": pieces_out, "boards": boards_out, "hardware": hardware_out,
        "banding": {"meters": round(canto_m, 2), "unit_price": round(t_canto / canto_m) if canto_m else canto_price, "subtotal": t_canto},
        "edging": {"meters": round(canto_m, 2), "unit_price": round(t_edging / canto_m) if canto_m else 0, "subtotal": t_edging},
        "totals": {"boards": round(t_boards), "cut": round(t_cut), "banding": t_canto, "edging": t_edging,
                   "pieces": round(t_boards + t_cut + t_canto + t_edging), "hardware": round(t_hw),
                   "total": round(t_boards + t_cut + t_canto + t_edging + t_hw)},
        "missing_prices": sorted({b["name"] for b in boards_out if not b["has_price"]} |
                                 {h["descripcion"] for h in hardware_out if not h["has_price"] and not h.get("excluded")}),
    }


# ---------------------------------------------------------------- CSV (ISO-8859-1)

def latin1(text: str) -> bytes:
    """Texto a ISO-8859-1 sin perder letras: lo que no existe en latin1 pasa a su letra simple."""
    text = unicodedata.normalize("NFC", text)
    text = text.replace("–", "-").replace("—", "-").replace("“", '"').replace("”", '"').replace("‘", "'").replace("’", "'")
    out = []
    for ch in text:
        try:
            out.append(ch.encode("latin-1"))
        except UnicodeEncodeError:
            base = unicodedata.normalize("NFKD", ch).encode("ascii", "ignore")
            out.append(base or b"?")
    return b"".join(out)


def _cell(v: Any) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[;\r\n\t]+", " ", str(v if v is not None else ""))).strip()


def _n(v: float) -> str:
    v = round(_num(v), 1)
    return str(int(v)) if v == int(v) else str(v)


def corte_certo_csv(items: dict, client: str = "") -> bytes:
    """Lista de cortes para Corte Certo con las piezas marcadas (como "CAPILLA LOURDES.csv")."""
    lines = ["codigo;cantidad;largo;ancho;material;descripcion;ambiente;id pieza;modulo;modulo;modulo;modulo;cliente"]
    n = 0
    for p in items.get("pieces") or []:
        if p.get("excluded") or not p.get("qty"):
            continue
        n += 1
        banding = " ".join(re.findall(r"¨@[LRTB]\d", p.get("banding") or ""))
        lines.append(";".join([str(n), str(p["qty"]), _n(p["largo"]), _n(p["ancho"]), _cell(p["material"]),
                               f"{banding} " if banding else "", "", _cell(p["piece"]), _cell(p["module"]), "", "", "", _cell(client)]))
    return latin1("\r\n".join(lines) + "\r\n")


def materials_csv(items: dict) -> bytes:
    lines = ["tipo;codigo;descripcion;espesor;medida;cantidad;unidad"]
    for m in items.get("materials") or []:
        if m.get("excluded"):
            continue
        qty = _num(m["cantidad"])
        lines.append(";".join([_cell(m["tipo"]), _cell(m["codigo"]), _cell(m["descripcion"]), _cell(m["espesor"]),
                               _cell(m["medida"]), (str(int(qty)) if qty == int(qty) else str(qty)).replace(".", ","), _cell(m["unidad"])]))
    return latin1("\r\n".join(lines) + "\r\n")
