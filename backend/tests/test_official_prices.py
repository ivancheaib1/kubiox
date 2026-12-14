"""Lista del partner oficial → precios de la cuenta (services/official_prices.py)."""

from app.services.official_prices import HARDWARE_NAMES, account_prices


def test_lista_del_partner_a_claves_del_presupuesto():
    v = account_prices({
        "currency": "Gs",
        "boards": {"1002": 310000, "1003": 0, "1004": None},
        "canto_tone": {"0.45|blanco": 900, "1|maderado": "4500", "2|negro": 0},
        "canto": {"0.45": 2500, "1.0": 4500},
        "edging": {"0.45": 2000, "2": ""},
        "hardware": {"BIS-CAZ-35": 8000, "XYZ": 50, "GUIA-OCU": 0},
    })
    p = v["prices"]
    # Sin precio (0, vacío o None) no se ofrece
    assert p["boards"] == {"MV-1002": 310000}
    assert p["canto"] == {"Tapacanto blanco 0.45mm": 900, "Tapacanto maderado 1mm": 4500,
                          "Tapacanto 0.45mm": 2500, "Tapacanto 1mm": 4500}
    assert v["edging_by_thickness"] == {"0.45": 2000}
    assert p["hardware"] == {"Bisagra cazoleta 35mm": 8000, "XYZ": 50}
    assert v["hardware_codes"] == ["BIS-CAZ-35", "XYZ"]


def test_lista_vacia_no_ofrece_nada():
    v = account_prices({})
    assert v["prices"] == {"boards": {}, "canto": {}, "hardware": {}} and v["currency"] == "Gs"


def test_nombres_de_ferreteria_iguales_a_la_app():
    import pathlib, re
    bom = pathlib.Path(__file__).resolve().parents[2] / "pwa/src/engine/BOM.js"
    if not bom.exists():  # en el contenedor solo está el backend
        return
    pairs = dict((c, n) for n, c in re.findall(r"name: '([^']+)', catalogCode: '([^']+)'", bom.read_text()))
    assert pairs == HARDWARE_NAMES


def test_productos_propios_del_proveedor_llegan_al_editor():
    from app.services.order_quote import clean_prices
    raw = {
        "boards": {"9001": 500000, "9002": 0},
        "hardware": {"BISA-X": 12000, "BIS-CAZ-35": 8000},
        "products": {
            "boards": {"9001": {"name": "MDP Gris Grafito 18mm", "thickness": 18, "color": "#555555", "grain": False},
                       "9002": {"name": "Sin precio", "thickness": 15}, "9003": {"name": ""}},
            "hardware": {"BISA-X": {"name": "Bisagra cierre suave", "unit": "unidad"},
                         "BIS-CAZ-35": {"name": "Otro nombre", "unit": "unidad"}},
        },
    }
    saved = clean_prices(raw, {})
    assert set(saved["products"]["boards"]) == {"9001", "9002"}  # sin nombre no se guarda
    v = account_prices(saved)
    assert [m["code"] for m in v["items"]["materials"]] == ["MV-9001"]  # sin precio no se ofrece
    m = v["items"]["materials"][0]
    assert (m["name"], m["thickness_mm"], m["color_hex"], m["board_w"]) == ("MDP Gris Grafito 18mm", 18, "#555555", 2750)
    assert v["prices"]["boards"] == {"MV-9001": 500000}
    # Herraje propio: por su nombre; el que calcula el diseño mantiene su nombre fijo
    assert v["prices"]["hardware"] == {"Bisagra cierre suave": 12000, "Bisagra cazoleta 35mm": 8000}
    assert [h["code"] for h in v["items"]["hardware"]] == ["BISA-X"]
