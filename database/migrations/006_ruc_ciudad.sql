-- Migración: RUC y ciudad para los datos de empresa (users) y de clientes.
-- El backend también la aplica al arrancar (ver MIGRATION_006 en main.py), así
-- que correrla a mano es opcional:
--   docker exec -i kubapp_postgres psql -U kubapp -d kubapp_db < database/migrations/006_ruc_ciudad.sql

ALTER TABLE users ADD COLUMN IF NOT EXISTS ruc VARCHAR(50);
ALTER TABLE users ADD COLUMN IF NOT EXISTS city VARCHAR(255);
ALTER TABLE clients ADD COLUMN IF NOT EXISTS ruc VARCHAR(50);
ALTER TABLE clients ADD COLUMN IF NOT EXISTS city VARCHAR(255);
