-- Migración: ciclo de suscripción (cobro mensual, margen de pago, baja programada).
-- El backend la aplica solo al arrancar (MIGRATION_009 en main.py).
--   docker exec -i kubapp_postgres psql -U kubapp -d kubapp_db < database/migrations/009_ciclo_cobro.sql

ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS billing_method VARCHAR(50);
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS canceled_at TIMESTAMP;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS grace_until TIMESTAMP;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS reminder_sent_for TIMESTAMP;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS kind VARCHAR(20) NOT NULL DEFAULT 'initial';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS due_at TIMESTAMP;
