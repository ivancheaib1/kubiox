// Geometría pura del techo/cielorraso (sub-proyecto D). Sin Three.js, sin Vue.
// Ver spec docs/superpowers/specs/2026-09-06-techo-cielorraso-design.md.
const MM = 1 / 1000

export function ceilingShape(env) {
  if (env.floor_polygon && env.floor_polygon.length >= 3) return env.floor_polygon
  const L = env.dimensions.length
  const W = env.dimensions.width
  return [[0, 0], [L, 0], [L, W], [0, W]]
}

export function bbox(points) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (const [x, z] of points) {
    x0 = Math.min(x0, x); z0 = Math.min(z0, z)
    x1 = Math.max(x1, x); z1 = Math.max(z1, z)
  }
  return { x0, z0, x1, z1 }
}

export function isRectangle(points) {
  if (!points || points.length !== 4) return false
  const xs = [...new Set(points.map((p) => Math.round(p[0])))]
  const zs = [...new Set(points.map((p) => Math.round(p[1])))]
  if (xs.length !== 2 || zs.length !== 2) return false
  const want = new Set([`${xs[0]},${zs[0]}`, `${xs[0]},${zs[1]}`, `${xs[1]},${zs[0]}`, `${xs[1]},${zs[1]}`])
  const have = new Set(points.map((p) => `${Math.round(p[0])},${Math.round(p[1])}`))
  return want.size === 4 && [...want].every((k) => have.has(k))
}

// rect: {x0,z0,x1,z1} en mm (con alero). ridgeAxis 'length' = eje X, 'width' = eje Z.
export function hipRidge(rect, ridgeAxis, ridgeYmm) {
  const cx = (rect.x0 + rect.x1) / 2
  const cz = (rect.z0 + rect.z1) / 2
  const dx = rect.x1 - rect.x0
  const dz = rect.z1 - rect.z0
  if (ridgeAxis === 'length') {
    const half = Math.max(0, (dx - dz) / 2)
    return [[cx - half, ridgeYmm, cz], [cx + half, ridgeYmm, cz]]
  }
  const half = Math.max(0, (dz - dx) / 2)
  return [[cx, ridgeYmm, cz - half], [cx, ridgeYmm, cz + half]]
}

// Nodos de la superficie inferior de la losa según el tipo de techo.
// Devuelve { nodes: [[x,z,y], …] (mm), tris: [[i,j,k], …], loop: [i, …] }
// donde loop es el contorno (eave/frontones) recorrido en orden.
function surfaceLayout(rect, roof, baseHeightMm) {
  const { x0, z0, x1, z1 } = rect
  const cx = (x0 + x1) / 2
  const cz = (z0 + z1) / 2
  const rise = roof.ridgeRiseMm || 0
  const base = baseHeightMm
  const top = base + rise
  const axis = roof.ridgeAxis === 'width' ? 'width' : 'length'
  const type = roof.type

  // Losa plana: sin cumbrera, 4 esquinas a la altura de las paredes.
  if (rise === 0 || (type !== 'shed' && type !== 'gable' && type !== 'hip')) {
    return {
      nodes: [[x0, z0, base], [x1, z0, base], [x1, z1, base], [x0, z1, base]],
      tris: [[0, 1, 2], [0, 2, 3]],
      loop: [0, 1, 2, 3],
      gableEnds: [],
    }
  }

  if (type === 'shed') {
    const nodes = axis === 'length'
      ? [[x0, z0, base], [x1, z0, base], [x1, z1, top], [x0, z1, top]]
      : [[x0, z0, base], [x1, z0, top], [x1, z1, top], [x0, z1, base]]
    return { nodes, tris: [[0, 1, 2], [0, 2, 3]], loop: [0, 1, 2, 3], gableEnds: [] }
  }

  if (type === 'gable') {
    if (axis === 'length') {
      // Cumbrera por el eje X a z = cz.
      const nodes = [
        [x0, z0, base], [x1, z0, base], [x1, z1, base], [x0, z1, base],
        [x0, cz, top], [x1, cz, top],
      ]
      return {
        nodes,
        tris: [[0, 1, 5], [0, 5, 4], [4, 5, 2], [4, 2, 3]],
        loop: [0, 1, 5, 2, 3, 4],
        // Frontones triangulares: extremo en x0 (normal -X), extremo en x1 (normal +X).
        gableEnds: [[0, 3, 4], [1, 5, 2]],
      }
    }
    // Cumbrera por el eje Z a x = cx.
    const nodes = [
      [x0, z0, base], [x1, z0, base], [x1, z1, base], [x0, z1, base],
      [cx, z0, top], [cx, z1, top],
    ]
    return {
      nodes,
      tris: [[0, 4, 5], [0, 5, 3], [4, 1, 2], [4, 2, 5]],
      loop: [0, 4, 1, 2, 5, 3],
      // Frontones triangulares: extremo en z0 (normal -Z), extremo en z1 (normal +Z).
      gableEnds: [[0, 4, 1], [3, 2, 5]],
    }
  }

  // hip — 4 faldones; cumbrera de hipRidge. Degenera a pirámide si es un punto.
  const [ra, rb] = hipRidge(rect, axis, top)
  const nodes = [
    [x0, z0, base], [x1, z0, base], [x1, z1, base], [x0, z1, base],
    [ra[0], ra[2], top], [rb[0], rb[2], top],
  ]
  const tris = axis === 'length'
    ? [[0, 1, 5], [0, 5, 4], [4, 5, 2], [4, 2, 3], [1, 2, 5], [3, 0, 4]]
    : [[0, 4, 5], [0, 5, 3], [1, 2, 5], [1, 5, 4], [0, 1, 4], [2, 3, 5]]
  return { nodes, tris, loop: [0, 1, 2, 3], gableEnds: [] }
}

