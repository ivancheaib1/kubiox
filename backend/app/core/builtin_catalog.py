"""Ítems que la app trae de fábrica y no están en la base: los tapacantos
predefinidos y la ferretería que calcula el diseño solo. Mismo contenido que
pwa/src/stores/catalog.js (DEFAULT_CANTOS) y pwa/src/engine/BOM.js
(HARDWARE_DEFS): si se cambia uno, cambiar el otro. Los usa el panel web en
"Materiales y precios" para poder poner precios antes de abrir un proyecto."""

DEFAULT_CANTOS = [
    {"id": "pvc-blanco-045", "name": "PVC Blanco 0.45mm", "thickness": 0.45, "color": "#f5f5f0", "profile": "flat"},
    {"id": "abs-blanco-2", "name": "ABS Blanco 2mm", "thickness": 2, "color": "#ffffff", "profile": "flat"},
    {"id": "pvc-negro-045", "name": "PVC Negro 0.45mm", "thickness": 0.45, "color": "#1a1a1a", "profile": "flat"},
    {"id": "pvc-roble-045", "name": "PVC Roble 0.45mm", "thickness": 0.45, "color": "#c8a165", "profile": "flat"},
    {"id": "abs-alu-1", "name": "ABS Aluminio 1mm", "thickness": 1, "color": "#c0c8cc", "profile": "flat"},
    {"id": "verde-lima-1", "name": "PVC Verde Lima 1mm", "thickness": 1, "color": "#84cc16", "profile": "flat"},
    # Tapacantos de MAVEQ S.A. (22mm); el precio sale de order_quote / maveqPrices.js.
    {"id": "pvc-blanco-1", "name": "PVC Blanco 1mm", "thickness": 1, "color": "#f5f5f0", "profile": "flat"},
    {"id": "pvc-roble-catedral-1", "name": "PVC Roble Catedral 1mm", "thickness": 1, "color": "#b98e5e", "profile": "flat"},
    {"id": "pvc-negro-1", "name": "PVC Negro 1mm", "thickness": 1, "color": "#1a1a1a", "profile": "flat"},
    {"id": "abs-italian-noce-2", "name": "ABS Italian Noce 2mm", "thickness": 2, "color": "#8b5e3c", "profile": "flat"},
]

AUTO_HARDWARE = [
    {"name": "Bisagra cazoleta 35mm", "unit": "unidad"},
    {"name": "Tirador barra 128mm", "unit": "unidad"},
    {"name": "Sistema push open (cajón)", "unit": "unidad"},
    {"name": "Guía telescópica", "unit": "par"},
    {"name": "Guía oculta bajo cajón", "unit": "par"},
    {"name": "Guía oculta bajo cajón con expulsor", "unit": "par"},
    {"name": "Tornillo confirmat 7×50mm", "unit": "unidad"},
    {"name": "Pata regulable 100mm", "unit": "unidad"},
    {"name": "Pata caño cuadrado de hierro", "unit": "unidad"},
    {"name": "Pata caño redondo de hierro", "unit": "unidad"},
    {"name": "Riel superior corrediza", "unit": "metro"},
    {"name": "Riel superior corrediza c/freno", "unit": "metro"},
    {"name": "Riel inferior guía", "unit": "metro"},
    {"name": "Rodamiento puerta corrediza", "unit": "unidad"},
    {"name": "Perfil tirador U/gola aluminio", "unit": "metro"},
    {"name": "Perfil tirador p/ placa 15mm", "unit": "metro"},
    {"name": "Perfil tirador p/ placa 18mm", "unit": "metro"},
    {"name": "Perfil tirador Versatile", "unit": "metro"},
    {"name": "Mesada de granito", "unit": "m²"},
    {"name": "Caño estructural de hierro", "unit": "metro"},
    {"name": "Banqueta alta", "unit": "unidad"},
    {"name": "Tira LED 12V", "unit": "metro"},
    {"name": "Perfil de aluminio LED con ala", "unit": "metro"},
    {"name": "Perfil de aluminio LED sin ala", "unit": "metro"},
    {"name": "Fuente LED 12V", "unit": "unidad"},
    {"name": "Pistón / compás para puerta abatible", "unit": "unidad"},
    {"name": "Bisagra gran apertura 160° (codo curvo)", "unit": "unidad"},
    {"name": "Bisagra doble de unión (puerta en L)", "unit": "unidad"},
    {"name": "Escuadra metálica (angulito)", "unit": "unidad"},
]

PRICE_KINDS = ("boards", "canto", "hardware")


def merge_defaults(current: dict, patch: dict) -> dict:
    """Une un cambio parcial a la configuración de cuenta. Los precios se unen por
    tipo (boards/canto/hardware) y un precio vacío/None lo borra (vuelve al del
    catálogo). El resto de las claves se reemplaza."""
    out = {**(current or {}), **{k: v for k, v in patch.items() if k != "prices"}}
    prices = {k: dict(((current or {}).get("prices") or {}).get(k) or {}) for k in PRICE_KINDS}
    for kind, values in (patch.get("prices") or {}).items():
        if kind not in PRICE_KINDS or not isinstance(values, dict):
            continue
        for name, value in values.items():
            if value is None or value == "":
                prices[kind].pop(name, None)
            else:
                prices[kind][name] = value
    out["prices"] = prices
    return out
