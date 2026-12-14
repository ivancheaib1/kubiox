import { describe, it, expect } from 'vitest'
import {
  inferGuideDirection,
  closestPointOnGuideLine,
  offsetGuideFromEdge,
  nearestEdge,
  nearestAxisAtPoint,
  snapDirToAxis,
} from '../src/engine/guides.js'

const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9)

describe('engine/guides — inferGuideDirection', () => {
  it('arrastre casi sobre X (2°) se ajusta a [1,0,0]', () => {
    const rad = (2 * Math.PI) / 180
    expect(near(inferGuideDirection(Math.cos(rad), 0, Math.sin(rad)), [1, 0, 0])).toBe(true)
  })
  it('arrastre a 30° de X queda libre (normalizado)', () => {
    const d = inferGuideDirection(Math.cos(Math.PI / 6), 0, Math.sin(Math.PI / 6))
    expect(Math.hypot(...d)).toBeCloseTo(1, 9)
    expect(near(d, [1, 0, 0])).toBe(false)
  })
  it('arrastre casi vertical se ajusta a [0,1,0]', () => {
    expect(near(inferGuideDirection(0.02, 1, -0.01), [0, 1, 0])).toBe(true)
  })
  it('vector cero devuelve [1,0,0]', () => {
    expect(inferGuideDirection(0, 0, 0)).toEqual([1, 0, 0])
  })
})

describe('engine/guides — closestPointOnGuideLine', () => {
  it('recta a lo largo de X en z=500: el punto más cercano a (9999, 123) es (9999, 500)', () => {
    const p = closestPointOnGuideLine([0, 0, 500], [1, 0, 0], 9999, 123)
    expect(near(p, [9999, 0, 500])).toBe(true)
  })
  it('recta a lo largo de Z en x=200: más cercano a (777, 40) es (200, 40)', () => {
    const p = closestPointOnGuideLine([200, 0, 0], [0, 0, 1], 777, 40)
    expect(near(p, [200, 0, 40])).toBe(true)
  })
  it('conserva el Y del origen', () => {
    const p = closestPointOnGuideLine([0, 350, 0], [1, 0, 0], 10, 10)
    expect(p[1]).toBe(350)
  })
  it('dirección sin normalizar da el mismo resultado', () => {
    const p = closestPointOnGuideLine([0, 0, 500], [7, 0, 0], 100, 999)
    expect(near(p, [100, 0, 500])).toBe(true)
  })
})

describe('engine/guides — offsetGuideFromEdge', () => {
  it('arista +X, arrastre [500,0,300] → dir [1,0,0], offset 300, origin [500,0,300]', () => {
    const og = offsetGuideFromEdge([0, 0, 0], [1000, 0, 0], [500, 0, 300])
    expect(near(og.direction, [1, 0, 0])).toBe(true)
    expect(og.offset).toBe(300)
    expect(near(og.origin, [500, 0, 300])).toBe(true)
  })
  it('arista +X con offsetMm=1000 → origin [500,0,1000]', () => {
    const og = offsetGuideFromEdge([0, 0, 0], [1000, 0, 0], [500, 0, 300], 1000)
    expect(near(og.direction, [1, 0, 0])).toBe(true)
    expect(og.offset).toBe(1000)
    expect(near(og.origin, [500, 0, 1000])).toBe(true)
  })
  it('arista +Z, arrastre con offset en +X → dir [0,0,1], origin desplazado en X', () => {
    const og = offsetGuideFromEdge([0, 0, 0], [0, 0, 1000], [400, 0, 250])
    expect(near(og.direction, [0, 0, 1])).toBe(true)
    expect(og.offset).toBe(400)
    expect(near(og.origin, [400, 0, 250])).toBe(true)
  })
  it('arrastre exactamente sobre la arista → offset 0, dir = dir de la arista', () => {
    const og = offsetGuideFromEdge([0, 0, 0], [1000, 0, 0], [500, 0, 0])
    expect(og.offset).toBe(0)
    expect(near(og.direction, [1, 0, 0])).toBe(true)
  })
  it('arista degenerada A===B → null', () => {
    expect(offsetGuideFromEdge([5, 5, 5], [5, 5, 5], [10, 0, 0])).toBe(null)
  })
  it('arista no axial [0,0,0]→[100,0,100], arrastre [100,0,0] → diagonal normalizada, offset = 50√2', () => {
    const og = offsetGuideFromEdge([0, 0, 0], [100, 0, 100], [100, 0, 0])
    const s = 1 / Math.sqrt(2)
    expect(near(og.direction, [s, 0, s])).toBe(true)
    expect(og.offset).toBe(Math.round(50 * Math.SQRT2)) // 71
    expect(near(og.origin, [100, 0, 0])).toBe(true)
  })
})

