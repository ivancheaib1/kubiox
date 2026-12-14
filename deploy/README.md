# Producción en el VPS (Contabo) con Cloudflare

Arquitectura: **sin puertos web abiertos**. `cloudflared` abre un túnel saliente a
Cloudflare → `nginx` → landing/panel (`kubiox.com`), editor (`app.kubiox.com`) y
`/api` → backend. El firewall del VPS solo deja entrar SSH.

## 1. Preparar el VPS (una vez)

```bash
ssh-copy-id root@IP_DEL_VPS                       # tu llave SSH (pide la contraseña de Contabo)
ssh root@IP_DEL_VPS 'bash -s' < deploy/vps-preparar.sh
bash deploy/subir-vps.sh root@IP_DEL_VPS || true  # sube el código (el primer arranque falla sin .env: normal)
ssh root@IP_DEL_VPS 'bash /opt/kubiox/deploy/generar-env.sh'
```

## 2. Cloudflare Tunnel (panel de Cloudflare)

Zero Trust → **Networks → Tunnels**. Se puede reusar el túnel que ya existe
(`kubapp`) o crear uno nuevo:

1. Copiar el **token** del túnel (en "Install and run a connector", la cadena larga
   después de `--token`) y pegarlo en el servidor: `nano /opt/kubiox/.env` → `TUNNEL_TOKEN=`.
2. **Public Hostnames** del túnel, los tres con Service **HTTP → `nginx:80`**:
   `kubiox.com`, `www.kubiox.com`, `app.kubiox.com`.
3. SSL/TLS del dominio: modo **Full**, **Always Use HTTPS** activado.

Si se reusa el túnel viejo: al arrancar el conector del VPS nuevo, apagar el del
servidor anterior (`docker stop kubapp_cloudflared` allá) para que todo el tráfico
vaya al VPS.

## 3. Levantar

```bash
bash deploy/subir-vps.sh root@IP_DEL_VPS
ssh root@IP_DEL_VPS 'grep ADMIN_ /opt/kubiox/.env'   # tu usuario y contraseña de admin
```

## 4. Correo

**Recibir** (ventas@kubiox.com → tu Gmail): Cloudflare → el dominio → **Email →
Email Routing** → activar (agrega solo los registros MX y SPF) → crear la regla
`ventas@kubiox.com` → tu Gmail (confirmar el correo de verificación).

**Enviar** (avisos de la app y responder como ventas@): **Brevo** (brevo.com, plan gratis).
1. Senders, Domains → **Add a domain** `kubiox.com` → Brevo muestra registros
   **DKIM** (TXT/CNAME) y **DMARC**: cargarlos en Cloudflare → DNS (sin proxy, nube gris).
2. El **SPF** debe ser UNO solo que incluya a los dos:
   `v=spf1 include:_spf.mx.cloudflare.net include:spf.brevo.com ~all`
3. SMTP & API → **SMTP**: copiar *login* y generar una *SMTP key* → en el servidor
   `nano /opt/kubiox/.env` → `SMTP_USER=` (login) y `SMTP_PASSWORD=` (la key).
4. `ssh root@IP 'cd /opt/kubiox && docker compose -f docker-compose.prod.yml up -d backend'`
5. Probar desde el panel admin → **Planes → Contacto de ventas → Enviar prueba**.

Para responder desde Gmail como ventas@kubiox.com: Gmail → Configuración → Cuentas
→ "Enviar como" → servidor SMTP `smtp-relay.brevo.com`, puerto 587, con el mismo
login y SMTP key de Brevo.

## Operación

- **Actualizar** (después de cambios): `bash deploy/subir-vps.sh root@IP`.
- **Logs**: `ssh root@IP 'cd /opt/kubiox && docker compose -f docker-compose.prod.yml logs --tail 50 backend'`.
- **Respaldos**: automáticos todos los días a las 03:00 en `/opt/kubiox/backups` (14 días).
  Conviene bajarlos de vez en cuando a otra máquina: `rsync -av root@IP:/opt/kubiox/backups/ ./respaldos/`.
- **Restaurar** un respaldo: `gunzip -c backups/ARCHIVO.sql.gz | docker compose -f docker-compose.prod.yml exec -T postgres psql -U kubapp kubapp_db` (sobre una base vacía).
- **Migración nueva (009+)**: agregarla en `docker-compose.prod.yml` (instalaciones nuevas) y aplicarla en la base existente:
  `docker compose -f docker-compose.prod.yml exec -T postgres psql -U kubapp kubapp_db < database/migrations/009_xxx.sql`.
