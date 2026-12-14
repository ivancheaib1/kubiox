"""Plantillas de los correos de Kubiox. Cada función devuelve (asunto, texto, html):
el texto es la versión simple (clientes de correo sin HTML) y el html la versión
con la marca. Los datos que vienen de usuarios o del admin se escapan siempre."""

from decimal import Decimal
from html import escape

from app.services.email import app_link

BRAND = "#f15b28"
INK = "#1a1a1a"


def _money_usd(v) -> str:
    return f"USD {Decimal(v):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def _money_gs(v) -> str:
    return f"Gs. {int(round(Decimal(v))):,}".replace(",", ".")


def _wa_link(number: str | None, text: str = "") -> str:
    digits = "".join(ch for ch in (number or "") if ch.isdigit())
    if not digits:
        return ""
    from urllib.parse import quote
    return f"https://wa.me/{digits}" + (f"?text={quote(text)}" if text else "")


def _layout(title: str, body_html: str, cta: tuple[str, str] | None = None, footer: str = "") -> str:
    button = (
        f'<p style="margin:28px 0 8px"><a href="{escape(cta[1])}" style="background:{BRAND};color:#fff;'
        f'text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;display:inline-block">{escape(cta[0])}</a></p>'
        if cta else ""
    )
    return f"""<!doctype html><html><body style="margin:0;padding:0;background:#f7f6f2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f6f2;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e6e3dc;border-radius:12px">
<tr><td style="padding:22px 28px;border-bottom:3px solid {BRAND}">
<span style="font:800 20px/1 Arial,Helvetica,sans-serif;color:{INK}">● Kubiox</span></td></tr>
<tr><td style="padding:26px 28px;font:15px/1.55 Arial,Helvetica,sans-serif;color:{INK}">
<h1 style="margin:0 0 14px;font-size:21px">{escape(title)}</h1>
{body_html}
{button}
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #eee;font:12px/1.5 Arial,Helvetica,sans-serif;color:#8a877f">
{footer or 'Kubiox · Diseño de muebles a medida en 3D · <a href="https://kubiox.com" style="color:#8a877f">kubiox.com</a>'}
</td></tr></table></td></tr></table></body></html>"""


def _p(text: str) -> str:
    return f'<p style="margin:0 0 12px">{text}</p>'


def welcome(name: str | None) -> tuple[str, str, str]:
    hi = f"Hola {name}," if name else "Hola,"
    subject = "¡Bienvenido a Kubiox!"
    text = (f"{hi}\n\nTu cuenta en Kubiox ya está creada.\n\n"
            f"El siguiente paso es elegir tu plan para empezar a diseñar: {app_link('/me/plan')}\n\n"
            "Con Kubiox diseñás muebles a medida en 3D, sacás la lista de cortes y el presupuesto al instante.\n\n"
            "Cualquier consulta, respondé este correo.\n\nEl equipo de Kubiox")
    html = _layout("¡Bienvenido a Kubiox!",
                   _p(escape(hi)) + _p("Tu cuenta ya está creada.") +
                   _p("Con Kubiox diseñás muebles a medida en 3D y obtenés la lista de cortes, los planos y el presupuesto al instante.") +
                   _p("El siguiente paso es <b>elegir tu plan</b> para empezar a diseñar."),
                   cta=("Elegir mi plan", app_link("/me/plan")))
    return subject, text, html


