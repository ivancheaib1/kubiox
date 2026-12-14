from sqlalchemy import Boolean, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class PlatformSettings(Base):
    """Fila única (mismo patrón que BillingSettings) con ajustes globales de
    la plataforma que no son de facturación — hoy solo el modo invitación."""

    __tablename__ = "platform_settings"

    id: Mapped[bool] = mapped_column(Boolean, primary_key=True, default=True)
    invite_only_enabled: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
