// Esquinero diamante: la puerta nunca pasa el borde del mueble; separadores a los
// costados (activables); y los muebles no se pueden superponer con el esquinero.
import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { resolveOverlaps, worldBox } from '../src/engine/Placement.js'

function diamond(corner = {}, front) {
  const t = getTemplate('esquinero_diamante')
  const st = JSON.parse(JSON.stringify(t.structure))
  st.corner = { ...st.corner, ...corner }
  if (front) st.front = front
  return { params: { ...t.defaults }, pieces: generateModule({ structure: st }, { ...t.defaults }, DEFAULT_CLEARANCES).pieces }
}
// Esquinas en planta (x, z) de una pieza girada `ry` alrededor de su centro.
function planCorners(b) {
  const c = Math.cos(b.ry || 0), s = Math.sin(b.ry || 0)
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => {
    const ox = (u * b.sx) / 2, oz = (w * b.sz) / 2
    return [b.cx + ox * c + oz * s, b.cz - ox * s + oz * c]
  })
}

describe('puerta del esquinero diamante', () => {
  for (const [label, corner, front] of [['con separadores', {}, null], ['sin separadores', { fillers: false }, null],
    ['embutida', {}, { mount: 'inside' }], ['espejado', { side: 'left' }, null]]) {
    it(`va siempre por fuera hasta 1,5 mm del borde, sin pisar los separadores (${label})`, () => {
      const { params, pieces } = diamond(corner, front)
      const T = params.thickness, W = params.width, D = params.depth
      const d = pieces.find((p) => p.name === 'Puerta diamante')
      // Su cara de atrás apoya en los cantos de los laterales (recta x + z = W + D)
      const cx = corner.side === 'left' ? W - d.box.cx : d.box.cx
      expect(((cx + d.box.cz) - (W + D)) / Math.SQRT2).toBeCloseTo(T / 2, 1)
      // Ancho: la diagonal entre los bordes de afuera menos la holgura del frente por
      // punta (sin montaje elegido: media tapa, T/2)
      expect(d.box.sx).toBe(Math.round(Math.SQRT2 * (W - D) - T))
      // Lleva sus bisagras (cazoletas en el canto de la bisagra)
      expect(d.hinges?.holes?.length).toBeGreaterThanOrEqual(2)
      const seps = pieces.some((p) => /^Separador/.test(p.name))
      for (const [x, z] of planCorners(d.box)) {
        const xr = corner.side === 'left' ? W - x : x
        if (seps && xr > W + 0.01) expect(z).toBeGreaterThanOrEqual(D - 0.01) // por delante del separador
        if (seps && z > 900 + 0.01) expect(xr).toBeGreaterThanOrEqual(D - 0.01)
        expect(xr).toBeLessThanOrEqual(W + T + 0.01)
      }
    })
  }

  it('separadores: dos listones de 50 × 18 del alto del mueble; se pueden apagar o cambiar', () => {
    const { params, pieces } = diamond()
    const seps = pieces.filter((p) => /^Separador lateral/.test(p.name))
    expect(seps).toHaveLength(2)
    // Por fuera del mueble: a la derecha del lateral A y más allá del final del brazo B
    const A = seps.find((p) => /A$/.test(p.name)), B = seps.find((p) => /B$/.test(p.name))
    expect(A.box.cx - A.box.sx / 2).toBeCloseTo(params.width, 5)
    expect(B.box.cz - B.box.sz / 2).toBeCloseTo(900, 5)
    for (const s of seps) {
      expect(s.box.sy).toBe(params.height)
      expect([s.box.sx, s.box.sz].sort((a, b) => a - b)).toEqual([18, 50])
      expect((s.machining || []).some((m) => m.type === 'screw')).toBe(false)
    }
    expect(diamond({ fillers: false }).pieces.some((p) => /^Separador/.test(p.name))).toBe(false)
  })

  it('la holgura elegida en el frente achica la puerta en cada punta', () => {
    const W = 900, D = 550
    for (const g of [1.5, 3, 5]) {
      const d = diamond({}, { mount: 'outside', overlay: 'flush', side_gap: g }).pieces.find((p) => p.name === 'Puerta diamante')
      expect(d.box.sx).toBe(Math.round(Math.SQRT2 * (W - D) - 2 * g))
    }
  })

  it('soporte de bisagra recto como faja, a 90° del lateral, SOLO del lado de la bisagra, atornillado desde afuera', () => {
    const { params, pieces } = diamond()
    const T = params.thickness, W = params.width, D = params.depth, H = params.height
    const sups = pieces.filter((p) => /^Soporte bisagra/.test(p.name))
    const door = pieces.find((p) => p.name === 'Puerta diamante')
    expect(door.hinge).toBe('right') // bisagra en la punta del brazo A
    expect(sups.length).toBeGreaterThan(0)
    expect(sups.every((p) => /^Soporte bisagra A/.test(p.name))).toBe(true)
    const lat = pieces.find((p) => p.name === 'Lateral extremo A')
    for (const s of sups) {
      expect(s.box.ry || 0).toBe(0) // recto
      expect(s.box.sz).toBe(T) // como faja: su cara mira al frente (90° del lateral)
      expect(s.box.cx + s.box.sx / 2).toBeCloseTo(W - T, 5) // su canto contra la cara de adentro del lateral
      expect(s.box.cz + s.box.sz / 2).toBeCloseTo(D, 5) // al ras del canto del lateral
      expect(s.box.cy - s.box.sy / 2).toBeGreaterThanOrEqual(T - 0.01)
      expect(s.box.cy + s.box.sy / 2).toBeLessThanOrEqual(H - T + 0.01)
      const sc = (lat.machining || []).filter((m) => m.type === 'screw' && m.into === s.name)
      expect(sc.length).toBeGreaterThan(0)
      for (const m of sc) expect(m.normal).toEqual([1, 0, 0]) // entra por la cara de afuera del lateral
    }
    // Bisagra del lado de la esquina (brazo B): el taco va en el lateral B
    const other = diamond({ hinge_a: 'corner' }).pieces.filter((p) => /^Soporte bisagra/.test(p.name))
    expect(other.length).toBeGreaterThan(0)
    expect(other.every((p) => /^Soporte bisagra B/.test(p.name) && p.box.sx === T)).toBe(true)
    expect(diamond({ filler_width: 80 }).pieces.find((p) => p.name === 'Separador lateral A').box.sx).toBe(80)
  })

  it('con estantes, el taco se corta: uno debajo y otro arriba de cada estante', () => {
    const t = getTemplate('esquinero_diamante')
    const st = JSON.parse(JSON.stringify(t.structure))
    st.shelves = 1
    const params = { ...t.defaults }, T = params.thickness, H = params.height
    const pieces = generateModule({ structure: st }, params, DEFAULT_CLEARANCES).pieces
    const shelf = pieces.find((p) => /^Estante L/.test(p.name))
    const A = pieces.filter((p) => /^Soporte bisagra A/.test(p.name)).sort((p, q) => p.box.cy - q.box.cy)
    expect(A.map((p) => p.name)).toEqual(['Soporte bisagra A 1', 'Soporte bisagra A 2'])
    expect(A[0].box.cy - A[0].box.sy / 2).toBeCloseTo(T, 5)
    expect(A[0].box.cy + A[0].box.sy / 2).toBeCloseTo(shelf.box.cy - T / 2, 5)
    expect(A[1].box.cy - A[1].box.sy / 2).toBeCloseTo(shelf.box.cy + T / 2, 5)
    expect(A[1].box.cy + A[1].box.sy / 2).toBeCloseTo(H - T, 5)
    expect(pieces.filter((p) => /^Soporte bisagra B/.test(p.name))).toHaveLength(0)
  })
})

