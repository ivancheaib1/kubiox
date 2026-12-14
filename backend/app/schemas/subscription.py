import uuid
from datetime import datetime
from decimal import Decimal

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.plan import Plan, BillingSettings


class PlanOut(BaseModel):
    id: uuid.UUID
    code: str
    name: str
    description: str
    features: list[str] = []
    enabled_payment_methods: list[str] = []
    price_usd: Decimal
    price_gs: Decimal
    currency: str = "USD"
    max_clients: int | None
    max_projects_per_client: int | None = None
    max_team_users: int
    trial_days: int
    checkout_enabled: bool
    show_on_landing: bool = True
    featured: bool = False
    crm_enabled: bool = False
    ai_enabled: bool = False
    price_text: str = ""
    contact_channel: str = "email"
    contact_label: str = ""
    contact_value: str = ""
    sort_order: int = 0

    @classmethod
    def from_plan(cls, plan: Plan, rate: Decimal) -> "PlanOut":
        return cls(
            id=plan.id,
            code=plan.code,
            name=plan.name,
            description=plan.description,
            features=list(plan.features or []),
            enabled_payment_methods=list(plan.enabled_payment_methods or []),
            price_usd=plan.price_usd,
            price_gs=(plan.price_usd * rate).quantize(Decimal("1")),
            max_clients=plan.max_clients,
            max_projects_per_client=plan.max_projects_per_client,
            max_team_users=plan.max_team_users,
            trial_days=plan.trial_days,
            checkout_enabled=plan.checkout_enabled,
            show_on_landing=plan.show_on_landing,
            featured=plan.featured,
            crm_enabled=bool(plan.crm_enabled),
            ai_enabled=bool(plan.ai_enabled),
            price_text=plan.price_text or "",
            contact_channel=plan.contact_channel or "email",
            contact_label=plan.contact_label or "",
            contact_value=plan.contact_value or "",
            sort_order=plan.sort_order,
        )


class PlanCreate(BaseModel):
    code: str
    name: str
    description: str = ""
    features: list[str] = []
    enabled_payment_methods: list[str] = ["transfer", "cash"]
    price_usd: Decimal = Decimal("0")
    max_clients: int | None = None
    max_projects_per_client: int | None = None
    max_team_users: int = 1
    trial_days: int = 0
    checkout_enabled: bool = True
    show_on_landing: bool = True
    featured: bool = False
    crm_enabled: bool = False
    ai_enabled: bool = False
    price_text: str = Field("", max_length=80)
    contact_channel: Literal["email", "whatsapp"] = "email"
    contact_label: str = Field("", max_length=60)
    contact_value: str = Field("", max_length=255)
    sort_order: int = 0


class PlanUpdate(BaseModel):
    code: str | None = None
    name: str | None = None
    description: str | None = None
    features: list[str] | None = None
    enabled_payment_methods: list[str] | None = None
    price_usd: Decimal | None = None
    max_clients: int | None = None
    max_projects_per_client: int | None = None
    max_team_users: int | None = None
    trial_days: int | None = None
    checkout_enabled: bool | None = None
    show_on_landing: bool | None = None
    featured: bool | None = None
    crm_enabled: bool | None = None
    ai_enabled: bool | None = None
    price_text: str | None = Field(None, max_length=80)
    contact_channel: Literal["email", "whatsapp"] | None = None
    contact_label: str | None = Field(None, max_length=60)
    contact_value: str | None = Field(None, max_length=255)
    sort_order: int | None = None
    active: bool | None = None


class BillingSettingsOut(BaseModel):
    usd_to_gs_rate: Decimal
    availability_text: str = "Disponible solo para Paraguay"
    available_countries: list[str] = ["PY"]
    whatsapp_number: str = ""
    carpenter_whatsapp: str = ""
    carpenters: list[dict] = []
    sales_email: str = "ventas@kubiox.com"
    transfer_instructions: str = ""

    @classmethod
    def from_row(cls, row: BillingSettings | None) -> "BillingSettingsOut":
        if row is None:
            return cls(usd_to_gs_rate=Decimal("0"))
        return cls(
            usd_to_gs_rate=row.usd_to_gs_rate,
            availability_text=row.availability_text,
            available_countries=list(row.available_countries or []),
            whatsapp_number=row.whatsapp_number or "",
            carpenter_whatsapp=row.carpenter_whatsapp or "",
            carpenters=list(row.carpenters or []),
            sales_email=row.sales_email or "",
            transfer_instructions=row.transfer_instructions or "",
        )


class BillingSettingsUpdate(BaseModel):
    usd_to_gs_rate: Decimal | None = None
    availability_text: str | None = None
    available_countries: list[str] | None = None
    whatsapp_number: str | None = None
    carpenter_whatsapp: str | None = None
    carpenters: list[dict] | None = None
    sales_email: str | None = None
    transfer_instructions: str | None = None


class SubscriptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    plan: str
    price: Decimal | None
    currency: str
    status: str
    starts_at: datetime | None
    ends_at: datetime | None
    created_at: datetime


class SubscriptionStatusOut(BaseModel):
    has_subscription: bool
    days_left: int | None = None
    ends_at: datetime | None = None
    is_owner: bool = False
    owner_name: str | None = None
    owner_email: str | None = None
    starts_at: datetime | None = None
    plan: str | None = None
    plan_name: str | None = None
    status: str | None = None
    expired: bool = False
    auto_renew: bool = False  # Stripe: se renueva solo con la tarjeta
    pending_payment_plan: str | None = None  # pago por transferencia/efectivo esperando confirmación
    pending_payment_method: str | None = None
    pending_payment_id: uuid.UUID | None = None
    pending_payment_amount: Decimal | None = None
    pending_payment_created_at: datetime | None = None
    pending_payment_has_proof: bool = False
    pending_payment_kind: str | None = None  # initial | renewal
    cancel_at_period_end: bool = False       # baja programada para ends_at
    grace_until: datetime | None = None      # past_due: fecha límite para pagar antes de suspender
