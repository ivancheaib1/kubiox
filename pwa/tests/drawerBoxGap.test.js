import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'
import { edgeBevelContour } from '../src/engine/PieceShape.js'

function build(id, structurePatch = {}) {
  const t = getTemplate(id)
  const structure = { ...t.structure, ...structurePatch }
  const params = { ...t.defaults }
  const mod = { id, parameters: params, structure, ...generateModule({ structure }, params, DEFAULT_CLEARANCES) }
  return mod
}

// Cajón de abajo en automático (como los demás: luz desde el borde del frente / la base).
const buildAuto = (id, patch = {}) => build(id, { drawer_first_gap: 'auto', ...patch })

// Franja vertical [y0, y1] de cada caja de cajón (por sus laterales), de abajo hacia arriba.
function boxes(mod) {
  return mod.pieces
    .filter((p) => p.type === 'drawer_part' && p.name.startsWith('Lateral izq'))
    .map((p) => ({ y0: p.box.cy - p.box.sy / 2, y1: p.box.cy + p.box.sy / 2, tray: !!p.tray }))
    .sort((a, b) => a.y0 - b.y0)
}

const MOUNTS = {
  embutido: { front: { mount: 'inside' } },
  'afuera al ras': { front: { mount: 'outside', overlay: 'flush' } },
  'afuera media placa': { front: { mount: 'outside', overlay: 'half' } }
}

describe('luz de la caja del cajón', () => {
  for (const [label, patch] of Object.entries(MOUNTS)) {
    it(`${label}: 20mm sobre la base, bajo la tapa y 40mm entre cajas`, () => {
      const mod = buildAuto('cajonero_3', patch)
      const { height: H, thickness: T } = mod.parameters
      const b = boxes(mod)
      expect(b.length).toBe(3)
      expect(b[0].y0 - T).toBeGreaterThanOrEqual(20 - 0.01)
      expect(H - T - b[b.length - 1].y1).toBeGreaterThanOrEqual(20 - 0.01)
      for (let i = 1; i < b.length; i++) expect(b[i].y0 - b[i - 1].y1).toBeGreaterThanOrEqual(40 - 0.01)
    })
  }

  it('embutido: la caja sigue igual que antes (alto del frente − 40, centrada)', () => {
    const mod = buildAuto('cajonero_3', MOUNTS.embutido)
    const fronts = mod.pieces.filter((p) => p.type === 'drawer_front').sort((a, b) => a.box.cy - b.box.cy)
    const b = boxes(mod)
    fronts.forEach((f, i) => {
      expect(b[i].y1 - b[i].y0).toBeCloseTo(f.box.sy - 40, 5)
      expect((b[i].y0 + b[i].y1) / 2).toBeCloseTo(f.box.cy, 5)
    })
  })

  it('la luz se puede elegir (15mm)', () => {
    const mod = buildAuto('cajonero_3', { ...MOUNTS['afuera al ras'], drawer_box_gap: 15 })
    const b = boxes(mod)
    expect(b[0].y0 - mod.parameters.thickness).toBeCloseTo(15, 5)
  })

  it('con cubertero, afuera al ras: el cubertero no toca la tapa', () => {
    const mod = buildAuto('cajonero_3', { ...MOUNTS['afuera al ras'], drawer_cutlery: true })
    const { height: H, thickness: T } = mod.parameters
    const tray = boxes(mod).find((x) => x.tray)
    expect(tray).toBeTruthy()
    expect(H - T - tray.y1).toBeGreaterThanOrEqual(20 - 0.01)
  })
})

describe('cajón de abajo: distancia a la base elegible', () => {
  for (const [label, patch] of Object.entries(MOUNTS)) {
    it(`${label}: 15, 18, 36 o cualquier medida desde la cara de arriba de la base`, () => {
      for (const mm of [15, 18, 36, 47]) {
        const mod = build('cajonero_3', { ...patch, drawer_first_gap: mm })
        const T = mod.parameters.thickness
        const b = boxes(mod)
        expect(b[0].y0 - T).toBeCloseTo(mm, 5)
        // el resto de los cajones no cambia
        const auto = boxes(build('cajonero_3', patch))
        expect(Math.abs(b[0].y1 - auto[0].y1)).toBeLessThan(1) // el alto se redondea a mm enteros
        expect(b.slice(1)).toEqual(auto.slice(1))
      }
    })
  }
  it('sin dato (Auto) queda la luz normal', () => {
    const a = boxes(build('cajonero_3', { drawer_first_gap: null }))
    expect(a).toEqual(boxes(build('cajonero_3')))
  })
  it('nunca deja la caja de abajo con menos de 60mm', () => {
    const mod = build('cajonero_3', { drawer_first_gap: 1000 })
    const b = boxes(mod)
    expect(b[0].y1 - b[0].y0).toBeGreaterThanOrEqual(60 - 0.01)
  })
})

