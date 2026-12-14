// Pre-generado (scripts/prerender.mjs): arma la landing "/" y las páginas legales en HTML
// al compilar, para que buscadores y motores de IA (que no ejecutan JavaScript)
// lean todo el contenido. En el navegador, la app se monta igual que siempre.
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createRouter, createMemoryHistory, RouterView } from 'vue-router'
import { createPinia } from 'pinia'
import Landing from './views/Landing.vue'
import LegalPage from './views/LegalPage.vue'
import PartnersPage from './views/PartnersPage.vue'
import { LEGAL_PAGES } from './content/legal.js'

const Empty = { render: () => null }

// En Node no hay localStorage: la landing pre-generada es la de un visitante sin sesión.
if (typeof globalThis.localStorage === 'undefined') {
  const mem = new Map()
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
    clear: () => mem.clear()
  }
}

// url: "/" (landing) o una página legal ("/privacidad", ...).
export async function render(url = '/') {
  const app = createSSRApp({ render: () => h(RouterView) })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'landing', component: Landing },
      ...LEGAL_PAGES.map((p) => ({ path: `/${p.slug}`, name: `legal-${p.slug}`, component: LegalPage, meta: { legal: p.slug } })),
      { path: '/partners', name: 'partners', component: PartnersPage },
      { path: '/registro', name: 'register', component: Empty },
      { path: '/login', name: 'login', component: Empty },
      { path: '/me', name: 'my-dashboard', component: Empty }
    ]
  })
  app.use(createPinia()).use(router)
  await router.push(url)
  await router.isReady()
  return renderToString(app)
}
