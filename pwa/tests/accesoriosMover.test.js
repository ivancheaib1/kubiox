import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project.js'
import { getAccessory } from '../src/engine/accessories.js'

describe('accesorios: mover, girar y medidas', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('mover, girar de a 90° y cambiar medidas', () => {
    const s = useProjectStore()
    const a = s.addAccessory(getAccessory('heladera'))
    s.moveAccessory(a.id, 1234.4, -50, 567.6)
    expect(a.transform).toMatchObject({ x: 1234, y: 0, z: 568 })
    s.rotateAccessory(a.id, 90)
    s.rotateAccessory(a.id, 90)
    s.rotateAccessory(a.id, 90)
    s.rotateAccessory(a.id, 90)
    expect(a.transform.rotation_y).toBe(0)
    s.rotateAccessory(a.id, -90)
    expect(a.transform.rotation_y).toBe(270)
    s.resizeAccessory(a.id, { width: 800, height: 0 })
    expect(a.dimensions).toMatchObject({ width: 800, height: 1800 })
  })

  it('un accesorio bloqueado no se mueve', () => {
    const s = useProjectStore()
    const a = s.addAccessory(getAccessory('sofa_3'))
    a.locked = true
    const before = { ...a.transform }
    s.moveAccessory(a.id, 999, 0, 999)
    expect(a.transform).toEqual(before)
  })
})