describe('los muebles no se superponen con un esquinero', () => {
  const corner = { id: 'c', parameters: { width: 900, depth: 550, height: 700 }, structure: { corner: { arm: 900, type: 'diamond' } }, transform: { x: 0, y: 0, z: 0, rotation_y: 0 } }
  it('la huella del esquinero incluye todo el brazo B', () => {
    const b = worldBox(0, 0, corner.parameters, corner.structure, 0)
    expect([b.x1, b.z1]).toEqual([900, 900])
  })
  it('con los separadores del diamante, la huella suma su ancho a cada lado', () => {
    const st = { corner: { arm: 900, type: 'diamond' }, compartment: { type: 'doors', count: 1 } }
    expect(worldBox(0, 0, corner.parameters, st, 0)).toMatchObject({ x0: 0, x1: 950, z1: 950 })
    expect(worldBox(0, 0, corner.parameters, { ...st, corner: { ...st.corner, side: 'left' } }, 0)).toMatchObject({ x0: -50, x1: 900 })
    expect(worldBox(0, 0, corner.parameters, { ...st, corner: { ...st.corner, fillers: false } }, 0)).toMatchObject({ x1: 900, z1: 900 })
  })
  it('un bajo puesto encima del brazo B se corre hasta quedar al ras', () => {
    const base = { width: 550, depth: 600, height: 700 }
    // Girado 90°: queda a lo largo del brazo B; se lo pone metido a z = 700 (dentro del brazo)
    const r = resolveOverlaps([corner], null, base, 0, 700, 0, 90)
    const bb = worldBox(r.x, r.z, base, null, 90)
    const cb = worldBox(0, 0, corner.parameters, corner.structure, 0)
    const ovX = Math.min(bb.x1, cb.x1) - Math.max(bb.x0, cb.x0), ovZ = Math.min(bb.z1, cb.z1) - Math.max(bb.z0, cb.z0)
    expect(ovX <= 1 || ovZ <= 1).toBe(true)
  })
  it('una alacena arriba no choca con un bajo abajo (alturas distintas)', () => {
    const r = resolveOverlaps([corner], null, { width: 600, depth: 350, height: 700 }, 100, 0, 1450, 0)
    expect(r).toEqual({ x: 100, z: 0 })
  })
})

