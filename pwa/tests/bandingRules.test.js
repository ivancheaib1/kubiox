import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'

const P = { width: 600, height: 720, depth: 560, thickness: 18 }
const CANTO = { canto_id: 'pvc-blanco-045', thickness: 0.45, color: '#f5f5f0', name: 'PVC Blanco 0.45mm', profile: 'flat' }
const gen = (structure) => generateModule({ structure: { back: 'grooved', shelves: 1, compartment: { type: 'drawers', count: 3 }, ...structure } }, P, DEFAULT_CLEARANCES)
const byName = (m, re) => m.pieces.filter((p) => re.test(p.name))

describe('tapacanto de una vez (banding_all / banding_drawers)', () => {
  it('banding_all: frentes 4 lados; en el cuerpo solo los cantos que se ven; nada en cajas de cajón ni fondos', () => {
    const m = gen({ banding_all: CANTO })
    for (const p of byName(m, /^Frente cajón/)) {
      expect(p.edge_banding).toEqual(['top', 'bottom', 'left', 'right'])
      expect(p.banding_thickness).toBe(0.45)
    }
    // Lateral de un bajo: el canto de abajo apoya en el piso → sin tapacanto.
    for (const p of byName(m, /^Lateral (izquierdo|derecho)$/)) {
      expect(p.banding_thickness).toBe(0.45)
      expect(p.banding_sides_3d).not.toContain('bottom')
      expect(p.banding_sides_3d).toContain('left') // canto delantero
    }
    for (const p of byName(m, /cajón \d/).filter((p) => p.type === 'drawer_part')) expect(p.banding_thickness).toBeFalsy()
    expect(m.pieces.find((p) => p.type === 'back').banding_thickness).toBeFalsy()
  })

  it('banding_drawers: solo arriba en laterales, frente interior y trasero de cada caja', () => {
    const m = gen({ banding_drawers: CANTO })
    const box = byName(m, /^(Lateral (izq|der)|Frente interior|Trasero) cajón/)
    expect(box).toHaveLength(12)
    for (const p of box) expect(p.edge_banding).toEqual(['top'])
    for (const p of byName(m, /^Fondo cajón/)) expect(p.banding_thickness).toBeFalsy()
    expect(byName(m, /^Lateral izquierdo$/)[0].banding_thickness).toBeFalsy()
  })

  it('el canto puesto a mano en una pieza gana sobre la regla (incluso "ninguno")', () => {
    const m = gen({ banding_all: CANTO, banding_overrides: { 'Lateral izquierdo': { ...CANTO, sides: [] }, Tapa: { ...CANTO, sides: ['top'] } } })
    expect(byName(m, /^Lateral izquierdo$/)[0].banding_thickness).toBeFalsy()
    expect(byName(m, /^Tapa$/)[0].edge_banding).toEqual(['top'])
    expect(byName(m, /^Lateral derecho$/)[0].banding_thickness).toBe(0.45) // sigue con la regla (sus cantos visibles)
  })
})

describe('placa del fondo del cajón', () => {
  it('por defecto la misma placa del mueble (material y espesor)', () => {
    const f = byName(gen({ drawer_bottom: 'inside' }), /^Fondo cajón 1$/)[0]
    expect(f.dimensions.height).toBe(18)
    expect(f.material_id).toBe('MEL-BLA-18')
  })

  it('con placa elegida usa su material y espesor, apoyada al ras de abajo (por dentro)', () => {
    const m = gen({ drawer_bottom: 'inside', drawer_bottom_material_id: 'MEL-BLA-15', drawer_bottom_thickness: 15 })
    const f = byName(m, /^Fondo cajón 1$/)[0]
    const lat = byName(m, /^Lateral izq cajón 1$/)[0]
    expect(f.material_id).toBe('MEL-BLA-15')
    expect(f.dimensions.height).toBe(15)
    expect(f.box.cy - 7.5).toBeCloseTo(lat.box.cy - lat.box.sy / 2) // cara de abajo del fondo = borde de abajo de la caja
  })

  it('ranurado con fondo grueso: la ranura toma el espesor de la placa', () => {
    const m = gen({ drawer_bottom: 'grooved', drawer_bottom_material_id: 'MDF-CRU-5', drawer_bottom_thickness: 5.5 })
    const lat = byName(m, /^Lateral izq cajón 1$/)[0]
    expect(lat.machining.find((g) => g.type === 'groove').width).toBe(5.5)
  })
})

