import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    host: true,
    port: 3001,
    // Hosts públicos servidos vía Cloudflare Tunnel → nginx → este dev server.
    // Vite 6 rechaza Host headers desconocidos si no están acá.
    allowedHosts: ['kubiox.com', 'www.kubiox.com', 'app.kubiox.com', 'panel.kubiox.com'],
    // LOCAL_DEV=1 (docker-compose.yml local): recarga en caliente directa en localhost:17301.
    hmr: process.env.LOCAL_DEV ? true : { clientPort: 443, protocol: 'wss' },
    // Ver nota en pwa/vite.config.js: Docker Desktop + Windows necesita polling
    // para que el dev server detecte cambios de archivos vía bind mount.
    watch: { usePolling: true, interval: 300 },
    proxy: {
      '/api': {
        target: 'http://backend:8000',
        changeOrigin: true
      }
    }
  }
})