describe('engine/guides — nearestEdge', () => {
  it('devuelve el segmento más cercano', () => {
    const edges = [
      [[0, 0, 0], [100, 0, 0]],
      [[0, 0, 500], [100, 0, 500]],
    ]
    const ne = nearestEdge(edges, [50, 0, 10])
    expect(near(ne.a, [0, 0, 0])).toBe(true)
    expect(ne.dist).toBeCloseTo(10, 9)
  })
  it('clampa t al segmento: un punto pasado el extremo usa la distancia al extremo', () => {
    const edges = [[[0, 0, 0], [100, 0, 0]]]
    const ne = nearestEdge(edges, [130, 0, 0])
    expect(ne.dist).toBeCloseTo(30, 9)
  })
  it('lista vacía → null', () => {
    expect(nearestEdge([], [0, 0, 0])).toBe(null)
  })
})

describe('engine/guides — nearestAxisAtPoint', () => {
  it('[0,0,300] con tol 50 → eje z, dist 0', () => {
    const na = nearestAxisAtPoint([0, 0, 300], 50)
    expect(na.axis).toBe('z')
    expect(na.dist).toBeCloseTo(0, 9)
    expect(near(na.dir, [0, 0, 1])).toBe(true)
    expect(near(na.foot, [0, 0, 300])).toBe(true)
  })
  it('[10,0,0] con tol 50 → eje x, dist 0', () => {
    const na = nearestAxisAtPoint([10, 0, 0], 50)
    expect(na.axis).toBe('x')
    expect(na.dist).toBeCloseTo(0, 9)
  })
  it('punto cerca de z pero desviado 20 mm en x → eje z, dist 20', () => {
    const na = nearestAxisAtPoint([20, 0, 300], 50)
    expect(na.axis).toBe('z')
    expect(na.dist).toBeCloseTo(20, 9)
  })
  it('punto lejos de todos los ejes → null', () => {
    expect(nearestAxisAtPoint([500, 500, 500], 50)).toBe(null)
  })
})

describe('engine/guides — snapDirToAxis', () => {
  it('[0,0,0]→[1000,50,0] dentro de 8° → eje x, punto proyectado [1000,0,0]', () => {
    const s = snapDirToAxis([0, 0, 0], [1000, 50, 0], 8)
    expect(s.axis).toBe('x')
    expect(near(s.point, [1000, 0, 0])).toBe(true)
  })
  it('[0,0,0]→[1000,400,0] demasiado inclinado → null', () => {
    expect(snapDirToAxis([0, 0, 0], [1000, 400, 0], 8)).toBe(null)
  })
  it('sentido negativo: [500,500,500]→[500,503,10] → eje z, punto proyectado [500,500,10]', () => {
    const s = snapDirToAxis([500, 500, 500], [500, 503, 10], 8)
    expect(s.axis).toBe('z')
    expect(near(s.point, [500, 500, 10])).toBe(true)
  })
  it('vector cero → null', () => {
    expect(snapDirToAxis([0, 0, 0], [0, 0, 0], 8)).toBe(null)
  })
})

import { closestOnLineToRay, linesIntersection, snapToGuides, guidesOnPlane } from '../src/engine/guides.js'