describe('frente con corte a 45° (sin tirador)', () => {
  it('bisela el canto de arriba de cada frente y no pone tiradores', () => {
    const mod = build('cajonero_3', { drawer_bevel: true })
    const fronts = mod.pieces.filter((p) => p.type === 'drawer_front')
    expect(fronts.every((f) => f.edge_bevel?.edge === 'top' && f.edge_bevel.size === mod.parameters.thickness)).toBe(true)
    expect(mod.pieces.some((p) => p.type === 'handle')).toBe(false)
  })

  it('BOM: sin tiradores y el frente marcado "corte 45° arriba" en su propia fila', () => {
    const bevel = build('cajonero_3', { drawer_bevel: true })
    const rows = generateBOM([bevel])
    expect(rows.some((r) => r.key === 'hw:tirador')).toBe(false)
    const frontRows = rows.filter((r) => r.name.includes('Frente cajón'))
    expect(frontRows.length).toBeGreaterThan(0)
    expect(frontRows.every((r) => r.name.includes('corte 45° arriba'))).toBe(true)
    // El mismo mueble con tirador sí los cuenta.
    expect(generateBOM([build('cajonero_3')]).some((r) => r.key === 'hw:tirador')).toBe(true)
  })

  it('deja 20mm entre frentes para los dedos (elegible) y un travesaño detrás de cada separación', () => {
    for (const [patch, gap] of [[{}, 20], [{ drawer_bevel_gap: 25 }, 25]]) {
      for (const mount of Object.values(MOUNTS)) {
        const mod = build('cajonero_3', { ...mount, ...patch, drawer_bevel: true })
        const { thickness: T, width: W } = mod.parameters
        const fronts = mod.pieces.filter((p) => p.type === 'drawer_front').sort((a, b) => a.box.cy - b.box.cy)
        const trav = mod.pieces.filter((p) => p.name.startsWith('Travesaño')).sort((a, b) => a.box.cy - b.box.cy)
        expect(trav).toHaveLength(fronts.length - 1)
        const b = boxes(mod)
        for (let i = 1; i < fronts.length; i++) {
          const top = fronts[i - 1].box.cy + fronts[i - 1].box.sy / 2
          const bottom = fronts[i].box.cy - fronts[i].box.sy / 2
          expect(bottom - top).toBeCloseTo(gap, 5)
          const t = trav[i - 1]
          // Tapa toda la separación, entre laterales, detrás de los frentes...
          expect(t.box.cy - t.box.sy / 2).toBeLessThanOrEqual(top)
          expect(t.box.cy + t.box.sy / 2).toBeGreaterThanOrEqual(bottom)
          expect(t.box.sx).toBeCloseTo(W - 2 * T, 5)
          expect(t.box.cz + T / 2).toBeCloseTo(fronts[i].box.cz - T / 2, 5)
          // ...y no choca con las cajas de los cajones.
          expect(t.box.cy - t.box.sy / 2).toBeGreaterThan(b[i - 1].y1)
          expect(t.box.cy + t.box.sy / 2).toBeLessThan(b[i].y0)
        }
      }
    }
  })

  it('acepta una medida libre y acota valores fuera de rango', () => {
    const sep = (patch) => {
      const f = build('cajonero_3', { drawer_bevel: true, ...patch }).pieces
        .filter((p) => p.type === 'drawer_front').sort((a, b) => a.box.cy - b.box.cy)
      return (f[1].box.cy - f[1].box.sy / 2) - (f[0].box.cy + f[0].box.sy / 2)
    }
    expect(sep({ drawer_bevel_gap: 33 })).toBeCloseTo(33, 5)
    expect(sep({ drawer_bevel_gap: 500 })).toBeCloseTo(80, 5)
    expect(sep({ drawer_bevel_gap: 'x' })).toBeCloseTo(20, 5)
  })

  it('sin corte a 45° no hay travesaños y la separación entre frentes es de 3mm (no se chocan)', () => {
    const mod = build('cajonero_3')
    expect(mod.pieces.some((p) => p.name.startsWith('Travesaño'))).toBe(false)
    const f = mod.pieces.filter((p) => p.type === 'drawer_front').sort((a, b) => a.box.cy - b.box.cy)
    expect((f[1].box.cy - f[1].box.sy / 2) - (f[0].box.cy + f[0].box.sy / 2)).toBeCloseTo(3, 5)
  })

  it('los travesaños salen en la lista de cortes', () => {
    const rows = generateBOM([build('cajonero_3', { drawer_bevel: true })])
    const row = rows.find((r) => r.name.includes('Travesaño'))
    expect(row?.qty).toBe(2)
  })

  it('push open gana sobre el corte a 45°', () => {
    const mod = build('cajonero_3', { drawer_bevel: true, drawer_push_open: true })
    expect(mod.pieces.some((p) => p.edge_bevel)).toBe(false)
  })
})

