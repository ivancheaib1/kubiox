// Parámetros de un THREE.Plane a partir de {eje, offset en mm, invertido}.
// Puro, sin Three.js. Convención: la normal apunta al eje positivo (o su
// opuesto si flipped); constant se elige para que el plano quede en `offset`
// y oculte el lado NEGATIVO del eje (o el positivo si flipped).
// THREE.Plane conserva los puntos con normal·p + constant >= 0.
const AXIS_NORMAL = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }

export function sectionPlaneParams(axis, offsetMm, flipped) {
  const base = AXIS_NORMAL[axis] || AXIS_NORMAL.x
  const s = flipped ? -1 : 1
  const normal = [base[0] * s, base[1] * s, base[2] * s]
  // Ensure no negative zero (JavaScript quirk)
  const normalClean = normal.map(n => n === 0 ? 0 : n)
  let constant = -(offsetMm / 1000) * s
  // Also ensure constant is not negative zero
  if (constant === 0) constant = 0
  return { normal: normalClean, constant }
}
