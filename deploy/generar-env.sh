#!/usr/bin/env bash
# Crea /opt/kubiox/.env con secretos aleatorios (correr EN el servidor, una vez).
# No muestra las contraseñas. TUNNEL_TOKEN y SMTP_* se completan después a mano:
#   nano /opt/kubiox/.env
set -euo pipefail
cd /opt/kubiox
if [ -f .env ]; then echo ".env ya existe: no se toca."; exit 0; fi
rnd() { tr -dc 'A-Za-z0-9' < /dev/urandom | head -c "$1"; }
sed -e "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(rnd 32)/" \
    -e "s/^MINIO_PASSWORD=.*/MINIO_PASSWORD=$(rnd 32)/" \
    -e "s/^JWT_SECRET=.*/JWT_SECRET=$(rnd 64)/" \
    -e "s/^ADMIN_PASSWORD=.*/ADMIN_PASSWORD=$(rnd 20)/" \
    .env.prod.example > .env
chmod 600 .env
echo ".env creado con secretos aleatorios."
echo "Falta completar: TUNNEL_TOKEN y SMTP_USER / SMTP_PASSWORD (nano /opt/kubiox/.env)."
echo "Tu contraseña de admin: grep ADMIN_PASSWORD /opt/kubiox/.env"
