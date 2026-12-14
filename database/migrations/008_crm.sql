-- Migración: CRM para los planes que lo incluyan (embudo de ventas, cobros/señas,
-- historial de contacto y seguimientos). El backend crea estas tablas y la
-- columna solo al arrancar (ver lifespan en main.py); este archivo es para
-- aplicarlo a mano si hiciera falta:
--   docker exec -i kubapp_postgres psql -U kubapp -d kubapp_db < database/migrations/008_crm.sql

ALTER TABLE plans ADD COLUMN IF NOT EXISTS crm_enabled BOOLEAN NOT NULL DEFAULT FALSE;
-- Planes con CRM de arranque: Carpintería (code 'carpintero') y Carpintería Pro.
UPDATE plans SET crm_enabled = TRUE WHERE code IN ('carpintero', 'carpinteria_pro');

CREATE TABLE IF NOT EXISTS crm_deals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    stage VARCHAR(30) NOT NULL DEFAULT 'contacto',
    position INTEGER NOT NULL DEFAULT 0,
    amount NUMERIC(14,2) NOT NULL DEFAULT 0,
    currency VARCHAR(5) NOT NULL DEFAULT 'Gs',
    expected_date DATE,
    lost_reason TEXT,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ix_crm_deals_user_id ON crm_deals(user_id);
CREATE INDEX IF NOT EXISTS ix_crm_deals_client_id ON crm_deals(client_id);

CREATE TABLE IF NOT EXISTS crm_deal_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    deal_id UUID NOT NULL REFERENCES crm_deals(id) ON DELETE CASCADE,
    amount NUMERIC(14,2) NOT NULL,
    paid_on DATE NOT NULL DEFAULT CURRENT_DATE,
    method VARCHAR(50),
    is_deposit BOOLEAN NOT NULL DEFAULT FALSE,
    note TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ix_crm_deal_payments_deal_id ON crm_deal_payments(deal_id);

CREATE TABLE IF NOT EXISTS crm_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    deal_id UUID REFERENCES crm_deals(id) ON DELETE SET NULL,
    kind VARCHAR(20) NOT NULL DEFAULT 'nota',
    note TEXT NOT NULL DEFAULT '',
    happened_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ix_crm_activities_user_id ON crm_activities(user_id);
CREATE INDEX IF NOT EXISTS ix_crm_activities_client_id ON crm_activities(client_id);

CREATE TABLE IF NOT EXISTS crm_followups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    deal_id UUID REFERENCES crm_deals(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    due_on DATE NOT NULL,
    done BOOLEAN NOT NULL DEFAULT FALSE,
    done_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ix_crm_followups_user_id ON crm_followups(user_id);
CREATE INDEX IF NOT EXISTS ix_crm_followups_client_id ON crm_followups(client_id);
