import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { generateBOM } from '../src/engine/BOM.js'
import { getTemplate } from '../src/engine/templates.js'
import { ledGeometry, ledConfig, ledFor } from '../src/engine/Led.js'

const make = (id, structurePatch) => {
  const t = getTemplate(id)
  const structure = { ...t.structure, ...structurePatch }
  const parameters = { ...t.defaults, material_id: 'MEL-BLA-18' }
  return { id: 'm', structure, parameters, ...generateModule({ structure }, parameters) }
}
const hw = (bom, name) => bom.find((r) => r.name === name)?.qty || 0

describe('luces LED empotradas', () => {
  it('ranura en la cara de abajo de un estante, a lo largo, cerca del frente', () => {
    // estante 764 × 18 × 500 (x, y, z)
    const box = { sx: 764, sy: 18, sz: 500, cx: 400, cy: 300, cz: 280 }
    const g = ledGeometry(box, { preset: 'std', offset: 40, margin: 20 })
    expect(g.thin).toBe('y')
    expect(g.along).toBe('x')
    expect(g.length).toBe(724)
    expect(g.groove.size).toEqual({ x: 724, y: 15, z: 17.5 })
    expect(g.groove.pos.y).toBeCloseTo(-(9 - 7.5)) // pegada a la cara de abajo
    expect(g.groove.pos.z).toBeCloseTo(250 - 40 - 8.75) // hacia el frente (+z)
    expect(g.warning).toBeNull()
  })

  it('avisa si la ranura deja menos de 3 mm de placa', () => {
    const g = ledGeometry({ sx: 600, sy: 15, sz: 400, cx: 0, cy: 0, cz: 0 }, { preset: 'std' })
    expect(g.warning).toMatch(/menos de 3 mm/)
  })

  it('lateral: la cara interior mira al centro del mueble', () => {
    const left = ledGeometry({ sx: 18, sy: 720, sz: 560, cx: 9, cy: 360, cz: 280 }, { face: 'inner' }, { x: 400, y: 360, z: 280 })
    const right = ledGeometry({ sx: 18, sy: 720, sz: 560, cx: 791, cy: 360, cz: 280 }, { face: 'inner' }, { x: 400, y: 360, z: 280 })
    expect(left.along).toBe('y')
    expect(left.groove.pos.x).toBeGreaterThan(0)
    expect(right.groove.pos.x).toBeLessThan(0)
  })

  it('perfil de la lista manda sobre las medidas; "Medidas propias" usa las cargadas', () => {
    expect(ledConfig({ preset: 'slim', width: 30 }).width).toBe(17.5)
    expect(ledConfig({ preset: 'custom', width: 20, depth: 10 })).toMatchObject({ width: 20, depth: 10 })
  })

  it('regla de estantes + pieza apagada; despiece con tira, perfil y fuente; corte con la ranura', () => {
    const m = make('placard_2_puertas_bat', {
      led_rules: { shelves: { preset: 'std' } },
      led_overrides: { 'Estante 1': { enabled: false } }
    })
    const shelves = m.pieces.filter((p) => p.type === 'shelf')
    expect(shelves.length).toBe(8) // dos columnas de 4
    expect(shelves.filter((p) => p.led)).toHaveLength(7)
    expect(ledFor(shelves[0], m.structure)).toBeNull()
    const bom = generateBOM([m])
    const per = ledGeometry(shelves[1].box, shelves[1].led).length / 1000
    expect(hw(bom, 'Tira LED 12V')).toBeCloseTo(7 * per, 1)
    expect(hw(bom, 'Perfil de aluminio LED con ala')).toBeCloseTo(7 * per, 1)
    expect(hw(bom, 'Fuente LED 12V')).toBe(Math.ceil((7 * per) / 5))
    const cut = bom.filter((r) => r.category === 'Corte')
    expect(cut.some((r) => r.name.includes('ranura LED 17.5×15 + pasacable Ø10'))).toBe(true)
    // las piezas con y sin ranura no se mezclan en la misma fila
    expect(cut.filter((r) => r.name.startsWith('Estante')).length).toBe(2)
    expect(shelves[1].machining.some((x) => x.type === 'led_groove')).toBe(true)
  })

  it('luz bajo alacena: regla de la base', () => {
    const m = make('alto_2_puertas', { led_rules: { base: { preset: 'slim', position: 'front' } } })
    const base = m.pieces.find((p) => p.name === 'Base')
    expect(base.led.depth).toBe(8)
  })
})
