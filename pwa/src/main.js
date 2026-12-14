import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { useSettingsStore } from './stores/settings'
import axios from 'axios'
import App from './App.vue'
import router from './router'
import { useAuthStore } from './stores/auth'
import './styles/theme.css'
import { rememberOpen } from './directives/rememberOpen'

const pinia = createPinia()
const app = createApp(App)
app.use(pinia).use(router)
// Secciones desplegables (<details>) que recuerdan si quedaron abiertas o cerradas
app.directive('remember-open', rememberOpen)

// El access token dura 30min (backend/app/config.py) — sin esto, cualquier
// sesión abierta más tiempo moría con "Token inválido o expirado" a mitad de
// trabajo. Al primer 401 (que no sea login/refresh en sí, ni un reintento ya
// hecho) probamos renovar con el refresh token antes de deslogear; varios 401
// simultáneos comparten la misma promesa de refresh para no pedirlo en paralelo.
let refreshPromise = null

axios.interceptors.response.use(
  (res) => res,
  async (err) => {
    const url = err.config?.url || ''
    const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/refresh')
    if (err.response?.status === 401 && !isAuthEndpoint && !err.config?._retried) {
      const auth = useAuthStore(pinia)
      if (auth.isLoggedIn && auth.refreshToken) {
        try {
          refreshPromise = refreshPromise || auth.refreshAccessToken()
          const newToken = await refreshPromise
          refreshPromise = null
          err.config._retried = true
          err.config.headers = { ...err.config.headers, Authorization: `Bearer ${newToken}` }
          return axios(err.config)
        } catch {
          refreshPromise = null
          // El refresh también falló (expirado/revocado) — sigue abajo a deslogear.
        }
      }
      if (auth.isLoggedIn) {
        auth.logout()
        window.location.reload()
      }
    }
    return Promise.reject(err)
  }
)

// Tema claro/oscuro antes de pintar la app (evita el destello blanco).
useSettingsStore(pinia).applyTheme()
app.mount('#app')
