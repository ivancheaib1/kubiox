// Forma de los sólidos dibujados con el lápiz (perfil 2D + altura), editable
// después de creado: ancho / profundidad, esquinas redondeadas, empujar una
// arista y centro para el gizmo. Puro: sin Three ni Vue.
// El perfil `profile` guardado es el "base" (esquinas vivas); el redondeo
// (`cornerRadius`) se aplica al dibujar, así se puede cambiar cuantas veces se
// quiera sin degradar el dibujo original.
import { ensureCCW, planeBasis } from './sketchGeometry.js'

export function profileBounds(profile) {
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity
  for (const [u, v] of profile) {
    if (u < minU) minU = u; if (u > maxU) maxU = u
    if (v < minV) minV = v; if (v > maxV) maxV = v
  }
  return { minU, maxU, minV, maxV, width: maxU - minU, depth: maxV - minV }
}

// Escala el perfil a un ancho (eje u) y/o profundidad (eje v) exactos, dejando fija
// la esquina mínima. Un valor nulo / inválido mantiene esa medida.
export function resizeProfile(profile, { width = null, depth = null } = {}) {
  const b = profileBounds(profile)
  const su = width > 0 && b.width > 0 ? width / b.width : 1
  const sv = depth > 0 && b.depth > 0 ? depth / b.depth : 1
  return profile.map(([u, v]) => [b.minU + (u - b.minU) * su, b.minV + (v - b.minV) * sv])
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]]
const len = (a) => Math.hypot(a[0], a[1])
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l] }

// Esquinas redondeadas (filete circular) de radio `radius` mm. Cada esquina se
// limita a la mitad de sus aristas vecinas para que nunca se pisen. `segs` = tramos
// por arco. Radio 0 (o perfil degenerado) -> copia del perfil.
export function roundProfile(profile, radius, segs = 6) {
  const P = ensureCCW(profile)
  const n = P.length
  if (!(radius > 0) || n < 3) return P.map((p) => [...p])
  const out = []
  for (let i = 0; i < n; i++) {
    const prev = P[(i - 1 + n) % n], cur = P[i], next = P[(i + 1) % n]
    const e1 = sub(prev, cur), e2 = sub(next, cur)
    const l1 = len(e1), l2 = len(e2)
    if (l1 < 1e-6 || l2 < 1e-6) { out.push([...cur]); continue }
    const v1 = unit(e1), v2 = unit(e2)
    const cosA = Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1]))
    const ang = Math.acos(cosA) // ángulo interior de la esquina
    if (ang < 1e-3 || Math.abs(Math.PI - ang) < 1e-3) { out.push([...cur]); continue } // colineal
    const tanHalf = Math.tan(ang / 2)
    const t = Math.min(radius / tanHalf, Math.min(l1, l2) / 2) // largo de tangente, acotado
    const r = t * tanHalf
    const bis = unit([v1[0] + v2[0], v1[1] + v2[1]])
    const cdist = r / Math.sin(ang / 2)
    const c = [cur[0] + bis[0] * cdist, cur[1] + bis[1] * cdist]
    const t1 = [cur[0] + v1[0] * t, cur[1] + v1[1] * t]
    const t2 = [cur[0] + v2[0] * t, cur[1] + v2[1] * t]
    const a1 = Math.atan2(t1[1] - c[1], t1[0] - c[0])
    let sweep = Math.atan2(t2[1] - c[1], t2[0] - c[0]) - a1
    while (sweep > Math.PI) sweep -= 2 * Math.PI
    while (sweep < -Math.PI) sweep += 2 * Math.PI
    for (let k = 0; k <= segs; k++) {
      const a = a1 + (sweep * k) / segs
      out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)])
    }
  }
  return out
}

// Perfil que realmente se dibuja: el base con las esquinas redondeadas.
export function effectiveProfile(sol) {
  return roundProfile(sol.profile, sol.cornerRadius || 0)
}

