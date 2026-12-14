// Pose de cámara para cada cara del cubo de navegación.
// Ejes del editor: X derecha, Y arriba, Z hacia el observador.
// Mantiene la distancia y el punto de mira actuales; solo reorienta.

const FACES = {
  front:  { offset: [0, 0, 1],  up: [0, 1, 0] },
  back:   { offset: [0, 0, -1], up: [0, 1, 0] },
  right:  { offset: [1, 0, 0],  up: [0, 1, 0] },
  left:   { offset: [-1, 0, 0], up: [0, 1, 0] },
  top:    { offset: [0, 1, 0],  up: [0, 0, -1] },
  bottom: { offset: [0, -1, 0], up: [0, 0, 1] }
}

export function cubeTargetFromFace(face, distance, target = [0, 0, 0]) {
  const f = FACES[face]
  if (!f) return null
  return {
    position: [
      target[0] + f.offset[0] * distance,
      target[1] + f.offset[1] * distance,
      target[2] + f.offset[2] * distance
    ],
    target: [target[0], target[1], target[2]],
    up: [...f.up]
  }
}

export const NAV_CUBE_FACES = Object.keys(FACES)

// --- Proyección 2D del cubo (dibujado como SVG, sin CSS 3D) ---
// Vértices de cada cara (cubo de lado 2 centrado en el origen), normal saliente.
const CUBE_FACE_GEOM = {
  front:  { n: [0, 0, 1],  v: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
  back:   { n: [0, 0, -1], v: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
  right:  { n: [1, 0, 0],  v: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
  left:   { n: [-1, 0, 0], v: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
  top:    { n: [0, 1, 0],  v: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },
  bottom: { n: [0, -1, 0], v: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] }
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

// dir = vector unitario target→cámara (el que publica el visor). Devuelve solo
// las caras VISIBLES (que miran a la cámara), de atrás hacia adelante, con sus
// puntos 2D (px, y hacia abajo, escala `scale` por unidad), el centro para la
// etiqueta y `shade` (0..1: cuánto de frente miran; sirve para sombrear).
export function projectCube(dir, scale = 20) {
  const d = norm(dir)
  // Base de cámara: derecha y arriba (arriba mundial = +Y; en vista cenital se
  // usa -Z como arriba de pantalla para no degenerar).
  let right = cross([0, 1, 0], d)
  if (Math.hypot(right[0], right[1], right[2]) < 1e-6) right = [1, 0, 0]
  right = norm(right)
  const up = cross(d, right)
  const proj = (p) => [dot(p, right) * scale, -dot(p, up) * scale]
  const out = []
  for (const [face, g] of Object.entries(CUBE_FACE_GEOM)) {
    const facing = dot(g.n, d)
    if (facing <= 1e-6) continue
    const points = g.v.map(proj)
    const cx = points.reduce((t, q) => t + q[0], 0) / 4
    const cy = points.reduce((t, q) => t + q[1], 0) / 4
    out.push({ face, points, center: [cx, cy], shade: facing })
  }
  return out.sort((a, b) => a.shade - b.shade)
}