def payment_instructions(name: str | None, plan_name: str, method_label: str, method_code: str,
                         amount_usd, amount_gs, transfer_instructions: str, whatsapp: str, sales_email: str) -> tuple[str, str, str]:
    hi = f"Hola {name}," if name else "Hola,"
    subject = f"Tu solicitud del plan {plan_name} — cómo completar el pago"
    amount = _money_usd(amount_usd) + (f" (≈ {_money_gs(amount_gs)})" if amount_gs else "")
    is_transfer = method_code == "transfer"
    bank = (transfer_instructions or "").strip()
    wa = _wa_link(whatsapp, f"Hola Kubiox, envío el comprobante del plan {plan_name}")
    steps_txt = []
    if is_transfer:
        steps_txt.append(f"1. Transferí {amount}" + (" a esta cuenta:\n" + bank if bank else "."))
    else:
        steps_txt.append(f"1. Coordiná con nosotros la entrega del efectivo ({amount}).")
    steps_txt.append(f"2. Enviá la captura del comprobante: subila en {app_link('/me/plan')}, respondé este correo"
                     + (f" o mandala por WhatsApp: {wa}" if wa else "") + ".")
    steps_txt.append("3. Lo aprobamos en el día (máximo 24 hs) y tu cuenta se habilita con el plan elegido.")
    text = (f"{hi}\n\nRecibimos tu solicitud del plan {plan_name}.\n\nForma de pago: {method_label}\nMonto: {amount}\n\n"
            + "\n\n".join(steps_txt) + f"\n\nConsultas: {sales_email}" + (f" · WhatsApp {wa}" if wa else "")
            + "\n\nEl equipo de Kubiox")
    bank_html = (f'<div style="margin:8px 0 4px;padding:12px 14px;background:#f7f6f2;border-left:3px solid {BRAND};'
                 f'border-radius:6px;white-space:pre-line;font-family:Consolas,Menlo,monospace;font-size:14px">{escape(bank)}</div>'
                 if (is_transfer and bank) else "")
    step1 = (f"<b>Transferí {escape(amount)}</b>" + (" a esta cuenta:" if bank_html else ".") + bank_html
             if is_transfer else f"<b>Coordiná con nosotros la entrega del efectivo</b> ({escape(amount)}).")
    step2 = ("<b>Enviá la captura del comprobante:</b> subila en tu panel (botón abajo), respondé este correo"
             + (f' o mandala por <a href="{escape(wa)}" style="color:{BRAND}">WhatsApp</a>' if wa else "") + ".")
    step3 = "<b>Lo aprobamos en el día</b> (máximo 24 hs) y tu cuenta se habilita con el plan elegido."
    html = _layout(f"Tu solicitud del plan {plan_name}",
                   _p(escape(hi)) + _p(f"Recibimos tu solicitud. Forma de pago: <b>{escape(method_label)}</b>.") +
                   f'<ol style="margin:0 0 4px;padding-left:20px"><li style="margin-bottom:12px">{step1}</li>'
                   f'<li style="margin-bottom:12px">{step2}</li><li>{step3}</li></ol>',
                   cta=("Subir el comprobante", app_link("/me/plan")),
                   footer=f"¿Dudas? Escribinos a <a href=\"mailto:{escape(sales_email)}\" style=\"color:#8a877f\">{escape(sales_email)}</a>"
                          + (f' o por <a href="{escape(wa)}" style="color:#8a877f">WhatsApp</a>' if wa else "") + ".")
    return subject, text, html


def payment_approved(name: str | None, plan_name: str) -> tuple[str, str, str]:
    hi = f"Hola {name}," if name else "Hola,"
    subject = "¡Tu pago fue aprobado! Tu cuenta Kubiox está activa"
    text = (f"{hi}\n\nConfirmamos tu pago y tu plan {plan_name} ya está activo.\n\nEntrá a tu panel: {app_link('/me')}\n\n"
            "Gracias por confiar en Kubiox.")
    html = _layout("¡Tu cuenta está activa!",
                   _p(escape(hi)) + _p(f"Confirmamos tu pago y tu plan <b>{escape(plan_name)}</b> ya está activo.") +
                   _p("Ya podés diseñar tus muebles, sacar listas de corte y presupuestos."),
                   cta=("Entrar a Kubiox", app_link("/me")))
    return subject, text, html


def payment_rejected(name: str | None) -> tuple[str, str, str]:
    hi = f"Hola {name}," if name else "Hola,"
    subject = "No pudimos confirmar tu pago en Kubiox"
    text = (f"{hi}\n\nNo pudimos confirmar el pago de tu solicitud de plan. Si ya transferiste, respondé este correo "
            f"con el comprobante o volvé a pedirlo desde {app_link('/me/plan')}.")
    html = _layout("No pudimos confirmar tu pago",
                   _p(escape(hi)) + _p("No pudimos confirmar el pago de tu solicitud de plan.") +
                   _p("Si ya transferiste, respondé este correo con el comprobante o volvé a pedirlo desde tu panel."),
                   cta=("Ir a Mi Plan", app_link("/me/plan")))
    return subject, text, html


def sales_notice(title: str, lines: list[str], link_path: str = "/admin/payments") -> tuple[str, str, str]:
    """Aviso interno para ventas (nueva solicitud, comprobante recibido...)."""
    text = "\n".join(lines) + f"\n\nRevisalo en: {app_link(link_path)}"
    html = _layout(title, "".join(_p(escape(l)) for l in lines), cta=("Abrir en el panel", app_link(link_path)))
    return title, text, html


