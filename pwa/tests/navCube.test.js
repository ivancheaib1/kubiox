import { describe, it, expect } from 'vitest'
import { cubeTargetFromFace } from '../src/engine/navCube.js'

describe('cubeTargetFromFace', () => {
  it('front: cámara en +Z mirando -Z, up +Y', () => {
    const r = cubeTargetFromFace('front', 10)
    expect(r.position).toEqual([0, 0, 10])
    expect(r.target).toEqual([0, 0, 0])
    expect(r.up).toEqual([0, 1, 0])
  })

  it('back: cámara en -Z', () => {
    expect(cubeTargetFromFace('back', 10).position).toEqual([0, 0, -10])
  })

  it('right: cámara en +X, up +Y', () => {
    const r = cubeTargetFromFace('right', 5)
    expect(r.position).toEqual([5, 0, 0])
    expect(r.up).toEqual([0, 1, 0])
  })

  it('left: cámara en -X', () => {
    expect(cubeTargetFromFace('left', 5).position).toEqual([-5, 0, 0])
  })

  it('top: cámara en +Y mirando hacia abajo, up -Z', () => {
    const r = cubeTargetFromFace('top', 8)
    expect(r.position).toEqual([0, 8, 0])
    expect(r.up).toEqual([0, 0, -1])
  })

  it('bottom: cámara en -Y, up +Z', () => {
    const r = cubeTargetFromFace('bottom', 8)
    expect(r.position).toEqual([0, -8, 0])
    expect(r.up).toEqual([0, 0, 1])
  })

  it('respeta el target: suma el offset al target dado', () => {
    const r = cubeTargetFromFace('front', 10, [1, 2, 3])
    expect(r.position).toEqual([1, 2, 13])
    expect(r.target).toEqual([1, 2, 3])
  })

  it('face desconocida devuelve null', () => {
    expect(cubeTargetFromFace('diagonal', 10)).toBeNull()
  })
})

import { projectCube } from '../src/engine/navCube.js'

describe('projectCube', () => {
  it('de frente muestra solo la cara frontal', () => {
    const f = projectCube([0, 0, 1])
    expect(f.map((x) => x.face)).toEqual(['front'])
  })
  it('en diagonal muestra 3 caras (frente, derecha, arriba)', () => {
    const f = projectCube([1, 1, 1]).map((x) => x.face).sort()
    expect(f).toEqual(['front', 'right', 'top'])
  })
  it('vista cenital no degenera y muestra la cara superior', () => {
    const f = projectCube([0, 1, 0])
    expect(f.map((x) => x.face)).toEqual(['top'])
    expect(f[0].points.every((p) => p.every(Number.isFinite))).toBe(true)
  })
  it('devuelve 4 puntos por cara y ordena de atrás hacia adelante', () => {
    const f = projectCube([1, 0.5, 1])
    expect(f.every((x) => x.points.length === 4)).toBe(true)
    expect(f[f.length - 1].shade).toBeGreaterThanOrEqual(f[0].shade)
  })
})
