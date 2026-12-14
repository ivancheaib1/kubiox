// Chequeo de interferencias (Interfaz Pro → INSPECCIONAR → Interferencias):
// muebles, paredes, accesorios y piezas sueltas que se meten uno en otro.
// Cada objeto es un prisma: rectángulo girado en planta (x/z) × franja de alto (y).
// En planta se usa el teorema del eje separador entre los dos rectángulos; si en
// algún eje no se superponen más que la tolerancia, no hay choque (tocarse al ras
// es lo normal: muebles pegados, alacena sobre la mesada). Medidas en mm.
import { cornerWorldPosition, footprintRect } from './Placement.js'

const TOL = 1 // mm: apoyados o pegados no cuentan como choque

function moduleItem(m) {
  const d = { width: m.parameters.width, depth: m.parameters.depth }
  // Esquineros: la huella llega hasta el final del brazo B (y los separadores del diamante).
  const fr = footprintRect(m.parameters, m.structure)
  const local = [{ cx: fr.x0, cz: fr.z0 }, { cx: fr.x1, cz: fr.z0 }, { cx: fr.x0, cz: fr.z1 }, { cx: fr.x1, cz: fr.z1 }]
  const poly = local.map((c) => cornerWorldPosition(m.transform.x, m.transform.z, d, m.transform.rotation_y || 0, c))
  // footprintCorners da (0,0),(w,0),(0,d),(w,d): se ordena como polígono.
  const y0 = m.transform.y || 0
  return { kind: 'modules', id: m.id, name: m.name || 'Mueble', wall: !!m.isWall, poly: [poly[0], poly[1], poly[3], poly[2]], y0, y1: y0 + m.parameters.height }
}

function centeredRect(cx, cz, w, d, deg) {
  const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t)
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([ox, oz]) => ({ x: cx + ox * c + oz * s, z: cz - ox * s + oz * c }))
}

function accessoryItem(a) {
  const { width: w, height: h, depth: d } = a.dimensions
  const y0 = a.transform.y || 0
  return { kind: 'accessories', id: a.id, name: a.name || 'Accesorio', poly: centeredRect(a.transform.x + w / 2, a.transform.z + d / 2, w, d, a.transform.rotation_y || 0), y0, y1: y0 + h }
}

function detachedItem(p) {
  const b = p.box
  const deg = (p.transform.rotation_y || 0) + ((b.ry || 0) * 180) / Math.PI
  return { kind: 'detached', id: p.id, name: p.name || 'Pieza', poly: centeredRect(p.transform.x, p.transform.z, b.sx, b.sz, deg), y0: p.transform.y - b.sy / 2, y1: p.transform.y + b.sy / 2 }
}

// Cuánto se superponen dos polígonos convexos en planta (mínimo sobre los ejes; ≤0 = separados).
export function planOverlap(A, B) {
  let min = Infinity
  for (const P of [A, B]) {
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length]
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1
      const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len
      const proj = (Q) => Q.map((q) => q.x * nx + q.z * nz)
      const pa = proj(A), pb = proj(B)
      const o = Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb))
      if (o < min) min = o
      if (min <= 0) return min
    }
  }
  return min
}

// -> [{ a:{kind,id,name}, b:{…}, plan, height, depth }] (depth = cuánto se meten, mm)
export function findInterferences({ modules = [], accessories = [], detached = [], isDecor = () => false } = {}, { tolerance = TOL } = {}) {
  const items = [
    ...modules.filter((m) => !m.hidden).map(moduleItem),
    ...accessories.filter((a) => !a.hidden && !isDecor(a)).map(accessoryItem),
    ...detached.filter((p) => !p.hidden && p.box).map(detachedItem)
  ]
  const hits = []
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const A = items[i], B = items[j]
      if (A.wall && B.wall) continue // las paredes se unen en las esquinas
      const height = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0)
      if (height <= tolerance) continue
      const plan = planOverlap(A.poly, B.poly)
      if (plan <= tolerance) continue
      const strip = ({ kind, id, name }) => ({ kind, id, name })
      hits.push({ a: strip(A), b: strip(B), plan: Math.round(plan), height: Math.round(height), depth: Math.round(Math.min(plan, height)) })
    }
  }
  return hits.sort((x, y) => y.depth - x.depth)
}
