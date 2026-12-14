import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

// IndexedDB falso en memoria (kv + modules) — solo lo que usa el store de catálogo
const mem = vi.hoisted(() => ({ kv: new Map(), modules: new Map() }))
vi.mock('../src/db/local', () => ({
  db: {
    kv: {
      get: async (key) => (mem.kv.has(key) ? { key, value: mem.kv.get(key) } : undefined),
      put: async ({ key, value }) => { mem.kv.set(key, value) },
      bulkPut: async (rows) => { for (const { key, value } of rows) mem.kv.set(key, value) }
    },
    modules: {
      toArray: async () => [...mem.modules.values()],
      put: async (t) => { mem.modules.set(t.id, t) },
      delete: async (id) => { mem.modules.delete(id) },
      clear: async () => { mem.modules.clear() },
      bulkPut: async (ts) => { for (const t of ts) mem.modules.set(t.id, t) }
    },
    transaction: async (_mode, _table, fn) => fn()
  }
}))

// Servidor falso: catálogo base + /catalog/mine
const server = vi.hoisted(() => ({ mine: null, puts: 0, offline: false }))
vi.mock('axios', () => ({
  default: {
    get: async (url) => {
      if (server.offline) throw new Error('offline')
      if (url === '/api/v1/catalog/mine') return { data: { user_id: 'u1', ...server.mine } }
      return { data: [] }
    },
    put: async (url, body) => {
      if (server.offline) throw new Error('offline')
      server.puts++
      server.mine = JSON.parse(JSON.stringify(body))
      return { data: { user_id: 'u1', ...server.mine } }
    },
    delete: async () => ({})
  }
}))

import { useCatalogStore } from '../src/stores/catalog.js'
import { useAuthStore } from '../src/stores/auth.js'

const EMPTY = { materials: [], hardware: [], cantos: [], templates: [] }

beforeEach(() => {
  mem.kv.clear()
  mem.modules.clear()
  Object.assign(server, { mine: { ...EMPTY }, puts: 0, offline: false })
  setActivePinia(createPinia())
  useAuthStore().accessToken = 'tok'
})

describe('catálogo propio guardado en la cuenta', () => {
  it('un tablero, tapacanto y ferretería nuevos se guardan en el servidor', async () => {
    const cat = useCatalogStore()
    await cat.load()
    await cat.addMaterial({ name: 'Linho Fendi', thickness: 18, color: '#ccc' })
    await cat.addCanto({ name: 'Linho Fendi 0.45mm', thickness: 0.45, color: '#ccc' })
    await cat.addHardware({ name: 'Bisagra X' })
    await cat.pushCustomsToServer()
    expect(server.mine.materials.map((m) => m.name)).toEqual(['Linho Fendi 18mm'])
    expect(server.mine.cantos.map((c) => c.name)).toEqual(['Linho Fendi 0.45mm'])
    expect(server.mine.hardware.map((h) => h.name)).toEqual(['Bisagra X'])
  })

  it('en un navegador nuevo (IndexedDB vacío) se recupera todo desde el servidor', async () => {
    server.mine = {
      ...EMPTY,
      materials: [{ id: 'mat-1', code: 'CUSTOM-LF-18', name: 'Linho Fendi 18mm', custom: true }],
      cantos: [{ id: 'canto-1', name: 'LF 0.45', thickness: 0.45 }],
      templates: [{ id: 'tpl-1', name: 'Mi módulo' }]
    }
    mem.kv.set('custom_catalog_owner', 'u1')
    const cat = useCatalogStore()
    await cat.load()
    expect(cat.materials.some((m) => m.code === 'CUSTOM-LF-18')).toBe(true)
    expect(cat.cantos.some((c) => c.id === 'canto-1')).toBe(true)
    expect(cat.templates.some((t) => t.id === 'tpl-1')).toBe(true)
  })

  it('lo que ya estaba guardado solo en el navegador se sube la primera vez, sin perder lo del servidor', async () => {
    mem.kv.set('custom_materials', [{ id: 'mat-local', code: 'CUSTOM-A', name: 'A', custom: true }])
    server.mine = { ...EMPTY, materials: [{ id: 'mat-srv', code: 'CUSTOM-B', name: 'B', custom: true }] }
    const cat = useCatalogStore()
    await cat.load()
    expect(server.mine.materials.map((m) => m.id).sort()).toEqual(['mat-local', 'mat-srv'])
    expect(cat.materials.map((m) => m.id).sort()).toEqual(['mat-local', 'mat-srv'])
  })

  it('sin conexión se sigue con la copia local y se sube al volver', async () => {
    mem.kv.set('custom_catalog_owner', 'u1')
    server.offline = true
    const cat = useCatalogStore()
    await cat.load()
    await cat.addCanto({ name: 'Offline', thickness: 1, color: '#000' })
    await cat.pushCustomsToServer()
    expect(mem.kv.get('custom_catalog_dirty')).toBe(true)
    expect(cat.cantos.some((c) => c.name === 'Offline')).toBe(true)

    server.offline = false
    setActivePinia(createPinia())
    useAuthStore().accessToken = 'tok'
    await useCatalogStore().load()
    expect(server.mine.cantos.map((c) => c.name)).toEqual(['Offline'])
    expect(mem.kv.get('custom_catalog_dirty')).toBe(false)
  })

  it('borrar un tablero propio también lo borra del servidor', async () => {
    mem.kv.set('custom_catalog_owner', 'u1')
    const cat = useCatalogStore()
    await cat.load()
    const mat = await cat.addMaterial({ name: 'Borrar', thickness: 18, color: '#fff' })
    await cat.deleteMaterial(mat.id)
    await cat.pushCustomsToServer()
    expect(server.mine.materials).toEqual([])
  })
})
