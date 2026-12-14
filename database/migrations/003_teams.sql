-- Migración: equipos por plan (invitar usuarios, cupo compartido, dueño/miembro).
-- Aplicar contra la DB de dev:
--   docker exec -i kubapp_postgres psql -U kubapp -d kubapp_db < database/migrations/003_teams.sql

ALTER TABLE users ADD COLUMN IF NOT EXISTS team_owner_id UUID REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE plans ADD COLUMN IF NOT EXISTS max_team_users INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS team_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    token VARCHAR(64) UNIQUE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_team_invitations_owner ON team_invitations(owner_id);
CREATE INDEX IF NOT EXISTS idx_users_team_owner ON users(team_owner_id);

-- El plan que ya se vende prometiendo "hasta 5 usuarios de tu equipo" empieza a cumplirlo.
UPDATE plans SET max_team_users = 5 WHERE code = 'carpinteria_pro';
