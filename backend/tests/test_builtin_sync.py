import re
from pathlib import Path

from app.core.builtin_catalog import AUTO_HARDWARE


def test_ferreteria_igual_que_el_editor():
    """La lista del servidor (panel web) tiene que coincidir con HARDWARE_DEFS del editor."""
    bom = Path(__file__).resolve().parents[2] / "pwa" / "src" / "engine" / "BOM.js"
    if not bom.exists():  # en el contenedor del backend solo está /app
        return
    names = re.findall(r"\{ prefix: '[A-Z]', name: '([^']+)'", bom.read_text(encoding="utf-8"))
    assert names == [h["name"] for h in AUTO_HARDWARE]
