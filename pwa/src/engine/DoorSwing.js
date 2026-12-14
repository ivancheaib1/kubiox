// Freno de apertura de puertas batientes: hasta qué ángulo (0..π/2) puede abrir
// una puerta antes de chocar con una pared u otro módulo. Puro y testeable,
// mismo patrón que engine/Placement.js. Todo en mm, sobre la planta XZ.

const HALF_PI = Math.PI / 2

const sub = (p, q) => ({ x: p.x - q.x, z: p.z - q.z })
const cross = (p, q) => p.x * q.z - p.z * q.x

// ¿Se cruzan los segmentos a-b y c-d? (cruce propio, sin contar apenas tocarse)
export function segIntersect(a, b, c, d) {
  const d1 = cross(sub(d, c), sub(a, c))
  const d2 = cross(sub(d, c), sub(b, c))
  const d3 = cross(sub(b, a), sub(c, a))
  const d4 = cross(sub(b, a), sub(d, a))
  return (
    ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
  )
}

// Segmentos de planta (mm) de un footprint de 4 esquinas en el orden de
// footprintCorners de Placement.js: [{0,0},{w,0},{0,d},{w,d}].
export function footprintSegments(corners, moduleId = null) {
  const [a, b, c, d] = corners
  return [
    { a, b, moduleId },
    { a: b, b: d, moduleId },
    { a: d, b: c, moduleId },
    { a: c, b: a, moduleId }
  ]
}

// hinge / freeClosed: puntos {x,z} en mundo (mm). freeClosed = borde libre de la
// puerta con la puerta CERRADA (en el plano del frente).
// pivotSign: +1 / -1 — el signo con el que gira pivot.rotation.y en el visor.
// obstacles: [{ a:{x,z}, b:{x,z}, moduleId }]. Se ignoran los del propio módulo.
export function maxDoorSwing({
  hinge,
  freeClosed,
  pivotSign,
  obstacles = [],
  excludeModuleId = null,
  steps = 15,
  marginMm = 8,
  desired = HALF_PI
}) {
  const r = Math.hypot(freeClosed.x - hinge.x, freeClosed.z - hinge.z)
  if (r < 1) return desired
  const a0 = Math.atan2(freeClosed.z - hinge.z, freeClosed.x - hinge.x)
  const rEff = Math.max(r - marginMm, 1)
  const segs = obstacles.filter((s) => s.moduleId == null || s.moduleId !== excludeModuleId)

  let safe = 0
  for (let k = 1; k <= steps; k++) {
    const phi = (k / steps) * desired
    const a = a0 - pivotSign * phi
    const tip = { x: hinge.x + rEff * Math.cos(a), z: hinge.z + rEff * Math.sin(a) }
    let hit = false
    for (const s of segs) {
      if (segIntersect(hinge, tip, s.a, s.b)) {
        hit = true
        break
      }
    }
    if (hit) break
    safe = phi
  }
  return safe
}
