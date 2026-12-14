#!/usr/bin/env bash
# Guarda los datos SMTP de Brevo en /opt/kubiox/.env y reinicia el backend (correr EN el servidor).
# Brevo → (tu nombre arriba a la derecha) → SMTP & API → pestaña SMTP:
#   "Login" (algo como 9a1b2c001@smtp-brevo.com) y una "SMTP key" que generás ahí.
set -euo pipefail
ENV=/opt/kubiox/.env
read -rp  "Login SMTP de Brevo: " USER_
read -rsp "SMTP key de Brevo (no se ve al pegar): " PASS_; echo
[ -n "$USER_" ] && [ -n "$PASS_" ] || { echo "Faltan datos."; exit 1; }
set_var() { if grep -q "^$1=" "$ENV"; then sed -i "s|^$1=.*|$1=$2|" "$ENV"; else echo "$1=$2" >> "$ENV"; fi; }
set_var SMTP_HOST smtp-relay.brevo.com
set_var SMTP_PORT 587
set_var SMTP_USER "$USER_"
set_var SMTP_PASSWORD "$PASS_"
grep -q '^MAIL_FROM=' "$ENV" || echo 'MAIL_FROM=Kubiox <hola@kubiox.com>' >> "$ENV"
echo "Datos guardados. Reiniciando el backend..."
cd /opt/kubiox && docker compose -f docker-compose.prod.yml up -d backend >/dev/null && sleep 6
echo "Listo. Probá desde el panel admin → Planes → Contacto de ventas → Enviar prueba."
