import { describe, it, expect } from 'vitest'
import { ceilingShape, bbox, isRectangle, hipRidge, roofSolid } from '../src/engine/roofGeometry.js'

const maxY = (positions) => {
  let m = -Infinity
  for (let i = 1; i < positions.length; i += 3) m = Math.max(m, positions[i])
  return m
}
const minY = (positions) => {
  let m = Infinity
  for (let i = 1; i < positions.length; i += 3) m = Math.min(m, positions[i])
  return m
}
const extentX = (positions) => {
  let lo = Infinity, hi = -Infinity
  for (let i = 0; i < positions.length; i += 3) { lo = Math.min(lo, positions[i]); hi = Math.max(hi, positions[i]) }
  return [lo, hi]
}
const extentZ = (positions) => {
  let lo = Infinity, hi = -Infinity
  for (let i = 2; i < positions.length; i += 3) { lo = Math.min(lo, positions[i]); hi = Math.max(hi, positions[i]) }
  return [lo, hi]
}
const triCount = (indices) => indices.length / 3

describe('engine/roofGeometry — ceilingShape', () => {
  it('devuelve el floor_polygon si tiene >= 3 puntos', () => {
    const env = { floor_polygon: [[0, 0], [0, 3000], [4000, 3000], [4000, 0]], dimensions: { length: 5000, width: 5000 } }
    expect(ceilingShape(env)).toEqual([[0, 0], [0, 3000], [4000, 3000], [4000, 0]])
  })
  it('sin floor_polygon usa el rectángulo de dimensions', () => {
    const env = { dimensions: { length: 4000, width: 3000 } }
    expect(ceilingShape(env)).toEqual([[0, 0], [4000, 0], [4000, 3000], [0, 3000]])
  })
})

describe('engine/roofGeometry — bbox', () => {
  it('min/max', () => {
    expect(bbox([[10, 20], [500, 5], [300, 900]])).toEqual({ x0: 10, z0: 5, x1: 500, z1: 900 })
  })
})

describe('engine/roofGeometry — isRectangle', () => {
  it('acepta un rectángulo alineado a ejes en cualquier orden', () => {
    expect(isRectangle([[0, 0], [4000, 0], [4000, 3000], [0, 3000]])).toBe(true)
    expect(isRectangle([[4000, 3000], [0, 3000], [0, 0], [4000, 0]])).toBe(true)
  })
  it('rechaza un trapecio, un pentágono y un rectángulo rotado', () => {
    expect(isRectangle([[0, 0], [4000, 0], [3000, 3000], [0, 3000]])).toBe(false)
    expect(isRectangle([[0, 0], [2000, 0], [4000, 0], [4000, 3000], [0, 3000]])).toBe(false)
    expect(isRectangle([[0, 500], [3500, 0], [4000, 2500], [500, 3000]])).toBe(false)
  })
})

describe('engine/roofGeometry — hipRidge', () => {
  it('largo correcto para un rect no cuadrado (6000x4000), cumbrera por el largo', () => {
    const [a, b] = hipRidge({ x0: 0, z0: 0, x1: 6000, z1: 4000 }, 'length', 4100)
    // semi-largo = (6000 - 4000) / 2 = 1000 -> cumbrera de x=2000 a x=4000, z=2000
    expect(a).toEqual([2000, 4100, 2000])
    expect(b).toEqual([4000, 4100, 2000])
  })
  it('planta cuadrada -> cumbrera degenera a un punto (pirámide)', () => {
    const [a, b] = hipRidge({ x0: 0, z0: 0, x1: 4000, z1: 4000 }, 'length', 4100)
    expect(a).toEqual(b)
    expect(a).toEqual([2000, 4100, 2000])
  })
})

