from app.core.builtin_catalog import merge_defaults


def test_merge_une_precios_por_tipo_y_reemplaza_el_resto():
    cur = {"currency": "Gs", "prices": {"boards": {"MEL-BLA-18": 300000}, "hardware": {"Bisagra cazoleta 35mm": 8000}}}
    out = merge_defaults(cur, {"currency": "USD", "prices": {"boards": {"MEL-NEG-18": 320000}}})
    assert out["currency"] == "USD"
    assert out["prices"]["boards"] == {"MEL-BLA-18": 300000, "MEL-NEG-18": 320000}
    assert out["prices"]["hardware"] == {"Bisagra cazoleta 35mm": 8000}
    assert out["prices"]["canto"] == {}


def test_merge_precio_vacio_lo_borra():
    cur = {"prices": {"canto": {"Tapacanto 0.45mm": 2000, "Tapacanto 2mm": 4000}}}
    out = merge_defaults(cur, {"prices": {"canto": {"Tapacanto 0.45mm": None, "Tapacanto 2mm": ""}}})
    assert out["prices"]["canto"] == {}


def test_merge_ignora_tipos_desconocidos_y_no_toca_el_original():
    cur = {"margin": {"mode": "factor", "factor": 2.5}}
    out = merge_defaults(cur, {"prices": {"otra": {"x": 1}}, "margin": {"mode": "percent", "percent": 80}})
    assert "otra" not in out["prices"]
    assert out["margin"] == {"mode": "percent", "percent": 80}
    assert cur == {"margin": {"mode": "factor", "factor": 2.5}}
