import { describe, it, expect } from 'vitest'
import { resolveSnap, boxEdgesWorld } from '../src/engine/snapGeometry.js'

const near = (a, b, eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) < eps)

describe('engine/snapGeometry — resolveSnap', () => {
  it('un endpoint dentro del radio gana aunque haya una arista visualmente más cerca', () => {
    // query casi sobre una arista horizontal en y=0, pero con un endpoint a 3mm
    const query = [0.1, 0.001, 0]
    const cands = {
      points: [[0.1, 0.004, 0]], // 3mm del query
      midpoints: [],
      edges: [[[-1, 0, 0], [1, 0, 0]]] // pie perpendicular a 1mm del query
    }
    const r = resolveSnap(query, cands, { radius: 0.012 })
    expect(r.kind).toBe('endpoint')
    expect(near(r.point, [0.1, 0.004, 0])).toBe(true)
  })

  it('usa el midpoint cuando no hay endpoint dentro del radio', () => {
    const query = [0, 0, 0]
    const cands = {
      points: [[0.05, 0, 0]], // fuera del radio (50mm)
      midpoints: [[0.005, 0, 0]], // 5mm
      edges: [[[-1, 0.5, 0], [1, 0.5, 0]]] // lejos
    }
    const r = resolveSnap(query, cands, { radius: 0.012 })
    expect(r.kind).toBe('midpoint')
    expect(near(r.point, [0.005, 0, 0])).toBe(true)
  })

  it('devuelve la proyección sobre la arista cuando el pie perpendicular cae dentro del segmento', () => {
    const query = [0.5, 0.003, 0]
    const cands = {
      points: [],
      midpoints: [],
      edges: [[[0, 0, 0], [1, 0, 0]]]
    }
    const r = resolveSnap(query, cands, { radius: 0.01 })
    expect(r.kind).toBe('edge')
    expect(near(r.point, [0.5, 0, 0], 1e-9)).toBe(true)
  })

  it('rechaza la arista cuando el pie perpendicular cae más allá de un extremo', () => {
    const query = [1.5, 0.003, 0] // proyecta en t=1.5, fuera del segmento
    const cands = {
      points: [],
      midpoints: [],
      edges: [[[0, 0, 0], [1, 0, 0]]]
    }
    const r = resolveSnap(query, cands, { radius: 0.01 })
    expect(r.kind).toBe('none')
    expect(near(r.point, query)).toBe(true)
  })

  it('rechaza la arista cuando la distancia perpendicular supera el radio', () => {
    const query = [0.5, 0.05, 0] // 50mm de la arista
    const cands = {
      points: [],
      midpoints: [],
      edges: [[[0, 0, 0], [1, 0, 0]]]
    }
    const r = resolveSnap(query, cands, { radius: 0.01 })
    expect(r.kind).toBe('none')
  })

  it('corte por radio: candidato a radius + ε no se engancha', () => {
    const radius = 0.02
    const eps = 1e-6
    const query = [0, 0, 0]
    const cands = {
      points: [[radius + eps, 0, 0]],
      midpoints: [[radius + eps, 0, 0]],
      edges: []
    }
    const r = resolveSnap(query, cands, { radius })
    expect(r.kind).toBe('none')
    expect(near(r.point, query)).toBe(true)
  })

  it('candidato justo dentro del radio (radius - ε) sí se engancha', () => {
    const radius = 0.02
    const eps = 1e-6
    const query = [0, 0, 0]
    const cands = { points: [[radius - eps, 0, 0]], midpoints: [], edges: [] }
    const r = resolveSnap(query, cands, { radius })
    expect(r.kind).toBe('endpoint')
  })

  it('fallback none devuelve el query sin modificar', () => {
    const query = [1, 2, 3]
    const r = resolveSnap(query, { points: [], midpoints: [], edges: [] }, { radius: 0.01 })
    expect(r.kind).toBe('none')
    expect(r.point).toEqual([1, 2, 3])
  })

  it('elige el endpoint más cercano entre varios dentro del radio', () => {
    const query = [0, 0, 0]
    const cands = {
      points: [[0.009, 0, 0], [0.003, 0, 0], [0.008, 0, 0]],
      midpoints: [],
      edges: []
    }
    const r = resolveSnap(query, cands, { radius: 0.012 })
    expect(near(r.point, [0.003, 0, 0])).toBe(true)
  })

  it('tolera entradas parciales (sin midpoints/edges)', () => {
    const r = resolveSnap([0, 0, 0], { points: [[0.001, 0, 0]] }, { radius: 0.01 })
    expect(r.kind).toBe('endpoint')
  })

  it('una arista degenerada (longitud cero) se descarta, no se engancha', () => {
    const query = [0, 0.001, 0]
    const cands = { points: [], midpoints: [], edges: [[[0, 0, 0], [0, 0, 0]]] }
    const r = resolveSnap(query, cands, { radius: 0.01 })
    expect(r.kind).toBe('none')
    expect(near(r.point, query)).toBe(true)
  })

  it('el midpoint gana a una arista que TAMBIÉN está dentro del radio', () => {
    const query = [0, 0.004, 0]
    const cands = {
      points: [],
      midpoints: [[0.006, 0.004, 0]], // 6mm
      edges: [[[-1, 0, 0], [1, 0, 0]]] // pie perpendicular a 4mm — dentro del radio
    }
    const r = resolveSnap(query, cands, { radius: 0.012 })
    expect(r.kind).toBe('midpoint')
    expect(near(r.point, [0.006, 0.004, 0])).toBe(true)
  })
})

describe('engine/snapGeometry — boxEdgesWorld', () => {
  // Cubo unitario centrado en origen, orden de esquinas por bits (x,y,z):
  const corners = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]
  ]

  it('devuelve 8 puntos, 12 aristas y 12 midpoints', () => {
    const { points, midpoints, edges } = boxEdgesWorld(corners)
    expect(points).toHaveLength(8)
    expect(edges).toHaveLength(12)
    expect(midpoints).toHaveLength(12)
  })

  it('las aristas tienen longitud 2 (cubo de lado 2) y midpoints sobre el centro de cada arista', () => {
    const { edges, midpoints } = boxEdgesWorld(corners)
    for (let i = 0; i < edges.length; i++) {
      const [a, b] = edges[i]
      const len = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
      expect(len).toBeCloseTo(2, 9)
      const m = midpoints[i]
      expect(near(m, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])).toBe(true)
    }
  })

  it('no genera diagonales: toda arista une esquinas que difieren en exactamente un eje', () => {
    const { edges } = boxEdgesWorld(corners)
    for (const [a, b] of edges) {
      const diffs = [0, 1, 2].filter((k) => Math.abs(a[k] - b[k]) > 1e-9)
      expect(diffs).toHaveLength(1)
    }
  })
})
