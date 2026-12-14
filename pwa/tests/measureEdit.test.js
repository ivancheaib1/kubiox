import { describe, it, expect } from 'vitest'
import { parseLengthMm, resizeSegment } from '../src/engine/measureEdit.js'
import { snapToCenterPlanes, dominantAxis } from '../src/engine/guides.js'

describe('parseLengthMm', () => {
  it('interpreta mm, cm y m (coma o punto)', () => {
    expect(parseLengthMm('3050')).toBe(3050)
    expect(parseLengthMm('3050mm')).toBe(3050)
    expect(parseLengthMm('305 cm')).toBe(3050)
    expect(parseLengthMm('3,05 m')).toBeCloseTo(3050)
    expect(parseLengthMm('3.05m')).toBeCloseTo(3050)
  })
  it('rechaza vacío, cero, negativo y basura', () => {
    for (const t of ['', '  ', '0', '-5', 'abc', '12x', null, undefined]) expect(parseLengthMm(t)).toBeNull()
  })
})

describe('resizeSegment', () => {
  it('mueve el extremo B a la medida exacta y conserva la dirección', () => {
    const r = resizeSegment([0, 0, 0], [0, 0, 1000], 3050)
    expect(r.a).toEqual([0, 0, 0])
    expect(r.b[2]).toBeCloseTo(3050)
  })
  it('funciona en diagonal', () => {
    const r = resizeSegment([0, 0, 0], [300, 400, 0], 1000)
    expect(Math.hypot(...r.b)).toBeCloseTo(1000)
    expect(r.b[0] / r.b[1]).toBeCloseTo(0.75)
  })
  it('moveEnd a mueve A y deja B fijo', () => {
    const r = resizeSegment([0, 0, 0], [1000, 0, 0], 400, 'a')
    expect(r.b).toEqual([1000, 0, 0])
    expect(r.a[0]).toBeCloseTo(600)
  })
  it('segmento degenerado o largo inválido -> null', () => {
    expect(resizeSegment([1, 1, 1], [1, 1, 1], 500)).toBeNull()
    expect(resizeSegment([0, 0, 0], [1, 0, 0], 0)).toBeNull()
  })
})

describe('snapToCenterPlanes', () => {
  // Pieza de 500 mm de ancho centrada en x=250
  it('lleva la coordenada EXACTA al centro si está dentro de la tolerancia', () => {
    const r = snapToCenterPlanes([258, 40, 100], [250, 300, 9], 12)
    expect(r.point[0]).toBe(250)
    expect(r.axes).toEqual([0])
  })
  it('no imanta fuera de tolerancia', () => {
    const r = snapToCenterPlanes([300, 40, 100], [250, 300, 9], 12)
    expect(r.point).toEqual([300, 40, 100])
    expect(r.axes).toEqual([])
  })
  it('respeta los ejes excluidos', () => {
    const r = snapToCenterPlanes([250, 300, 9], [250, 300, 9], 12, [0, 1])
    expect(r.axes).toEqual([2])
  })
  it('sirve igual en metros (independiente de la unidad)', () => {
    const r = snapToCenterPlanes([0.253, 0, 0], [0.25, 5, 5], 0.012)
    expect(r.point[0]).toBe(0.25)
  })
  it('dominantAxis elige el eje de mayor componente', () => {
    expect(dominantAxis([0.1, -0.9, 0.2])).toBe(1)
    expect(dominantAxis([1, 0, 0])).toBe(0)
  })
})
