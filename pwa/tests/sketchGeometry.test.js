// pwa/tests/sketchGeometry.test.js
import { describe, it, expect } from 'vitest'
import {
  planeBasis, worldToPlane, planeToWorld,
  signedArea, ensureCCW, rectProfile, snapPoint, axisLock,
  circleProfile, polygonProfile, arcSegmentProfile,
} from '../src/engine/sketchGeometry.js'

const near = (a, b, t = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(t)
const vnear = (a, b, t = 1e-9) => a.forEach((x, i) => near(x, b[i], t))
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0)
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

describe('sketchGeometry — planeBasis', () => {
  it('piso: frame ortonormal derecho', () => {
    const b = planeBasis([0, 0, 0], [0, 1, 0])
    near(dot(b.xAxis, b.yAxis), 0); near(dot(b.xAxis, b.normal), 0); near(dot(b.yAxis, b.normal), 0)
    near(Math.hypot(...b.xAxis), 1); near(Math.hypot(...b.yAxis), 1)
    vnear(cross(b.xAxis, b.yAxis), b.normal, 1e-9)
  })
  it('hintAxis paralelo a la normal → usa el fallback [0,0,1]', () => {
    const b = planeBasis([0, 0, 0], [1, 0, 0]) // hint default [1,0,0] es paralelo
    expect(b.xAxis.every(Number.isFinite)).toBe(true)
    near(dot(b.xAxis, b.normal), 0)
    near(Math.hypot(...b.xAxis), 1)
  })
})

describe('sketchGeometry — world<->plane round-trip', () => {
  for (const n of [[0, 1, 0], [0, 0, 1], [1, 0, 0], [0.3, 0.8, 0.5]]) {
    it(`round-trip con normal ${n}`, () => {
      const nn = (() => { const L = Math.hypot(...n); return n.map((x) => x / L) })()
      const b = planeBasis([1, 2, 3], nn)
      for (const uv of [[0, 0], [500, -250], [-1000, 1234.5]]) {
        vnear(worldToPlane(planeToWorld(uv, b), b), uv, 1e-7)
      }
    })
  }
})

describe('sketchGeometry — signedArea / ensureCCW', () => {
  const ccw = [[0, 0], [100, 0], [100, 100], [0, 100]]
  const cw = [...ccw].reverse()
  it('signo', () => { expect(signedArea(ccw)).toBeGreaterThan(0); expect(signedArea(cw)).toBeLessThan(0) })
  it('ensureCCW deja el CCW y voltea el CW', () => {
    expect(ensureCCW(ccw)).toBe(ccw)
    expect(signedArea(ensureCCW(cw))).toBeGreaterThan(0)
  })
})

describe('sketchGeometry — rectProfile', () => {
  it('4 esquinas alineadas a ejes, CCW, en cualquier orden diagonal', () => {
    const r = rectProfile([100, 40], [10, 300])
    expect(r).toHaveLength(4)
    const us = new Set(r.map((p) => p[0])); const vs = new Set(r.map((p) => p[1]))
    expect([...us].sort((a, b) => a - b)).toEqual([10, 100])
    expect([...vs].sort((a, b) => a - b)).toEqual([40, 300])
    expect(signedArea(r)).toBeGreaterThan(0)
  })
})

describe('sketchGeometry — snapPoint', () => {
  const basis = planeBasis([0, 0, 0], [0, 1, 0])
  const opts = { gridMm: 100, gridOn: true, radiusMm: 30 }
  it('extremo gana a la grilla dentro del radio', () => {
    const c = { points: [[203, 97]], midpoints: [], edges: [] }
    const r = snapPoint([210, 90], c, opts, basis)
    expect(r.kind).toBe('endpoint'); vnear(r.uv, [203, 97], 1e-6)
  })
  it('grilla cuando no hay candidato en rango', () => {
    const r = snapPoint([238, 91], { points: [[0, 0]], midpoints: [], edges: [] }, opts, basis)
    expect(r.kind).toBe('grid'); vnear(r.uv, [200, 100], 1e-6)
  })
  it('free cuando gridOn:false y nada cerca', () => {
    const r = snapPoint([238, 91], { points: [], midpoints: [], edges: [] }, { ...opts, gridOn: false }, basis)
    expect(r.kind).toBe('free'); vnear(r.uv, [238, 91], 1e-6)
  })
  it('proyección a arista dentro del segmento', () => {
    const c = { points: [], midpoints: [], edges: [[[0, 0], [0, 1000]]] }
    const r = snapPoint([12, 400], c, { ...opts, gridOn: false }, basis)
    expect(r.kind).toBe('edge'); vnear(r.uv, [0, 400], 1e-4)
  })
  it('punto medio dentro del radio', () => {
    const c = { points: [], midpoints: [[203, 97]], edges: [] }
    const r = snapPoint([210, 90], c, opts, basis)
    expect(r.kind).toBe('midpoint'); vnear(r.uv, [203, 97], 1e-6)
  })
})