describe('separadores: por lado, de canto y al eliminarlos', () => {
  const params = { width: 900, depth: 550, height: 700, thickness: 18 }
  const st = (corner = {}, extra = {}) => ({ corner: { arm: 900, type: 'diamond', ...corner }, compartment: { type: 'doors', count: 1 }, ...extra })
  it('de canto: se ve solo el espesor y ocupa 18 mm al costado', () => {
    const { pieces } = diamond({ filler_face: 'narrow' })
    const A = pieces.find((p) => p.name === 'Separador lateral A')
    expect(A.box.sx).toBe(18)
    expect(A.box.sz).toBe(50)
    expect(A.box.cx - A.box.sx / 2).toBeCloseTo(900, 5)
    expect(worldBox(0, 0, params, st({ filler_face: 'narrow' }), 0)).toMatchObject({ x1: 918, z1: 918 })
  })
  it('eliminar uno: ese lado deja de ocupar lugar; el otro sigue', () => {
    expect(worldBox(0, 0, params, st({}, { removed: ['Separador lateral A'] }), 0)).toMatchObject({ x1: 900, z1: 950 })
    expect(worldBox(0, 0, params, st({}, { removed: ['Separador lateral A', 'Separador lateral B'] }), 0)).toMatchObject({ x1: 900, z1: 900 })
    const t = getTemplate('esquinero_diamante')
    const s2 = { ...JSON.parse(JSON.stringify(t.structure)), removed: ['Separador lateral B'] }
    const ps = generateModule({ structure: s2 }, { ...t.defaults }, DEFAULT_CLEARANCES).pieces
    expect(ps.filter((p) => /^Separador/.test(p.name)).map((p) => p.name)).toEqual(['Separador lateral A'])
  })
  it('los dos lados iguales', () => {
    const { pieces } = diamond()
    const [A, B] = ['A', 'B'].map((k) => pieces.find((p) => p.name === `Separador lateral ${k}`))
    expect(A.dimensions).toEqual(B.dimensions)
    expect(A.box.sy).toBe(B.box.sy)
  })
})
