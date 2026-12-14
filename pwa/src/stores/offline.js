import { defineStore } from 'pinia'
import axios from 'axios'
import { db } from '../db/local'
import { useAuthStore } from './auth'

// Cola de sincronización offline/online (spec §5.7): autosave local + flush al reconectar
export const useOfflineStore = defineStore('offline', {
  state: () => ({
    pending: 0,
    online: navigator.onLine,
    lastSync: null,
    initialized: false
  }),
  actions: {
    init() {
      if (this.initialized) return
      this.initialized = true
      window.addEventListener('online', () => {
        this.online = true
        this.flush()
      })
      window.addEventListener('offline', () => {
        this.online = false
      })
      this.refreshPending()
    },
    // synced: la copia es igual a la de la nube (false = tiene cambios sin subir,
    // p.ej. trabajo sin internet). Al abrir el proyecto se usa para no perderlos.
    async saveLocal(name, tree, synced = false) {
      await db.projects.put({ id: 'current', name, data: tree, synced: !!synced, updated_at: new Date().toISOString() })
    },
    async loadLocal() {
      return (await db.projects.get('current'))?.data || null
    },
    async loadLocalRecord() {
      return (await db.projects.get('current')) || null
    },
    async queueChange(change) {
      await db.queue.add({ ...change, created_at: new Date().toISOString() })
      await this.refreshPending()
      await this.flush()
    },
    // El proyecto ya se guardó entero en la nube: los cambios encolados de ese
    // proyecto son más viejos y, si se enviaran después, pisarían lo nuevo.
    async dropQueued(projectId) {
      await db.queue.filter((c) => c.project_id === projectId).delete()
      await this.refreshPending()
    },
    async refreshPending() {
      this.pending = await db.queue.count()
    },
    async flush() {
      const auth = useAuthStore()
      if (!navigator.onLine || !auth.isLoggedIn) return
      const items = await db.queue.toArray()
      if (!items.length) return
      try {
        const changes = items.map(({ id, created_at, ...c }) => c)
        await axios.post('/api/v1/sync/', { changes }, { headers: { Authorization: `Bearer ${auth.accessToken}` } })
        await db.queue.clear()
        this.pending = 0
        this.lastSync = new Date().toISOString()
      } catch {
        // Se reintenta en el próximo evento online o cambio
      }
    }
  }
})
