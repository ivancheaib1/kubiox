import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project'

const doors = (m) => m.pieces.filter((p) => p.type === 'door')
const fronts = (m) => m.pieces.filter((p) => p.type === 'drawer_front')

describe('montaje de puertas/cajones para todo el proyecto', () => {
  let s
  beforeEach(() => { setActivePinia(createPinia()); s = useProjectStore() })

  it('exterior en todos: puertas y cajones pasan a superpuestos, y los nuevos también', () => {
    const a = s.addModule('base_2_puertas')
    const b = s.addModule('base_cajonera_3')
    // arrancan embutidos (por defecto son exteriores) para ver el cambio
    s.applyFrontMountAll({ mount: 'inside' }, 'all')
    const zDoor = doors(a)[0].box.cz
    const n = s.applyFrontMountAll({ mount: 'outside', overlay: 'half' }, 'all')
    expect(n).toBe(2)
    expect(a.structure.front.mount).toBe('outside')
    expect(b.structure.front.mount).toBe('outside')
    expect(doors(a)[0].box.cz).toBeGreaterThan(zDoor) // la puerta queda por delante del mueble
    expect(fronts(b)[0].box.cz).toBeGreaterThan(b.parameters.depth - 1)
    const c = s.addModule('base_1_puerta')
    expect(c.structure.front.mount).toBe('outside')
  })

  it('solo puertas: los cajones quedan embutidos', () => {
    const a = s.addModule('base_2_puertas')
    const b = s.addModule('base_cajonera_3')
    s.applyFrontMountAll({ mount: 'inside' }, 'all')
    s.applyFrontMountAll({ mount: 'outside', overlay: 'flush' }, 'doors')
    expect(a.structure.front).toMatchObject({ mount: 'outside', overlay: 'flush' })
    expect(b.structure.front.mount).toBe('inside')
    expect(s.addModule('base_cajonera_3').structure.front.mount).toBe('inside')
  })

  it('solo cajones; los bloqueados no se tocan', () => {
    const a = s.addModule('base_2_puertas')
    const b = s.addModule('base_cajonera_3')
    const c = s.addModule('base_cajonera_3')
    s.applyFrontMountAll({ mount: 'inside' }, 'all')
    s.toggleLock('modules', c.id)
    const n = s.applyFrontMountAll({ mount: 'outside', overlay: 'half' }, 'drawers')
    expect(n).toBe(1)
    expect(b.structure.front.mount).toBe('outside')
    expect(c.structure.front.mount).toBe('inside')
    expect(a.structure.front.mount).toBe('inside')
  })
})
