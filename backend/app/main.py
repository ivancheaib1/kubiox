import json
import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.config import settings
from app.core.security import hash_password
from app.database import async_session, engine
from app.models.user import User
from app.models.user_catalog import UserCatalog
from app.models.crm import Deal, DealPayment, ClientActivity, FollowUp
from app.models.ai_settings import AiSettings
from app.models.partner import Partner
from app.models.supplier_order import SupplierOrder
from app.core.payment_methods import RETIRED_PAYMENT_METHODS
from app.services.maveq_boards import seed_rows as maveq_seed_rows
from app.services.order_quote import MAVEQ_PRICE_MARK, apply_maveq_prices
from app.services.account_prices import ACCOUNT_PRICE_MARK, apply_account_maveq_prices
from sqlalchemy import text as sa_text

MIGRATION_006 = (
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS ruc VARCHAR(50)",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS city VARCHAR(255)",
    "ALTER TABLE clients ADD COLUMN IF NOT EXISTS ruc VARCHAR(50)",
    "ALTER TABLE clients ADD COLUMN IF NOT EXISTS city VARCHAR(255)",
)
MIGRATION_007 = (
    "ALTER TABLE payments ADD COLUMN IF NOT EXISTS proof_key VARCHAR(500)",
    "ALTER TABLE payments ADD COLUMN IF NOT EXISTS proof_uploaded_at TIMESTAMP",
    "ALTER TABLE billing_settings ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR(30) NOT NULL DEFAULT ''",
    "ALTER TABLE billing_settings ADD COLUMN IF NOT EXISTS sales_email VARCHAR(255) NOT NULL DEFAULT 'ventas@kubiox.com'",
    "ALTER TABLE billing_settings ADD COLUMN IF NOT EXISTS transfer_instructions TEXT NOT NULL DEFAULT ''",
    # Migración 015: WhatsApp para "pedir carpintero" (vacío = el de ventas).
    "ALTER TABLE billing_settings ADD COLUMN IF NOT EXISTS carpenter_whatsapp VARCHAR(30) NOT NULL DEFAULT ''",
    # Migración 019: lista de carpinteros a los que se puede escribir desde la app.
    "ALTER TABLE billing_settings ADD COLUMN IF NOT EXISTS carpenters JSONB NOT NULL DEFAULT '[]'::jsonb",
)
MIGRATION_009 = (
    "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS billing_method VARCHAR(50)",
    "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS canceled_at TIMESTAMP",
    "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS grace_until TIMESTAMP",
    "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS reminder_sent_for TIMESTAMP",
    "ALTER TABLE payments ADD COLUMN IF NOT EXISTS kind VARCHAR(20) NOT NULL DEFAULT 'initial'",
    "ALTER TABLE payments ADD COLUMN IF NOT EXISTS due_at TIMESTAMP",
)
MIGRATION_012 = (
    "ALTER TABLE partners ADD COLUMN IF NOT EXISTS orders_enabled BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE partners ADD COLUMN IF NOT EXISTS orders_email VARCHAR(255) NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS partner_id UUID REFERENCES partners(id) ON DELETE SET NULL",
    # Rol nuevo "supplier" (usuarios del proveedor): se rehace el CHECK de roles.
    "ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check",
    "ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('user', 'admin', 'supplier'))",
)
from app.routers import auth, users, projects, clients, subscriptions, payments, admin, sync, catalog, team, invitations, crm, seo, assets, ai, partners, orders
from app.services.storage import ensure_bucket


BILLING_INTERVAL_SECONDS = 3600


