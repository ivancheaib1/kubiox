import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'

const gen = (corner = {}, extra = {}) => {
  const t = getTemplate('esquinero_inferior') // 900 × 720 × 560, brazo 900, 2 puertas, 1 estante
  const structure = { ...t.structure, ...extra, corner: { ...t.structure.corner, ...corner } }
  return generateModule({ structure }, { ...t.defaults, material_id: 'MEL-BLA-18' }).pieces
}
const byName = (ps, n) => ps.find((p) => p.name === n)

describe('esquinero: puertas y estantes', () => {
  it('con puertas embutidas el estante se retira y no toca la puerta', () => {
    const ps = gen()
    // Estante en L: el frente de cada brazo = borde del cuadrado menos el corte.
    const shelf = byName(ps, 'Estante L 1')
    const door = byName(ps, 'Puerta esquinero A')
    const shelfFrontA = shelf.box.cz - shelf.box.sz / 2 + (shelf.box.sz - shelf.shape.l_notch.u)
    expect(shelfFrontA).toBeLessThanOrEqual(door.box.cz - door.box.sz / 2)
    const doorB = byName(ps, 'Puerta esquinero B')
    const shelfFrontB = shelf.box.cx - shelf.box.sx / 2 + (shelf.box.sx - shelf.shape.l_notch.v)
    expect(shelfFrontB).toBeLessThanOrEqual(doorB.box.cx - doorB.box.sx / 2)
  })

  it('sobrepuestas: delante del mueble, más altas, y el estante llega al frente', () => {
    const ps = gen({ door_mount: 'outside' })
    const door = byName(ps, 'Puerta esquinero A')
    expect(door.box.cz - door.box.sz / 2).toBeCloseTo(550)
    expect(door.box.sy).toBeGreaterThan(byName(gen({ door_mount: 'inside' }), 'Puerta esquinero A').box.sy)
    const sh = byName(ps, 'Estante L 1')
    expect(sh.box.sz - sh.shape.l_notch.u).toBe(550 - 18)
  })

  it('bisagras configurables y puerta en L', () => {
    expect(byName(gen({ hinge_a: 'corner' }), 'Puerta esquinero A').hinge).toBe('left')
    expect(byName(gen({ hinge_b: 'corner' }), 'Puerta esquinero B').hinge).toBe('near')
    const joined = gen({ doors: 'joined' })
    expect(byName(joined, 'Puerta L hoja A').type).toBe('door')
    expect(byName(joined, 'Puerta L hoja B').hinge).toBe('near')
  })

  it('puerta en L: la hoja B gira con la A, sobre la bisagra de la A (con cualquier bisagra y lado)', () => {
    for (const side of ['right', 'left']) for (const hinge_type of ['standard', 'wide160']) {
      const ps = gen({ doors: 'joined', side, hinge_type })
      const A = byName(ps, 'Puerta L hoja A'), B = byName(ps, 'Puerta L hoja B')
      expect(A.joined_with).toBe(B.name)
      const edge = A.box.cx + (A.hinge === 'left' ? -1 : 1) * A.box.sx / 2
      expect(B.joined).toMatchObject({ with: A.name, hx: edge, hz: A.box.cz, sign: A.hinge === 'left' ? -1 : 1 })
      // la bisagra de la A está en el lateral extremo (lejos de la esquina)
      expect(Math.abs(edge - 450)).toBeGreaterThan(300)
    }
  })

  it('base y estantes: una sola placa en L; arriba listones (faja delantera vertical por defecto)', () => {
    const ps = gen()
    expect(ps.filter((p) => /^Base/.test(p.name))).toHaveLength(1)
    const base = byName(ps, 'Base')
    expect(base.dimensions).toMatchObject({ width: 900 - 36, depth: 900 - 36 })
    expect(base.shape.l_notch).toMatchObject({ corner: 'uv11', diagonal: false })
    expect(ps.some((p) => /^Tapa/.test(p.name))).toBe(false)
    const fA = byName(ps, 'Faja delantera A'), fB = byName(ps, 'Faja delantera B')
    expect(fA.box.sy).toBe(100) // parada
    expect(fB.box.sy).toBe(100)
    expect(ps.filter((p) => p.top_rail)).toHaveLength(4)
    // espejado: el corte se va al otro lado
    expect(byName(gen({ side: 'left' }), 'Base').shape.l_notch.corner).toBe('uv10')
  })

  it('esquinero guardado sin "top": arriba fajas igual; tapa solo si se pide', () => {
    expect(gen({}, { top: undefined }).filter((p) => p.top_rail)).toHaveLength(4)
    const panel = gen({}, { top: 'panel' })
    expect(panel.some((p) => p.top_rail)).toBe(false)
    expect(byName(panel, 'Tapa').shape.l_notch).toBeTruthy()
  })

  it('una puerta + frente fijo, y sin puertas', () => {
    const one = gen({ doors: 'one_a' })
    expect(one.filter((p) => p.type === 'door')).toHaveLength(1)
    expect(byName(one, 'Frente fijo B').type).toBe('panel')
    const open = gen({ doors: 'none' }, { compartment: { type: 'open', count: 0 } })
    expect(open.some((p) => p.type === 'door')).toBe(false)
    const sh = byName(open, 'Estante L 1')
    expect(sh.box.sz - sh.shape.l_notch.u).toBe(550 - 18) // sin puertas: hasta el frente
  })
})
