-- Diseñador con IA: qué planes lo incluyen y su configuración (panel admin → IA).
-- El backend lo aplica solo al arrancar (main.py); este archivo queda de referencia.
ALTER TABLE plans ADD COLUMN IF NOT EXISTS ai_enabled BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE plans SET ai_enabled = TRUE WHERE code = 'carpinteria_pro';

CREATE TABLE IF NOT EXISTS ai_settings (
    id BOOLEAN PRIMARY KEY DEFAULT TRUE,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    api_key TEXT NOT NULL DEFAULT '',
    model VARCHAR(100) NOT NULL DEFAULT 'claude-sonnet-5-5',
    daily_limit INTEGER NOT NULL DEFAULT 30,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO ai_settings (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING;