describe('edgeBevelContour', () => {
  const area = (pts) => pts.reduce((a, p, i) => {
    const q = pts[(i + 1) % pts.length]
    return a + p.u * q.v - q.u * p.v
  }, 0) / 2

  it('45° en todo el espesor: saca un triángulo T×T de la esquina trasera', () => {
    const pts = edgeBevelContour(200, 18, 18, true)
    expect(pts).toHaveLength(4)
    expect(area(pts)).toBeCloseTo(200 * 18 - (18 * 18) / 2, 5)
    expect(pts).toContainEqual({ u: 100 - 18, v: -9 })
    expect(pts).toContainEqual({ u: 100, v: 9 })
  })

  it('siempre antihorario, del lado que sea', () => {
    expect(area(edgeBevelContour(200, 18, 18, true))).toBeGreaterThan(0)
    expect(area(edgeBevelContour(200, 18, 18, false))).toBeGreaterThan(0)
    expect(area(edgeBevelContour(200, 18, 6, false))).toBeGreaterThan(0)
    expect(edgeBevelContour(200, 18, 6, false)).toContainEqual({ u: -100 + 6, v: -9 })
  })
})

describe('corte a 45°: travesaño, espacio con la caja y medidas enteras', () => {
  const sorted = (mod, pred) => mod.pieces.filter(pred).sort((a, b) => a.box.cy - b.box.cy)
  const lo = (p) => p.box.cy - p.box.sy / 2
  const hi = (p) => p.box.cy + p.box.sy / 2

  for (const [label, patch] of Object.entries(MOUNTS)) {
    it(`${label}: el travesaño baja 15mm por debajo de la parte baja del corte a 45° (sin hueco)`, () => {
      const mod = build('cajonero_3', { ...patch, drawer_bevel: true })
      const T = mod.parameters.thickness
      const fronts = sorted(mod, (p) => p.type === 'drawer_front')
      const rails = sorted(mod, (p) => /^Travesaño/.test(p.name))
      rails.forEach((r, i) => {
        const lowerTop = hi(fronts[i])
        const bevelLow = lowerTop - fronts[i].edge_bevel.size // parte baja del corte, por detrás
        expect(fronts[i].edge_bevel.size).toBe(T)
        expect(lo(r)).toBeCloseTo(bevelLow - 15, 5)
        expect(hi(r)).toBeCloseTo(lo(fronts[i + 1]) + 3, 5) // el frente de arriba lo tapa 3mm
      })
    })
  }

  it('cuánto baja el travesaño es elegible (5, 10, 20…) y la caja lo acompaña', () => {
    for (const lap of [5, 10, 20]) {
      const mod = build('cajonero_3', { ...MOUNTS['afuera al ras'], drawer_bevel: true, drawer_rail_lap: lap })
      const fronts = sorted(mod, (p) => p.type === 'drawer_front')
      const rails = sorted(mod, (p) => /^Travesaño/.test(p.name))
      const b = boxes(mod)
      rails.forEach((r, i) => {
        expect(lo(r)).toBeCloseTo(hi(fronts[i]) - fronts[i].edge_bevel.size - lap, 5)
        expect(lo(r) - b[i].y1).toBeGreaterThanOrEqual(15 - 1e-6) // sigue a 15mm de la caja
      })
    }
  })

  it('caja a 15mm del travesaño por defecto, y elegible (3, 5 o lo que sea)', () => {
    for (const [patch, gap] of [[{}, 15], [{ drawer_rail_gap: 3 }, 3], [{ drawer_rail_gap: 5 }, 5], [{ drawer_rail_gap: 12 }, 12]]) {
      const mod = build('cajonero_3', { ...MOUNTS['afuera al ras'], drawer_bevel: true, ...patch })
      const rails = sorted(mod, (p) => /^Travesaño/.test(p.name))
      const b = boxes(mod)
      rails.forEach((r, i) => {
        // arriba de la caja i: entre gap y gap+1 (el alto de la caja se redondea hacia abajo)
        const above = lo(r) - b[i].y1
        expect(above).toBeGreaterThanOrEqual(gap - 1e-6)
        expect(above).toBeLessThan(gap + 1)
        expect(b[i + 1].y0 - hi(r)).toBeCloseTo(gap, 5)
      })
    }
  })

  it('frentes y cajas en mm enteros; con frentes al ras el de arriba termina a 1,5mm del borde de arriba', () => {
    for (const patch of [{ drawer_bevel: true }, {}, { drawer_cutlery: true }]) {
      for (const mount of Object.values(MOUNTS)) {
        const mod = build('cajonero_3', { ...mount, ...patch })
        const fronts = sorted(mod, (p) => p.type === 'drawer_front')
        expect(fronts.every((f) => Number.isInteger(f.dimensions.height))).toBe(true)
        expect(mod.pieces.filter((p) => p.type === 'drawer_part' && p.name.startsWith('Lateral')).every((p) => Number.isInteger(p.dimensions.height))).toBe(true)
      }
    }
    const flush = build('cajonero_3', { ...MOUNTS['afuera al ras'], drawer_bevel: true })
    const top = sorted(flush, (p) => p.type === 'drawer_front').at(-1)
    expect(hi(top)).toBe(flush.parameters.height - 1.5) // 1,5 mm del borde del mueble
  })

  it('los mm que sobran se reparten de a 1 desde abajo', () => {
    // al ras, 3 frentes iguales: (700 - 2×1,5) - 2×20 = 657 → 219, 219, 219
    const mod = build('cajonero_3', { ...MOUNTS['afuera al ras'], drawer_bevel: true })
    const hs = sorted(mod, (p) => p.type === 'drawer_front').map((f) => f.dimensions.height)
    expect(hs).toEqual([219, 219, 219])
  })
})