// Devuelve { positions: number[] (metros, x,y,z planos), indices: number[] }.
// rect: {x0,z0,x1,z1} mm ya con overhang. baseHeightMm = altura de las paredes.
export function roofSolid(rect, roof, baseHeightMm) {
  const t = roof.thicknessMm || 0
  const layout = surfaceLayout(rect, roof, baseHeightMm)
  const { nodes, tris, loop } = layout
  const gableEnds = layout.gableEnds || []

  const positions = []
  const indices = []
  const V = (x, y, z) => {
    positions.push(x * MM, y * MM, z * MM)
    return positions.length / 3 - 1
  }

  // Vértices de la cara inferior y de la superior (offset uniforme t en Y).
  const lo = nodes.map(([x, z, y]) => V(x, y, z))
  const hi = nodes.map(([x, z, y]) => V(x, y + t, z))

  const degenerate = ([a, b, c]) => {
    const eq = (i, j) => Math.abs(nodes[i][0] - nodes[j][0]) < 1e-6
      && Math.abs(nodes[i][1] - nodes[j][1]) < 1e-6
      && Math.abs(nodes[i][2] - nodes[j][2]) < 1e-6
    return eq(a, b) || eq(b, c) || eq(a, c)
  }

  for (const tr of tris) {
    if (degenerate(tr)) continue
    const [a, b, c] = tr
    // cara inferior mirando hacia abajo
    indices.push(lo[a], lo[b], lo[c])
    // cara superior mirando hacia arriba
    indices.push(hi[a], hi[c], hi[b])
  }

  // Frontones triangulares (gable): prisma fino por cada extremo.
  for (const end of gableEnds) {
    if (degenerate(end)) continue
    const [a, b, c] = end
    // cara exterior
    indices.push(lo[a], lo[b], lo[c])
    // cara interior (hacia el interior del techo)
    indices.push(hi[a], hi[c], hi[b])
    // cerrar las 3 aristas del canto entre las capas lo y hi
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      indices.push(lo[p], hi[p], hi[q])
      indices.push(lo[p], hi[q], lo[q])
    }
  }

  // Cerrar el contorno (aleros y frontones) con quads inferior->superior,
  // normal hacia afuera.
  for (let i = 0; i < loop.length; i++) {
    const p = loop[i]
    const q = loop[(i + 1) % loop.length]
    indices.push(lo[p], hi[p], hi[q])
    indices.push(lo[p], hi[q], lo[q])
  }

  return { positions, indices }
}