describe('sketchGeometry — axisLock', () => {
  const axes = [
    { key: 'x', dirUV: [1, 0] },
    { key: 'z', dirUV: [0, 1] },
  ]
  it('dentro de tolerancia → engancha y proyecta al rayo', () => {
    const r = axisLock([0, 0], [1000, 40], axes, { tolDeg: 5 })
    expect(r.key).toBe('x'); vnear(r.uv, [1000, 0], 1e-9)
  })
  it('fuera de tolerancia → sin bloqueo, devuelve toUV', () => {
    const r = axisLock([0, 0], [1000, 400], axes, { tolDeg: 5 })
    expect(r.key).toBe(null); vnear(r.uv, [1000, 400], 1e-9)
  })
  it('forcedKey proyecta ignorando la tolerancia', () => {
    const r = axisLock([0, 0], [100, 900], axes, { forcedKey: 'z', tolDeg: 3 })
    expect(r.key).toBe('z'); vnear(r.uv, [0, 900], 1e-9)
  })
  it('sentido negativo: proyección con t < 0', () => {
    const r = axisLock([500, 500], [-10, 505], axes, { tolDeg: 5 })
    expect(r.key).toBe('x'); vnear(r.uv, [-10, 500], 1e-9)
  })
  it('lockLen preserva el largo exacto en la dirección del eje', () => {
    const r = axisLock([0, 0], [1000, 20], axes, { tolDeg: 5, lockLen: 750 })
    expect(r.key).toBe('x'); vnear(r.uv, [750, 0], 1e-9)
  })
  it('parallel (dirección del último segmento) compite con los ejes mundiales', () => {
    const ax = [...axes, { key: 'parallel', dirUV: [Math.SQRT1_2, Math.SQRT1_2] }]
    const r = axisLock([0, 0], [300, 305], ax, { tolDeg: 4 })
    expect(r.key).toBe('parallel')
  })
  it('forcedKey ausente de axes → cae a la búsqueda por tolerancia', () => {
    const r = axisLock([0, 0], [1000, 40], axes, { forcedKey: 'nope', tolDeg: 5 })
    expect(r.key).toBe('x'); vnear(r.uv, [1000, 0], 1e-9)
  })
  it('largo cero → sin bloqueo, devuelve toUV', () => {
    const r = axisLock([5, 5], [5, 5], axes, {})
    expect(r.key).toBe(null); expect(r.uv).toEqual([5, 5])
  })
})

describe('sketchGeometry — circleProfile', () => {
  const near = (a, b, t = 1e-6) => Math.abs(a - b) < t
  it('N puntos, todos a radio r del centro, CCW', () => {
    const p = circleProfile([0, 0], [300, 0], 24)
    expect(p).toHaveLength(24)
    for (const [u, v] of p) expect(near(Math.hypot(u, v), 300, 1e-3)).toBe(true)
    expect(signedArea(p)).toBeGreaterThan(0)
  })
  it('radio ~0 → []', () => {
    expect(circleProfile([10, 10], [10, 10], 24)).toEqual([])
  })
  it('segmentos fuera de rango se clampan a [3, 96]', () => {
    expect(circleProfile([0, 0], [50, 0], 200)).toHaveLength(96)
    expect(circleProfile([0, 0], [50, 0], 2)).toHaveLength(3)
  })
})

describe('sketchGeometry — polygonProfile', () => {
  const near = (a, b, t = 1e-6) => Math.abs(a - b) < t
  it('N lados, el primer punto ES el rim (inscrito), CCW', () => {
    const p = polygonProfile([0, 0], [100, 0], 6)
    expect(p).toHaveLength(6)
    expect(near(p[0][0], 100)).toBe(true)
    expect(near(p[0][1], 0)).toBe(true)
    expect(signedArea(p)).toBeGreaterThan(0)
  })
  it('hexágono: lado ≈ radio', () => {
    const p = polygonProfile([0, 0], [100, 0], 6)
    const side = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1])
    expect(Math.abs(side - 100)).toBeLessThan(1e-3)
  })
  it('lados fuera de rango se clampan a [3, 24]', () => {
    expect(polygonProfile([0, 0], [50, 0], 100)).toHaveLength(24)
    expect(polygonProfile([0, 0], [50, 0], 1)).toHaveLength(3)
  })
})

describe('sketchGeometry — arcSegmentProfile', () => {
  it('empieza en A, termina en B, pasa por encima de la cuerda si M.v > 0', () => {
    const p = arcSegmentProfile([0, 0], [100, 0], [50, 20], 8)
    expect(p[0]).toEqual([0, 0])
    expect(p[p.length - 1]).toEqual([100, 0])
    expect(p.some(([, v]) => v > 1)).toBe(true)
    // todos a igual distancia del circuncentro reconstruido a mano:
    // A(0,0) B(100,0) M(50,20) → centro (50, cv), r; cv = -(2500 - 400) / 40 = -52.5
    const cv = -52.5, r = Math.hypot(50, cv)
    for (const [u, v] of p) expect(Math.abs(Math.hypot(u - 50, v - cv) - r)).toBeLessThan(1e-3)
  })
  it('M del otro lado → arco por debajo', () => {
    const p = arcSegmentProfile([0, 0], [100, 0], [50, -20], 8)
    expect(p.some(([, v]) => v < -1)).toBe(true)
  })
  it('A, M, B colineales → [A, B]', () => {
    expect(arcSegmentProfile([0, 0], [100, 0], [50, 0], 8)).toEqual([[0, 0], [100, 0]])
  })
  it('ensureCCW del resultado no lo rompe', () => {
    const p = arcSegmentProfile([0, 0], [100, 0], [50, 20], 8)
    const c = ensureCCW(p)
    expect(c).toHaveLength(p.length)
  })
})
