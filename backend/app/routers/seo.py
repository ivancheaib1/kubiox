"""Contenido para buscadores y motores de IA (GEO).

/llms.txt (https://llmstxt.org): resumen en Markdown de qué es Kubiox, para quién,
qué hace, planes y precios ACTUALES (salen de la base, lo que carga el admin),
cómo se paga y cómo contactar. nginx sirve https://kubiox.com/llms.txt desde acá."""

from decimal import Decimal

from fastapi import APIRouter, Depends
from fastapi.responses import PlainTextResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.countries import COUNTRIES
from app.core.dependencies import get_db
from app.core.payment_methods import PAYMENT_METHODS
from app.models.plan import Plan, BillingSettings

router = APIRouter(prefix="/api/v1/seo", tags=["seo"])


def _gs(v) -> str:
    return f"Gs. {int(round(Decimal(v))):,}".replace(",", ".")


@router.get("/llms.txt", response_class=PlainTextResponse)
async def llms_txt(db: AsyncSession = Depends(get_db)):
    billing = await db.get(BillingSettings, True)
    rate = billing.usd_to_gs_rate if billing else Decimal("0")
    plans = list(await db.scalars(select(Plan).where(Plan.active, Plan.show_on_landing).order_by(Plan.sort_order)))
    names = {c["code"]: c["name"] for c in COUNTRIES}
    countries = ", ".join(names.get(c, c) for c in (billing.available_countries if billing else ["PY"])) or "Paraguay"
    methods = ", ".join(m["label"] for m in PAYMENT_METHODS if m["implemented"])
    soon = ", ".join(m["label"] for m in PAYMENT_METHODS if not m["implemented"])

    lines = [
        "# Kubiox",
        "",
        "> Kubiox es un software web de diseño de muebles a medida en 3D para carpinterías y fábricas de muebles. "
        "Se diseña el mueble en 3D y se obtiene al instante la lista de cortes, el plano de corte optimizado de cada "
        "placa, los planos de armado, las etiquetas de piezas y el presupuesto para el cliente.",
        "",
        f"Disponible en: {countries}. Idioma: español. Sitio: https://kubiox.com · Editor: https://app.kubiox.com",
        "",
        "## Para quién es",
        "",
        "- Carpinterías, mueblerías y fábricas de muebles a medida (melamina, MDF, madera).",
        "- Carpinteros independientes que necesitan presupuestar y cortar rápido y sin errores.",
        "- Equipos de taller (planes con varios usuarios).",
        "",
        "## Qué hace",
        "",
        "- Diseño 3D paramétrico: bajo mesadas, alacenas, placares, cajoneras, escritorios, estanterías y piezas libres.",
        "- Lista de cortes con tapacantos (cantos) y veta, lista para el aserradero o la seccionadora.",
        "- Optimización del corte de placas: cuántas placas comprar y cómo cortar cada una.",
        "- Planos de armado con las piezas numeradas y etiquetas para pegar en cada pieza.",
        "- Presupuesto para el cliente en PDF (una página, sin detalle de materiales) y presupuesto detallado.",
        "- Catálogo propio de placas, tapacantos y herrajes con precios.",
        "- CRM (planes superiores): embudo de ventas, seguimientos, historial de contacto y cobros/señas.",
        "- Funciona en el navegador (PC, tablet, celular), se instala como app y trabaja sin internet en el taller.",
        "",
        "## Planes y precios (mensuales)",
        "",
    ]
    if plans:
        for p in plans:
            price = f"USD {p.price_usd}" + (f" (≈ {_gs(p.price_usd * rate)})" if rate else "")
            extra = []
            extra.append("clientes ilimitados" if p.max_clients is None else f"hasta {p.max_clients} clientes")
            if getattr(p, "max_projects_per_client", None):
                extra.append("1 proyecto por cliente" if p.max_projects_per_client == 1 else f"{p.max_projects_per_client} proyectos por cliente")
            if p.max_team_users and p.max_team_users > 1:
                extra.append(f"hasta {p.max_team_users} usuarios")
            if getattr(p, "crm_enabled", False):
                extra.append("incluye CRM")
            lines.append(f"- **{p.name}** — {price} por mes · {', '.join(extra)}")
            for f in (p.features or [])[:8]:
                lines.append(f"  - {f}")
    else:
        lines.append("- Ver planes vigentes en https://kubiox.com/#planes")
    lines += [
        "",
        "## Cómo se contrata y se paga",
        "",
        f"- Formas de pago: {methods}." + (f" Próximamente: {soon}." if soon else ""),
        "- Se crea la cuenta, se elige el plan y se envía el comprobante; se aprueba en el día (máximo 24 horas).",
        "- El plan se renueva mes a mes. Se puede dar de baja cuando se quiera desde \"Mi Plan\": "
        "se usa hasta el fin del mes pagado y no se cobra nada más.",
        "",
        "## Contacto",
        "",
        f"- Ventas: {(billing.sales_email if billing else '') or 'ventas@kubiox.com'}",
    ]
    if billing and billing.whatsapp_number:
        lines.append(f"- WhatsApp: https://wa.me/{billing.whatsapp_number}")
    lines += [
        "- Tutoriales en video: https://www.youtube.com/@kubiox3d",
        "",
        "## Enlaces",
        "",
        "- [Inicio y planes](https://kubiox.com/)",
        "- [Crear una cuenta](https://kubiox.com/registro)",
        "- [Términos y Condiciones](https://kubiox.com/terminos)",
        "- [Política de Privacidad](https://kubiox.com/privacidad)",
        "- [Política de Reembolso](https://kubiox.com/reembolso)",
        "- [Política de Cookies](https://kubiox.com/cookies)",
        "",
    ]
    return PlainTextResponse("\n".join(lines), media_type="text/markdown; charset=utf-8",
                             headers={"Cache-Control": "public, max-age=3600"})