describe('engine/roofGeometry — roofSolid', () => {
  const rect = { x0: -300, z0: -300, x1: 6300, z1: 4300 } // 6000x4000 + 300 de alero por lado
  const base = 2600

  for (const type of ['shed', 'gable', 'hip']) {
    it(`${type}: Y máxima = base + rise + thickness, alero llega a los bordes del rect`, () => {
      const { positions, indices } = roofSolid(rect, { type, ridgeAxis: 'length', ridgeRiseMm: 1500, overhangMm: 300, thicknessMm: 120 }, base)
      expect(positions.length % 3).toBe(0)
      expect(indices.length % 3).toBe(0)
      expect(indices.length).toBeGreaterThan(0)
      expect(maxY(positions)).toBeCloseTo((2600 + 1500 + 120) / 1000, 6)
      const [lo, hi] = extentX(positions)
      expect(lo).toBeCloseTo(-0.3, 6)
      expect(hi).toBeCloseTo(6.3, 6)
    })
  }

  it('ridgeRiseMm 0 -> losa plana: Y máxima = base + thickness', () => {
    const { positions } = roofSolid(rect, { type: 'gable', ridgeAxis: 'length', ridgeRiseMm: 0, overhangMm: 300, thicknessMm: 120 }, base)
    expect(maxY(positions)).toBeCloseTo((2600 + 120) / 1000, 6)
  })

  // Conteo EXACTO de triángulos por tipo. roofSolid emite:
  //   - por cada tri no degenerada de `tris`: 2 (cara lo + cara hi)
  //   - por cada `gableEnds` no degenerada: 8 (1 exterior + 1 interior + 3 aristas x 2)
  //   - por el `loop` de contorno: 2 * loop.length
  // shed  (axis length): tris 2 -> 4 ; gableEnds 0 ; loop 4 -> 8            => 12
  // gable (axis length): tris 4 -> 8 ; gableEnds 2 -> 16 ; loop 6 -> 12     => 36
  // hip   (axis length): tris 6 -> 12 ; gableEnds 0 ; loop 4 -> 8           => 20
  // losa plana (rise 0): tris 2 -> 4 ; gableEnds 0 ; loop 4 -> 8            => 12
  const EXPECT = { shed: 12, gable: 36, hip: 20, flat: 12 }
  const roofOpts = (type, ridgeAxis, rise = 1500) => ({ type, ridgeAxis, ridgeRiseMm: rise, overhangMm: 300, thicknessMm: 120 })

  for (const type of ['shed', 'gable', 'hip']) {
    it(`${type}: conteo exacto de triángulos (ridgeAxis 'length')`, () => {
      const { indices } = roofSolid(rect, roofOpts(type, 'length'), base)
      expect(triCount(indices)).toBe(EXPECT[type])
    })
  }

  it('losa plana (ridgeRiseMm 0): conteo exacto de triángulos', () => {
    const { indices } = roofSolid(rect, roofOpts('gable', 'length', 0), base)
    expect(triCount(indices)).toBe(EXPECT.flat)
  })

  it('gable lleva sus 2 frontones: cuenta estrictamente mayor que sin gableEnds (> shed)', () => {
    const gable = triCount(roofSolid(rect, roofOpts('gable', 'length'), base).indices)
    const shed = triCount(roofSolid(rect, roofOpts('shed', 'length'), base).indices)
    // Sin frontones el gable sería 8 (tris) + 12 (loop) = 20; con ellos, 36.
    expect(gable).toBeGreaterThan(shed)
    expect(gable).toBe(shed + 24)
  })

  // Simetría: intercambiando los ejes del rect y ridgeAxis 'width' el conteo y la
  // altura no cambian respecto al caso 'length'.
  const rectW = { x0: -300, z0: -300, x1: 4300, z1: 6300 } // 4600 x 6600 (X<->Z de `rect`)
  for (const type of ['shed', 'gable', 'hip']) {
    it(`${type}: ridgeAxis 'width' es simétrico del caso 'length' (mismo conteo y maxY)`, () => {
      const L = roofSolid(rect, roofOpts(type, 'length'), base)
      const W = roofSolid(rectW, roofOpts(type, 'width'), base)
      expect(triCount(W.indices)).toBe(triCount(L.indices))
      expect(triCount(W.indices)).toBe(EXPECT[type])
      expect(maxY(W.positions)).toBeCloseTo(maxY(L.positions), 6)
      expect(maxY(W.positions)).toBeCloseTo((2600 + 1500 + 120) / 1000, 6)
    })
  }

  it('extensión en Z: las posiciones cubren [z0, z1] del rect (con alero)', () => {
    const { positions } = roofSolid(rect, roofOpts('gable', 'length'), base)
    const [lo, hi] = extentZ(positions)
    expect(lo).toBeCloseTo(-0.3, 6)
    expect(hi).toBeCloseTo(4.3, 6)
  })

  it('shed: monopendiente — el alero bajo queda en `base` y no las 4 esquinas suben a `top`', () => {
    const { positions } = roofSolid(rect, roofOpts('shed', 'length'), base)
    // las 4 primeras ternas de positions son los vértices `lo` (cara inferior).
    const loY = [1, 4, 7, 10].map((i) => positions[i])
    expect(Math.min(...loY)).toBeCloseTo(2.6, 6)              // alero bajo en base
    expect(minY(positions)).toBeCloseTo(2.6, 6)
    const top = (2600 + 1500) / 1000
    expect(loY.every((y) => Math.abs(y - top) < 1e-9)).toBe(false) // no todas al alto
  })

  it('losa plana: la cara superior apunta hacia arriba (normal.y > 0)', () => {
    const { positions, indices } = roofSolid(rect, { type: 'gable', ridgeAxis: 'length', ridgeRiseMm: 0, overhangMm: 300, thicknessMm: 120 }, base)
    const my = maxY(positions)
    const p = (i) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]
    let ny = null
    for (let k = 0; k < indices.length && ny === null; k += 3) {
      const a = p(indices[k]), b = p(indices[k + 1]), c = p(indices[k + 2])
      if (Math.abs(a[1] - my) < 1e-9 && Math.abs(b[1] - my) < 1e-9 && Math.abs(c[1] - my) < 1e-9) {
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
        const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
        ny = u[2] * v[0] - u[0] * v[2]
      }
    }
    expect(ny).toBeGreaterThan(0)
  })

  it('hip con planta cuadrada -> pirámide, sin NaN', () => {
    const sq = { x0: -300, z0: -300, x1: 4300, z1: 4300 }
    const { positions, indices } = roofSolid(sq, { type: 'hip', ridgeAxis: 'length', ridgeRiseMm: 1500, overhangMm: 300, thicknessMm: 120 }, base)
    expect(positions.every((n) => Number.isFinite(n))).toBe(true)
    expect(indices.length).toBeGreaterThan(0)
  })
})
