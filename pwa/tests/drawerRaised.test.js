import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES as C } from '../src/engine/AssemblyRules.js'
import { backPanels } from '../src/engine/Assembly.js'

const t = getTemplate('base_cajonera_3')
const gen = (over) => generateModule({ structure: { ...t.structure, ...over } }, { ...t.defaults, material_id: 'MEL-BLA-18' }, C)
const part = (m, re) => m.pieces.filter((p) => re.test(p.name))

describe('fondo de cajón por fuera elevado (guías de rueditas)', () => {
  it('el fondo queda 15 mm por encima del borde de abajo del frente, sin cambiar el frente', () => {
    const base = gen({ drawer_bottom: 'outside' })
    const m = gen({ drawer_bottom: 'outside_raised' })
    const fronts = part(m, /^Frente cajón/)
    expect(fronts.map((f) => f.dimensions)).toEqual(part(base, /^Frente cajón/).map((f) => f.dimensions))
    for (const f of fronts) {
      const i = f.drawer_index
      const bottom = m.pieces.find((p) => p.name === `Fondo cajón ${i}`)
      const frontBottom = f.box.cy - f.box.sy / 2
      expect(bottom.box.cy - bottom.box.sy / 2).toBeGreaterThanOrEqual(frontBottom + 15 - 0.01)
      // el fondo va clavado por debajo de la caja, con la medida exterior de la caja
      const side = m.pieces.find((p) => p.name === `Lateral izq cajón ${i}`)
      expect(bottom.box.cy + bottom.box.sy / 2).toBeCloseTo(side.box.cy - side.box.sy / 2)
      expect(bottom.dimensions.width).toBeCloseTo(part(m, new RegExp(`^Frente interior cajón ${i}$`))[0].dimensions.width + 2 * 18)
    }
  })

  it('elevación elegible (18 mm) y texto de armado', () => {
    const m = gen({ drawer_bottom: 'outside_raised', drawer_bottom_raise: 18 })
    const f = part(m, /^Frente cajón 1$/)[0]
    const bottom = m.pieces.find((p) => p.name === 'Fondo cajón 1')
    expect(bottom.box.cy - bottom.box.sy / 2).toBeGreaterThanOrEqual(f.box.cy - f.box.sy / 2 + 18 - 0.01)
    const txt = backPanels({ ...m, structure: { ...t.structure, drawer_bottom: 'outside_raised', drawer_bottom_raise: 18 }, parameters: t.defaults })
      .find((r) => r.label === 'Fondo de cajón')
    expect(txt.detail).toMatch(/18mm/)
  })
})
