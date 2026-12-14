"""Exportación de la lista de cortes por perfil de máquina (services/machine_export.py)."""

import pytest

from app.services import machine_export as mx

ITEMS = {"pieces": [
    {"qty": 2, "largo": 720.5, "ancho": 560, "espesor": 18, "material": "1002", "material_name": "MDP Blanco Tx 18mm",
     "banding": "¨@L1 ¨@R2 ¨@T1", "canto_esp": 0.45, "canto_m": 4.0, "piece": "LATERAL", "module": "Bajo 60"},
    {"qty": 1, "largo": 564, "ancho": 560, "espesor": 18, "material": "1007", "material_name": "MDP Roble Natural 18mm",
     "banding": "", "piece": "BASE", "module": "Bajo 60"},
    {"qty": 3, "largo": 100, "ancho": 100, "material": "X", "excluded": True, "piece": "NO", "module": ""},
]}


def _profile(id_):
    return next(p for p in mx.PRESETS if p["id"] == id_)


def test_presets_tienen_ids_unicos_y_campos_validos():
    assert len(mx.PRESET_IDS) == len(mx.PRESETS)
    for p in mx.PRESETS:
        assert all(c["field"] in mx.FIELDS for c in p["columns"])


def test_scm_star_lados_y_veta():
    rows = mx.build_rows(ITEMS, _profile("scm_star"), client="Taller", order=7)
    head, a, b = rows
    assert head[0] == "Material" and len(rows) == 3  # la excluida no sale
    col = {t: i for i, t in enumerate(head)}
    assert a[col["Largo"]] == "720,5"  # decimal coma
    assert [a[col[k]] for k in ("Canto L1", "Canto L2", "Canto A1", "Canto A2")] == ["1", "1", "1", "0"]
    assert a[col["Veta"]] == "0"  # "Tx" es textura, no veta
    assert b[col["Veta"]] == "1"  # roble
    assert a[col["Pedido"]] == "7" and a[col["Cliente"]] == "Taller"


def test_cut_rite_codigo_de_canto_y_utf8():
    data = mx.render(ITEMS, _profile("cut_rite"))
    text = data.decode("utf-8")
    first = text.split("\r\n")[1].split(",")
    assert first[1] == "1002" and first[2] == "720.5"
    assert first[7:11] == ["1", "2", "1", ""]  # código del tapacanto por lado


def test_corte_certo_latin1():
    data = mx.render(ITEMS, _profile("corte_certo"))
    assert "¨@L1".encode("latin-1") in data
    data.decode("latin-1")


def test_perfil_propio_limpia_y_respeta_formato():
    prof = mx.clean_profile({"id": "Mi SCM!", "name": "Mi SCM", "sep": "\t", "decimal": ".", "edge": "letter",
                             "columns": [{"field": "largo", "title": "L"}, {"field": "nada", "title": "x"}, {"field": "edge_a2", "title": "C4"}]})
    assert prof["id"] == "miscm" and [c["field"] for c in prof["columns"]] == ["largo", "edge_a2"]
    rows = mx.build_rows(ITEMS, prof)
    assert rows[1] == ["720.5", ""] and rows[0] == ["L", "C4"]


def test_perfil_sin_columnas_falla():
    with pytest.raises(ValueError):
        mx.clean_profile({"columns": [{"field": "inexistente"}]})


def test_celda_con_separador_va_entre_comillas():
    prof = mx.clean_profile({"sep": ",", "columns": [{"field": "label", "title": "Pieza"}]})
    items = {"pieces": [{"qty": 1, "largo": 1, "ancho": 1, "piece": 'A,"B"', "module": ""}]}
    assert mx.render(items, prof).decode("latin-1").split("\r\n")[1] == '"A,""B"""'