async def _billing_loop():
    """Cada hora corre el ciclo de cobro (services/billing.py). Con varios procesos
    (uvicorn --workers) todos tienen este loop, pero el candado de Postgres hace
    que en cada vuelta lo ejecute uno solo."""
    from app.services.billing import run_billing_cycle
    await asyncio.sleep(30)  # que termine de arrancar todo
    while True:
        try:
            # El candado vive en una conexión aparte, que se toma y se libera ella misma.
            async with engine.connect() as lock_conn:
                got = (await lock_conn.execute(sa_text("SELECT pg_try_advisory_lock(727275)"))).scalar()
                if got:
                    try:
                        async with async_session() as db:
                            await run_billing_cycle(db)
                    finally:
                        await lock_conn.execute(sa_text("SELECT pg_advisory_unlock(727275)"))
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 — un error no frena los cobros de la próxima vuelta
            logging.getLogger("kubiox.billing").exception("Falló el ciclo de cobro")
        await asyncio.sleep(BILLING_INTERVAL_SECONDS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Tabla nueva del catálogo propio por cuenta: se crea si falta, así el
    # despliegue no depende de correr la migración 005 a mano. No toca otras tablas.
    async with engine.begin() as conn:
        # Con varios procesos (uvicorn --workers) todos ejecutan este arranque: el
        # candado de Postgres hace que corra de a uno (se libera al cerrar la transacción).
        await conn.execute(sa_text("SELECT pg_advisory_xact_lock(727274)"))
        await conn.run_sync(lambda c: UserCatalog.__table__.create(c, checkfirst=True))
        # Migración 006 (RUC y ciudad de empresa/cliente): solo agrega columnas si faltan
        for sql in MIGRATION_006:
            await conn.execute(sa_text(sql))
        # Migración 007 (comprobantes de pago y contacto de ventas): solo columnas
        for sql in MIGRATION_007:
            await conn.execute(sa_text(sql))
        # Migración 009 (ciclo de cobro): solo columnas
        for sql in MIGRATION_009:
            await conn.execute(sa_text(sql))
        # Migración 008 (CRM): tablas nuevas + columna plans.crm_enabled. La primera
        # vez que se agrega la columna, el CRM queda activado en Carpintería y
        # Carpintería Pro; después lo maneja el admin desde Planes.
        had_crm_col = (await conn.execute(sa_text(
            "SELECT 1 FROM information_schema.columns WHERE table_name = 'plans' AND column_name = 'crm_enabled'"
        ))).first() is not None
        if not had_crm_col:
            await conn.execute(sa_text("ALTER TABLE plans ADD COLUMN crm_enabled BOOLEAN NOT NULL DEFAULT FALSE"))
            await conn.execute(sa_text("UPDATE plans SET crm_enabled = TRUE WHERE code IN ('carpintero', 'carpinteria_pro')"))
        # Migración 010 (IA): plans.ai_enabled (la primera vez, solo Carpintería Pro)
        # y la tabla ai_settings con su única fila.
        had_ai_col = (await conn.execute(sa_text(
            "SELECT 1 FROM information_schema.columns WHERE table_name = 'plans' AND column_name = 'ai_enabled'"
        ))).first() is not None
        if not had_ai_col:
            await conn.execute(sa_text("ALTER TABLE plans ADD COLUMN ai_enabled BOOLEAN NOT NULL DEFAULT FALSE"))
            await conn.execute(sa_text("UPDATE plans SET ai_enabled = TRUE WHERE code = 'carpinteria_pro'"))
        await conn.run_sync(lambda c: AiSettings.__table__.create(c, checkfirst=True))
        # Migración 011 (partners): tabla nueva
        await conn.run_sync(lambda c: Partner.__table__.create(c, checkfirst=True))
        # Migración 013 (proyectos por cliente): la primera vez, el plan más barato queda en 1.
        had_ppc = (await conn.execute(sa_text(
            "SELECT 1 FROM information_schema.columns WHERE table_name = 'plans' AND column_name = 'max_projects_per_client'"
        ))).first() is not None
        if not had_ppc:
            await conn.execute(sa_text("ALTER TABLE plans ADD COLUMN max_projects_per_client INTEGER"))
            await conn.execute(sa_text(
                "UPDATE plans SET max_projects_per_client = 1 WHERE id = (SELECT id FROM plans WHERE active ORDER BY price_usd, sort_order LIMIT 1)"
            ))
        # Migración 014: placa MDF blanca de 3 mm (fondo por defecto de muebles y cajones).
        await conn.execute(sa_text(
            "INSERT INTO catalog_materials (code, name, thickness_mm, color_hex, type, has_grain) "
            "VALUES ('MDF-BLA-3', 'MDF Blanco 3mm (fondos)', 3, '#F1F1EC', 'mdf', FALSE) ON CONFLICT (code) DO NOTHING"
        ))
        # Migración 012 (proveedores aliados y pedidos): columnas + tabla nueva
        for sql in MIGRATION_012:
            await conn.execute(sa_text(sql))
        await conn.run_sync(lambda c: SupplierOrder.__table__.create(c, checkfirst=True))
        # Migración 015: archivos extra del pedido (CSV de Corte Certo, lista de materiales, dibujo).
        await conn.execute(sa_text("ALTER TABLE supplier_orders ADD COLUMN IF NOT EXISTS files JSONB NOT NULL DEFAULT '{}'::jsonb"))
        # Migración 016: partidas editables del pedido y lista de precios del proveedor.
        await conn.execute(sa_text("ALTER TABLE supplier_orders ADD COLUMN IF NOT EXISTS items JSONB NOT NULL DEFAULT '{}'::jsonb"))
        await conn.execute(sa_text("ALTER TABLE partners ADD COLUMN IF NOT EXISTS prices JSONB NOT NULL DEFAULT '{}'::jsonb"))
        # Migración 022: partners con varios rubros, perfiles de exportación a máquinas y CRM de clientes.
        await conn.execute(sa_text("ALTER TABLE partners ADD COLUMN IF NOT EXISTS categories JSONB NOT NULL DEFAULT '[]'::jsonb"))
        await conn.execute(sa_text("UPDATE partners SET categories = jsonb_build_array(category) WHERE categories = '[]'::jsonb"))
        await conn.execute(sa_text("ALTER TABLE partners ADD COLUMN IF NOT EXISTS export_profiles JSONB NOT NULL DEFAULT '[]'::jsonb"))
        await conn.execute(sa_text("ALTER TABLE partners ADD COLUMN IF NOT EXISTS crm JSONB NOT NULL DEFAULT '{}'::jsonb"))
        await conn.execute(sa_text("CREATE INDEX IF NOT EXISTS ix_supplier_orders_partner_created ON supplier_orders (partner_id, created_at DESC)"))
        # Migración 023: país de la cuenta y partner oficial por país (precios únicos de MAVEQ en PY).
        await conn.execute(sa_text("ALTER TABLE users ADD COLUMN IF NOT EXISTS country VARCHAR(2) NOT NULL DEFAULT 'PY'"))
        await conn.execute(sa_text("ALTER TABLE partners ADD COLUMN IF NOT EXISTS official_country VARCHAR(2)"))
        await conn.execute(sa_text(
            "UPDATE partners SET official_country = 'PY' WHERE id = (SELECT id FROM partners WHERE name ILIKE '%maveq%' ORDER BY created_at LIMIT 1) "
            "AND NOT EXISTS (SELECT 1 FROM partners WHERE official_country = 'PY')"))
        # La lista de MAVEQ arranca con sus precios de referencia (nov 2026); desde ahí se edita en Admin.
        from app.services.order_quote import DEFAULT_PRICES, MAVEQ_PRICE_MARK
        await conn.execute(sa_text("UPDATE partners SET prices = CAST(:p AS jsonb) WHERE official_country = 'PY' AND prices = '{}'::jsonb"),
                           {"p": json.dumps({**DEFAULT_PRICES, MAVEQ_PRICE_MARK: True})})
        # Migración 017: placas de MAVEQ con su código y color en el catálogo de materiales.
        await conn.execute(sa_text(
            "INSERT INTO catalog_materials (code, name, thickness_mm, color_hex, type, has_grain) "
            "VALUES (:code, :name, :t, :color, :type, :grain) ON CONFLICT (code) DO NOTHING"
        ), maveq_seed_rows())
        # Migración 021: perfiles tirador de Amalgama (precio por metro = barra ÷ largo,
        # nov 2026). Mismos nombres que HARDWARE_DEFS (pwa/src/engine/BOM.js).
        await conn.execute(sa_text(
            "INSERT INTO catalog_hardware (code, name, type, brand, dimensions, price) "
            "VALUES (:code, :name, 'tirador', 'Amalgama', CAST(:dims AS jsonb), :price) ON CONFLICT (code) DO NOTHING"
        ), [
            {"code": "PERF-TIR-PLACA-15", "name": "Perfil tirador p/ placa 15mm", "price": 35254,
             "dims": json.dumps({"seccion": "50x17.6x17.6", "barra_m": 5.9, "sku": "22044", "precio_barra": 208000})},
            {"code": "PERF-TIR-PLACA-18", "name": "Perfil tirador p/ placa 18mm", "price": 35695,
             "dims": json.dumps({"seccion": "49.25x20.6x18.4", "barra_m": 5.9, "sku": "22045", "precio_barra": 210600})},
            {"code": "PERF-TIR-VERSATILE", "name": "Perfil tirador Versatile", "price": 23322,
             "dims": json.dumps({"barra_m": 3, "sku": "21386", "precio_barra": 69967, "acabado": "anodizado Contatto"})},
        ])
        # Migración 018: precios de MAVEQ (placas blanco/maderado, tapacanto, canteado)
        # sobre la lista que MAVEQ ya tenía guardada; una sola vez (marca en prices).
        rows = (await conn.execute(sa_text(
            "SELECT id, prices FROM partners WHERE name ILIKE '%maveq%' AND NOT (prices ? :mark)"
        ), {"mark": MAVEQ_PRICE_MARK})).all()
        for pid, prices in rows:
            await conn.execute(sa_text("UPDATE partners SET prices = CAST(:p AS jsonb) WHERE id = :id"),
                               {"p": json.dumps(apply_maveq_prices(prices)), "id": pid})
        # Migración 020: precios de MAVEQ guardados en "Materiales y precios" del
        # admin y de los clientes (no proveedores); solo completa lo que falta, una vez.
        rows = (await conn.execute(sa_text(
            "SELECT c.user_id, c.data FROM user_catalogs c JOIN users u ON u.id = c.user_id "
            "WHERE u.role <> 'supplier' AND NOT (COALESCE(c.data->'defaults', '{}'::jsonb) ? :mark)"
        ), {"mark": ACCOUNT_PRICE_MARK})).all()
        for uid, data in rows:
            data = dict(data or {})
            data["defaults"], _ = apply_account_maveq_prices(data.get("defaults"))
            await conn.execute(sa_text("UPDATE user_catalogs SET data = CAST(:d AS jsonb), updated_at = now() WHERE user_id = :id"),
                               {"d": json.dumps(data), "id": uid})
        await conn.execute(sa_text("INSERT INTO ai_settings (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING"))
        for model in (Deal, DealPayment, ClientActivity, FollowUp):
            await conn.run_sync(lambda c, m=model: m.__table__.create(c, checkfirst=True))
        # Métodos de pago retirados (Stripe/PayPal/2Checkout): se sacan de los planes.
        for code in RETIRED_PAYMENT_METHODS:
            await conn.execute(sa_text(
                "UPDATE plans SET enabled_payment_methods = enabled_payment_methods - :code "
                "WHERE enabled_payment_methods ? :code"
            ), {"code": code})
        # Sin prueba gratis (dic 2026): ningún plan da días de prueba.
        await conn.execute(sa_text("UPDATE plans SET trial_days = 0 WHERE trial_days <> 0"))
        # Migración 024: plan por consulta con texto en lugar del precio y botón de contacto propio.
        for col, typ in (("price_text", "VARCHAR(80)"), ("contact_channel", "VARCHAR(20)"),
                         ("contact_label", "VARCHAR(60)"), ("contact_value", "VARCHAR(255)")):
            default = "'email'" if col == "contact_channel" else "''"
            await conn.execute(sa_text(f"ALTER TABLE plans ADD COLUMN IF NOT EXISTS {col} {typ} NOT NULL DEFAULT {default}"))
        await conn.execute(sa_text("ALTER TABLE plans ALTER COLUMN enabled_payment_methods SET DEFAULT '[\"transfer\",\"cash\"]'::jsonb"))
    # Crear usuario admin inicial si no existe (en producción, con ADMIN_EMAIL/ADMIN_PASSWORD del .env).
    # Si otro proceso lo creó al mismo tiempo, el insert choca con el email único y se ignora.
    async with async_session() as db:
        existing = await db.scalar(select(User).where(User.email == settings.ADMIN_EMAIL))
        if existing is None:
            db.add(User(
                email=settings.ADMIN_EMAIL,
                password_hash=hash_password(settings.ADMIN_PASSWORD),
                full_name="Admin Kubiox",
                role="admin",
                # El admin tiene acceso total sin importar el plan (require_active_plan
                # lo exime). El plan se puede asignar después desde el panel si se quiere.
                plan="",
            ))
            try:
                await db.commit()
            except IntegrityError:
                await db.rollback()
    ensure_bucket()
    billing_task = asyncio.create_task(_billing_loop())
    yield
    billing_task.cancel()


app = FastAPI(title="Kubapp API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.CORS_ORIGINS.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def no_store_api(request: Request, call_next):
    """La API nunca debe cachearse en el navegador: sin esto, el navegador puede
    servir una versión vieja de /subscriptions/plans y los cambios del admin
    'no se reflejan' en la landing hasta un hard-reload."""
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
        response.headers["Pragma"] = "no-cache"
    return response


for router_module in (auth, users, projects, clients, subscriptions, payments, admin, sync, catalog, team, invitations, crm, seo, assets, ai, partners):
    app.include_router(router_module.router)
app.include_router(partners.admin_router)  # Admin → Partners
app.include_router(orders.router)  # Pedidos a proveedores (carpintero)
app.include_router(orders.supplier_router)  # Panel del proveedor
app.include_router(orders.admin_router)  # Admin → usuarios del proveedor


@app.get("/api/v1/health")
async def health():
    return {"status": "ok", "service": "kubapp-api"}
