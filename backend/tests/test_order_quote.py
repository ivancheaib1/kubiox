from app.services.order_quote import MAVEQ_PRICE_MARK, apply_maveq_prices, board_tone, clean_items, corte_certo_csv, items_from_summary, latin1, materials_csv, merged_prices, quote

SUMMARY = {
    "pieces_list": [
        {"qty": 2, "largo": 720, "ancho": 550, "espesor": 18, "material": "1002", "material_name": "Melamina Blanca 18mm",
         "banding": "¨@T1", "piece": "A-LATERAL IZQUIERDO", "module": "Bajo pileta"},
        {"qty": 1, "largo": 764, "ancho": 550, "espesor": 18, "material": "1002", "material_name": "Melamina Blanca 18mm",
         "banding": "¨@L1 ¨@R1 ¨@T1 ¨@B1", "piece": "A-BASE", "module": "Bajo pileta"},
        {"qty": 1, "largo": 800, "ancho": 720, "espesor": 3, "material": "MDF Blanco 3mm (fondos)", "material_name": "MDF Blanco 3mm (fondos)",
         "banding": "", "piece": "A-FONDO", "module": "Bajo pileta"},
    ],
    "materials_list": [
        {"tipo": "Placa", "codigo": "1002", "descripcion": "Melamina Blanca 18mm", "espesor": 18, "medida": "2740 x 1840", "cantidad": 1, "unidad": "placa"},
        {"tipo": "Tapacanto", "codigo": "", "descripcion": "Tapacanto 0.45mm PVC", "espesor": "", "medida": "", "cantidad": 5.2, "unidad": "m"},
        {"tipo": "Ferretería", "codigo": "BIS-CAZ-35", "descripcion": "Bisagra cazoleta 35mm", "espesor": "", "medida": "", "cantidad": 4, "unidad": "unidad"},
        {"tipo": "Ferretería", "codigo": "RARO-1", "descripcion": "Herraje sin precio", "espesor": "", "medida": "", "cantidad": 2, "unidad": "unidad"},
    ],
}


def test_partidas_desde_el_pedido():
    items = items_from_summary(SUMMARY)
    assert [p["id"] for p in items["pieces"]] == ["p1", "p2", "p3"]
    # metros de canto por unidad desde los tokens (T/B = largo, L/R = ancho)
    assert items["pieces"][0]["canto_m"] == 0.72
    assert items["pieces"][1]["canto_m"] == round((764 * 2 + 550 * 2) / 1000, 3)
    assert items["materials"][2]["codigo"] == "BIS-CAZ-35"


def test_cotizacion_placas_corte_canto_y_herrajes():
    q = quote(items_from_summary(SUMMARY), None)
    P = merged_prices(None)
    mel = next(b for b in q["boards"] if b["material"] == "1002")
    # la app optimizó 1 placa: se usa esa cantidad
    assert mel["boards"] == 1 and mel["unit_price"] == P["boards"]["1002"]
    assert mel["cut_cost"] == P["cut_per_board"]
    # el fondo sin código se cotiza por espesor (3 mm)
    mdf = next(b for b in q["boards"] if b["espesor"] == 3)
    assert mdf["has_price"] is False and mdf["unit_price"] == P["by_tone"]["blanco|3"]  # MDF blanco 3mm sin código
    # el costo de placa + corte se reparte entre las piezas según su área
    mel_pieces = [p for p in q["pieces"] if p["material"] == "1002"]
    assert abs(sum(p["board_cost"] for p in mel_pieces) - mel["subtotal"]) <= 2
    hw = {h["codigo"]: h for h in q["hardware"]}
    assert hw["BIS-CAZ-35"]["subtotal"] == 4 * P["hardware"]["BIS-CAZ-35"]
    assert hw["RARO-1"]["has_price"] is False
    assert "Herraje sin precio" in q["missing_prices"]
    t = q["totals"]
    assert t["total"] == t["pieces"] + t["hardware"]
    assert t["pieces"] == t["boards"] + t["cut"] + t["banding"] + t["edging"]


