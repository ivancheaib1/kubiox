import { defineStore } from 'pinia'
import axios from 'axios'
import { resetCrmAccess } from '../utils/crm'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    accessToken: localStorage.getItem('kubapp_dash_access') || null,
    // Renueva la sesión cuando vence el access token (30 min, ver main.js) y
    // se usa para el handoff al PWA (MyDashboard.vue/MyProjects.vue).
    refreshToken: localStorage.getItem('kubapp_dash_refresh') || null,
    user: null
  }),
  getters: {
    isLoggedIn: (s) => !!s.accessToken,
    authHeader: (s) => ({ Authorization: `Bearer ${s.accessToken}` })
  },
  actions: {
    async login(email, password) {
      const { data } = await axios.post('/api/v1/auth/login', { email, password })
      this.accessToken = data.access_token
      this.refreshToken = data.refresh_token
      localStorage.setItem('kubapp_dash_access', data.access_token)
      localStorage.setItem('kubapp_dash_refresh', data.refresh_token)
      await this.fetchMe()
    },
    async refreshAccessToken() {
      if (!this.refreshToken) throw new Error('Sin refresh token')
      const { data } = await axios.post('/api/v1/auth/refresh', { refresh_token: this.refreshToken })
      this.accessToken = data.access_token
      this.refreshToken = data.refresh_token
      localStorage.setItem('kubapp_dash_access', data.access_token)
      localStorage.setItem('kubapp_dash_refresh', data.refresh_token)
      return data.access_token
    },
    async fetchMe() {
      const { data } = await axios.get('/api/v1/users/me', { headers: this.authHeader })
      this.user = data
    },
    logout() {
      resetCrmAccess()
      const token = this.accessToken
      this.accessToken = null
      this.refreshToken = null
      this.user = null
      localStorage.removeItem('kubapp_dash_access')
      localStorage.removeItem('kubapp_dash_refresh')
      // Invalida el token en el backend (mismo token que puede estar en uso en el PWA vía handoff)
      if (token) {
        axios.post('/api/v1/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {})
      }
    }
  }
})
