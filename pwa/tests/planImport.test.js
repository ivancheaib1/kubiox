import { describe, it, expect } from 'vitest'
import { normalizeDeg, pixelToWorld, polygonArea, ensureClockwise, polygonToWalls } from '../src/engine/planImport.js'

describe('engine/planImport — normalizeDeg', () => {
  it('deja lo que ya está en rango', () => {
    expect(normalizeDeg(0)).toBe(0)
    expect(normalizeDeg(-90)).toBe(-90)
    expect(normalizeDeg(180)).toBe(180)
  })
  it('envuelve fuera de rango', () => {
    expect(normalizeDeg(-180)).toBe(180)
    expect(normalizeDeg(270)).toBe(-90)
    expect(normalizeDeg(360)).toBe(0)
  })
})

describe('engine/planImport — pixelToWorld', () => {
  it('factor 1, origen 0: identidad', () => {
    expect(pixelToWorld(300, 400, { pxPerMm: 1, originPx: [0, 0] })).toEqual([300, 400])
  })
  it('factor 2: mm = px / 2', () => {
    expect(pixelToWorld(1000, 500, { pxPerMm: 2, originPx: [0, 0] })).toEqual([500, 250])
  })
  it('origen desplazado: resta el origen antes de escalar', () => {
    expect(pixelToWorld(1200, 900, { pxPerMm: 3, originPx: [200, 300] })).toEqual([(1200 - 200) / 3, (900 - 300) / 3])
  })
})

describe('engine/planImport — polygonArea / ensureClockwise', () => {
  it('polygonArea con signo', () => {
    // recorrido [[0,0],[4,0],[4,3],[0,3]] en XZ (shoelace) = +12
    expect(polygonArea([[0, 0], [4, 0], [4, 3], [0, 3]])).toBe(12)
    expect(polygonArea([[0, 0], [0, 3], [4, 3], [4, 0]])).toBe(-12)
  })
  it('ensureClockwise invierte solo si el área es > 0', () => {
    const cw = [[0, 0], [0, 3], [4, 3], [4, 0]] // área -12, se deja
    expect(ensureClockwise(cw)).toEqual(cw)
    const ccw = [[0, 0], [4, 0], [4, 3], [0, 3]] // área +12, se invierte
    expect(ensureClockwise(ccw)).toEqual([[0, 3], [4, 3], [4, 0], [0, 0]])
  })
})

describe('engine/planImport — polygonToWalls', () => {
  it('< 3 puntos devuelve []', () => {
    expect(polygonToWalls([[0, 0], [1000, 0]], 2600, 100)).toEqual([])
  })

  it('rectángulo 4000×3000: 4 paredes, largos y ángulos correctos, alto/espesor propagados', () => {
    // entrada antihoraria (área > 0) → ensureClockwise la vuelve [[0,0],[0,3000],[4000,3000],[4000,0]]
    const walls = polygonToWalls([[0, 0], [4000, 0], [4000, 3000], [0, 3000]], 2600, 100)
    expect(walls).toHaveLength(4)
    // arista 0: [0,0]->[0,3000]  (va +Z)  → rotationYDeg = -atan2(3000,0)·180/π = -90
    expect(walls[0]).toMatchObject({ x0: 0, z0: 0, cx: 0, cz: 1500, rotationYDeg: -90, length: 3000, height: 2600, thickness: 100 })
    // arista 1: [0,3000]->[4000,3000] (va +X) → 0
    expect(walls[1]).toMatchObject({ x0: 0, z0: 3000, cx: 2000, cz: 3000, rotationYDeg: 0, length: 4000 })
    // arista 2: [4000,3000]->[4000,0] (va -Z) → -atan2(-3000,0)·180/π = 90
    expect(walls[2]).toMatchObject({ x0: 4000, z0: 3000, cx: 4000, cz: 1500, rotationYDeg: 90, length: 3000 })
    // arista 3: [4000,0]->[0,0] (va -X) → -atan2(0,-4000)·180/π = -180 → normalizeDeg → 180
    expect(walls[3]).toMatchObject({ x0: 4000, z0: 0, cx: 2000, cz: 0, rotationYDeg: 180, length: 4000 })
  })

  it('triángulo 3-4-5: 3 paredes con los largos correctos', () => {
    const walls = polygonToWalls([[0, 0], [3000, 0], [0, 4000]], 2600, 100)
    expect(walls).toHaveLength(3)
    expect(walls.map((w) => Math.round(w.length)).sort((a, b) => a - b)).toEqual([3000, 4000, 5000])
    expect(walls.every((w) => w.height === 2600 && w.thickness === 100)).toBe(true)
  })

  it('una entrada ya horaria da el mismo resultado', () => {
    const cw = polygonToWalls([[0, 0], [0, 3000], [4000, 3000], [4000, 0]], 2600, 100)
    const ccw = polygonToWalls([[0, 0], [4000, 0], [4000, 3000], [0, 3000]], 2600, 100)
    expect(cw).toEqual(ccw)
  })
})
