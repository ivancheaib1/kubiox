#!/usr/bin/env bash
# Guarda el token del túnel de Cloudflare en /opt/kubiox/.env (correr EN el servidor).
# Pegá el comando completo que copia Cloudflare ("docker run ... --token eyJ...")
# o solo el token: el script lo extrae. No se muestra en pantalla.
set -euo pipefail
ENV=/opt/kubiox/.env
read -rsp "Pegá el comando de Cloudflare (o el token) y Enter: " INPUT; echo
TOKEN=$(printf '%s' "$INPUT" | grep -oE 'eyJ[A-Za-z0-9_=-]+' | head -1 || true)
[ -n "$TOKEN" ] || { echo "No encontré un token (empieza con eyJ). Probá de nuevo."; exit 1; }
if grep -q '^TUNNEL_TOKEN=' "$ENV"; then
  sed -i "s|^TUNNEL_TOKEN=.*|TUNNEL_TOKEN=$TOKEN|" "$ENV"
else
  echo "TUNNEL_TOKEN=$TOKEN" >> "$ENV"
fi
echo "Token guardado (${#TOKEN} caracteres). Arrancando el túnel..."
cd /opt/kubiox && docker compose -f docker-compose.prod.yml up -d cloudflared
sleep 8
docker compose -f docker-compose.prod.yml logs --tail 8 cloudflared | grep -iE "registered|error|unauthorized" || true
