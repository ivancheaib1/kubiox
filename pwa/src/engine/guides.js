// Geometría pura del Metro (B4). Sin Three.js.

const AXES = [
  [1, 0, 0], [0, 1, 0], [0, 0, 1]
]

// (dx,dy,dz) del arrastre -> dirección de la guía. Si está a <= thresholdDeg
// del eje mundial más cercano, se ajusta a ese eje (en positivo); si no,
// dirección libre normalizada. Vector cero -> [1,0,0].
export function inferGuideDirection(dx, dy, dz, thresholdDeg = 5) {
  const len = Math.hypot(dx, dy, dz)
  if (len === 0) return [1, 0, 0]
  const u = [dx / len, dy / len, dz / len]
  const cosThreshold = Math.cos((thresholdDeg * Math.PI) / 180)
  for (const ax of AXES) {
    const dot = Math.abs(u[0] * ax[0] + u[1] * ax[1] + u[2] * ax[2])
    if (dot >= cosThreshold) return [...ax]
  }
  return u
}

// Punto de la recta infinita (origin + t*direction) más cercano a
// (px, origin[1], pz), midiendo distancia en el plano XZ. y = origin[1].
export function closestPointOnGuideLine(origin, direction, px, pz) {
  const dx = direction[0]
  const dz = direction[2]
  const denom = dx * dx + dz * dz
  if (denom === 0) return [origin[0], origin[1], origin[2]] // recta vertical: proyecta al origen
  const t = ((px - origin[0]) * dx + (pz - origin[2]) * dz) / denom
  return [origin[0] + t * dx, origin[1], origin[2] + t * dz]
}

// Guía paralela a una arista, con offset perpendicular. edgeA/edgeB = extremos
// de la arista de referencia (mm). dragPt = punto arrastrado (mm). offsetMm:
// si se pasa, usa esa distancia perpendicular exacta; si no, la del arrastre.
// Devuelve { origin:[x,y,z], direction:[x,y,z] unitaria (= dir de la arista),
// offset:number(mm redondeado) } o null si la arista es degenerada.
export function offsetGuideFromEdge(edgeA, edgeB, dragPt, offsetMm = null) {
  const d = [edgeB[0] - edgeA[0], edgeB[1] - edgeA[1], edgeB[2] - edgeA[2]]
  const dl = Math.hypot(d[0], d[1], d[2])
  if (dl < 1e-6) return null
  const dn = [d[0] / dl, d[1] / dl, d[2] / dl]
  const ap = [dragPt[0] - edgeA[0], dragPt[1] - edgeA[1], dragPt[2] - edgeA[2]]
  const t = ap[0] * dn[0] + ap[1] * dn[1] + ap[2] * dn[2]
  const foot = [edgeA[0] + t * dn[0], edgeA[1] + t * dn[1], edgeA[2] + t * dn[2]]
  const perp = [dragPt[0] - foot[0], dragPt[1] - foot[1], dragPt[2] - foot[2]]
  const pl = Math.hypot(perp[0], perp[1], perp[2])
  if (pl < 1e-6) return { origin: [...dragPt], direction: dn, offset: 0 }
  const pn = [perp[0] / pl, perp[1] / pl, perp[2] / pl]
  const off = offsetMm != null ? offsetMm : pl
  return {
    origin: [foot[0] + pn[0] * off, foot[1] + pn[1] * off, foot[2] + pn[2] * off],
    direction: dn,
    offset: Math.round(off),
  }
}

// Distancia (perpendicular) de un punto a cada eje mundial (recta infinita por el
// origen) y cuál es el más cercano si está dentro de tolMm. p en mm.
// Devuelve { axis:'x'|'y'|'z', dir:[ux,uy,uz], foot:[x,y,z], dist } o null.
export function nearestAxisAtPoint(p, tolMm) {
  const axes = [['x', [1, 0, 0]], ['y', [0, 1, 0]], ['z', [0, 0, 1]]]
  let best = null
  for (const [axis, d] of axes) {
    const t = p[0] * d[0] + p[1] * d[1] + p[2] * d[2]
    const foot = [t * d[0], t * d[1], t * d[2]]
    const dist = Math.hypot(p[0] - foot[0], p[1] - foot[1], p[2] - foot[2])
    if (dist <= tolMm && (!best || dist < best.dist)) best = { axis, dir: d.slice(), foot, dist }
  }
  return best
}

