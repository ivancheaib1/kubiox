-- Migración: catálogo propio por cuenta (tableros, tapacantos, ferretería y módulos
-- creados por el usuario), para que no se pierdan entre sesiones/dispositivos.
-- El backend también crea esta tabla al arrancar si no existe (ver main.py), así
-- que aplicarla a mano es opcional:
--   docker exec -i kubapp_postgres psql -U kubapp -d kubapp_db < database/migrations/005_user_catalogs.sql

CREATE TABLE IF NOT EXISTS user_catalogs (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
