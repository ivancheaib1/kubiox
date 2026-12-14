# Catálogo fijo de métodos de pago — no es editable por el admin (cada uno
# tiene su propia lógica de procesamiento en código, no tiene sentido que sea
# una lista libre). El admin solo elige, por plan, cuáles de ESTOS están
# habilitados (Plan.enabled_payment_methods).
#
# kind: "automatic" = se cobra solo (Bancard, pago online con su plataforma, cuando se
#       integren con las credenciales del comercio) | "manual" = el admin
#       confirma el pago a mano desde el panel (transferencia/efectivo).
# implemented: si es False, el checkout rechaza ese método con 503 aunque
#       esté marcado como habilitado en un plan — permite dejarlo cargado y
#       visible en el panel antes de terminar la integración real.
PAYMENT_METHODS = [
    {"code": "transfer", "label": "Transferencia bancaria", "kind": "manual", "implemented": True},
    {"code": "cash", "label": "Efectivo", "kind": "manual", "implemented": True},
    {"code": "bancard_vpos", "label": "Bancard (pago online)", "kind": "automatic", "implemented": False},
]

# Métodos que existieron y se quitaron: se limpian de los planes al arrancar (main.py).
RETIRED_PAYMENT_METHODS = ["stripe", "paypal", "2checkout", "bancard_tpago"]

PAYMENT_METHODS_BY_CODE = {m["code"]: m for m in PAYMENT_METHODS}
VALID_PAYMENT_METHOD_CODES = set(PAYMENT_METHODS_BY_CODE)
