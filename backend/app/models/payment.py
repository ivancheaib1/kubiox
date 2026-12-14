import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import String, Numeric, ForeignKey, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    subscription_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("subscriptions.id"))
    amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), server_default="USD")
    # Código de app.core.payment_methods usado para este pago (stripe/transfer/cash/paypal/2checkout).
    payment_method: Mapped[str] = mapped_column(String(50), server_default="stripe")
    # Plan.code al que corresponde este pago — para métodos manuales (transferencia/
    # efectivo) es lo único que permite, al confirmar el pago a mano, saber qué plan
    # asignarle al usuario (no hay Subscription todavía en el momento del pending).
    plan_code: Mapped[str | None] = mapped_column(String(50))
    status: Mapped[str] = mapped_column(String(50), server_default="pending")
    paid_at: Mapped[datetime | None] = mapped_column()
    stripe_payment_intent_id: Mapped[str | None] = mapped_column(String(255))
    invoice_url: Mapped[str | None] = mapped_column(String(500))
    # Captura del comprobante (transferencia/efectivo) subida por el usuario, en MinIO.
    proof_key: Mapped[str | None] = mapped_column(String(500))
    proof_uploaded_at: Mapped[datetime | None] = mapped_column()
    # 'initial' = alta de un plan · 'renewal' = cobro del mes siguiente (lo genera services/billing.py)
    kind: Mapped[str] = mapped_column(String(20), nullable=False, server_default="initial")
    due_at: Mapped[datetime | None] = mapped_column()
    created_at: Mapped[datetime] = mapped_column(server_default=text("CURRENT_TIMESTAMP"))
