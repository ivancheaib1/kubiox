"""Placas de MAVEQ S.A. precargadas en el catálogo de materiales de Kubiox.

El código del catálogo es "MV-<código MAVEQ>": así el carpintero elige directamente
la placa del distribuidor (con su color) y el pedido sale con el código que lee su
Corte Certo sin cargar nada a mano.
(código MAVEQ, nombre, espesor mm, color, tipo, veta)
"""

MAVEQ_BOARDS = [
    ("1", "MDF Blanco Alto Brillo 18mm (Eucatex)", 18, "#FAFAF7", "mdf", False),
    ("2", "MDP Blanco 18mm (Berneck)", 18, "#F5F5F0", "melamina", False),
    ("21", "MDP Gris Cubanita 18mm (Egger)", 18, "#8E9091", "melamina", False),
    ("1001", "MDP Blanco Tx 15mm (Berneck)", 15, "#F5F5F0", "melamina", False),
    ("1002", "MDP Blanco Tx 18mm (Berneck)", 18, "#F5F5F0", "melamina", False),
    ("1003", "MDP Nogal Sevilha 18mm", 18, "#7A5236", "melamina", True),
    ("1004", "MDP Carvalho Treviso 18mm", 18, "#B98E5E", "melamina", True),
    ("1005", "MDP Italian Noce 18mm", 18, "#8B5E3C", "melamina", True),
    ("1008", "HDF Natural 2.8mm (Berneck)", 2.8, "#C9A47A", "mdf", False),
    ("1009", "HDF Natural 6mm (Berneck)", 6, "#C9A47A", "mdf", False),
    ("1010", "MDF Natural 9mm (Berneck)", 9, "#D2B48C", "mdf", False),
    ("1011", "MDF Natural 12mm (Berneck)", 12, "#D2B48C", "mdf", False),
    ("1012", "MDF Natural 15mm", 15, "#D2B48C", "mdf", False),
    ("1013", "MDF Natural 18mm (Berneck)", 18, "#D2B48C", "mdf", False),
    ("1014", "HDF Blanco Tx 6mm (Berneck)", 6, "#F1F1EC", "mdf", False),
    ("1018", "MDF Blanco 15mm 2 caras (Berneck)", 15, "#F7F7F2", "mdf", False),
    ("1019", "MDF Blanco 18mm 1 cara (Berneck)", 18, "#F7F7F2", "mdf", False),
    ("1020", "MDF Blanco 18mm 2 caras (Berneck)", 18, "#F7F7F2", "mdf", False),
    ("1031", "MDP Blanco 25mm (Egger)", 25, "#F5F5F0", "melamina", False),
    ("1047", "MDP Negro Tx 15mm", 15, "#1A1A1A", "melamina", False),
    ("1048", "MDP Negro Tx 18mm", 18, "#1A1A1A", "melamina", False),
    ("1051", "MDP Nogal Turin 18mm", 18, "#5E3F2A", "melamina", True),
    ("1058", "HDF Italian Noce 6mm 1 cara", 6, "#8B5E3C", "mdf", True),
    ("1066", "MDP Dakota 18mm", 18, "#A57B52", "melamina", True),
    ("1067", "MDP Peroba 18mm", 18, "#B07A4F", "melamina", True),
]


def seed_rows() -> list[dict]:
    return [
        {"code": f"MV-{c}", "name": f"{n} · MAVEQ {c}", "t": t, "color": col, "type": typ, "grain": g}
        for c, n, t, col, typ, g in MAVEQ_BOARDS
    ]
