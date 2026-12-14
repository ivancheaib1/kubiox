-- Migración: registro abierto + pagos manuales con comprobante.
--   * Se apaga el modo invitación: cualquiera puede crear su cuenta y elegir plan.
--   * payments: captura del comprobante (transferencia/efectivo) guardada en MinIO.
--   * billing_settings: WhatsApp de ventas, email de ventas y datos bancarios
--     para transferir (editables desde el panel admin, Planes).
-- Las columnas también se agregan solas al arrancar el backend (MIGRATION_007
-- en main.py); el UPDATE del modo invitación solo se aplica corriendo esto:
--   docker exec -i kubapp_postgres psql -U kubapp -d kubapp_db < database/migrations/007_manual_payments.sql

ALTER TABLE payments ADD COLUMN IF NOT EXISTS proof_key VARCHAR(500);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS proof_uploaded_at TIMESTAMP;

ALTER TABLE billing_settings ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR(30) NOT NULL DEFAULT '';
ALTER TABLE billing_settings ADD COLUMN IF NOT EXISTS sales_email VARCHAR(255) NOT NULL DEFAULT 'ventas@kubiox.com';
ALTER TABLE billing_settings ADD COLUMN IF NOT EXISTS transfer_instructions TEXT NOT NULL DEFAULT '';

ALTER TABLE platform_settings ALTER COLUMN invite_only_enabled SET DEFAULT FALSE;
UPDATE platform_settings SET invite_only_enabled = FALSE;
