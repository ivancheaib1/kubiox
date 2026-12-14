import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import ForeignKey, Identity, Integer, Numeric, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class SupplierOrder(Base):
    """Pedido que un carpintero le manda a un proveedor aliado (partner con
    pedidos habilitados, p. ej. Maveq S.A.): cortes, cantos, mecanización y
    ferretería de un proyecto. El proveedor solo ve los pedidos que le mandan.
    Los archivos (CSV de corte/mecanizado, CSV de Corte Certo, lista de materiales,
    dibujo del proyecto y PDF) quedan en MinIO."""
    __tablename__ = "supplier_orders"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    number: Mapped[int] = mapped_column(Integer, Identity(), unique=True)
    partner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("partners.id", ondelete="CASCADE"), index=True)
    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)  # cuenta del carpintero
    sender_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    project_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("projects.id", ondelete="SET NULL"))
    project_name: Mapped[str] = mapped_column(String(255), nullable=False, server_default="")
    status: Mapped[str] = mapped_column(String(20), nullable=False, server_default="enviado")
    note: Mapped[str] = mapped_column(Text, nullable=False, server_default="")
    delivery: Mapped[str] = mapped_column(String(20), nullable=False, server_default="retiro")
    delivery_address: Mapped[str] = mapped_column(String(500), nullable=False, server_default="")
    contact_phone: Mapped[str] = mapped_column(String(50), nullable=False, server_default="")
    supplier_note: Mapped[str] = mapped_column(Text, nullable=False, server_default="")
    quote_amount: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    currency: Mapped[str] = mapped_column(String(10), nullable=False, server_default="Gs")
    summary: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    csv_key: Mapped[str | None] = mapped_column(String(300))
    pdf_key: Mapped[str | None] = mapped_column(String(300))
    # Archivos extra: {"corte_certo": key, "materiales": key, "imagen": key}
    files: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    # Partidas que el proveedor ve, edita y cotiza (ver services/order_quote.py).
    items: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    history: Mapped[list[Any]] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    created_at: Mapped[datetime] = mapped_column(server_default=text("CURRENT_TIMESTAMP"))
    updated_at: Mapped[datetime] = mapped_column(server_default=text("CURRENT_TIMESTAMP"))