describe('imán a las guías', () => {
  const tol = () => 10 // mm
  const rayDown = (x, z, h = 1000) => ({ o: [x, h, z], d: [0, -1, 0] }) // cámara mirando hacia abajo
  const lineX = { id: 'gx', type: 'line', origin: [0, 0, 0], direction: [1, 0, 0] }
  const lineZ = { id: 'gz', type: 'line', origin: [500, 0, 0], direction: [0, 0, 1] }
  const pt = { id: 'gp', type: 'point', origin: [200, 0, 300] }

  it('closestOnLineToRay: pie de la perpendicular entre rayo y recta', () => {
    const r = closestOnLineToRay([300, 1000, 4], [0, -1, 0], [0, 0, 0], [1, 0, 0])
    expect(r.point[0]).toBeCloseTo(300); expect(r.dist).toBeCloseTo(4)
  })
  it('closestOnLineToRay: paralelos -> null', () => {
    expect(closestOnLineToRay([0, 5, 0], [1, 0, 0], [0, 0, 0], [1, 0, 0])).toBeNull()
  })
  it('linesIntersection: cruce exacto y no-cruce', () => {
    const p = linesIntersection([0, 0, 0], [1, 0, 0], [500, 0, -50], [0, 0, 1], 1)
    expect(p[0]).toBeCloseTo(500); expect(p[2]).toBeCloseTo(0)
    expect(linesIntersection([0, 0, 0], [1, 0, 0], [500, 100, 0], [0, 0, 1], 1)).toBeNull()
  })
  it('se pega a la línea más cercana dentro del radio', () => {
    const r = rayDown(300, 6)
    const s = snapToGuides(r.o, r.d, [lineX, lineZ], tol)
    expect(s.kind).toBe('line'); expect(s.guideId).toBe('gx')
    expect(s.point[2]).toBeCloseTo(0) // proyectado sobre la guía
    expect(s.point[0]).toBeCloseTo(300)
  })
  it('fuera del radio no imanta', () => {
    const r = rayDown(300, 40)
    expect(snapToGuides(r.o, r.d, [lineX], tol)).toBeNull()
  })
  it('entre dos líneas elige la más cercana', () => {
    const a = { id: 'a', type: 'line', origin: [0, 0, 0], direction: [1, 0, 0] }
    const b = { id: 'b', type: 'line', origin: [0, 0, 12], direction: [1, 0, 0] }
    const r = rayDown(100, 8)
    expect(snapToGuides(r.o, r.d, [a, b], () => 10).guideId).toBe('b')
  })
  it('cerca de un cruce devuelve la intersección exacta', () => {
    const r = rayDown(497, 3)
    const s = snapToGuides(r.o, r.d, [lineX, lineZ], tol)
    expect(s.kind).toBe('intersection')
    expect(s.point[0]).toBeCloseTo(500); expect(s.point[2]).toBeCloseTo(0)
    expect(s.guideIds.sort()).toEqual(['gx', 'gz'])
  })
  it('un punto guía tiene prioridad sobre las líneas', () => {
    const r = rayDown(203, 296)
    const s = snapToGuides(r.o, r.d, [lineX, pt, { id: 'l2', type: 'line', origin: [0, 0, 300], direction: [1, 0, 0] }], tol)
    expect(s.kind).toBe('point'); expect(s.point).toEqual([200, 0, 300])
  })
  it('excludeId ignora la guía de origen', () => {
    const r = rayDown(300, 2)
    expect(snapToGuides(r.o, r.d, [lineX], tol, { excludeId: 'gx' })).toBeNull()
  })
  it('no imanta a guías detrás de la cámara', () => {
    const s = snapToGuides([300, -1000, 0], [0, -1, 0], [lineX], tol)
    expect(s).toBeNull()
  })
})

describe('guías sobre un plano (croquis)', () => {
  const floor = { o: [0, 0, 0], n: [0, 1, 0] }
  it('una línea vertical cruza el piso en un punto', () => {
    const r = guidesOnPlane([{ id: 'v', type: 'line', origin: [300, 500, 200], direction: [0, 1, 0] }], floor.o, floor.n)
    expect(r.points[0][0]).toBeCloseTo(300); expect(r.points[0][1]).toBeCloseTo(0); expect(r.points[0][2]).toBeCloseTo(200)
  })
  it('una línea horizontal a ras del piso yace en el plano', () => {
    const r = guidesOnPlane([{ id: 'h', type: 'line', origin: [0, 1, 0], direction: [1, 0, 0] }], floor.o, floor.n)
    expect(r.lines).toHaveLength(1); expect(r.points).toHaveLength(0)
  })
  it('una línea horizontal alta no toca el piso', () => {
    const r = guidesOnPlane([{ id: 'h', type: 'line', origin: [0, 800, 0], direction: [1, 0, 0] }], floor.o, floor.n)
    expect(r.lines).toHaveLength(0); expect(r.points).toHaveLength(0)
  })
  it('cruce de dos líneas del plano y punto guía dentro del plano', () => {
    const g = [
      { id: 'a', type: 'line', origin: [0, 0, 0], direction: [1, 0, 0] },
      { id: 'b', type: 'line', origin: [400, 0, -50], direction: [0, 0, 1] },
      { id: 'p', type: 'point', origin: [10, 0.5, 20] },
    ]
    const r = guidesOnPlane(g, floor.o, floor.n)
    expect(r.lines).toHaveLength(2)
    expect(r.points.some((p) => Math.abs(p[0] - 400) < 1e-6 && Math.abs(p[2]) < 1e-6)).toBe(true)
    expect(r.points.some((p) => p[0] === 10 && p[2] === 20)).toBe(true)
  })
})

describe('snapToGuides: maxS (guías tapadas por una pieza)', () => {
  it('ignora una guía que queda detrás de lo que golpea el rayo', () => {
    const g = [{ id: 'gx', type: 'line', origin: [0, 0, 0], direction: [1, 0, 0] }]
    expect(snapToGuides([300, 1000, 2], [0, -1, 0], g, () => 10, { maxS: 500 })).toBeNull()
    expect(snapToGuides([300, 1000, 2], [0, -1, 0], g, () => 10, { maxS: 1100 }).kind).toBe('line')
  })
})
