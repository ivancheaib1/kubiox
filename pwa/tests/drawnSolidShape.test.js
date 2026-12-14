import { describe, it, expect } from 'vitest'
import { profileBounds, resizeProfile, roundProfile, effectiveProfile, nearestProfileEdge, pushProfileEdge, solidCenterWorld } from '../src/engine/drawnSolidShape.js'
import { signedArea } from '../src/engine/sketchGeometry.js'

const rect = [[0, 0], [400, 0], [400, 200], [0, 200]]

describe('perfil: medidas', () => {
  it('bounds', () => {
    expect(profileBounds(rect)).toMatchObject({ width: 400, depth: 200, minU: 0, minV: 0 })
  })
  it('resizeProfile fija ancho y profundidad exactos con la esquina mínima quieta', () => {
    const r = resizeProfile(rect, { width: 1000, depth: 300 })
    expect(profileBounds(r)).toMatchObject({ width: 1000, depth: 300, minU: 0, minV: 0 })
  })
  it('un valor nulo mantiene esa medida', () => {
    const r = resizeProfile(rect, { width: 800 })
    expect(profileBounds(r)).toMatchObject({ width: 800, depth: 200 })
  })
})

describe('esquinas redondeadas', () => {
  it('radio 0 devuelve el mismo perfil', () => {
    expect(roundProfile(rect, 0)).toHaveLength(4)
  })
  it('redondea las 4 esquinas y no se sale de la caja original', () => {
    const r = roundProfile(rect, 30, 6)
    expect(r).toHaveLength(4 * 7)
    const b = profileBounds(r)
    expect(b.width).toBeCloseTo(400, 3); expect(b.depth).toBeCloseTo(200, 3)
    expect(Math.abs(signedArea(r))).toBeLessThan(400 * 200) // pierde un poco de área
    expect(Math.abs(signedArea(r))).toBeGreaterThan(400 * 200 - 4 * 30 * 30) // pero no más que 4 cuadrados de r×r
  })
  it('un radio enorme se acota a la mitad de las aristas (no se cruza)', () => {
    const r = roundProfile(rect, 5000, 6)
    const b = profileBounds(r)
    expect(b.width).toBeCloseTo(400, 3); expect(b.depth).toBeCloseTo(200, 3)
    expect(signedArea(r)).toBeGreaterThan(0)
  })
  it('el redondeo no toca el perfil base guardado', () => {
    const sol = { profile: rect, cornerRadius: 40 }
    effectiveProfile(sol)
    expect(sol.profile).toEqual(rect)
    expect(effectiveProfile(sol).length).toBeGreaterThan(4)
  })
})

describe('empujar una arista', () => {
  it('encuentra la arista más cercana y su normal saliente', () => {
    const e = nearestProfileEdge(rect, [400, 100]) // lado derecho
    expect(e.normal[0]).toBeCloseTo(1); expect(e.normal[1]).toBeCloseTo(0)
  })
  it('empujar el lado derecho 100 mm ensancha el perfil a 500', () => {
    const e = nearestProfileEdge(rect, [400, 100])
    const p = pushProfileEdge(rect, e.index, 100)
    expect(profileBounds(p)).toMatchObject({ width: 500, depth: 200, minU: 0 })
  })
  it('un delta negativo lo achica', () => {
    const e = nearestProfileEdge(rect, [200, 200]) // lado de arriba
    expect(profileBounds(pushProfileEdge(rect, e.index, -50)).depth).toBe(150)
  })
  it('funciona con perfil en sentido horario', () => {
    const cw = [...rect].reverse()
    const e = nearestProfileEdge(cw, [0, 100]) // lado izquierdo
    expect(profileBounds(pushProfileEdge(cw, e.index, 60))).toMatchObject({ width: 460, minU: -60 })
  })
})

describe('centro del sólido', () => {
  it('centro del perfil a media altura sobre el plano (piso, normal +Y)', () => {
    const sol = { plane: { origin: [1000, 0, 500], normal: [0, 1, 0], xAxis: [1, 0, 0] }, profile: rect, height: 600 }
    const c = solidCenterWorld(sol)
    expect(c[1]).toBeCloseTo(300)
    expect(c[0]).toBeCloseTo(1000 + 200)
    // el eje v del plano de piso es ±Z según la base: el centro cae a ±100 en Z
    expect(Math.abs(c[2] - 500)).toBeCloseTo(100)
  })
})
