import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class ProjectCreate(BaseModel):
    name: str
    data: dict[str, Any]
    client_id: uuid.UUID | None = None
    is_template: bool = False
    template_category: str | None = None


class ProjectUpdate(BaseModel):
    name: str | None = None
    data: dict[str, Any] | None = None
    client_id: uuid.UUID | None = None
    thumbnail_path: str | None = None


class ProjectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    client_id: uuid.UUID | None
    name: str
    data: dict[str, Any]
    thumbnail_path: str | None
    is_template: bool
    template_category: str | None
    created_at: datetime
    updated_at: datetime


class ProjectListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    client_id: uuid.UUID | None
    name: str
    thumbnail_path: str | None
    is_template: bool
    created_at: datetime
    updated_at: datetime
