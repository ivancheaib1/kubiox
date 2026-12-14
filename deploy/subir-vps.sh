#!/usr/bin/env bash
# Sube el código al VPS y levanta/actualiza Kubiox. Desde tu PC:
#   bash deploy/subir-vps.sh root@IP_DEL_VPS
# Copia solo código (sin node_modules, compilados, .git ni secretos) y en el
# servidor reconstruye y reinicia lo que cambió. Los datos (base, archivos) viven
# en volúmenes de Docker y no se tocan.
set -euo pipefail
VPS="${1:?Uso: bash deploy/subir-vps.sh usuario@ip}"
cd "$(dirname "$0")/.."
rsync -az --delete \
  --exclude '.git' --exclude 'node_modules' --exclude 'dist' --exclude 'dev-dist' \
  --exclude '.worktrees' --exclude '.superpowers' --exclude '.claude' \
  --exclude '.env' --exclude 'backups' --exclude 'certs' --exclude 'tokengitlab.txt' --exclude 'acc.txt' \
  --exclude '__pycache__' --exclude '.pytest_cache' \
  --exclude '/maveqsa' --exclude '/Datos *' --exclude '/Captura*' --exclude '/*.txt' --exclude '/banneryt*' --exclude '/kubioxlogo*' \
  --exclude '/docs' --exclude '/KUBAPP_*' --exclude '/herramientas*' --exclude '/assets' \
  ./ "$VPS:/opt/kubiox/"
ssh "$VPS" 'cd /opt/kubiox && docker compose -f docker-compose.prod.yml up -d --build && docker image prune -f >/dev/null && docker compose -f docker-compose.prod.yml ps'
