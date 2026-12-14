from app.services.account_prices import ACCOUNT_PRICE_MARK, MAVEQ_ACCOUNT_PRICES, apply_account_maveq_prices


def test_completa_lo_que_falta_sin_pisar_lo_propio():
    own = {"currency": "Gs", "prices": {"boards": {"MV-1002": 999, "MEL-BLA-18": 250000}, "canto": {}, "hardware": {"Bisagra": 5000}}}
    d, changed = apply_account_maveq_prices(own)
    assert changed and d[ACCOUNT_PRICE_MARK]
    assert d["prices"]["boards"]["MV-1002"] == 999          # el propio se respeta
    assert d["prices"]["boards"]["MEL-BLA-18"] == 250000    # lo viejo queda
    assert d["prices"]["boards"]["MV-1001"] == 279000       # MAVEQ que faltaba
    assert d["prices"]["canto"]["Tapacanto blanco 0.45mm"] == 900
    assert d["prices"]["hardware"] == {"Bisagra": 5000}
    assert d["currency"] == "Gs"


def test_cuenta_vacia_y_segunda_pasada_sin_cambios():
    d, changed = apply_account_maveq_prices(None)
    assert changed
    assert d["prices"]["boards"] == MAVEQ_ACCOUNT_PRICES["boards"]
    d2, changed2 = apply_account_maveq_prices(d)
    assert not changed2 and d2 == d
