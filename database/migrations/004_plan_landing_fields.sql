-- Migración: columnas de landing/checkout por plan + disponibilidad editable.
-- Estas columnas ya estaban en producción (agregadas a mano en su momento) y
-- en database/init.sql (para instalaciones nuevas), pero nunca se había
-- creado la migración para bases de dev ya existentes — por eso
-- /api/v1/admin/stats explotaba en local con "column plans.features does not
-- exist". Aplicar contra la DB de dev:
--   docker exec -i kubapp_postgres psql -U kubapp -d kubapp_db < database/migrations/004_plan_landing_fields.sql

ALTER TABLE plans ADD COLUMN IF NOT EXISTS features JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS enabled_payment_methods JSONB NOT NULL DEFAULT '["stripe"]'::jsonb;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS show_on_landing BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE billing_settings ADD COLUMN IF NOT EXISTS availability_text TEXT NOT NULL DEFAULT 'Disponible solo para Paraguay';
ALTER TABLE billing_settings ADD COLUMN IF NOT EXISTS available_countries JSONB NOT NULL DEFAULT '["PY"]'::jsonb;
