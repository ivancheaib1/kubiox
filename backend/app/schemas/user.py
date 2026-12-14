import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, computed_field


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    full_name: str | None
    role: str
    status: str
    plan: str
    team_owner_id: uuid.UUID | None
    partner_id: uuid.UUID | None = None  # usuarios de un proveedor aliado (role "supplier")
    business_name: str | None
    phone: str | None
    address: str | None
    website: str | None
    ruc: str | None = None
    city: str | None = None
    country: str = "PY"
    # `logo_key` nunca se expone al frontend (es la ruta interna de MinIO —
    # el logo se pide siempre por GET /users/me/logo, nunca por su key);
    # se excluye del JSON de salida y solo sirve para derivar `has_logo`.
    logo_key: str | None = Field(exclude=True)
    created_at: datetime
    updated_at: datetime | None = None

    @computed_field
    @property
    def has_logo(self) -> bool:
        return bool(self.logo_key)


class UserUpdate(BaseModel):
    full_name: str | None = None
    business_name: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=50)
    address: str | None = Field(default=None, max_length=500)
    website: str | None = Field(default=None, max_length=255)
    ruc: str | None = Field(default=None, max_length=50)
    city: str | None = Field(default=None, max_length=255)


class UserStatusUpdate(BaseModel):
    status: str


class UserPlanUpdate(BaseModel):
    plan: str


class AdminUserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    full_name: str | None = None
    role: str = "user"
    status: str = "active"
    plan: str = ""


class AdminUserUpdate(BaseModel):
    full_name: str | None = None
    email: EmailStr | None = None
    role: str | None = None
    status: str | None = None
    plan: str | None = None
    # Datos de empresa (los mismos que el usuario edita en Mi Perfil)
    business_name: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=50)
    address: str | None = Field(default=None, max_length=500)
    website: str | None = Field(default=None, max_length=255)
    ruc: str | None = Field(default=None, max_length=50)
    city: str | None = Field(default=None, max_length=255)
    country: str | None = Field(default=None, min_length=2, max_length=2)


class UserPasswordUpdate(BaseModel):
    password: str = Field(min_length=6)
