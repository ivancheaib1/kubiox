import uuid
from datetime import datetime

from typing import Any

from sqlalchemy import Boolean, Integer, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Partner(Base):
    """Empresas con las que Kubiox trabaja directamente (vendedores de placas,
    servicios de corte, herrajes, accesorios). Se muestran en la landing (carrusel
    de logos), en el footer y en /partners. Se editan en Admin → Partners."""
    __tablename__ = "partners"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    url: Mapped[str] = mapped_column(String(500), nullable=False, server_default="")
    description: Mapped[str] = mapped_column(Text, nullable=False, server_default="")
    category: Mapped[str] = mapped_column(String(30), nullable=False, server_default="placas")
    logo_key: Mapped[str | None] = mapped_column(String(300))
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    # Proveedor aliado: recibe pedidos de los carpinteros (cortes, mecanizado, ferretería)
    # y tiene su propio panel. orders_email: a dónde avisar de cada pedido nuevo.
    orders_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    orders_email: Mapped[str] = mapped_column(String(255), nullable=False, server_default="")
    # Lista de precios para la cotización automática de los pedidos (services/order_quote.py).
    prices: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    # Rubros (varios): placas, corte, tapacantos, herrajes, flete… `category` queda como el principal.
    categories: Mapped[list[str]] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    # Perfiles de exportación propios para sus máquinas (services/machine_export.py).
    export_profiles: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    # CRM del proveedor sobre sus clientes: {owner_id: {notes, tag, next_contact, updated_at}}.
    crm: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    # Partner oficial de un país (ISO, 2 letras): sus precios son los únicos que ven las
    # cuentas de ese país y sus pedidos van a él (services/official_prices.py).
    official_country: Mapped[str | None] = mapped_column(String(2))
    created_at: Mapped[datetime] = mapped_column(server_default=text("CURRENT_TIMESTAMP"))
    updated_at: Mapped[datetime] = mapped_column(server_default=text("CURRENT_TIMESTAMP"))