def _fecha(dt) -> str:
    meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
             "septiembre", "octubre", "noviembre", "diciembre"]
    return f"{dt.day} de {meses[dt.month - 1]} de {dt.year}"


def _bank_block(transfer_instructions: str) -> tuple[str, str]:
    bank = (transfer_instructions or "").strip()
    if not bank:
        return "", ""
    html = (f'<div style="margin:8px 0 12px;padding:12px 14px;background:#f7f6f2;border-left:3px solid {BRAND};'
            f'border-radius:6px;white-space:pre-line;font-family:Consolas,Menlo,monospace;font-size:14px">{escape(bank)}</div>')
    return "\n" + bank + "\n", html


def renewal_reminder(name: str | None, plan_name: str, ends_at, amount_usd, amount_gs,
                     transfer_instructions: str, sales_email: str) -> tuple[str, str, str]:
    """3 días antes del vencimiento (planes que se pagan por transferencia/efectivo)."""
    hi = f"Hola {name}," if name else "Hola,"
    amount = _money_usd(amount_usd) + (f" (≈ {_money_gs(amount_gs)})" if amount_gs else "")
    bank_txt, bank_html = _bank_block(transfer_instructions)
    subject = f"Tu plan {plan_name} se renueva el {_fecha(ends_at)}"
    text = (f"{hi}\n\nTu plan {plan_name} vence el {_fecha(ends_at)}. Para seguir usando Kubiox sin cortes, "
            f"pagá {amount} antes de esa fecha." + (f"\n\nDatos para transferir:{bank_txt}" if bank_txt else "") +
            f"\nDespués subí el comprobante en {app_link('/me/plan')} o respondé este correo.\n\n"
            f"Si no querés renovar, podés dar de baja el plan desde Mi Plan: no se te cobra nada más.\n\nConsultas: {sales_email}")
    html = _layout(f"Tu plan se renueva el {_fecha(ends_at)}",
                   _p(escape(hi)) + _p(f"Tu plan <b>{escape(plan_name)}</b> vence el <b>{_fecha(ends_at)}</b>. "
                                      f"Para seguir sin cortes, pagá <b>{escape(amount)}</b> antes de esa fecha.") +
                   (_p("Datos para transferir:") + bank_html if bank_html else "") +
                   _p("Después subí el comprobante en Mi Plan o respondé este correo.") +
                   _p('<span style="color:#8a877f">Si no querés renovar, dá de baja el plan desde Mi Plan: no se te cobra nada más.</span>'),
                   cta=("Ir a Mi Plan", app_link("/me/plan")))
    return subject, text, html


def renewal_due(name: str | None, plan_name: str, amount_usd, amount_gs, grace_until,
                transfer_instructions: str, sales_email: str, first_charge: bool = False) -> tuple[str, str, str]:
    """El día del cobro: queda un pago pendiente con margen hasta grace_until."""
    hi = f"Hola {name}," if name else "Hola,"
    amount = _money_usd(amount_usd) + (f" (≈ {_money_gs(amount_gs)})" if amount_gs else "")
    bank_txt, bank_html = _bank_block(transfer_instructions)
    what = "Terminó tu período de prueba" if first_charge else "Llegó la fecha de renovación de tu plan"
    subject = f"Pago pendiente de tu plan {plan_name} — tenés hasta el {_fecha(grace_until)}"
    text = (f"{hi}\n\n{what} {plan_name}. Para seguir usando Kubiox, pagá {amount} antes del {_fecha(grace_until)}; "
            f"si no, el acceso se suspende (tus proyectos no se borran)." + (f"\n\nDatos para transferir:{bank_txt}" if bank_txt else "") +
            f"\nSubí el comprobante en {app_link('/me/plan')} o respondé este correo.\n\nConsultas: {sales_email}")
    html = _layout("Tenés un pago pendiente",
                   _p(escape(hi)) + _p(f"{what} <b>{escape(plan_name)}</b>. Para seguir usando Kubiox, pagá "
                                      f"<b>{escape(amount)}</b> antes del <b>{_fecha(grace_until)}</b>.") +
                   (_p("Datos para transferir:") + bank_html if bank_html else "") +
                   _p("Si no se paga a tiempo, el acceso se suspende hasta que pagues. Tus proyectos y datos no se borran."),
                   cta=("Subir el comprobante", app_link("/me/plan")))
    return subject, text, html


