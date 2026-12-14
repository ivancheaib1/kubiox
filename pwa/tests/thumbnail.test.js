import { describe, it, expect } from 'vitest'
import { thumbnailShapes, templateThumbnail } from '../src/engine/thumbnail.js'
import { MODULE_TEMPLATES } from '../src/engine/templates.js'

const box = (o) => ({ sx: 100, sy: 100, sz: 18, cx: 50, cy: 50, cz: 9, ...o })

describe('thumbnailShapes', () => {
  it('normaliza al origen y voltea Y (arriba-izquierda)', () => {
    const r = thumbnailShapes([{ type: 'panel', box: box({ sx: 200, sy: 100, cx: 100, cy: 50 }) }])
    expect(r.width).toBe(200); expect(r.height).toBe(100)
    expect(r.rects[0]).toMatchObject({ x: 0, y: 0, w: 200, h: 100 })
  })
  it('ordena de atrás hacia adelante (la puerta tapa lo de atrás)', () => {
    const r = thumbnailShapes([
      { type: 'door', box: box({ cz: 500 }) },
      { type: 'back', box: box({ cz: 5 }) }
    ])
    expect(r.rects.map((q) => q.type)).toEqual(['back', 'door'])
  })
  it('omite piezas ocultas y con medidas inválidas', () => {
    const r = thumbnailShapes([
      { type: 'groove', box: box() },
      { type: 'panel', box: box({ sx: NaN }) },
      { type: 'panel', box: box() }
    ])
    expect(r.rects).toHaveLength(1)
  })
  it('vista lateral usa la profundidad como ancho', () => {
    const r = thumbnailShapes([{ type: 'panel', box: box({ sx: 800, sz: 300, cx: 400, cz: 150 }) }], 'side')
    expect(r.width).toBe(300)
  })
  it('una pieza girada 45° ensancha su huella', () => {
    const r = thumbnailShapes([{ type: 'panel', box: box({ sx: 100, sz: 100, ry: Math.PI / 4 }) }])
    expect(r.width).toBeCloseTo(141.42, 1)
  })
  it('sin piezas devuelve vacío', () => {
    expect(thumbnailShapes([]).rects).toEqual([])
  })
})

describe('templateThumbnail (todas las plantillas de la biblioteca)', () => {
  it.each(MODULE_TEMPLATES.map((t) => [t.id, t]))('%s genera una miniatura válida', (_id, t) => {
    for (const view of ['front', 'side']) {
      const s = templateThumbnail(t, view)
      expect(s.rects.length).toBeGreaterThan(0)
      expect(s.width).toBeGreaterThan(0)
      expect(s.height).toBeGreaterThan(0)
      for (const q of s.rects) for (const v of [q.x, q.y, q.w, q.h]) expect(Number.isFinite(v)).toBe(true)
    }
  })
  it('plantilla sin estructura cae a una caja lisa', () => {
    const s = templateThumbnail({ id: 'x', defaults: { width: 300, height: 200, depth: 100 } })
    expect(s.rects).toHaveLength(1)
    expect(s.width).toBe(300)
  })
})
