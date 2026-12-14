#!/usr/bin/env bash
# Instala el Certificado de Origen de Cloudflare en el servidor (correr EN el servidor).
# Cloudflare → kubiox.com → SSL/TLS → Origin Server → Create Certificate muestra dos
# textos: "Origin Certificate" y "Private Key". Este script los pide de a uno.
set -euo pipefail
DIR=/opt/kubiox/certs
mkdir -p "$DIR"; chmod 700 "$DIR"
TMP=$(mktemp -d)
echo "1) Pegá el ORIGIN CERTIFICATE (desde -----BEGIN CERTIFICATE----- hasta -----END CERTIFICATE-----)"
echo "   y después presioná Enter y Ctrl+D:"
cat > "$TMP/origin.pem"
echo
echo "2) Pegá la PRIVATE KEY (desde -----BEGIN PRIVATE KEY----- hasta -----END PRIVATE KEY-----)"
echo "   y después presioná Enter y Ctrl+D:"
cat > "$TMP/origin.key"
echo
openssl x509 -in "$TMP/origin.pem" -noout >/dev/null 2>&1 || { echo "El certificado no es válido. Probá de nuevo."; rm -rf "$TMP"; exit 1; }
openssl pkey -in "$TMP/origin.key" -noout >/dev/null 2>&1 || { echo "La clave privada no es válida. Probá de nuevo."; rm -rf "$TMP"; exit 1; }
if [ "$(openssl x509 -in "$TMP/origin.pem" -noout -pubkey | openssl sha256)" != "$(openssl pkey -in "$TMP/origin.key" -pubout | openssl sha256)" ]; then
  echo "El certificado y la clave no corresponden entre sí. Probá de nuevo."; rm -rf "$TMP"; exit 1
fi
install -m 644 "$TMP/origin.pem" "$DIR/origin.pem"
install -m 600 "$TMP/origin.key" "$DIR/origin.key"
rm -rf "$TMP"
echo "Certificado instalado:"
openssl x509 -in "$DIR/origin.pem" -noout -subject -enddate
cd /opt/kubiox && docker compose -f docker-compose.prod.yml exec -T nginx nginx -s reload && echo "nginx recargado ✔"
