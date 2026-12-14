// Imán geométrico puro para la regla / metro del visor 3D.
// SIN Three, SIN Vue: solo arrays [x,y,z] y matemática de vectores.
//
// candidates = {
//   points:    [[x,y,z], ...],              // esquinas / vértices (kind 'endpoint')
//   midpoints: [[x,y,z], ...],              // puntos medios / centros (kind 'midpoint')
//   edges:     [[[x,y,z],[x,y,z]], ...]     // segmentos (kind 'edge', devuelve la proyección)
// }
//
// resolveSnap(query, candidates, { radius }) -> { point:[x,y,z], kind }
// Prioridad:
//   1. endpoint más cercano dentro del radio
//   2. midpoint más cercano dentro del radio
//   3. arista cuya proyección perpendicular cae DENTRO del segmento y a <= radio
//      (devuelve el punto proyectado)
//   4. { point: query, kind: 'none' }

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

function nearestWithin(query, list, radius) {
  let best = null
  for (const p of list || []) {
    const d = dist(query, p)
    if (d <= radius && (!best || d < best.d)) best = { d, p }
  }
  return best
}

// Proyección de `query` sobre el segmento [a,b]. Devuelve null si el pie
// perpendicular cae fuera del segmento (t < 0 o t > 1) o si el segmento es
// degenerado.
function projectOnSegment(query, a, b) {
  const ab = sub(b, a)
  const len2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2]
  if (len2 <= 1e-18) return null
  const aq = sub(query, a)
  const t = (aq[0] * ab[0] + aq[1] * ab[1] + aq[2] * ab[2]) / len2
  if (t < 0 || t > 1) return null
  const foot = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]
  return { foot, d: dist(query, foot) }
}

export function resolveSnap(query, candidates, { radius } = {}) {
  const c = candidates || {}

  const ep = nearestWithin(query, c.points, radius)
  if (ep) return { point: ep.p.slice(), kind: 'endpoint' }

  const mp = nearestWithin(query, c.midpoints, radius)
  if (mp) return { point: mp.p.slice(), kind: 'midpoint' }

  let bestEdge = null
  for (const seg of c.edges || []) {
    if (!seg || seg.length < 2) continue
    const pr = projectOnSegment(query, seg[0], seg[1])
    if (pr && pr.d <= radius && (!bestEdge || pr.d < bestEdge.d)) bestEdge = pr
  }
  if (bestEdge) return { point: bestEdge.foot, kind: 'edge' }

  return { point: query.slice(), kind: 'none' }
}

// Dadas las 8 esquinas world de una caja en orden por bits (x,y,z):
//   0:(-,-,-) 1:(+,-,-) 2:(+,+,-) 3:(-,+,-) 4:(-,-,+) 5:(+,-,+) 6:(+,+,+) 7:(-,+,+)
// devuelve { points (8), midpoints (12, uno por arista), edges (12 segmentos) }.
const BOX_EDGE_IDX = [
  [0, 1], [1, 2], [2, 3], [3, 0], // cara inferior
  [4, 5], [5, 6], [6, 7], [7, 4], // cara superior
  [0, 4], [1, 5], [2, 6], [3, 7]  // verticales
]

export function boxEdgesWorld(cornersWorld) {
  const points = cornersWorld.map((p) => p.slice())
  const edges = []
  const midpoints = []
  for (const [i, j] of BOX_EDGE_IDX) {
    const a = cornersWorld[i]
    const b = cornersWorld[j]
    edges.push([a.slice(), b.slice()])
    midpoints.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
  }
  return { points, midpoints, edges }
}
