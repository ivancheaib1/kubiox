import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, String, Numeric, ForeignKey, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Subscription(Base):
    __tablename__ = "subscriptions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    plan: Mapped[str] = mapped_column(String(50), nullable=False)
    price: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    currency: Mapped[str] = mapped_column(String(3), server_default="USD")
    status: Mapped[str] = mapped_column(String(50), server_default="active")
    starts_at: Mapped[datetime | None] = mapped_column()
    ends_at: Mapped[datetime | None] = mapped_column()
    stripe_subscription_id: Mapped[str | None] = mapped_column(String(255))
    # Ciclo de cobro (services/billing.py). status: trialing | active | past_due
    # (venció el período y hay un cobro pendiente: tiene acceso hasta grace_until)
    # | suspended (no pagó a tiempo, sin acceso) | canceled.
    billing_method: Mapped[str | None] = mapped_column(String(50))  # cómo se cobra la renovación
    cancel_at_period_end: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    canceled_at: Mapped[datetime | None] = mapped_column()
    grace_until: Mapped[datetime | None] = mapped_column()
    reminder_sent_for: Mapped[datetime | None] = mapped_column()  # ends_at del período ya avisado
    created_at: Mapped[datetime] = mapped_column(server_default=text("CURRENT_TIMESTAMP"))
