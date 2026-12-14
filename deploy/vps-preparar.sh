#!/usr/bin/env bash
# Prepara un VPS Ubuntu/Debian nuevo para Kubiox (correr UNA vez, como root):
#   ssh root@IP 'bash -s' < deploy/vps-preparar.sh
# Instala Docker + Compose, firewall (solo SSH: la web entra por Cloudflare Tunnel,
# sin puertos abiertos), fail2ban, actualizaciones de seguridad automáticas, swap
# y la zona horaria de Paraguay. No toca la configuración de SSH.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

echo "== DNS estable (los de Contabo a veces no responden): Cloudflare + Google"
mkdir -p /etc/systemd/resolved.conf.d
printf "[Resolve]\nDNS=1.1.1.1 8.8.8.8 2606:4700:4700::1111\nFallbackDNS=1.0.0.1 8.8.4.4 9.9.9.9\nDomains=~.\n" > /etc/systemd/resolved.conf.d/kubiox-dns.conf
systemctl restart systemd-resolved

echo "== Paquetes del sistema"
apt-get update -y
apt-get upgrade -y
apt-get install -y ca-certificates curl ufw fail2ban unattended-upgrades rsync git

echo "== Docker"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker
docker compose version

echo "== Buffers UDP grandes (el túnel de Cloudflare usa QUIC: con los de fábrica va lentísimo)"
printf "net.core.rmem_max=7500000\nnet.core.wmem_max=7500000\n" > /etc/sysctl.d/99-kubiox-udp.conf
sysctl --system >/dev/null

echo "== Zona horaria"
timedatectl set-timezone America/Asuncion || true

echo "== Swap (2 GB) si no hay"
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== Firewall: solo SSH"
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw --force enable
ufw status verbose

echo "== fail2ban (protege SSH de ataques de fuerza bruta)"
systemctl enable --now fail2ban

echo "== Actualizaciones de seguridad automáticas"
dpkg-reconfigure -f noninteractive unattended-upgrades || true

mkdir -p /opt/kubiox
echo "Listo. Carpeta del proyecto: /opt/kubiox"