def test_desmarcar_saca_de_la_cotizacion_y_del_csv():
    items = items_from_summary(SUMMARY)
    full = quote(items, None)["totals"]["total"]
    items["pieces"][2]["excluded"] = True  # el fondo
    items["materials"][2]["excluded"] = True  # las bisagras
    q = quote(items, None)
    assert q["totals"]["total"] < full
    assert all(b["espesor"] != 3 or b["boards"] == 0 for b in q["boards"])
    assert q["hardware"][0]["subtotal"] == 0
    csv = corte_certo_csv(items, "Cliente Ñandú").decode("latin-1")
    assert "A-FONDO" not in csv and "A-BASE" in csv
    assert "Bisagra" not in materials_csv(items).decode("latin-1")


def test_si_se_desmarca_una_pieza_se_recalculan_las_placas():
    items = items_from_summary(SUMMARY)
    items["pieces"][0]["excluded"] = True
    mel = next(b for b in quote(items, None)["boards"] if b["material"] == "1002")
    assert mel["boards"] == 1  # 764×550 entra en una placa (estimado por área + desperdicio)
    items["pieces"][1]["qty"] = 20
    mel = next(b for b in quote(clean_items(items), None)["boards"] if b["material"] == "1002")
    assert mel["boards"] >= 2


def test_csv_corte_certo_latin1_crlf_y_caracteres_especiales():
    items = items_from_summary(SUMMARY)
    items["pieces"][0]["piece"] = "A-LATERAL; con punto y coma\r\nsalto"
    items["pieces"][0]["module"] = "Cajón “especial” – 18mm"
    data = corte_certo_csv(items, "CAPILLA LOURDES")
    text = data.decode("latin-1")
    lines = text.split("\r\n")
    assert lines[0] == "codigo;cantidad;largo;ancho;material;descripcion;ambiente;id pieza;modulo;modulo;modulo;modulo;cliente"
    assert all(len(line.split(";")) == 13 for line in lines if line)
    assert lines[1].startswith("1;2;720;550;1002;\xa8@T1 ;;A-LATERAL con punto y coma salto;")
    assert 'Cajón "especial" - 18mm' in text
    assert b"\xa8@T1" in data  # ¨ en latin1, como lo lee Corte Certo
    assert text.endswith("\r\n")


def test_latin1_no_pierde_letras():
    assert latin1("Ñandú ×18 ½ °") == "Ñandú ×18 ½ °".encode("latin-1")
    assert latin1("Ŝ") == b"S"  # letra con acento que no existe en latin1 → la letra simple
    assert latin1("Ñandú").decode("latin-1") == "Ñandú"
    assert latin1("→") == b"?"


def test_partidas_editadas_se_limpian():
    items = clean_items({"pieces": [{"id": "x", "qty": "3", "largo": "99999", "ancho": -5, "excluded": 1, "hack": "no"}],
                         "materials": [{"cantidad": "2,5", "tipo": "Ferretería"}]})
    p = items["pieces"][0]
    assert p["qty"] == 3 and p["largo"] == 6000 and p["ancho"] == 0 and p["excluded"] is True and "hack" not in p
    assert items["materials"][0]["cantidad"] == 2.5 and items["materials"][0]["id"] == "m1"


def test_maveq_boards_seed_match_labels():
    from app.services.maveq_boards import MAVEQ_BOARDS, seed_rows
    from app.services.order_quote import DEFAULT_PRICES, LABELS
    codes = {c for c, *_ in MAVEQ_BOARDS}
    assert codes == set(LABELS["boards"]) == set(DEFAULT_PRICES["boards"])
    rows = seed_rows()
    assert all(r["code"].startswith("MV-") and len(r["code"]) <= 50 and r["color"].startswith("#") for r in rows)
    assert all(r["type"] in ("melamina", "mdf") for r in rows)


