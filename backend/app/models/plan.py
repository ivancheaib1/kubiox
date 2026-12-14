import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import String, Text, Numeric, Integer, Boolean, text
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Plan(Base):
    __tablename__ = "plans"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, server_default="")
    # Lista de features que se muestran como checks en la tabla de precios de la landing.
    features: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    # Códigos de app.core.payment_methods habilitados para este plan (ej. ["stripe","transfer"]).
    # Default ["stripe"] para no romper planes ya existentes (era el único método hasta ahora).
    enabled_payment_methods: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text('\'["transfer","cash"]\'::jsonb'))
    price_usd: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    max_clients: Mapped[int | None] = mapped_column(Integer)
    # Proyectos por cliente (None = sin límite). En el plan más chico es 1: cada
    # proyecto es de un cliente y cada cliente tiene su proyecto.
    max_projects_per_client: Mapped[int | None] = mapped_column(Integer)
    max_team_users: Mapped[int] = mapped_column(Integer, server_default="1")
    trial_days: Mapped[int] = mapped_column(Integer, server_default="0")
    checkout_enabled: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    # Visibilidad en la landing pública — independiente de "active" (que sigue
    # controlando si el plan es elegible desde el dashboard/Mi Plan). Un plan
    # puede estar activo (usable) pero oculto de la landing, o viceversa.
    show_on_landing: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    # Plan destacado como "Más elegido" en la landing (solo uno a la vez).
    featured: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    # El plan incluye el CRM (embudo, seguimientos, historial, cobros). Lo elige el admin en Planes.
    crm_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    # Diseñador con IA (Cocina con IA). De entrada solo Carpintería Pro; lo maneja el admin.
    ai_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    # Plan "por consulta" (checkout_enabled = False): texto en lugar del precio
    # (vacío = se muestra el precio) y botón de contacto que elige el admin:
    # canal "email" o "whatsapp", su texto y el destino (vacío = el de ventas).
    price_text: Mapped[str] = mapped_column(String(80), nullable=False, server_default="")
    contact_channel: Mapped[str] = mapped_column(String(20), nullable=False, server_default="email")
    contact_label: Mapped[str] = mapped_column(String(60), nullable=False, server_default="")
    contact_value: Mapped[str] = mapped_column(String(255), nullable=False, server_default="")
    sort_order: Mapped[int] = mapped_column(Integer, server_default="0")
    active: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(server_default=text("CURRENT_TIMESTAMP"))


class BillingSettings(Base):
    __tablename__ = "billing_settings"

    id: Mapped[bool] = mapped_column(Boolean, primary_key=True, default=True)
    usd_to_gs_rate: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    # Texto editable que se muestra arriba del precio en cada tarjeta de plan
    # de la landing (ej. "Disponible solo para Paraguay").
    availability_text: Mapped[str] = mapped_column(Text, nullable=False, server_default="Disponible solo para Paraguay")
    # Códigos ISO de app.core.countries en los que Kubiox funciona — arma la
    # respuesta de la FAQ "¿En qué países funciona Kubiox?" en la landing.
    available_countries: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text('\'["PY"]\'::jsonb'))
    # Contacto de ventas para pagos manuales: el WhatsApp también alimenta el
    # botón flotante del frontend. Solo se edita desde el panel admin.
    whatsapp_number: Mapped[str] = mapped_column(String(30), nullable=False, server_default="")
    sales_email: Mapped[str] = mapped_column(String(255), nullable=False, server_default="ventas@kubiox.com")
    # "¿Ya tenés carpintero?": a dónde escribe quien quiere contratar uno (vacío = whatsapp_number).
    carpenter_whatsapp: Mapped[str] = mapped_column(String(30), nullable=False, server_default="")
    # Lista de carpinteros para "No tengo carpintero": [{name, city, whatsapp}].
    carpenters: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    # Datos bancarios que se le muestran al usuario cuando elige transferencia.
    transfer_instructions: Mapped[str] = mapped_column(Text, nullable=False, server_default="")
