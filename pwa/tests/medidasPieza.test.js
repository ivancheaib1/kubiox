// Medidas propias de una pieza (structure.size_overrides): cambia SOLO esa pieza.
import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'

function gen(id, patch = {}, dims = {}) {
  const t = getTemplate(id)
  return generateModule({ structure: { ...JSON.parse(JSON.stringify(t.structure)), ...patch } }, { ...t.defaults, ...dims }, DEFAULT_CLEARANCES).pieces
}
const by = (ps, n) => ps.find((p) => p.name === n)

describe('medidas de una pieza', () => {
  it('achicar el alto de una puerta: queda fija abajo, no toca la otra puerta y cambia su medida de corte', () => {
    const base = gen('base_2_puertas')
    const ps = gen('base_2_puertas', { size_overrides: { 'Puerta 1': { sy: 600 } } })
    const d0 = by(base, 'Puerta 1'), d = by(ps, 'Puerta 1')
    expect(d.box.sy).toBe(600)
    expect(d.box.cy - d.box.sy / 2).toBeCloseTo(d0.box.cy - d0.box.sy / 2, 5)
    expect([d.dimensions.width, d.dimensions.height, d.dimensions.depth]).toContain(600)
    expect(by(ps, 'Puerta 2').box).toEqual(by(base, 'Puerta 2').box)
    expect(by(ps, 'Lateral izquierdo').box).toEqual(by(base, 'Lateral izquierdo').box)
  })

  it('mover una pieza y el ancho propio; se mantiene al cambiar la medida del mueble', () => {
    const ps = gen('base_2_puertas', { size_overrides: { 'Puerta 2': { sx: 300, dy: 20 } } }, { height: 800 })
    const d = by(ps, 'Puerta 2')
    expect(d.box.sx).toBe(300)
    const ref = by(gen('base_2_puertas', {}, { height: 800 }), 'Puerta 2')
    expect(d.box.cx - d.box.sx / 2).toBeCloseTo(ref.box.cx - ref.box.sx / 2, 5)
    expect(d.box.cy).toBeCloseTo(ref.box.cy + 20, 5)
  })

  it('el tirador queda sobre la puerta achicada', () => {
    const ps = gen('base_2_puertas', { size_overrides: { 'Puerta 1': { sy: 300 } } })
    const d = by(ps, 'Puerta 1')
    const handles = ps.filter((p) => p.type === 'handle')
    const h = handles.find((x) => Math.abs(x.box.cx - d.box.cx) < d.box.sx / 2)
    expect(h).toBeTruthy()
    expect(h.box.cy + h.box.sy / 2).toBeLessThanOrEqual(d.box.cy + d.box.sy / 2 + 0.01)
    expect(h.box.cy - h.box.sy / 2).toBeGreaterThanOrEqual(d.box.cy - d.box.sy / 2 - 0.01)
  })

  it('la puerta diagonal del diamante se achica centrada', () => {
    const base = by(gen('esquinero_diamante'), 'Puerta diamante')
    const d = by(gen('esquinero_diamante', { size_overrides: { 'Puerta diamante': { sx: 300 } } }), 'Puerta diamante')
    expect(d.box.sx).toBe(300)
    expect(d.box.cx).toBeCloseTo(base.box.cx, 5)
    expect(d.box.ry).toBeCloseTo(Math.PI / 4)
  })
})
