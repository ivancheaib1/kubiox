"""Exportación de la lista de cortes para las máquinas / optimizadores del proveedor.

Un perfil dice cómo armar el archivo: columnas (en orden, con su título), separador,
codificación, separador decimal, si lleva encabezado y cómo se escribe el tapacanto.
Vienen perfiles base para las marcas y programas más usados en Sudamérica; el
proveedor puede copiar uno y ajustarlo a lo que acepta su máquina (se guardan en
partners.export_profiles). Los perfiles base son un punto de partida: cada software
tiene versiones y plantillas de importación configurables, así que conviene probar el
archivo una vez en la máquina antes de usarlo en producción.

Tapacanto de cada pieza: viene en notación Corte Certo ("¨@L1 ¨@R1 ¨@T1 ¨@B1"):
L y R = los dos lados del largo, T y B = los dos lados del ancho; el número es el
código del tapacanto.
"""

import re
from typing import Any

from app.services.order_quote import _num, latin1

# Campos que se pueden poner como columna.
FIELDS: dict[str, str] = {
    "n": "N° de pieza",
    "qty": "Cantidad",
    "largo": "Largo (mm)",
    "ancho": "Ancho (mm)",
    "espesor": "Espesor (mm)",
    "material": "Código de placa",
    "material_name": "Nombre de la placa",
    "piece": "Pieza",
    "module": "Mueble / módulo",
    "label": "Etiqueta (mueble - pieza)",
    "edge_l1": "Tapacanto largo 1",
    "edge_l2": "Tapacanto largo 2",
    "edge_a1": "Tapacanto ancho 1",
    "edge_a2": "Tapacanto ancho 2",
    "edges_cc": "Tapacanto (notación Corte Certo)",
    "edge_m": "Metros de tapacanto",
    "grain": "Veta (1 = respetar)",
    "client": "Cliente",
    "project": "Proyecto",
    "order": "N° de pedido",
    "empty": "(columna vacía)",
}

EDGE_MODES = {
    "binary": "1 / 0 por lado",
    "code": "Código del tapacanto por lado (vacío = sin canto)",
    "thickness": "Espesor del tapacanto por lado (mm)",
    "letter": "X por lado con canto",
}


def _p(id_, name, brand, machine, columns, *, sep=";", encoding="latin-1", decimal=",", header=True, edge="binary", note=""):
    return {
        "id": id_, "name": name, "brand": brand, "machine": machine, "preset": True,
        "sep": sep, "encoding": encoding, "decimal": decimal, "header": header, "edge": edge, "ext": "csv",
        "columns": [{"field": f, "title": t} for f, t in columns], "note": note,
    }


PRESETS: list[dict[str, Any]] = [
    _p("corte_certo", "Corte Certo", "Corte Certo", "Optimizador (Brasil / Paraguay)", [
        ("n", "codigo"), ("qty", "cantidad"), ("largo", "largo"), ("ancho", "ancho"), ("material", "material"),
        ("edges_cc", "descripcion"), ("empty", "ambiente"), ("piece", "id pieza"), ("module", "modulo"),
        ("empty", "modulo"), ("empty", "modulo"), ("empty", "modulo"), ("client", "cliente"),
    ], decimal=".", note="Basado en el CSV de Corte Certo (ISO-8859-1, «;»). Para el archivo exacto de siempre usá el botón «CSV para Corte Certo»."),
    _p("scm_star", "SCM Tecmatic Star 3.4 / Fit 45", "SCM Tecmatic", "Seccionadora con optimizador del corte", [
        ("material", "Material"), ("largo", "Largo"), ("ancho", "Ancho"), ("qty", "Cantidad"), ("grain", "Veta"),
        ("label", "Descripcion"), ("edge_l1", "Canto L1"), ("edge_l2", "Canto L2"), ("edge_a1", "Canto A1"), ("edge_a2", "Canto A2"),
        ("order", "Pedido"), ("client", "Cliente"),
    ], note="Lista de piezas para el optimizador que acompaña la Star 3.4 (y para cortar a mano en la Fit 45 / SI 300). "
            "Si tu optimizador pide otro orden de columnas, copiá este perfil y ajustalo."),
    _p("scm_pratix", "SCM Pratix S (CNC nesting)", "SCM Tecmatic", "Centro de trabajo CNC", [
        ("label", "Codigo"), ("material", "Material"), ("espesor", "Espesor"), ("largo", "Largo"), ("ancho", "Ancho"),
        ("qty", "Cantidad"), ("grain", "Veta"), ("edge_l1", "Canto1"), ("edge_l2", "Canto2"), ("edge_a1", "Canto3"), ("edge_a2", "Canto4"),
        ("module", "Mueble"), ("order", "Pedido"),
    ], decimal=".", note="Lista de piezas para importar en el software de nesting. Los mecanizados (cazoletas, ranuras) "
                         "van en el PDF de planos del pedido."),
    _p("cut_rite", "Cut Rite (Homag / Weinig)", "Homag", "Optimizador", [
        ("n", "PART"), ("material", "MATERIAL"), ("largo", "LENGTH"), ("ancho", "WIDTH"), ("qty", "QUANTITY"),
        ("grain", "GRAIN"), ("label", "DESCRIPTION"), ("edge_l1", "EDGE1"), ("edge_l2", "EDGE2"), ("edge_a1", "EDGE3"), ("edge_a2", "EDGE4"),
    ], sep=",", encoding="utf-8", decimal=".", edge="code", note="Para la importación de lista de piezas de Cut Rite (CSV con comas)."),
    _p("opticut", "OptiCut / CutList / Excel", "Genérico", "Cualquier optimizador o planilla", [
        ("label", "Pieza"), ("material_name", "Material"), ("espesor", "Espesor"), ("largo", "Largo"), ("ancho", "Ancho"),
        ("qty", "Cantidad"), ("grain", "Veta"), ("edge_l1", "Canto L1"), ("edge_l2", "Canto L2"), ("edge_a1", "Canto A1"), ("edge_a2", "Canto A2"),
        ("edge_m", "Metros canto"),
    ], sep=",", encoding="utf-8", decimal=".", note="CSV con comas en UTF-8: se abre en Excel, Google Sheets, OptiCut, CutList Plus, etc."),
]
PRESET_IDS = {p["id"] for p in PRESETS}

