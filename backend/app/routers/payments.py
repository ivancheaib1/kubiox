import uuid
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, UploadFile
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_user
from app.core.exceptions import NotFoundError
from app.core.payment_methods import PAYMENT_METHODS_BY_CODE
from app.models.payment import Payment
from app.models.user import User
from app.models.plan import BillingSettings
from app.services import storage
from app.services import email_templates as tpl
from app.services.email import send_template

router = APIRouter(prefix="/api/v1/payments", tags=["payments"])

# Captura de pantalla de la transferencia o foto del recibo de efectivo.
_ALLOWED_PROOF_TYPES = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "application/pdf": "pdf"}
_MAX_PROOF_BYTES = 5 * 1024 * 1024  # 5MB
_UPLOAD_CHUNK_BYTES = 64 * 1024


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    amount: Decimal
    currency: str
    payment_method: str | None = None
    plan_code: str | None = None
    status: str
    paid_at: datetime | None
    invoice_url: str | None
    created_at: datetime


@router.get("/", response_model=list[PaymentOut])
async def my_payments(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.scalars(
        select(Payment).where(Payment.user_id == user.id).order_by(Payment.created_at.desc())
    )
    return list(result)


@router.post("/{payment_id}/proof")
async def upload_proof(
    payment_id: uuid.UUID,
    file: UploadFile,
    background: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """El usuario sube el comprobante de un pago manual pendiente; el admin lo
    ve en Pagos (GET /admin/payments/{id}/proof) antes de confirmarlo."""
    payment = await db.get(Payment, payment_id)
    if payment is None or payment.user_id != user.id:
        raise NotFoundError("Pago")
    if payment.status != "pending":
        raise HTTPException(status_code=409, detail="Ese pago ya no está pendiente")
    if PAYMENT_METHODS_BY_CODE.get(payment.payment_method, {}).get("kind") != "manual":
        raise HTTPException(status_code=422, detail="Ese pago no necesita comprobante")
    if file.content_type not in _ALLOWED_PROOF_TYPES:
        raise HTTPException(status_code=422, detail="Formato no soportado (PNG, JPEG, WEBP o PDF)")
    data = bytearray()
    while chunk := await file.read(_UPLOAD_CHUNK_BYTES):
        data.extend(chunk)
        if len(data) > _MAX_PROOF_BYTES:
            raise HTTPException(status_code=422, detail="El comprobante no puede superar 5MB")
    ext = _ALLOWED_PROOF_TYPES[file.content_type]
    old_key = payment.proof_key
    key = storage.upload_payment_proof(str(payment.id), bytes(data), file.content_type, ext)
    if old_key and old_key != key:
        try:
            storage.delete_object(old_key)
        except Exception:
            pass
    payment.proof_key = key
    payment.proof_uploaded_at = datetime.now(timezone.utc).replace(tzinfo=None)
    await db.commit()
    billing = await db.get(BillingSettings, True)
    background.add_task(send_template, (billing.sales_email if billing else None), tpl.sales_notice(
        f"Comprobante recibido — {user.full_name or user.email}",
        [f"{user.full_name or user.email} ({user.email}) subió el comprobante de su pago.",
         f"Plan {payment.plan_code} · USD {payment.amount}"],
    ), reply_to=user.email)
    return {"detail": "Comprobante recibido. Te avisamos apenas se apruebe (en el día, máximo 24 hs)."}
