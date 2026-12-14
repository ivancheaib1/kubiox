// Encuadre de cámara: dado un bounding box y parámetros de cámara,
// devuelve dónde poner la cámara y a dónde mirar para que el box entre
// en el frame. Puro, sin Three.js.

function normalize([x, y, z]) {
  const len = Math.hypot(x, y, z) || 1
  return [x / len, y / len, z / len]
}

export function fitCameraToBox(box, { fovDeg = 50, aspect = 1, dir = [1, 1, 1] } = {}) {
  const center = [
    (box.min[0] + box.max[0]) / 2,
    (box.min[1] + box.max[1]) / 2,
    (box.min[2] + box.max[2]) / 2
  ]
  const size = [
    box.max[0] - box.min[0],
    box.max[1] - box.min[1],
    box.max[2] - box.min[2]
  ]
  const radius = Math.hypot(size[0], size[1], size[2]) / 2

  const vFov = (fovDeg * Math.PI) / 180
  // fov horizontal cuando el viewport es más ancho que alto no limita;
  // cuando es más alto que ancho (aspect < 1) el fov efectivo se reduce.
  const effectiveFov = aspect < 1 ? 2 * Math.atan(Math.tan(vFov / 2) * aspect) : vFov
  const distance = (radius / Math.sin(effectiveFov / 2)) * 1.05 // 5% de aire

  const d = normalize(dir)
  return {
    position: [
      center[0] + d[0] * distance,
      center[1] + d[1] * distance,
      center[2] + d[2] * distance
    ],
    target: center
  }
}