// ¿La dirección origin->target está dentro de tolDeg de un eje mundial (±)? Si sí,
// devuelve ese eje y target PROYECTADO sobre el rayo del eje desde origin (para
// imantar la línea elástica). Si no, null.
export function snapDirToAxis(origin, target, tolDeg = 8) {
  const d = [target[0] - origin[0], target[1] - origin[1], target[2] - origin[2]]
  const L = Math.hypot(d[0], d[1], d[2])
  if (L < 1e-6) return null
  const u = [d[0] / L, d[1] / L, d[2] / L]
  const cosTol = Math.cos((tolDeg * Math.PI) / 180)
  const axes = [['x', [1, 0, 0]], ['y', [0, 1, 0]], ['z', [0, 0, 1]]]
  let best = null
  for (const [axis, ax] of axes) {
    const c = Math.abs(u[0] * ax[0] + u[1] * ax[1] + u[2] * ax[2])
    if (c >= cosTol && (!best || c > best.c)) {
      const t = d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2]
      best = { c, axis, dir: ax.slice(), point: [origin[0] + t * ax[0], origin[1] + t * ax[1], origin[2] + t * ax[2]] }
    }
  }
  return best ? { axis: best.axis, dir: best.dir, point: best.point } : null
}

// edges: [[ [ax,ay,az],[bx,by,bz] ], …]. Devuelve { a, b, dist } de la arista
// (segmento) más cercana a p, o null si edges vacío.
export function nearestEdge(edges, p) {
  let best = null
  for (const [a, b] of edges) {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2]
    let t = l2 > 0 ? ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / l2 : 0
    t = Math.max(0, Math.min(1, t))
    const f = [a[0] + t * ab[0], a[1] + t * ab[1], a[2] + t * ab[2]]
    const dist = Math.hypot(p[0] - f[0], p[1] - f[1], p[2] - f[2])
    if (!best || dist < best.dist) best = { a, b, dist }
  }
  return best
}

// Imán a los PLANOS CENTRALES de una pieza (Metro): por cada eje mundial (0=X,
// 1=Y, 2=Z) no excluido, si la coordenada de p está a <= tol del centro de la
// pieza en ese eje, se la lleva EXACTA al centro. Sirve para colocar una guía /
// divisoria justo a la mitad (una pieza de 500 mm -> a 250 mm de cada borde),
// sin depender de la unidad: todo se calcula sobre la geometría.
// p, center: [x,y,z] (misma unidad, cualquiera). skipAxes: ejes a ignorar (p.ej.
// el eje paralelo a la arista enganchada o la normal de la cara tocada).
// Devuelve { point:[x,y,z], axes:[i,...] } (axes = ejes donde hubo imán).
export function snapToCenterPlanes(p, center, tol, skipAxes = []) {
  const point = [p[0], p[1], p[2]]
  const axes = []
  for (let i = 0; i < 3; i++) {
    if (skipAxes.includes(i)) continue
    if (Math.abs(p[i] - center[i]) <= tol) { point[i] = center[i]; axes.push(i) }
  }
  return { point, axes }
}

// Índice del eje mundial (0|1|2) más alineado con el vector v (por |componente|).
export function dominantAxis(v) {
  const a = [Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2])]
  return a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2
}

// ---------- Imán a las guías (Metro / Regla / Lápiz) ----------
// Todo en la misma unidad (mm). Las guías son { id, type:'line'|'point', origin:[x,y,z], direction? }.
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len3 = (a) => Math.hypot(a[0], a[1], a[2])
const unit3 = (a) => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

// Punto de la recta (lineO + t·lineD) más cercano al rayo (rayO + s·rayD). Devuelve
// { t, s, point, dist } o null si son paralelos. lineD y rayD unitarios.
export function closestOnLineToRay(rayO, rayD, lineO, lineD) {
  const w0 = sub3(lineO, rayO)
  const a = dot3(lineD, lineD), b = dot3(lineD, rayD), c = dot3(rayD, rayD)
  const d = dot3(lineD, w0), e = dot3(rayD, w0)
  const den = a * c - b * b
  if (Math.abs(den) < 1e-9) return null
  const t = (b * e - c * d) / den
  const s = (a * e - b * d) / den
  const pl = add3(lineO, mul3(lineD, t))
  const pr = add3(rayO, mul3(rayD, s))
  return { t, s, point: pl, dist: len3(sub3(pl, pr)) }
}

// Punto donde se cruzan dos rectas (o su punto medio si pasan a <= tol una de otra).
// null si son paralelas o no se cruzan.
export function linesIntersection(o1, d1, o2, d2, tol = 0.5) {
  const r = closestOnLineToRay(o1, d1, o2, d2)
  if (!r || r.dist > tol) return null
  const p1 = add3(o2, mul3(d2, r.t))       // punto sobre la recta 2
  const p2 = add3(o1, mul3(d1, r.s))       // punto sobre la recta 1
  return mul3(add3(p1, p2), 0.5)
}

