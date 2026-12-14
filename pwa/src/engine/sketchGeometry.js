// Geometría pura del croquis (sub-proyecto E1). Sin Three, sin Vue.
// Ver docs/superpowers/specs/2026-09-07-editor-sketch-solidos-dibujados-e1-design.md
import { resolveSnap } from './snapGeometry.js'

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scl3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const norm3 = (a) => { const L = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / L, a[1] / L, a[2] / L] }

export function planeBasis(origin, normal, hintAxis = [1, 0, 0]) {
  const n = norm3(normal)
  let hint = hintAxis
  if (Math.abs(dot3(hint, n)) > 0.999) hint = [0, 0, 1]
  const xAxis = norm3(sub3(hint, scl3(n, dot3(hint, n))))
  const yAxis = cross3(n, xAxis)
  return { origin: [...origin], normal: n, xAxis, yAxis }
}

export function worldToPlane(p, b) {
  const d = sub3(p, b.origin)
  return [dot3(d, b.xAxis), dot3(d, b.yAxis)]
}

export function planeToWorld(uv, b) {
  return add3(b.origin, add3(scl3(b.xAxis, uv[0]), scl3(b.yAxis, uv[1])))
}

export function signedArea(profile) {
  let s = 0
  for (let i = 0; i < profile.length; i++) {
    const [x1, y1] = profile[i]
    const [x2, y2] = profile[(i + 1) % profile.length]
    s += x1 * y2 - x2 * y1
  }
  return s / 2
}

export function ensureCCW(profile) {
  return signedArea(profile) >= 0 ? profile : [...profile].reverse()
}

export function rectProfile(a, b) {
  const u0 = Math.min(a[0], b[0]); const u1 = Math.max(a[0], b[0])
  const v0 = Math.min(a[1], b[1]); const v1 = Math.max(a[1], b[1])
  return ensureCCW([[u0, v0], [u1, v0], [u1, v1], [u0, v1]])
}

export function snapPoint(pt, candidates, { gridMm, gridOn, radiusMm }, basis) {
  const toW = (uv) => planeToWorld(uv, basis)
  const cands = {
    points: (candidates.points || []).map(toW),
    midpoints: (candidates.midpoints || []).map(toW),
    edges: (candidates.edges || []).map(([p, q]) => [toW(p), toW(q)]),
  }
  const r = resolveSnap(toW(pt), cands, { radius: radiusMm })
  if (r.kind !== 'none') return { uv: worldToPlane(r.point, basis), kind: r.kind }
  if (gridOn) {
    return { uv: [Math.round(pt[0] / gridMm) * gridMm, Math.round(pt[1] / gridMm) * gridMm], kind: 'grid' }
  }
  return { uv: [pt[0], pt[1]], kind: 'free' }
}

export function axisLock(fromUV, toUV, axes, { forcedKey = null, tolDeg = 3, lockLen = null } = {}) {
  const dir = [toUV[0] - fromUV[0], toUV[1] - fromUV[1]]
  const len = Math.hypot(dir[0], dir[1])
  if (len < 1e-6) return { uv: [toUV[0], toUV[1]], key: null }
  const project = (ax, key) => {
    const t = dir[0] * ax.dirUV[0] + dir[1] * ax.dirUV[1]
    const s = lockLen != null ? (t < 0 ? -1 : 1) * lockLen : t
    return { uv: [fromUV[0] + s * ax.dirUV[0], fromUV[1] + s * ax.dirUV[1]], key }
  }
  if (forcedKey) {
    const ax = axes.find((a) => a.key === forcedKey)
    if (ax) return project(ax, forcedKey)
  }
  const tolRad = (tolDeg * Math.PI) / 180
  let best = null
  for (const ax of axes) {
    const cosA = Math.abs(dir[0] * ax.dirUV[0] + dir[1] * ax.dirUV[1]) / len
    const ang = Math.acos(Math.min(1, cosA))
    if (ang <= tolRad && (!best || ang < best.ang)) best = { ang, ax }
  }
  if (best) return project(best.ax, best.ax.key)
  return { uv: [toUV[0], toUV[1]], key: null }
}

const clampInt = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.round(n) || lo))

// Polígono cerrado CCW que aproxima un círculo. rimUV fija el radio y el ángulo
// de arranque. segments ∈ [3, 96]. r ~0 → [].
export function circleProfile(centerUV, rimUV, segments) {
  const N = clampInt(segments, 3, 96)
  const du = rimUV[0] - centerUV[0]
  const dv = rimUV[1] - centerUV[1]
  const r = Math.hypot(du, dv)
  if (r < 1e-6) return []
  const a0 = Math.atan2(dv, du)
  const out = []
  for (let k = 0; k < N; k++) {
    const a = a0 + (k * 2 * Math.PI) / N
    out.push([centerUV[0] + r * Math.cos(a), centerUV[1] + r * Math.sin(a)])
  }
  return out
}

// Polígono regular INSCRITO: rimUV ES el primer vértice. sides ∈ [3, 24]. CCW.
export function polygonProfile(centerUV, rimUV, sides) {
  const N = clampInt(sides, 3, 24)
  const du = rimUV[0] - centerUV[0]
  const dv = rimUV[1] - centerUV[1]
  const r = Math.hypot(du, dv)
  if (r < 1e-6) return []
  const a0 = Math.atan2(dv, du)
  const out = []
  for (let k = 0; k < N; k++) {
    const a = a0 + (k * 2 * Math.PI) / N
    out.push([centerUV[0] + r * Math.cos(a), centerUV[1] + r * Math.sin(a)])
  }
  return out
}

// Segmento circular: circuncírculo de A, M, B; barrido A→B que pasa por M;
// teselado en `segments` tramos. Devuelve [A, …internos…, B] (NO re-cerrado).
// A, M, B ~colineales → [A, B].
export function arcSegmentProfile(A, B, M, segments) {
  const N = clampInt(segments, 3, 96)
  const d = 2 * (A[0] * (M[1] - B[1]) + M[0] * (B[1] - A[1]) + B[0] * (A[1] - M[1]))
  if (Math.abs(d) < 1e-9) return [[A[0], A[1]], [B[0], B[1]]]
  const A2 = A[0] * A[0] + A[1] * A[1]
  const M2 = M[0] * M[0] + M[1] * M[1]
  const B2 = B[0] * B[0] + B[1] * B[1]
  const cu = (A2 * (M[1] - B[1]) + M2 * (B[1] - A[1]) + B2 * (A[1] - M[1])) / d
  const cv = (A2 * (B[0] - M[0]) + M2 * (A[0] - B[0]) + B2 * (M[0] - A[0])) / d
  const r = Math.hypot(A[0] - cu, A[1] - cv)
  const aA = Math.atan2(A[1] - cv, A[0] - cu)
  const aB = Math.atan2(B[1] - cv, B[0] - cu)
  const aM = Math.atan2(M[1] - cv, M[0] - cu)
  const TAU = 2 * Math.PI
  const norm = (x) => ((x % TAU) + TAU) % TAU
  const dAB = norm(aB - aA) // barrido CCW de A a B
  const dAM = norm(aM - aA)
  const total = dAM <= dAB ? dAB : dAB - TAU // si M no cae en el arco CCW, ir CW
  const out = []
  for (let k = 0; k <= N; k++) {
    const a = aA + total * (k / N)
    out.push([cu + r * Math.cos(a), cv + r * Math.sin(a)])
  }
  // fijar extremos exactos (evita drift numérico en los tests de igualdad)
  out[0] = [A[0], A[1]]
  out[out.length - 1] = [B[0], B[1]]
  return out
}
