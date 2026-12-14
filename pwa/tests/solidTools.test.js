import { describe, it, expect, beforeAll } from 'vitest'
import Module from 'manifold-3d'
import { runSolidOp, solidWorldMesh, meshToDrawnSolid, outerShellMask, SolidError, UNION, SUBTRACT, TRIM, INTERSECT, SPLIT, OUTER_SHELL } from '../src/engine/solidTools.js'

// Prisma de un dibujo: rectángulo en el piso (plano horizontal) con altura.
// En el plano del piso el eje v del perfil va hacia −Z (convención de Kubiox).
const box = (x, z, w, d, h, y = 0) => ({
  plane: { origin: [x, y, z], normal: [0, 1, 0], xAxis: [1, 0, 0] },
  profile: [[0, 0], [w, 0], [w, d], [0, d]], height: h
})
let w
const volume = (mesh) => {
  let v = 0
  for (let k = 0; k < mesh.tri.length; k += 3) {
    const a = mesh.tri[k] * 3, b = mesh.tri[k + 1] * 3, c = mesh.tri[k + 2] * 3, p = mesh.pos
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])
  }
  return Math.abs(v / 6)
}

beforeAll(async () => { w = await Module(); w.setup() })

describe('herramientas de sólidos (port de IngeTrazo)', () => {
  const A = () => solidWorldMesh(box(0, 0, 100, 100, 100)) // 1.000.000 mm³
  const B = () => solidWorldMesh(box(50, 0, 100, 100, 100)) // se pisan a la mitad

  it('un prisma dibujado es un sólido cerrado con su volumen', () => {
    expect(volume(A())).toBeCloseTo(1e6, -1)
  })

  it('unión, intersección y restar con las reglas de IngeTrazo', () => {
    const u = runSolidOp(w, UNION, [A(), B()])
    expect(u.removed).toEqual([0, 1])
    expect(volume(u.results[0])).toBeCloseTo(1.5e6, -2)
    const i = runSolidOp(w, INTERSECT, [A(), B()])
    expect(volume(i.results[0])).toBeCloseTo(0.5e6, -2)
    // Restar: el primero corta al segundo y desaparece; toma el color del segundo
    const s = runSolidOp(w, SUBTRACT, [A(), B()])
    expect(s.removed).toEqual([0, 1])
    expect(s.results[0].from).toBe(1)
    expect(volume(s.results[0])).toBeCloseTo(0.5e6, -2)
    // Recortar: igual, pero el que corta queda
    expect(runSolidOp(w, TRIM, [A(), B()]).removed).toEqual([1])
  })

  it('dividir da tres sólidos: B−A, A−B y A∩B', () => {
    const r = runSolidOp(w, SPLIT, [A(), B()])
    expect(r.results.map(volume).map((v) => Math.round(v / 1e4))).toEqual([50, 50, 50])
  })

  it('envoltura exterior saca el hueco de adentro; unión lo deja', () => {
    // caja hueca = caja grande menos una chica adentro (con un sólido extra que la toca)
    const hollow = runSolidOp(w, SUBTRACT, [solidWorldMesh(box(25, -25, 50, 50, 50, 25)), solidWorldMesh(box(0, 0, 100, 100, 100))]).results[0]
    const extra = solidWorldMesh(box(90, 0, 50, 50, 50))
    const shell = runSolidOp(w, OUTER_SHELL, [hollow, extra]).results[0]
    const union = runSolidOp(w, UNION, [hollow, extra]).results[0]
    expect(outerShellMask(union.pos, union.tri).some((k) => !k)).toBe(true) // la unión tiene el hueco
    expect(volume(shell)).toBeGreaterThan(volume(union))
  })

  it('si no se tocan, avisa', () => {
    expect(() => runSolidOp(w, SUBTRACT, [A(), solidWorldMesh(box(500, 0, 10, 10, 10))])).toThrow(SolidError)
  })

  it('el resultado se guarda como sólido de forma libre y vuelve igual al mundo', () => {
    const r = runSolidOp(w, SUBTRACT, [A(), B()]).results[0]
    const s = meshToDrawnSolid(r)
    expect(s.plane.origin).toEqual([100, 0, -100])
    expect(volume(solidWorldMesh(s))).toBeCloseTo(volume(r), -1)
    // y vuelve a operar (sólido cerrado)
    expect(volume(runSolidOp(w, UNION, [solidWorldMesh(s), A()]).results[0])).toBeCloseTo(1.5e6, -2)
  })
})
