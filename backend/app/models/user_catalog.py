import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import ForeignKey, text
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class UserCatalog(Base):
    """Catálogo propio de cada cuenta: tableros, tapacantos, ferretería y módulos
    creados por el usuario. Antes vivían solo en el IndexedDB del navegador y se
    perdían al cambiar de navegador/dispositivo o al borrar los datos del sitio."""
    __tablename__ = "user_catalogs"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    data: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    updated_at: Mapped[datetime] = mapped_column(server_default=text("CURRENT_TIMESTAMP"))
