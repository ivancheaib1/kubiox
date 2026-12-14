"""Precios de MAVEQ S.A. guardados en "Materiales y precios" de cada cuenta.

La app ya mostraba estos precios como valor de referencia cuando la cuenta no
cargaba el suyo; acá quedan GUARDADOS en el servidor (user_catalogs.data.defaults.
prices) para el admin y los clientes, así se ven y se editan como cualquier otro
precio propio. Solo se completa lo que falta: un precio que la cuenta ya cargó
nunca se pisa.

Las claves son las de la app: placas por código del catálogo (MV-<código MAVEQ>)
y tapacantos por fila "Tapacanto <tono> <espesor>mm" (engine/maveqPrices.js,
cantoRowName). Valores = los de pwa/src/engine/maveqPrices.js
(defaultBoardPrice / MAVEQ_CANTO_PRICES): si se cambia uno, cambiar el otro.
"""
from typing import Any

ACCOUNT_PRICE_MARK = "_maveq_prices_2026_11"

MAVEQ_ACCOUNT_PRICES: dict[str, dict[str, int]] = {
    "boards": {
        "MV-2": 310000, "MV-1001": 279000, "MV-1002": 310000, "MV-1003": 445000, "MV-1004": 445000,
        "MV-1005": 445000, "MV-1008": 77000, "MV-1009": 124000, "MV-1014": 175000, "MV-1031": 430000,
        "MV-1051": 445000, "MV-1066": 445000, "MV-1067": 445000,
    },
    "canto": {
        "Tapacanto blanco 0.45mm": 900, "Tapacanto maderado 0.45mm": 2500,
        "Tapacanto blanco 1mm": 2000, "Tapacanto maderado 1mm": 4500, "Tapacanto negro 1mm": 3500,
        "Tapacanto blanco 2mm": 3500, "Tapacanto maderado 2mm": 5000,
    },
}


def apply_account_maveq_prices(defaults: dict[str, Any] | None) -> tuple[dict[str, Any], bool]:
    """Completa los precios de MAVEQ que falten. Devuelve (defaults, cambió)."""
    d = dict(defaults or {})
    prices = dict(d.get("prices") or {})
    changed = not d.get(ACCOUNT_PRICE_MARK)
    for kind, vals in MAVEQ_ACCOUNT_PRICES.items():
        cur = dict(prices.get(kind) or {})
        for key, price in vals.items():
            if key not in cur or cur[key] in (None, "", 0):
                cur[key] = price
                changed = True
        prices[kind] = cur
    prices.setdefault("hardware", prices.get("hardware") or {})
    d["prices"] = prices
    d[ACCOUNT_PRICE_MARK] = True
    return d, changed