describe('aplicar el canto de una pieza a puertas / cajones / todo el mueble', () => {
  it('banding_doors y banding_drawer_fronts ganan sobre banding_all y respetan sus lados', () => {
    const OTHER = { ...CANTO, canto_id: 'x', color: '#000000', name: 'Negro' }
    const m = gen({ banding_all: CANTO, banding_drawer_fronts: { ...OTHER, sides: ['top', 'bottom'] } })
    for (const p of byName(m, /^Frente cajón/)) {
      expect(p.banding_color).toBe('#000000')
      expect(p.edge_banding).toEqual(['top', 'bottom'])
    }
    expect(byName(m, /^Lateral izquierdo$/)[0].banding_color).toBe(CANTO.color)
  })
})

describe('cantos: 2 largos / 2 cortos y convención de la lista de corte', () => {
  it('sidesForMode elige los lados largos/cortos según la medida de la pieza', async () => {
    const { sidesForMode } = await import('../src/engine/ModuleTemplate.js')
    const alta = { sx: 400, sy: 700, sz: 18 } // puerta alta (espesor en z)
    const baja = { sx: 600, sy: 150, sz: 18 } // frente de cajón
    expect(sidesForMode('long', alta)).toEqual(['left', 'right'])
    expect(sidesForMode('short', alta)).toEqual(['top', 'bottom'])
    expect(sidesForMode('long', baja)).toEqual(['top', 'bottom'])
    expect(sidesForMode('all', baja)).toEqual(['top', 'bottom', 'left', 'right'])
  })
  it('lateral (espesor en x): los largos son los verticales', async () => {
    const { sidesForMode, physicalToCutSides } = await import('../src/engine/ModuleTemplate.js')
    const lateral = { sx: 18, sy: 720, sz: 560 }
    expect(sidesForMode('long', lateral)).toEqual(['left', 'right'])
    expect(physicalToCutSides(['left', 'right'], lateral)).toEqual(['top', 'bottom'])
    expect(physicalToCutSides(['top'], { sx: 600, sy: 150, sz: 18 })).toEqual(['top'])
  })
})

describe('todo el mueble: sin tapacanto en cantos tapados', () => {
  it('fondo clavado: los cantos de atrás no llevan; base y estantes solo adelante (los extremos van atornillados a los laterales)', () => {
    const m = generateModule({ structure: { back: 'outside', shelves: 1, compartment: { type: 'doors', count: 2 }, banding_all: CANTO } }, P, DEFAULT_CLEARANCES)
    const lat = byName(m, /^Lateral izquierdo$/)[0]
    expect(lat.banding_sides_3d).not.toContain('right') // atrás, contra el fondo clavado
    expect(lat.banding_sides_3d).not.toContain('bottom') // en el piso
    for (const p of [...byName(m, /^Base$/), ...byName(m, /^Estante/)]) expect(p.banding_sides_3d).toEqual(['top']) // solo el frente
    for (const p of m.pieces.filter((p) => p.type === 'door')) expect(p.banding_sides_3d).toHaveLength(4)
  })
  it('alacena (colgada): el canto de abajo de los laterales sí se ve', () => {
    const m = generateModule({ structure: { back: 'outside', mount: 'wall', compartment: { type: 'doors', count: 2 }, banding_all: CANTO } }, P, DEFAULT_CLEARANCES)
    expect(byName(m, /^Lateral izquierdo$/)[0].banding_sides_3d).toContain('bottom')
  })
})

describe('bajo con cajones y fajas arriba', () => {
  it('las fajas van acostadas y la caja de arriba queda ≥ 15 mm debajo', async () => {
    const { getTemplate } = await import('../src/engine/templates.js')
    const t = getTemplate('base_cajonera_4')
    const m = generateModule({ structure: { ...t.structure } }, { ...t.defaults, width: 800, height: 1200 }, DEFAULT_CLEARANCES)
    const fajas = m.pieces.filter((p) => /^Faja/.test(p.name))
    expect(fajas).toHaveLength(2)
    for (const f of fajas) expect(f.box.sy).toBe(18) // acostadas (espesor en y)
    const railBottom = Math.min(...fajas.map((f) => f.box.cy - f.box.sy / 2))
    const boxTop = Math.max(...m.pieces.filter((p) => p.type === 'drawer_part').map((p) => p.box.cy + p.box.sy / 2))
    expect(railBottom - boxTop).toBeGreaterThanOrEqual(15)
  })
  it('elegida a mano, la faja delantera parada se respeta', async () => {
    const { getTemplate } = await import('../src/engine/templates.js')
    const t = getTemplate('base_cajonera_4')
    const m = generateModule({ structure: { ...t.structure, top_rails: { front: 'vertical' } } }, { ...t.defaults }, DEFAULT_CLEARANCES)
    expect(m.pieces.find((p) => p.name === 'Faja delantera').box.sy).toBe(100)
  })
})