// Arista del perfil (CCW) más cercana al punto uv. Devuelve { index, dist, normal }
// con `normal` = normal saliente unitaria en el plano del croquis.
export function nearestProfileEdge(profile, uv) {
  const P = ensureCCW(profile)
  let best = null
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length]
    const ab = sub(b, a), l2 = ab[0] * ab[0] + ab[1] * ab[1]
    if (l2 < 1e-9) continue
    const t = Math.max(0, Math.min(1, ((uv[0] - a[0]) * ab[0] + (uv[1] - a[1]) * ab[1]) / l2))
    const f = [a[0] + ab[0] * t, a[1] + ab[1] * t]
    const dist = Math.hypot(uv[0] - f[0], uv[1] - f[1])
    if (!best || dist < best.dist) {
      const d = unit(ab)
      best = { index: i, dist, normal: [d[1], -d[0]] }
    }
  }
  return best
}

// Empuja la arista `index` (del perfil en CCW) `delta` mm hacia afuera (o adentro
// si es negativo). Devuelve el perfil nuevo, en CCW.
export function pushProfileEdge(profile, index, delta) {
  const P = ensureCCW(profile).map((p) => [...p])
  const n = P.length
  const a = P[index], b = P[(index + 1) % n]
  const d = unit(sub(b, a))
  const nrm = [d[1], -d[0]]
  a[0] += nrm[0] * delta; a[1] += nrm[1] * delta
  b[0] += nrm[0] * delta; b[1] += nrm[1] * delta
  return P
}

// Huella en planta (mm, [{x,z}], casco convexo) de una figura dibujada: el
// perfil girado `rotationDeg` en su plano, en la base y extruido `height`.
export function solidFootprintXZ(sol) {
  const P = []
  if (sol.mesh) {
    const p = sol.mesh.pos, o = sol.plane.origin
    const th = ((sol.rotationDeg || 0) * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th)
    for (let i = 0; i < p.length; i += 3) P.push({ x: o[0] + p[i] * c + p[i + 2] * s, z: o[2] - p[i] * s + p[i + 2] * c })
  } else {
    const b = planeBasis(sol.plane.origin, sol.plane.normal, sol.plane.xAxis)
    const th = ((sol.rotationDeg || 0) * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th)
    for (const [u0, v0] of effectiveProfile(sol)) {
      const u = u0 * c - v0 * s, v = u0 * s + v0 * c
      for (const h of [0, sol.height || 0]) {
        P.push({ x: b.origin[0] + b.xAxis[0] * u + b.yAxis[0] * v + b.normal[0] * h, z: b.origin[2] + b.xAxis[2] * u + b.yAxis[2] * v + b.normal[2] * h })
      }
    }
  }
  if (P.length < 3) return P
  // Casco convexo (monotone chain).
  const pts = [...P].sort((a, b) => a.x - b.x || a.z - b.z)
  const cross = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x)
  const lo = [], up = []
  for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p) }
  for (const p of pts.reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p) }
  return lo.slice(0, -1).concat(up.slice(0, -1))
}

// Centro (mm, mundo) del sólido: centro del perfil, a media altura, con el giro
// `rotationDeg` alrededor de la normal aplicado desde el origen del plano.
export function solidCenterWorld(sol) {
  if (sol.mesh) {
    // Forma libre: centro de su caja, girado alrededor del eje vertical del origen.
    const p = sol.mesh.pos
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (let i = 0; i < p.length; i += 3) {
      x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1])
      z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2])
    }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
    const th = ((sol.rotationDeg || 0) * Math.PI) / 180
    const o = sol.plane.origin
    return [o[0] + cx * Math.cos(th) + cz * Math.sin(th), o[1] + (y0 + y1) / 2, o[2] - cx * Math.sin(th) + cz * Math.cos(th)]
  }
  const b = planeBasis(sol.plane.origin, sol.plane.normal, sol.plane.xAxis)
  const bb = profileBounds(effectiveProfile(sol))
  const cu = (bb.minU + bb.maxU) / 2, cv = (bb.minV + bb.maxV) / 2
  const th = ((sol.rotationDeg || 0) * Math.PI) / 180
  const u = cu * Math.cos(th) - cv * Math.sin(th)
  const v = cu * Math.sin(th) + cv * Math.cos(th)
  const h = (sol.height || 0) / 2
  return [0, 1, 2].map((k) => b.origin[k] + b.xAxis[k] * u + b.yAxis[k] * v + b.normal[k] * h)
}
