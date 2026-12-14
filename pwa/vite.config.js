import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'fs'

// Sello de versión: fecha y hora de cada build (también en cada reconstrucción de `--watch`), para
// saber con certeza qué versión está corriendo cada navegador.
// El sello va en ISO (UTC) y la app lo muestra en la fecha/hora local del dispositivo.
// También exporta el número de versión del package.json.
const APP_VERSION = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version
function buildStamp() {
  let stamp = ''
  return {
    name: 'build-stamp',
    buildStart() { stamp = new Date().toISOString() },
    resolveId(id) { return id === 'virtual:build-stamp' ? '\0build-stamp' : null },
    load(id) {
      return id === '\0build-stamp'
        ? `export default ${JSON.stringify(stamp || 'dev')}\nexport const appVersion = ${JSON.stringify(APP_VERSION)}`
        : null
    },
  }
}

export default defineConfig({
  // outDir está fuera del root (/dist-out) → hay que declarar emptyOutDir explícito.
  // Limpia el dir al arrancar el watch: un `docker compose restart pwa-build`
  // borra los chunks con hash viejo que se van acumulando entre rebuilds.
  build: { emptyOutDir: true },
  plugins: [
    buildStamp(),
    vue(),
    VitePWA({
      // 'prompt': el SW nuevo se detecta (chequeo periódico + al volver a la
      // pestaña, ver PwaUpdatePrompt.vue) pero NO se aplica solo — se avisa con
      // un toast y el usuario decide cuándo recargar. Antes era 'autoUpdate'
      // (recarga sola apenas hay SW nuevo), pero con deploys frecuentes eso
      // borraba lo que la persona estaba escribiendo en ese momento (ver
      // sesión 2026-09-14). injectRegister sigue en null: el registro lo hace
      // a mano PwaUpdatePrompt.vue (useRegisterSW), no el script auto-inyectado.
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        id: '/',
        // Atajos al mantener apretado el ícono en Android: proyectos y clientes abren DENTRO de la app.
        shortcuts: [
          { name: 'Mis proyectos', short_name: 'Proyectos', url: '/proyectos', icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Clientes', short_name: 'Clientes', url: '/clientes', icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }] }
        ],
        name: 'Kubiox — Diseño de muebles',
        short_name: 'Kubiox',
        description: 'Sistema paramétrico de diseño de muebles de melamina',
        theme_color: '#f4f5f6',
        background_color: '#f4f5f6',
        display: 'standalone',
        orientation: 'any',
        lang: 'es',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api/],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /\/api\/v1\/catalog\/.*/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'kubapp-catalog',
              expiration: { maxEntries: 20, maxAgeSeconds: 7 * 24 * 3600 }
            }
          }
        ]
      },
      // Se sirve el BUILD (contenedor pwa-build + nginx estático), no el dev
      // server — el SW de dev sigue apagado a propósito.
      devOptions: { enabled: false }
    })
  ],
  server: {
    host: true,
    port: 3000,
    // Hosts públicos servidos vía Cloudflare Tunnel → nginx → este dev server.
    // Vite 6 rechaza Host headers desconocidos si no están acá.
    allowedHosts: ['kubiox.com', 'www.kubiox.com', 'app.kubiox.com', 'panel.kubiox.com'],
    // LOCAL_DEV=1: Vite corriendo directo en la máquina (fuera de Docker), con
    // recarga en caliente normal en vez de la del túnel por wss/443.
    hmr: process.env.LOCAL_DEV ? true : { clientPort: 443, protocol: 'wss' },
    // Docker Desktop en Windows no propaga bien los eventos de inotify a través
    // del bind mount: sin polling, Vite podía servir versiones viejas de los
    // archivos hasta reiniciar el contenedor. Con polling detecta los cambios.
    watch: { usePolling: true, interval: 300 },
    proxy: {
      '/api': {
        target: process.env.API_TARGET || 'http://backend:8000',
        changeOrigin: true
      }
    }
  }
})