// Distancia de un punto a un rayo y parámetro s del pie (s > 0 = delante de la cámara).
function pointToRay(p, rayO, rayD) {
  const v = sub3(p, rayO)
  const s = dot3(v, rayD)
  const foot = add3(rayO, mul3(rayD, s))
  return { s, dist: len3(sub3(p, foot)) }
}

// Imán del cursor (rayo de la cámara) a las guías. tolAt(punto) = radio de captura (mm) en ese
// punto (p. ej. 12 px convertidos a mundo). Prioridad: punto guía > intersección de dos guías >
// línea guía. maxS = distancia máxima a lo largo del rayo (para no imantar a guías tapadas por una
// pieza que está delante). Devuelve { point, kind:'point'|'intersection'|'line', guideId, guideIds, dir? } o null.
export function snapToGuides(rayO, rayD, guides, tolAt, { excludeId = null, maxS = Infinity } = {}) {
  const usable = (guides || []).filter((g) => g && g.id !== excludeId && g.origin)
  let bestPoint = null
  const lineHits = []
  for (const g of usable) {
    if (g.type === 'point') {
      const r = pointToRay(g.origin, rayO, rayD)
      if (r.s > 0 && r.s <= maxS && r.dist <= tolAt(g.origin) && (!bestPoint || r.dist < bestPoint.dist)) bestPoint = { point: [...g.origin], dist: r.dist, guideId: g.id }
    } else if (g.direction) {
      const dir = unit3(g.direction)
      const r = closestOnLineToRay(rayO, rayD, g.origin, dir)
      if (r && r.s > 0 && r.s <= maxS && r.dist <= tolAt(r.point)) lineHits.push({ g, dir, point: r.point, dist: r.dist })
    }
  }
  if (bestPoint) return { point: bestPoint.point, kind: 'point', guideId: bestPoint.guideId, guideIds: [bestPoint.guideId] }
  // Cruces entre dos líneas cercanas al cursor
  let bestX = null
  for (let i = 0; i < lineHits.length; i++) {
    for (let j = i + 1; j < lineHits.length; j++) {
      const A = lineHits[i], B = lineHits[j]
      const I = linesIntersection(A.g.origin, A.dir, B.g.origin, B.dir, Math.max(0.5, tolAt(A.point) * 0.25))
      if (!I) continue
      const r = pointToRay(I, rayO, rayD)
      if (r.s > 0 && r.dist <= tolAt(I) && (!bestX || r.dist < bestX.dist)) bestX = { point: I, dist: r.dist, ids: [A.g.id, B.g.id] }
    }
  }
  if (bestX) return { point: bestX.point, kind: 'intersection', guideId: bestX.ids[0], guideIds: bestX.ids }
  if (lineHits.length) {
    const b = lineHits.reduce((m, h) => (h.dist < m.dist ? h : m))
    return { point: b.point, kind: 'line', guideId: b.g.id, guideIds: [b.g.id], dir: b.dir }
  }
  return null
}

// Guías que "tocan" un plano (el del croquis): puntos donde lo cruzan las líneas, puntos guía
// contenidos en él, cruces entre líneas contenidas en él, y las líneas que yacen en el plano.
// Devuelve { points:[[x,y,z]…], lines:[{ origin, dir }…] } (mm).
export function guidesOnPlane(guides, planeOrigin, planeNormal, tol = 2) {
  const n = unit3(planeNormal)
  const points = []
  const lines = []
  for (const g of guides || []) {
    if (!g || !g.origin) continue
    if (g.type === 'point') {
      if (Math.abs(dot3(n, sub3(g.origin, planeOrigin))) <= tol) points.push([...g.origin])
    } else if (g.direction) {
      const d = unit3(g.direction)
      const den = dot3(n, d)
      if (Math.abs(den) > 1e-3) {
        const t = dot3(n, sub3(planeOrigin, g.origin)) / den
        points.push(add3(g.origin, mul3(d, t)))
      } else if (Math.abs(dot3(n, sub3(g.origin, planeOrigin))) <= tol) {
        lines.push({ origin: [...g.origin], dir: d })
      }
    }
  }
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const I = linesIntersection(lines[i].origin, lines[i].dir, lines[j].origin, lines[j].dir, tol)
      if (I) points.push(I)
    }
  }
  return { points, lines }
}
