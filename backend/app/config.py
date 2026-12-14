from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql+asyncpg://kubapp:kubapp_dev@localhost:17432/kubapp_db"
    REDIS_URL: str = "redis://localhost:17379/0"
    MINIO_ENDPOINT: str = "localhost:17900"
    MINIO_ACCESS_KEY: str = "kubapp"
    MINIO_SECRET_KEY: str = "kubapp_dev_secret"
    MINIO_BUCKET: str = "kubapp"
    JWT_SECRET: str = "dev_secret_key_change_in_production"
    JWT_ALGORITHM: str = "HS256"
    CORS_ORIGINS: str = "http://localhost:17080,http://localhost:17300,http://localhost:17301"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    STRIPE_SECRET_KEY: str = ""
    STRIPE_WEBHOOK_SECRET: str = ""
    ADMIN_EMAIL: str = "admin@kubapp.dev"
    ADMIN_PASSWORD: str = "admin123"
    # URL pública del panel/landing (vuelta de Stripe, links en correos). En producción: https://kubiox.com
    PUBLIC_URL: str = "http://localhost:17080"
    # Correo saliente (Brevo u otro SMTP). Vacío = no se envían correos (se registran en el log).
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    MAIL_FROM: str = "Kubiox <ventas@kubiox.com>"
    # Diseñador con IA (Claude, API de Anthropic). Vacío = la función queda apagada.
    ANTHROPIC_API_KEY: str = ""
    AI_MODEL: str = "claude-sonnet-5-5"
    AI_DAILY_LIMIT: int = 30  # pedidos por usuario por día


settings = Settings()
