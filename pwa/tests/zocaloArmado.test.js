import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { generateBOM } from '../src/engine/BOM.js'
import { getTemplate } from '../src/engine/templates.js'
import { computeSnap } from '../src/engine/Placement.js'

const make = (id, patch = {}, params = {}) => {
  const t = getTemplate(id)
  const structure = { ...t.structure, plinth_frame: { ...t.structure.plinth_frame, ...patch } }
  const parameters = { ...t.defaults, material_id: 'MEL-BLA-18', ...params }
  return { id: 'z', structure, parameters, transform: { x: 0, y: 0, z: 0 }, ...generateModule({ structure }, parameters) }
}

describe('zócalo armado', () => {
  it('frente, fondo, 2 laterales y los listones pedidos, todo a la altura del zócalo', () => {
    const m = make('zocalo_armado_10', { slats: 3 })
    const names = m.pieces.map((p) => p.name)
    expect(names).toEqual(expect.arrayContaining(['Frente zócalo', 'Fondo zócalo', 'Lateral zócalo izquierdo', 'Lateral zócalo derecho', 'Listón zócalo 1', 'Listón zócalo 3']))
    expect(m.pieces.filter((p) => p.name.startsWith('Listón'))).toHaveLength(3)
    expect(m.pieces.every((p) => p.box.sy === 100)).toBe(true)
    // laterales y listones entran justo entre frente y fondo: 500 - 2×18
    expect(m.pieces.find((p) => p.name === 'Listón zócalo 2').box.sz).toBe(500 - 36)
    // listones repartidos parejo entre los laterales
    const xs = m.pieces.filter((p) => p.name.startsWith('Listón')).map((p) => p.box.cx)
    expect(xs[1] - xs[0]).toBeCloseTo(xs[2] - xs[1])
  })
  it('sin fondo: los laterales llegan hasta atrás', () => {
    const m = make('zocalo_armado_sin_fondo')
    expect(m.pieces.some((p) => p.name === 'Fondo zócalo')).toBe(false)
    expect(m.pieces.find((p) => p.name === 'Lateral zócalo izquierdo').box.sz).toBe(500 - 18)
  })
  it('altura a gusto y despiece con tornillos, sin patas', () => {
    const m = make('zocalo_armado_10', { slats: 2 }, { height: 120 })
    expect(m.pieces.every((p) => p.box.sy === 120)).toBe(true)
    const bom = generateBOM([m])
    expect(bom.filter((r) => r.category === 'Corte').length).toBeGreaterThan(0)
    expect(bom.find((r) => r.name.startsWith('Tornillo confirmat'))?.qty).toBe(4 * 2 * 2)
    expect(bom.find((r) => r.name === 'Pata regulable 100mm')).toBeUndefined()
  })
  it('un bajo puesto encima se apoya a la altura del zócalo', () => {
    const z = make('zocalo_armado_10', {}, { width: 800, depth: 560 })
    const r = computeSnap([z], 'nuevo', { width: 800, depth: 560, height: 720 }, 0, 0, null)
    expect(r.y).toBe(100)
  })
})
