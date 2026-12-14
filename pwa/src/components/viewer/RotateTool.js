// Utilidades puras de la herramienta Rotar (tecla Q). Sin dependencias de Three.js
// para ser testeables — mismo patrón que PushPullTool.js.

export function snapDeg(value, step = 15) {
  return Math.round(value / step) * step
}

// Normal de cara (mundo, alineada a ejes) → a qué eje local de rotación corresponde
// (rotation_x/y/z, ya existentes en transform del módulo).
export function axisKeyFromNormal(n) {
  const abs = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)]
  const i = abs.indexOf(Math.max(...abs))
  return ['x', 'y', 'z'][i]
}

// Generaliza axisKeyFromNormal para cuando el módulo ya tiene rotation_x/y/z ≠ 0
// y sus ejes locales x/y/z ya no coinciden con los cardinales del mundo: en vez
// de asumir los 3 ejes cardinales como candidatos, recibe los 3 ejes mundiales
// reales (ya compuestos con la rotación actual del módulo) y elige cuál está
// más alineado con la normal clickeada.
export function closestAxisKey(normal, candidates) {
  const keys = ['x', 'y', 'z']
  let best = keys[0]
  let bestAbs = -1
  for (const k of keys) {
    const c = candidates[k]
    const d = Math.abs(normal.x * c.x + normal.y * c.y + normal.z * c.z)
    if (d > bestAbs) { bestAbs = d; best = k }
  }
  return best
}

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z
const cross = (a, b) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x
})

// Ángulo (grados) del punto donde `ray` cruza el plano de rotación (centro +
// normal), medido desde `refDir` alrededor de `normal` (regla de la mano derecha).
// `refDir` debe ser perpendicular a `normal`. Devuelve null si el rayo es paralelo
// al plano (no hay intersección única).
export function angleOnPlane(center, normal, refDir, ray, minDenom = 0.15) {
  const denom = dot(normal, ray.direction)
  if (Math.abs(denom) < minDenom) return null
  const t = dot(normal, sub(center, ray.origin)) / denom
  const p = {
    x: ray.origin.x + ray.direction.x * t,
    y: ray.origin.y + ray.direction.y * t,
    z: ray.origin.z + ray.direction.z * t
  }
  const v = sub(p, center)
  const perpDir = cross(normal, refDir)
  return (Math.atan2(dot(v, perpDir), dot(v, refDir)) * 180) / Math.PI
}
