import { describe, it, expect } from 'vitest'
import { getTemplate } from '../src/engine/templates.js'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'

const door = (front) => {
  const t = getTemplate('esquinero_diamante')
  const structure = { ...JSON.parse(JSON.stringify(t.structure)), ...(front ? { front } : {}) }
  structure.corner = { ...structure.corner, fillers: false } // geometría sin separadores
  const params = { ...t.defaults }
  const m = generateModule({ structure }, params, DEFAULT_CLEARANCES)
  return { d: m.pieces.find((p) => p.name === 'Puerta diamante'), params }
}

describe('puerta del esquinero diamante', () => {
  it('por fuera: su cara de atrás apoya en los cantos y llega a 1,5 mm de cada borde', () => {
    const { d, params } = door({ mount: 'outside', overlay: 'custom', gap: 1.5 })
    const { width: WA, depth: D, thickness: T } = params
    expect((d.box.cx + d.box.cz) - T * Math.SQRT2 / 2).toBeCloseTo(WA + D, 0)
    expect(d.dimensions.width).toBe(Math.round(Math.SQRT2 * (WA - D) - 3))
  })

  it('aunque el mueble pida embutida, la del diamante va siempre por fuera', () => {
    const out = door({ mount: 'outside' }).d
    const { d } = door({ mount: 'inside' })
    expect(d.box.cx + d.box.cz).toBeCloseTo(out.box.cx + out.box.cz, 3)
  })
})

describe('puertas del esquinero alineadas con los demás muebles', () => {
  it('sin montaje elegido, diamante y L tienen el mismo alto y altura que un bajo común', () => {
    const tops = (id) => {
      const t = getTemplate(id)
      return generateModule(t, { ...t.defaults }, DEFAULT_CLEARANCES).pieces.filter((p) => p.type === 'door')
        .map((p) => [p.box.cy - p.box.sy / 2, p.box.cy + p.box.sy / 2])
    }
    const ref = tops('base_2_puertas')[0]
    for (const id of ['esquinero_diamante', 'esquinero_inferior', 'esquinero_l_doble_der']) {
      for (const [y0, y1] of tops(id)) {
        expect(y0).toBeCloseTo(ref[0], 5)
        expect(y1).toBeCloseTo(ref[1], 5)
      }
    }
  })
})