_EDGE_RE = re.compile(r"¨@([LRTB])(\d+)")
_WOOD = ("roble", "nogal", "madera", "carvalho", "cedro", "teca", "haya", "olmo", "fresno", "pino", "peroba", "dakota", "noce", "vetead", "nature", "tabaco")


def _edges(p: dict) -> dict[str, str]:
    """{'L': código, 'R': …, 'T': …, 'B': …} de los lados que llevan canto."""
    return {side: code for side, code in _EDGE_RE.findall(p.get("banding") or "")}


def _edge_value(mode: str, code: str | None, thickness: float) -> str:
    if mode == "code":
        return code or ""
    if mode == "thickness":
        return _fmt(thickness, ".") if code and thickness else ("" if not code else "1")
    if mode == "letter":
        return "X" if code else ""
    return "1" if code else "0"


def _fmt(v: Any, decimal: str) -> str:
    f = round(_num(v), 1)
    s = str(int(f)) if f == int(f) else str(f)
    return s.replace(".", decimal) if decimal != "." else s


def _grain(p: dict) -> str:
    name = f"{p.get('material_name') or ''} {p.get('material') or ''}".lower()
    return "1" if any(w in name for w in _WOOD) else "0"


def clean_profile(raw: dict) -> dict:
    """Perfil propio del proveedor: solo lo conocido, con límites."""
    cols = []
    for c in (raw.get("columns") or [])[:40]:
        f = str((c or {}).get("field") or "")
        if f in FIELDS:
            cols.append({"field": f, "title": str(c.get("title") or FIELDS[f])[:60]})
    if not cols:
        raise ValueError("El perfil necesita al menos una columna")
    sep = raw.get("sep") if raw.get("sep") in (";", ",", "\t", "|") else ";"
    return {
        "id": re.sub(r"[^a-z0-9_-]", "", str(raw.get("id") or "").lower())[:40] or "perfil",
        "name": str(raw.get("name") or "Perfil propio")[:80],
        "brand": str(raw.get("brand") or "")[:60], "machine": str(raw.get("machine") or "")[:80],
        "preset": False, "sep": sep,
        "encoding": raw.get("encoding") if raw.get("encoding") in ("latin-1", "utf-8", "utf-8-sig") else "latin-1",
        "decimal": raw.get("decimal") if raw.get("decimal") in (".", ",") else ",",
        "header": bool(raw.get("header", True)),
        "edge": raw.get("edge") if raw.get("edge") in EDGE_MODES else "binary",
        "ext": raw.get("ext") if raw.get("ext") in ("csv", "txt") else "csv",
        "columns": cols, "note": str(raw.get("note") or "")[:300],
    }


def build_rows(items: dict, profile: dict, *, client: str = "", project: str = "", order: Any = "") -> list[list[str]]:
    dec, mode = profile["decimal"], profile["edge"]
    rows: list[list[str]] = []
    if profile.get("header", True):
        rows.append([c["title"] for c in profile["columns"]])
    n = 0
    for p in items.get("pieces") or []:
        if p.get("excluded") or not p.get("qty"):
            continue
        n += 1
        e = _edges(p)
        th = _num(p.get("canto_esp"))
        val = {
            "n": str(n), "qty": str(int(_num(p.get("qty"), 1))),
            "largo": _fmt(p.get("largo"), dec), "ancho": _fmt(p.get("ancho"), dec), "espesor": _fmt(p.get("espesor"), dec),
            "material": p.get("material") or "", "material_name": p.get("material_name") or p.get("material") or "",
            "piece": p.get("piece") or "", "module": p.get("module") or "",
            "label": " - ".join(x for x in (p.get("module"), p.get("piece")) if x) or f"Pieza {n}",
            "edge_l1": _edge_value(mode, e.get("L"), th), "edge_l2": _edge_value(mode, e.get("R"), th),
            "edge_a1": _edge_value(mode, e.get("T"), th), "edge_a2": _edge_value(mode, e.get("B"), th),
            "edges_cc": " ".join(f"¨@{s}{c}" for s, c in _EDGE_RE.findall(p.get("banding") or "")),
            "edge_m": _fmt(p.get("canto_m"), dec), "grain": _grain(p),
            "client": client, "project": project, "order": str(order or ""), "empty": "",
        }
        rows.append([val[c["field"]] for c in profile["columns"]])
    return rows


def _cell(v: str, sep: str) -> str:
    v = re.sub(r"[\r\n\t]+", " ", str(v)).strip()
    if sep in v or '"' in v:
        v = '"' + v.replace('"', '""') + '"'
    return v


def render(items: dict, profile: dict, **ctx) -> bytes:
    sep = profile["sep"]
    text = "\r\n".join(sep.join(_cell(v, sep) for v in r) for r in build_rows(items, profile, **ctx)) + "\r\n"
    if profile["encoding"] == "latin-1":
        return latin1(text)
    return text.encode(profile["encoding"])


def all_profiles(custom: list[dict] | None) -> list[dict]:
    return [*PRESETS, *[{**c, "preset": False} for c in (custom or [])]]
