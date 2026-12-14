import { createApp } from 'vue'
import { createPinia } from 'pinia'
import axios from 'axios'
import App from './App.vue'
import router from './router'
import { useAuthStore } from './stores/auth'
import './style.css'

const pinia = createPinia()
createApp(App).use(pinia).use(router).mount('#app')

// El access token dura 30 min: al primer 401 se renueva con el refresh token y
// se reintenta el pedido (varios 401 a la vez comparten la misma renovación).
// Si la renovación también falla, la sesión venció de verdad: al login.
let refreshPromise = null
axios.interceptors.response.use(
  (res) => res,
  async (err) => {
    const cfg = err.config || {}
    const url = cfg.url || ''
    const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/refresh') || url.includes('/auth/logout')
    if (err.response?.status !== 401 || isAuthEndpoint || cfg._retried) throw err
    const auth = useAuthStore(pinia)
    if (!auth.refreshToken) throw err
    try {
      refreshPromise = refreshPromise || auth.refreshAccessToken()
      const token = await refreshPromise
      refreshPromise = null
      cfg._retried = true
      cfg.headers = { ...cfg.headers, Authorization: `Bearer ${token}` }
      return axios(cfg)
    } catch {
      refreshPromise = null
      auth.logout()
      if (router.currentRoute.value.meta?.auth) router.push({ name: 'login' })
      throw err
    }
  }
)
