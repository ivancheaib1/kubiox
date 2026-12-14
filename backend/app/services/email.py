"""Envío de correos por SMTP (Brevo en producción: smtp-relay.brevo.com:587).

Sin SMTP configurado no se envía nada: el correo se registra en el log, así en
desarrollo no hace falta una cuenta. Los envíos nunca rompen la operación que
los dispara (un error de correo se registra y sigue)."""

import asyncio
import logging
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr, parseaddr

from app.config import settings

log = logging.getLogger("kubiox.email")


def is_configured() -> bool:
    return bool(settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD)


def _send_sync(to: str, subject: str, text: str, reply_to: str | None = None, html: str | None = None) -> None:
    msg = EmailMessage()
    name, addr = parseaddr(settings.MAIL_FROM)
    msg["From"] = formataddr((name or "Kubiox", addr or settings.SMTP_USER))
    msg["To"] = to
    msg["Subject"] = subject
    if reply_to:
        msg["Reply-To"] = reply_to
    msg.set_content(text)
    if html:
        msg.add_alternative(html, subtype="html")
    if settings.SMTP_PORT == 465:
        with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, context=ssl.create_default_context(), timeout=20) as s:
            s.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            s.send_message(msg)
    else:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as s:
            s.starttls(context=ssl.create_default_context())
            s.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            s.send_message(msg)


async def send_email(to: str | None, subject: str, text: str, reply_to: str | None = None,
                     raise_errors: bool = False, html: str | None = None) -> bool:
    """Envía un correo (texto, y HTML si se pasa). Devuelve True si salió."""
    if not to:
        return False
    if not is_configured():
        log.warning("Correo no enviado (SMTP sin configurar) → %s: %s", to, subject)
        return False
    try:
        await asyncio.to_thread(_send_sync, to, subject, text, reply_to, html)
        return True
    except Exception as e:  # noqa: BLE001 — el correo nunca rompe la operación
        log.warning("No se pudo enviar el correo a %s (%s): %s", to, subject, e)
        if raise_errors:
            raise
        return False


def app_link(path: str) -> str:
    return f"{settings.PUBLIC_URL.rstrip('/')}{path}"


async def send_template(to: str | None, tpl: tuple[str, str, str], reply_to: str | None = None, raise_errors: bool = False) -> bool:
    """Envía una plantilla de app.services.email_templates: (asunto, texto, html)."""
    subject, text, html = tpl
    return await send_email(to, subject, text, reply_to=reply_to, raise_errors=raise_errors, html=html)
