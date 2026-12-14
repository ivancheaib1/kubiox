import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

const server = vi.hoisted(() => ({ posts: 0, puts: 0 }))
vi.mock('axios', () => ({
  default: {
    get: async () => ({ data: [] }),
    post: async () => {
      server.posts++
      await new Promise((r) => setTimeout(r, 5)) // respuesta lenta: el segundo guardado llega antes
      return { data: { id: 'remote-1' } }
    },
    put: async () => { server.puts++; return { data: {} } },
    delete: async () => ({})
  }
}))

import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { useProjectStore } from '../src/stores/project.js'

beforeEach(() => {
  server.posts = 0
  server.puts = 0
  setActivePinia(createPinia())
})

describe('canto guardado en el proyecto', () => {
  it('si el tapacanto no está en el catálogo cargado, el mueble conserva su canto', () => {
    const t = getTemplate('base_1_puerta')
    const structure = {
      ...t.structure,
      banding_overrides: {
        Puerta: { canto_id: 'canto-123', sides: ['left', 'right'], thickness: 0.45, color: '#ccc', name: 'Linho Fendi 0.45mm', profile: 'flat' }
      }
    }
    // cantos = {} → catálogo todavía sin cargar
    const { pieces } = generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES, {})
    const door = pieces.find((p) => p.name === 'Puerta')
    expect(door.banding_thickness).toBe(0.45)
    expect(door.banding_name).toBe('Linho Fendi 0.45mm')
    // Puerta alta: Izq./Der. (lo que se ve) son sus lados largos → en la lista
    // de corte van como T/B (convención: T/B = largo). En el 3D siguen a los costados.
    expect(door.edge_banding).toEqual(['top', 'bottom'])
    expect(door.banding_sides_3d).toEqual(['left', 'right'])
  })

  it('el catálogo cargado manda sobre la copia guardada (ej. canto editado)', () => {
    const t = getTemplate('base_1_puerta')
    const structure = {
      ...t.structure,
      banding_overrides: { Puerta: { canto_id: 'canto-123', sides: ['left'], thickness: 0.45, name: 'Viejo' } }
    }
    const cantos = { 'canto-123': { id: 'canto-123', thickness: 1, name: 'Nuevo 1mm', color: '#000' } }
    const door = generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES, cantos).pieces.find((p) => p.name === 'Puerta')
    expect(door.banding_thickness).toBe(1)
    expect(door.banding_name).toBe('Nuevo 1mm')
  })
})

describe('guardado en la nube', () => {
  it('dos guardados simultáneos de un proyecto nuevo crean UN solo proyecto', async () => {
    const project = useProjectStore()
    await Promise.all([project.saveToCloud(), project.saveToCloud()])
    expect(server.posts).toBe(1)
    expect(server.puts).toBe(1)
    expect(project.current.metadata.remote_id).toBe('remote-1')
  })

  it('un guardado fallido no traba los siguientes', async () => {
    const project = useProjectStore()
    const axios = (await import('axios')).default
    const orig = axios.post
    axios.post = async () => { throw new Error('offline') }
    await expect(project.saveToCloud()).rejects.toThrow('offline')
    axios.post = orig
    await project.saveToCloud()
    expect(project.current.metadata.remote_id).toBe('remote-1')
  })
})