describe('holgura de montaje y frente sobre el travesaño (elegibles)', () => {
  const sorted = (mod, pred) => mod.pieces.filter(pred).sort((a, b) => a.box.cy - b.box.cy)
  const lo = (p) => p.box.cy - p.box.sy / 2
  const hi = (p) => p.box.cy + p.box.sy / 2
  it('la caja sale 2mm más angosta por defecto; 0 la deja como antes', () => {
    const w = (m) => m.pieces.find((p) => p.name === 'Frente interior cajón 1').dimensions.width
    expect(w(build('cajonero_3', {})) - w(build('cajonero_3', { drawer_box_fit: 0 }))).toBe(-2)
  })
  it('el frente de arriba tapa el travesaño la medida elegida', () => {
    const m = build('cajonero_3', { drawer_bevel: true, drawer_rail_top_lap: 8 })
    const fronts = sorted(m, (p) => p.type === 'drawer_front')
    const rails = sorted(m, (p) => /^Travesaño/.test(p.name))
    expect(hi(rails[0]) - lo(fronts[1])).toBeCloseTo(8, 5)
  })
})

describe('cajón de abajo: 18mm sobre la base por defecto', () => {
  it('la caja de abajo arranca a 18mm de la cara de arriba de la base y no toca la de arriba', () => {
    const m = build('cajonero_3', {})
    const T = m.parameters.thickness
    const b = boxes(m)
    expect(b[0].y0).toBeCloseTo(T + 18, 5)
    for (let i = 1; i < b.length; i++) expect(b[i].y0 - b[i - 1].y1).toBeGreaterThan(20)
  })
})
