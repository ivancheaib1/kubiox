from pydantic import BaseModel


class PlatformSettingsOut(BaseModel):
    invite_only_enabled: bool


class PlatformSettingsUpdate(BaseModel):
    invite_only_enabled: bool