def test_precios_maveq_precargados():
    P = merged_prices(None)
    assert P["boards"]["1001"] == 279000 and P["boards"]["1002"] == 310000  # blanco 15 / 18
    assert P["boards"]["1004"] == 445000  # maderado 18
    assert P["boards"]["1009"] == 124000 and P["boards"]["1031"] == 430000  # HDF natural 6 / blanco 25
    assert P["by_tone"]["maderado|15"] == 390000 and P["by_tone"]["maderado|25"] == 595000
    assert P["canto_tone"]["0.45|blanco"] == 900 and P["canto_tone"]["1|negro"] == 3500
    assert P["edging"] == {"0.45": 2000, "1": 2600, "2": 3000}
    assert board_tone("1003") == "maderado" and board_tone("MV-1001") == "blanco" and board_tone("1048") == "negro"
    assert board_tone("CUSTOM", "Melamina Roble 15mm") == "maderado"
    assert board_tone("X", "MDP Gris") is None


def _pieza(material, name, espesor=18, banding="¨@T1", **extra):
    return {"pieces_list": [{"qty": 1, "largo": 1000, "ancho": 500, "espesor": espesor, "material": material,
                             "material_name": name, "banding": banding, "piece": "X", "module": "M", **extra}], "materials_list": []}


def test_tapacanto_y_canteado_segun_el_color_y_el_espesor():
    blanco = quote(items_from_summary(_pieza("1002", "MDP Blanco Tx 18mm")), None)
    assert blanco["totals"]["banding"] == 900  # 1 m de tapacanto blanco 0.45 (tono de la placa)
    assert blanco["totals"]["edging"] == 2000  # 1 m de canteado 0.45
    madera = quote(items_from_summary(_pieza("1004", "MDP Carvalho Treviso 18mm")), None)
    assert madera["pieces"][0]["canto_cost"] == 2500 + 2000
    # la app manda el espesor y el tono del tapacanto
    negro1 = quote(items_from_summary(_pieza("1002", "MDP Blanco", canto_esp=1, canto_tone="negro")), None)
    assert negro1["totals"]["banding"] == 3500 and negro1["totals"]["edging"] == 2600
    noce2 = quote(items_from_summary(_pieza("1005", "MDP Italian Noce", canto_esp=2, canto_tone="maderado")), None)
    assert noce2["totals"]["banding"] == 5000 and noce2["totals"]["edging"] == 3000
    otro = quote(items_from_summary(_pieza("21", "MDP Gris Cubanita 18mm")), None)
    assert otro["totals"]["banding"] == merged_prices(None)["canto"]["0.45"]


def test_placas_sin_codigo_por_tono_y_espesor():
    def precio(name, esp):
        return quote(items_from_summary(_pieza(name, name, espesor=esp)), None)["boards"][0]["unit_price"]
    assert precio("Melamina Roble 15mm", 15) == 390000
    assert precio("Melamina Blanca 15mm", 15) == 279000
    assert precio("MDP Negro Tx 25mm", 25) == 519000
    assert precio("MDP Italian Noce Tx 25mm", 25) == 595000
    assert precio("MDF Natural 3mm Egger", 3) == 77000
    assert precio("MDF Blanco Tx 3mm Eucatex", 3) == 125000
    assert precio("MDF Blanco 18mm", 18) == merged_prices(None)["by_thickness"]["18"]  # MDF grueso: no es la tabla de MDP


def test_precios_maveq_sobre_la_lista_guardada_una_sola_vez():
    viejos = {"boards": {"1001": 300000, "1002": 340000, "1048": 999}, "canto": {"0.45": 2500, "1": 4000}}
    p = apply_maveq_prices(viejos)
    assert p["boards"]["1001"] == 279000 and p["boards"]["1002"] == 310000 and p["boards"]["1048"] == 999
    assert p["canto"]["1"] == 4500 and p[MAVEQ_PRICE_MARK] is True
    p["boards"]["1001"] = 250000  # el proveedor lo cambia después: no se pisa
    assert apply_maveq_prices(p)["boards"]["1001"] == 250000
