import { describe, it, expect } from 'vitest'
import { maxDoorSwing, segIntersect, footprintSegments } from '../src/engine/DoorSwing.js'

const HALF_PI = Math.PI / 2

describe('segIntersect', () => {
  it('detecta un cruce propio', () => {
    expect(segIntersect({ x: 0, z: 0 }, { x: 10, z: 10 }, { x: 0, z: 10 }, { x: 10, z: 0 })).toBe(true)
  })
  it('no cruza segmentos paralelos', () => {
    expect(segIntersect({ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 0, z: 5 }, { x: 10, z: 5 })).toBe(false)
  })
  it('apenas tocarse en un extremo no cuenta', () => {
    expect(segIntersect({ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 })).toBe(false)
  })
})

describe('footprintSegments', () => {
  it('devuelve las 4 aristas del footprint', () => {
    const corners = [
      { x: 0, z: 0 }, { x: 100, z: 0 }, { x: 0, z: 50 }, { x: 100, z: 50 }
    ]
    const segs = footprintSegments(corners, 'm1')
    expect(segs).toHaveLength(4)
    expect(segs.every((s) => s.moduleId === 'm1')).toBe(true)
    expect(segs[0]).toMatchObject({ a: { x: 0, z: 0 }, b: { x: 100, z: 0 } })
  })
})

describe('maxDoorSwing', () => {
  // Puerta de 400mm, bisagra en el origen, borde libre a +X con la puerta cerrada.
  // pivotSign -1  → el borde libre gira de +X hacia +Z (abre "hacia adelante").
  const base = {
    hinge: { x: 0, z: 0 },
    freeClosed: { x: 400, z: 0 },
    pivotSign: -1
  }

  it('sin obstáculos abre 90°', () => {
    expect(maxDoorSwing({ ...base, obstacles: [] })).toBeCloseTo(HALF_PI, 5)
  })

  it('un obstáculo delante, dentro del arco, frena entre 0 y 90°', () => {
    // Cara de otro módulo, paralela al frente, 200mm por delante.
    const wall = [{ a: { x: -500, z: 200 }, b: { x: 500, z: 200 }, moduleId: 'other' }]
    const swing = maxDoorSwing({ ...base, obstacles: wall })
    expect(swing).toBeGreaterThan(0)
    expect(swing).toBeLessThan(HALF_PI)
  })

  it('ignora los obstáculos del propio módulo', () => {
    const ownEdge = [{ a: { x: -500, z: 200 }, b: { x: 500, z: 200 }, moduleId: 'me' }]
    const swing = maxDoorSwing({ ...base, obstacles: ownEdge, excludeModuleId: 'me' })
    expect(swing).toBeCloseTo(HALF_PI, 5)
  })

  it('un obstáculo lejano no afecta', () => {
    const far = [{ a: { x: 5000, z: -300 }, b: { x: 5000, z: 300 }, moduleId: 'x' }]
    expect(maxDoorSwing({ ...base, obstacles: far })).toBeCloseTo(HALF_PI, 5)
  })

  it('algo pegado justo adelante deja apertura casi nula', () => {
    // Pared paralela al frente, 5mm por delante de la puerta cerrada.
    const front = [{ a: { x: -100, z: 5 }, b: { x: 500, z: 5 }, moduleId: 'front' }]
    const swing = maxDoorSwing({ ...base, obstacles: front })
    expect(swing).toBeLessThan(0.2)
  })

  it('bisagra a la derecha (pivotSign +1) es simétrico', () => {
    const right = { hinge: { x: 0, z: 0 }, freeClosed: { x: -400, z: 0 }, pivotSign: 1 }
    expect(maxDoorSwing({ ...right, obstacles: [] })).toBeCloseTo(HALF_PI, 5)
    const wall = [{ a: { x: -500, z: 200 }, b: { x: 500, z: 200 }, moduleId: 'w' }]
    const swing = maxDoorSwing({ ...right, obstacles: wall })
    expect(swing).toBeGreaterThan(0)
    expect(swing).toBeLessThan(HALF_PI)
  })
})
