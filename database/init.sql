-- Kubapp: creación inicial de la base de datos
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255),
    role VARCHAR(20) DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'trial')),
    plan VARCHAR(50) DEFAULT '',
    business_name VARCHAR(255),
    phone VARCHAR(50),
    address VARCHAR(500),
    website VARCHAR(255),
    logo_key VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(50),
    address TEXT,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    data JSONB NOT NULL,
    thumbnail_path VARCHAR(500),
    is_template BOOLEAN DEFAULT FALSE,
    template_category VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    plan VARCHAR(50) NOT NULL,
    price DECIMAL(10,2),
    currency VARCHAR(3) DEFAULT 'USD',
    status VARCHAR(50) DEFAULT 'active',
    starts_at TIMESTAMP,
    ends_at TIMESTAMP,
    stripe_subscription_id VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    subscription_id UUID REFERENCES subscriptions(id),
    amount DECIMAL(10,2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    payment_method VARCHAR(50) DEFAULT 'stripe',
    plan_code VARCHAR(50),
    status VARCHAR(50) DEFAULT 'pending',
    paid_at TIMESTAMP,
    stripe_payment_intent_id VARCHAR(255),
    invoice_url VARCHAR(500),
    proof_key VARCHAR(500),
    proof_uploaded_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE catalog_materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    thickness_mm DECIMAL(5,2),
    color_hex VARCHAR(7),
    texture_url VARCHAR(500),
    type VARCHAR(50) CHECK (type IN ('melamina', 'mdf', 'agglomerado', 'vidrio', 'espejo', 'aluminio')),
    has_grain BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE
);

CREATE TABLE catalog_hardware (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50),
    brand VARCHAR(100),
    dimensions JSONB,
    holes JSONB,
    price DECIMAL(10,2),
    is_active BOOLEAN DEFAULT TRUE
);

CREATE TABLE plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT DEFAULT '',
    features JSONB NOT NULL DEFAULT '[]'::jsonb,
    enabled_payment_methods JSONB NOT NULL DEFAULT '["transfer","cash"]'::jsonb,
    price_usd DECIMAL(10,2) NOT NULL,
    max_clients INTEGER,
    max_team_users INTEGER NOT NULL DEFAULT 1,
    trial_days INTEGER NOT NULL DEFAULT 0,
    checkout_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    show_on_landing BOOLEAN NOT NULL DEFAULT TRUE,
    featured BOOLEAN NOT NULL DEFAULT FALSE,
    crm_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ai_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE billing_settings (
    id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    usd_to_gs_rate DECIMAL(12,2) NOT NULL DEFAULT 7300,
    availability_text TEXT NOT NULL DEFAULT 'Disponible solo para Paraguay',
    available_countries JSONB NOT NULL DEFAULT '["PY"]'::jsonb,
    whatsapp_number VARCHAR(30) NOT NULL DEFAULT '',
    sales_email VARCHAR(255) NOT NULL DEFAULT 'ventas@kubiox.com',
    transfer_instructions TEXT NOT NULL DEFAULT ''
);

INSERT INTO billing_settings (id, usd_to_gs_rate) VALUES (TRUE, 7300);

CREATE TABLE platform_settings (
    id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    invite_only_enabled BOOLEAN NOT NULL DEFAULT FALSE
);

INSERT INTO platform_settings (id, invite_only_enabled) VALUES (TRUE, FALSE);

CREATE TABLE signup_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    token VARCHAR(64) UNIQUE NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    expires_at TIMESTAMP,
    used_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO plans (code, name, description, features, price_usd, max_clients, max_team_users, trial_days, checkout_enabled, featured, sort_order)
VALUES
  ('carpintero', 'Carpintero',
   'Para el taller de una persona que quiere presupuestar más rápido.',
   '["Diseño paramétrico 3D ilimitado", "Lista de materiales y presupuesto automático", "Optimización de corte por tablero", "Catálogo de materiales y herrajes propio", "Exportación a PDF y Excel", "Funciona sin internet (PWA)", "Hasta 200 clientes activos"]'::jsonb,
   59, 200, 1, 7, TRUE, TRUE, 1),
  ('carpinteria_pro', 'Carpintería Pro',
   'Para talleres con equipo y alto volumen de trabajo.',
   '["Todo lo del plan Carpintero", "Hasta 5 usuarios de tu equipo", "Clientes ilimitados", "Diseños con tu logo", "Atención personalizada"]'::jsonb,
   150, NULL, 5, 0, FALSE, FALSE, 2);

CREATE INDEX idx_projects_user ON projects(user_id);
CREATE INDEX idx_projects_client ON projects(client_id);
CREATE INDEX idx_projects_data ON projects USING GIN (data jsonb_path_ops);
CREATE INDEX idx_payments_user ON payments(user_id);
CREATE INDEX idx_subscriptions_user ON subscriptions(user_id);

-- CRM (planes con crm_enabled): ver database/migrations/008_crm.sql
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

UPDATE plans SET crm_enabled = TRUE WHERE code IN ('carpintero', 'carpinteria_pro');
UPDATE plans SET ai_enabled = TRUE WHERE code = 'carpinteria_pro';

-- Diseñador con IA (ver database/migrations/010_ia.sql)
CREATE TABLE IF NOT EXISTS ai_settings (
    id BOOLEAN PRIMARY KEY DEFAULT TRUE,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    api_key TEXT NOT NULL DEFAULT '',
    model VARCHAR(100) NOT NULL DEFAULT 'claude-sonnet-5-5',
    daily_limit INTEGER NOT NULL DEFAULT 30,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO ai_settings (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING;

-- Partners (ver database/migrations/011_partners.sql)
CREATE TABLE IF NOT EXISTS partners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    url VARCHAR(500) NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    category VARCHAR(30) NOT NULL DEFAULT 'placas',
    logo_key VARCHAR(300),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
