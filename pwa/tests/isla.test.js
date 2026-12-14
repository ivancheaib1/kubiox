import { describe, it, expect } from 'vitest'
import { generateModule, islandConfig } from '../src/engine/ModuleTemplate.js'
import { generateBOM } from '../src/engine/BOM.js'
import { getTemplate } from '../src/engine/templates.js'

const gen = (id, structurePatch = {}, params = {}) => {
  const t = getTemplate(id)
  const structure = { ...t.structure, island: { ...t.structure.island, ...structurePatch } }
  const p = { ...t.defaults, material_id: 'MEL-BLA-18', ...params }
  return { structure, parameters: p, ...generateModule({ structure }, p) }
}
const named = (pieces, re) => pieces.filter((p) => re.test(p.name))
const hw = (bom, name) => bom.find((r) => r.name === name)?.qty || 0
const bomOf = (m) => generateBOM([{ id: 'm', ...m }])

describe('isla de cocina', () => {
  it('mueble con cajones: mesada de granito, cuerpo corrido por el voladizo, zócalo y panel trasero', () => {
    const m = gen('isla_mediana_cajones') // 1800 × 900 × 1000, voladizo 300, vuelo 20
    const [top] = named(m.pieces, /^Mesada de granito/)
    expect(top.type).toBe('stone_top')
    expect(top.box).toMatchObject({ sx: 1800, sy: 20, sz: 1000, cy: 890 })
    const lat = m.pieces.find((p) => p.name === 'Lateral izquierdo')
    // cuerpo: x desde 20 (vuelo), z desde 300 (voladizo), y desde 100 (zócalo)
    expect(lat.box.cx).toBeCloseTo(20 + 9)
    expect(lat.box.sz).toBe(1000 - 20 - 300)
    expect(lat.box.cy).toBeCloseTo(100 + (900 - 20 - 100) / 2)
    expect(named(m.pieces, /^Frente cajón/)).toHaveLength(3)
    expect(named(m.pieces, /^Zócalo/)).toHaveLength(4)
    expect(m.pieces.some((p) => p.name === 'Panel trasero isla')).toBe(true)
    expect(named(m.pieces, /^Asiento banqueta/)).toHaveLength(3) // 1800 / 600
  })

  it('el granito, las banquetas y el anafe no van a la lista de cortes; el granito va por m²', () => {
    const m = gen('isla_grande_anafe') // 2400 × 1100
    const bom = bomOf(m)
    expect(bom.filter((r) => r.category === 'Corte').some((r) => /granito|banqueta|Anafe/i.test(r.name))).toBe(false)
    expect(hw(bom, 'Mesada de granito')).toBeCloseTo(2.64, 2)
    expect(hw(bom, 'Banqueta alta')).toBe(3)
    expect(hw(bom, 'Guía telescópica')).toBe(3)
    expect(m.pieces.find((p) => p.type === 'stone_top').name).toBe('Mesada de granito (calado anafe 580×510)')
    expect(m.pieces.some((p) => p.type === 'cooktop')).toBe(true)
  })

  it('mesada de placa: va a la lista de cortes como una pieza más', () => {
    const m = gen('isla_simple_placa')
    const bom = bomOf(m)
    expect(bom.some((r) => r.category === 'Corte' && r.name.includes('Mesada'))).toBe(true)
    expect(hw(bom, 'Mesada de granito')).toBe(0)
  })

  it('base de hierro: 4 patas, marco y estante; sin mueble', () => {
    const m = gen('isla_hierro_granito')
    const bom = bomOf(m)
    expect(m.pieces.filter((p) => p.type === 'leg_square_tube')).toHaveLength(4)
    expect(m.pieces.some((p) => p.name === 'Lateral izquierdo')).toBe(false)
    expect(hw(bom, 'Pata caño cuadrado de hierro')).toBe(4)
    expect(hw(bom, 'Caño estructural de hierro')).toBeGreaterThan(5)
    expect(m.pieces.some((p) => p.name === 'Estante inferior')).toBe(true)
  })

  it('cascada: dos laterales de granito hasta el piso, contados en m²', () => {
    const m = gen('isla_cascada') // 1800 × 900 × 900, granito 30
    const sides = named(m.pieces, /^Lateral cascada/)
    expect(sides).toHaveLength(2)
    expect(sides[0].box).toMatchObject({ sx: 30, sy: 870, sz: 900 })
    expect(hw(bomOf(m), 'Mesada de granito')).toBeCloseTo(1.8 * 0.9 + 2 * 0.87 * 0.9, 2)
  })

  it('barra a doble altura y esquinas redondeadas; sin asientos si se apagan', () => {
    const m = gen('isla_doble_altura', { corner_radius: 100, seats: { enabled: false } })
    const bar = m.pieces.find((p) => p.name === 'Barra de granito')
    expect(bar.box.cy).toBeCloseTo(1100 - 10)
    expect(m.pieces.find((p) => p.name === 'Frente de barra').box.sy).toBe(1100 - 20 - 900)
    expect(bar.shape.corner_radii.uv00).toBeGreaterThan(0)
    expect(named(m.pieces, /banqueta/)).toHaveLength(0)
  })

  it('config: completa con los valores por defecto sin perder lo propio', () => {
    const c = islandConfig({ island: { bar: { enabled: true } } })
    expect(c.bar).toEqual({ enabled: true, height: 1100, depth: 350 })
    expect(c.plinth.enabled).toBe(true)
    expect(c.base).toBe('cabinet')
  })
})
