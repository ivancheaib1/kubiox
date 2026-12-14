#!/usr/bin/env bash
# Guarda la clave de la API de Claude (Anthropic) en /opt/kubiox/.env y reinicia el
# backend (correr EN el servidor). La clave se crea en console.anthropic.com →
# API Keys. Activa el "Diseñador con IA" (Cocina con IA) del editor.
set -euo pipefail
ENV=/opt/kubiox/.env
read -rsp "Clave de la API de Anthropic (empieza con sk-ant-, no se ve al pegar): " KEY_; echo
[[ "$KEY_" == sk-ant-* ]] || { echo "No parece una clave de Anthropic (sk-ant-...)."; exit 1; }
set_var() { if grep -q "^$1=" "$ENV"; then sed -i "s|^$1=.*|$1=$2|" "$ENV"; else echo "$1=$2" >> "$ENV"; fi; }
set_var ANTHROPIC_API_KEY "$KEY_"
grep -q '^AI_MODEL=' "$ENV" || echo 'AI_MODEL=claude-sonnet-5-5' >> "$ENV"
echo "Clave guardada. Reiniciando el backend..."
cd /opt/kubiox && docker compose -f docker-compose.prod.yml up -d backend >/dev/null && sleep 6
echo "Listo. En el editor: botón «Cocina con IA» → pestaña «Describir»."
