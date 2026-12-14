// Figuras geométricas precargadas (engine/shapes.js) y su alta en el proyecto.
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { SHAPES, getShape, shapeSolid } from '../src/engine/shapes.js'
import { planeBasis, planeToWorld } from '../src/engine/sketchGeometry.js'
import { libraryTree } from '../src/engine/libraryGroups.js'
import { useProjectStore } from '../src/stores/project.js'

describe('figuras precargadas', () => {
  it('hay más de 20, con ids únicos, perfil desde (0,0) y medidas coherentes', () => {
    expect(SHAPES.length).toBeGreaterThanOrEqual(20)
    expect(new Set(SHAPES.map((s) => s.id)).size).toBe(SHAPES.length)
    for (const s of SHAPES) {
      expect(s.profile.length).toBeGreaterThanOrEqual(3)
      const us = s.profile.map((p) => p[0]), vs = s.profile.map((p) => p[1])
      expect(Math.min(...us)).toBe(0)
      expect(Math.min(...vs)).toBe(0)
      expect(Math.round(Math.max(...us))).toBe(s.defaults.width)
      expect(Math.round(Math.max(...vs))).toBe(s.defaults.depth)
      expect(s.defaults.height).toBe(s.height)
    }
  })

  it('el sólido queda en el piso, con la esquina en el punto pedido y la profundidad hacia +z', () => {
    const s = getShape('fig_bloque')
    const sol = shapeSolid(s, { x: 1000, z: 200 })
    const b = planeBasis(sol.plane.origin, sol.plane.normal, sol.plane.xAxis)
    const pts = sol.profile.map((uv) => planeToWorld(uv, b))
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), zs = pts.map((p) => p[2])
    expect(Math.min(...xs)).toBeCloseTo(1000)
    expect(Math.max(...xs)).toBeCloseTo(1000 + s.defaults.width)
    expect(Math.min(...zs)).toBeCloseTo(200)
    expect(Math.max(...zs)).toBeCloseTo(200 + s.defaults.depth)
    expect(ys.every((y) => Math.abs(y) < 1e-9)).toBe(true)
  })

  it('aparecen en la biblioteca, en "Figuras"', () => {
    const cat = libraryTree(SHAPES).find((c) => c.category === 'Figuras')
    expect(cat.count).toBe(SHAPES.length)
    expect(cat.subs.map((x) => x.name).sort()).toEqual(['Planas (tapas y placas)', 'Volúmenes'])
  })

  describe('en el proyecto', () => {
    beforeEach(() => setActivePinia(createPinia()))
    it('agregar una figura crea un sólido seleccionado, al lado del anterior', () => {
      const p = useProjectStore()
      p.newProject?.()
      const a = p.addShape(getShape('fig_cubo'))
      const b = p.addShape(getShape('fig_cilindro'))
      const sa = p.drawnSolids.find((x) => x.id === a), sb = p.drawnSolids.find((x) => x.id === b)
      expect(sa.name).toBe('Cubo')
      expect(sa.height).toBe(400)
      expect(sb.plane.origin[0]).toBeGreaterThanOrEqual(sa.plane.origin[0] + 400)
      expect(p.selectedDrawnSolidId).toBe(b)
    })
  })
})
