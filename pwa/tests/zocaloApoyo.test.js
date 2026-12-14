// Un mueble de piso puesto sobre un zócalo de la biblioteca apoya en su borde
// superior: no lo atraviesa (ni al soltarlo, ni al moverlo, ni en el 2D).
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project.js'
import { computeSnap, resolveOverlaps, plinthTopUnder, settleOnPlinths } from '../src/engine/Placement.js'

const zocalo = (o = {}) => ({
  id: 'z1', template_id: 'zocalo_armado_10', structure: {},
  transform: { x: 0, y: 0, z: 0, rotation_y: 0 }, parameters: { width: 1200, height: 100, depth: 500 }, ...o
})
const mueble = (o = {}) => ({
  id: 'm1', template_id: 'base_2_puertas', structure: {},
  transform: { x: 3000, y: 0, z: 0, rotation_y: 0 }, parameters: { width: 600, height: 720, depth: 560 }, ...o
})

describe('plinthTopUnder', () => {
  it('devuelve la altura del zócalo que queda debajo', () => {
    expect(plinthTopUnder([zocalo()], 'm1', { width: 600, depth: 560 }, 100, 0)).toBe(100)
  })
  it('0 si no pisa ningún zócalo', () => {
    expect(plinthTopUnder([zocalo()], 'm1', { width: 600, depth: 560 }, 2000, 0)).toBe(0)
  })
})

describe('settleOnPlinths', () => {
  it('al llegar arriba de un zócalo sube a su borde superior', () => {
    const m = mueble()
    expect(settleOnPlinths([zocalo(), m], m, 300, 0, 0)).toBe(100)
  })
  it('al salir de arriba del zócalo vuelve al piso', () => {
    const m = mueble({ transform: { x: 300, y: 100, z: 0, rotation_y: 0 } })
    expect(settleOnPlinths([zocalo(), m], m, 3000, 0, 100)).toBe(0)
  })
  it('una alacena (mount wall) no se toca', () => {
    const m = mueble({ structure: { mount: 'wall' } })
    expect(settleOnPlinths([zocalo(), m], m, 300, 0, 0)).toBe(0)
  })
  it('un zócalo no se apila solo sobre otro zócalo', () => {
    const z2 = zocalo({ id: 'z2', transform: { x: 3000, y: 0, z: 0, rotation_y: 0 } })
    expect(settleOnPlinths([zocalo(), z2], z2, 300, 0, 0)).toBe(0)
  })
})

describe('resolveOverlaps / computeSnap con zócalo', () => {
  it('el mueble que se mueve no es empujado fuera del zócalo', () => {
    const mods = [zocalo(), mueble()]
    const r = resolveOverlaps(mods, 'm1', mods[1].parameters, 300, 0, 0)
    expect(r).toEqual({ x: 300, z: 0 })
  })
  it('al soltarlo pisando el zócalo solo en parte, igual apoya arriba', () => {
    const { y } = computeSnap([zocalo()], null, { width: 600, height: 720, depth: 560 }, 900, 0, null)
    expect(y).toBe(100)
  })
})

describe('store.moveModule sobre un zócalo', () => {
  let project
  beforeEach(() => {
    setActivePinia(createPinia())
    project = useProjectStore()
    project.newProject?.()
  })
  it('mover un bajo encima del zócalo lo deja apoyado arriba, y al sacarlo baja al piso', () => {
    const z = project.addModule('zocalo_armado_10', { x: 0, y: 0, z: 0 })
    const m = project.addModule('base_2_puertas', { x: 3000, y: 0, z: 0 })
    expect(z && m).toBeTruthy()
    project.moveModule(m.id, z.transform.x + 100, 0, z.transform.z)
    expect(m.transform.y).toBe(z.parameters.height)
    project.moveModule(m.id, z.transform.x + 3000, m.transform.y, z.transform.z)
    expect(m.transform.y).toBe(0)
  })
})