def account_suspended(name: str | None, plan_name: str) -> tuple[str, str, str]:
    hi = f"Hola {name}," if name else "Hola,"
    subject = "Tu acceso a Kubiox está suspendido"
    text = (f"{hi}\n\nNo recibimos el pago de tu plan {plan_name} a tiempo, así que el acceso quedó suspendido. "
            f"Tus proyectos y datos siguen guardados: pagá desde {app_link('/me/plan')} y se reactiva.")
    html = _layout("Tu acceso está suspendido",
                   _p(escape(hi)) + _p(f"No recibimos el pago de tu plan <b>{escape(plan_name)}</b> a tiempo, así que el acceso quedó suspendido.") +
                   _p("Tus proyectos y datos siguen guardados. Pagá y se reactiva."),
                   cta=("Reactivar mi plan", app_link("/me/plan")))
    return subject, text, html


def cancel_scheduled(name: str | None, plan_name: str, ends_at, trial: bool = False) -> tuple[str, str, str]:
    hi = f"Hola {name}," if name else "Hola,"
    subject = "Confirmamos la baja de tu plan Kubiox"
    when = (f"Tu prueba sigue hasta el {_fecha(ends_at)} y no se te va a cobrar nada." if trial
            else f"Podés seguir usando Kubiox hasta el {_fecha(ends_at)} y no se te cobra nada más.")
    text = f"{hi}\n\nRecibimos la baja de tu plan {plan_name}. {when}\n\nSi cambiás de idea, reactivalo desde {app_link('/me/plan')}."
    html = _layout("Confirmamos la baja",
                   _p(escape(hi)) + _p(f"Recibimos la baja de tu plan <b>{escape(plan_name)}</b>.") + _p(escape(when)) +
                   _p("Si cambiás de idea antes de esa fecha, podés seguir con tu plan desde Mi Plan."),
                   cta=("Ir a Mi Plan", app_link("/me/plan")))
    return subject, text, html


def plan_ended(name: str | None, plan_name: str) -> tuple[str, str, str]:
    hi = f"Hola {name}," if name else "Hola,"
    subject = "Tu plan Kubiox terminó"
    text = (f"{hi}\n\nTu plan {plan_name} terminó, como lo pediste. Tus proyectos quedan guardados: "
            f"si volvés, elegí un plan en {app_link('/me/plan')}.\n\nGracias por usar Kubiox.")
    html = _layout("Tu plan terminó",
                   _p(escape(hi)) + _p(f"Tu plan <b>{escape(plan_name)}</b> terminó, como lo pediste.") +
                   _p("Tus proyectos quedan guardados. Si volvés, elegí un plan y seguís donde lo dejaste."),
                   cta=("Ver planes", app_link("/me/plan")))
    return subject, text, html


def order_received(partner_name: str, number: int, shop: str, project: str, lines: list[str]) -> tuple[str, str, str]:
    """Al proveedor: llegó un pedido nuevo de un carpintero."""
    subject = f"Pedido N° {number} de {shop} — {project}"
    body = [f"{shop} te mandó un pedido por Kubiox.", f"Proyecto: {project}", *lines]
    text = "\n".join(body) + f"\n\nVer el pedido: {app_link('/proveedor/pedidos')}"
    html = _layout(f"Nuevo pedido N° {number}", "".join(_p(escape(l)) for l in body),
                   cta=("Ver el pedido", app_link("/proveedor/pedidos")),
                   footer=escape(f"Recibido por {partner_name} a través de Kubiox."))
    return subject, text, html


def order_status(name: str | None, partner_name: str, number: int, project: str, status_label: str, extra: list[str]) -> tuple[str, str, str]:
    """Al carpintero: el proveedor cambió el estado de su pedido."""
    hi = f"Hola {name}," if name else "Hola,"
    subject = f"Tu pedido N° {number} a {partner_name}: {status_label}"
    body = [hi, f"Tu pedido N° {number} ({project}) a {partner_name} ahora está: {status_label}.", *extra]
    text = "\n".join(body) + f"\n\nVer tus pedidos: {app_link('/me/pedidos')}"
    html = _layout(f"Pedido N° {number}: {status_label}", "".join(_p(escape(l)) for l in body),
                   cta=("Ver mis pedidos", app_link("/me/pedidos")))
    return subject, text, html
