import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'

const gen = (id, over = {}, params = {}) => {
  const t = getTemplate(id)
  const structure = { ...JSON.parse(JSON.stringify(t.structure)), legs_v2: true, ...over }
  const parameters = { ...t.defaults, ...params }
  return { id, structure, parameters, transform: { x: 0, y: 0, z: 0, rotation_y: 0 }, ...generateModule({ structure }, parameters, DEFAULT_CLEARANCES) }
}
const piece = (m, n) => m.pieces.find((p) => p.name === n)
const hi = (p, a) => p.box['c' + a] + p.box['s' + a] / 2
const lo = (p, a) => p.box['c' + a] - p.box['s' + a] / 2

describe('bajos de cocina: fajas en vez de tapa', () => {
  it('los bajos de cocina vienen sin tapa: faja delantera (parada; acostada si tiene cajones) y trasera de 100mm arriba', () => {
    for (const id of ['base_1_puerta', 'base_2_puertas', 'base_cajonera_3', 'base_cajonera_4', 'base_fregadero']) {
      const m = gen(id)
      expect(piece(m, 'Tapa')).toBeUndefined()
      const f = piece(m, 'Faja delantera'), t = piece(m, 'Faja trasera')
      const drawers = m.pieces.some((p) => p.type === 'drawer_front')
      // Con cajones va acostada (parada se metía en los laterales del cajón de arriba).
      expect(drawers ? f.box.sz : f.box.sy).toBe(100)
      expect(drawers ? f.box.sy : f.box.sz).toBe(18)
      expect(hi(f, 'y')).toBeCloseTo(m.parameters.height, 5)
      expect(hi(f, 'z')).toBeLessThanOrEqual(m.parameters.depth)
      expect(lo(t, 'z')).toBeCloseTo(0, 5)
    }
  })

  it('la faja delantera puede ir acostada o parada; y se puede volver a la tapa completa', () => {
    expect(piece(gen('base_2_puertas', { top_rails: { front: 'horizontal' } }), 'Faja delantera').box.sz).toBe(100)
    const v = gen('base_2_puertas', { top_rails: { front: 'vertical', width: 120 } })
    const f = piece(v, 'Faja delantera')
    expect(f.box.sy).toBe(120)
    expect(f.box.sz).toBe(18)
    expect(hi(f, 'y')).toBeCloseTo(v.parameters.height, 5)
    expect(piece(gen('base_2_puertas', { top: undefined }), 'Tapa')).toBeTruthy()
  })

  it('las fajas van a la lista de corte, atornilladas a los laterales', () => {
    const m = gen('base_2_puertas')
    const bom = generateBOM([m])
    expect(bom.find((r) => /confirmat/.test(r.name)).qty).toBe(12) // base 4 + 2 fajas × 4
    expect(piece(m, 'Lateral izquierdo').machining.some((s) => s.type === 'screw' && /Faja/.test(s.into))).toBe(true)
  })
})

describe('patas regulables', () => {
  it('4 patas de 100mm debajo; el cuerpo arriba de las patas y la altura total igual', () => {
    const m = gen('base_2_puertas', { legs: { enabled: true, height: 100 } }, { height: 820 })
    const legs = m.pieces.filter((p) => p.type === 'leg_adjustable')
    expect(legs).toHaveLength(4)
    expect(legs.every((p) => lo(p, 'y') === 0 && hi(p, 'y') === 100)).toBe(true)
    expect(lo(piece(m, 'Base'), 'y')).toBeCloseTo(100, 5)
    expect(hi(piece(m, 'Lateral izquierdo'), 'y')).toBeCloseTo(820, 5)
    expect(generateBOM([m]).find((r) => r.name === 'Pata regulable 100mm').qty).toBe(4)
  })

  it('más de 1m de ancho: 6 patas; sin patas no se cuentan (muebles nuevos)', () => {
    expect(gen('base_2_puertas', { legs: { enabled: true } }, { width: 1200, height: 820 }).pieces.filter((p) => p.type === 'leg_adjustable')).toHaveLength(6)
    expect(generateBOM([gen('base_2_puertas')]).some((r) => /Pata regulable/.test(r.name))).toBe(false)
  })
})
