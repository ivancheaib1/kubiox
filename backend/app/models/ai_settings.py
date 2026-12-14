from datetime import datetime

from sqlalchemy import Boolean, Integer, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class AiSettings(Base):
    """Configuración del diseñador con IA (una sola fila, id = TRUE). Se edita en
    el panel admin → IA. La clave de la API nunca se devuelve completa."""
    __tablename__ = "ai_settings"

    id: Mapped[bool] = mapped_column(Boolean, primary_key=True, default=True)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    api_key: Mapped[str] = mapped_column(Text, nullable=False, server_default="")
    model: Mapped[str] = mapped_column(String(100), nullable=False, server_default="claude-sonnet-5-5")
    daily_limit: Mapped[int] = mapped_column(Integer, nullable=False, server_default="30")
    updated_at: Mapped[datetime] = mapped_column(server_default=text("CURRENT_TIMESTAMP"))
