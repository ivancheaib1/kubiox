-- Migración: planes administrables + tasa de cambio + users.plan sin default 'free'.
-- Aplicar contra la DB de dev (ya tiene datos, por eso no se re-corre init.sql):
--   docker exec -i kubapp_postgres psql -U kubapp -d kubapp_db < database/migrations/002_billing_plans.sql

CREATE TABLE IF NOT EXISTS plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT DEFAULT '',
    price_usd DECIMAL(10,2) NOT NULL,
    max_clients INTEGER,
    trial_days INTEGER NOT NULL DEFAULT 0,
    checkout_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS billing_settings (
    id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    usd_to_gs_rate DECIMAL(12,2) NOT NULL DEFAULT 7300
);

INSERT INTO billing_settings (id, usd_to_gs_rate) VALUES (TRUE, 7300)
ON CONFLICT (id) DO NOTHING;

INSERT INTO plans (code, name, description, price_usd, max_clients, trial_days, checkout_enabled, sort_order)
VALUES
  ('carpintero', 'Carpintero', 'Hasta 200 clientes activos. Diseño 3D, presupuestos, corte y catálogo incluidos.', 59, 200, 7, TRUE, 1),
  ('carpinteria_pro', 'Carpintería Pro', 'Hasta 5 usuarios de tu equipo. Volumen alto de clientes. Atención personalizada.', 150, NULL, 0, FALSE, 2)
ON CONFLICT (code) DO NOTHING;

ALTER TABLE users ALTER COLUMN plan SET DEFAULT '';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_plan_check;
UPDATE users SET plan = '' WHERE plan = 'free';
