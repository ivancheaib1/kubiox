import { defineStore } from 'pinia'
import axios from 'axios'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    accessToken: localStorage.getItem('kubapp_access') || null,
    refreshToken: localStorage.getItem('kubapp_refresh') || null,
    user: null,
    planCode: localStorage.getItem('kubapp_plan_code') || null, // código del plan activo (Plan.code) — null si no hay suscripción
  }),
  getters: {
    isLoggedIn: (s) => !!s.accessToken
  },
  actions: {
    async login(email, password) {
      const { data } = await axios.post('/api/v1/auth/login', { email, password })
      this.accessToken = data.access_token
      this.refreshToken = data.refresh_token
      localStorage.setItem('kubapp_access', data.access_token)
      localStorage.setItem('kubapp_refresh', data.refresh_token)
      await this.fetchMe()
    },
    // Recibe una sesión ya iniciada en el dashboard (mismo backend, distinto origen/puerto).
    async loginWithTokens(accessToken, refreshToken = null) {
      this.accessToken = accessToken
      localStorage.setItem('kubapp_access', accessToken)
      if (refreshToken) {
        this.refreshToken = refreshToken
        localStorage.setItem('kubapp_refresh', refreshToken)
      }
      await this.fetchMe()
    },
    // Renueva el access token con el refresh token guardado. Lanza si no hay
    // refresh token o si el backend lo rechaza (expirado/revocado) — quien
    // llama debe deslogear en ese caso. Ver interceptor 401 en main.js.
    async refreshAccessToken() {
      if (!this.refreshToken) throw new Error('Sin refresh token')
      const { data } = await axios.post('/api/v1/auth/refresh', { refresh_token: this.refreshToken })
      this.accessToken = data.access_token
      this.refreshToken = data.refresh_token
      localStorage.setItem('kubapp_access', data.access_token)
      localStorage.setItem('kubapp_refresh', data.refresh_token)
      return data.access_token
    },
    async fetchMe() {
      const { data } = await axios.get('/api/v1/users/me', {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      })
      this.user = data
    },
    setPlanCode(code) {
      this.planCode = code
      if (code) localStorage.setItem('kubapp_plan_code', code)
      else localStorage.removeItem('kubapp_plan_code')
    },
    logout() {
      const token = this.accessToken
      this.accessToken = null
      this.refreshToken = null
      this.user = null
      this.planCode = null
      localStorage.removeItem('kubapp_access')
      localStorage.removeItem('kubapp_refresh')
      localStorage.removeItem('kubapp_plan_code')
      if (token) {
        axios.post('/api/v1/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {})
      }
    }
  }
})
