// Figuras geométricas precargadas (biblioteca → "Figuras"). Cada una es un sólido
// del lápiz ya hecho: perfil 2D (mm, en el piso) + altura. Al agregarla queda como
// cualquier sólido dibujado: se mueve, se estira (Empujar), se le cambian medidas,
// se redondean las esquinas, se usa en operaciones de sólidos o como pieza de corte.
// Puro: sin Three ni Vue.

const circle = (r, n = 48, cx = r, cy = r) =>
  Array.from({ length: n }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / n), cy + r * Math.sin((2 * Math.PI * i) / n)])
const ellipse = (rx, ry, n = 56) =>
  Array.from({ length: n }, (_, i) => [rx + rx * Math.cos((2 * Math.PI * i) / n), ry + ry * Math.sin((2 * Math.PI * i) / n)])
const regular = (r, n, rot = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = rot + (2 * Math.PI * i) / n
    return [r + r * Math.cos(a), r + r * Math.sin(a)]
  })
const star = (R, r, n = 5) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = -Math.PI / 2 + (Math.PI * i) / n
    const k = i % 2 ? r : R
    return [R + k * Math.cos(a), R + k * Math.sin(a)]
  })
// Arco (medio anillo): radio exterior R, ancho de banda w.
const arch = (R, w, n = 32) => {
  const out = []
  for (let i = 0; i <= n; i++) { const a = Math.PI - (Math.PI * i) / n; out.push([R + R * Math.cos(a), R * Math.sin(a)]) }
  for (let i = 0; i <= n; i++) { const a = (Math.PI * i) / n; out.push([R + (R - w) * Math.cos(a), (R - w) * Math.sin(a)]) }
  return out
}
const quarter = (r, n = 24) => [[0, 0], ...Array.from({ length: n + 1 }, (_, i) => {
  const a = (Math.PI / 2) * (i / n)
  return [r * Math.cos(a), r * Math.sin(a)]
})]

// profile en (u, v) = (x, profundidad) del piso; height = alto (eje vertical).
const RAW = [
  { id: 'cubo', name: 'Cubo', profile: [[0, 0], [400, 0], [400, 400], [0, 400]], height: 400 },
  { id: 'bloque', name: 'Bloque rectangular', profile: [[0, 0], [800, 0], [800, 400], [0, 400]], height: 300 },
  { id: 'placa', name: 'Placa / tablero', profile: [[0, 0], [1000, 0], [1000, 500], [0, 500]], height: 18 },
  { id: 'cilindro', name: 'Cilindro', profile: circle(200), height: 450 },
  { id: 'disco', name: 'Tapa redonda', profile: circle(450, 64), height: 25 },
  { id: 'ovalo', name: 'Tapa ovalada', profile: ellipse(800, 450), height: 25 },
  { id: 'cuarto_circulo', name: 'Cuarto de círculo', profile: quarter(500), height: 18 },
  { id: 'semicirculo', name: 'Semicírculo', profile: Array.from({ length: 33 }, (_, i) => [400 + 400 * Math.cos((Math.PI * i) / 32), 400 * Math.sin((Math.PI * i) / 32)]), height: 18 },
  { id: 'triangulo', name: 'Prisma triangular', profile: [[0, 0], [500, 0], [250, 433]], height: 400 },
  { id: 'rampa_triangulo', name: 'Triángulo rectángulo', profile: [[0, 0], [600, 0], [0, 400]], height: 18 },
  { id: 'trapecio', name: 'Trapecio', profile: [[0, 0], [800, 0], [650, 400], [150, 400]], height: 18 },
  { id: 'rombo', name: 'Rombo', profile: [[300, 0], [600, 250], [300, 500], [0, 250]], height: 18 },
  { id: 'pentagono', name: 'Pentágono', profile: regular(250, 5, -Math.PI / 2), height: 200 },
  { id: 'hexagono', name: 'Hexágono', profile: regular(250, 6), height: 200 },
  { id: 'octogono', name: 'Octógono', profile: regular(300, 8, Math.PI / 8), height: 25 },
  { id: 'forma_l', name: 'Forma L', profile: [[0, 0], [800, 0], [800, 200], [200, 200], [200, 600], [0, 600]], height: 18 },
  { id: 'forma_u', name: 'Forma U', profile: [[0, 0], [800, 0], [800, 500], [600, 500], [600, 200], [200, 200], [200, 500], [0, 500]], height: 18 },
  { id: 'forma_t', name: 'Forma T', profile: [[0, 400], [0, 600], [700, 600], [700, 400], [450, 400], [450, 0], [250, 0], [250, 400]], height: 18 },
  { id: 'cruz', name: 'Cruz', profile: [[200, 0], [400, 0], [400, 200], [600, 200], [600, 400], [400, 400], [400, 600], [200, 600], [200, 400], [0, 400], [0, 200], [200, 200]], height: 18 },
  { id: 'arco', name: 'Arco', profile: arch(500, 120), height: 18 },
  { id: 'estrella', name: 'Estrella', profile: star(300, 130), height: 18 }
]

const r1 = (v) => Math.round(v * 10) / 10

function bounds(profile) {
  const us = profile.map((p) => p[0]), vs = profile.map((p) => p[1])
  return { minU: Math.min(...us), maxU: Math.max(...us), minV: Math.min(...vs), maxV: Math.max(...vs) }
}

// Cada figura con su perfil llevado a (0,0) y las medidas para la biblioteca.
export const SHAPES = RAW.map((s) => {
  const b = bounds(s.profile)
  const profile = s.profile.map(([u, v]) => [r1(u - b.minU), r1(v - b.minV)])
  return {
    id: `fig_${s.id}`, name: s.name, category: 'Figuras', isShape: true,
    profile, height: s.height,
    defaults: { width: Math.round(b.maxU - b.minU), height: s.height, depth: Math.round(b.maxV - b.minV) }
  }
})

const BY_ID = Object.fromEntries(SHAPES.map((s) => [s.id, s]))
export const getShape = (id) => BY_ID[id] || null

// Sólido listo para project.addDrawnSolid, apoyado en el piso con su esquina
// (x, z) en `at` (mm). El plano del piso tiene v = -z (planeBasis con normal +Y y
// eje X), así que el perfil se espeja en v para que la profundidad crezca hacia +z.
export function shapeSolid(shape, at = { x: 0, z: 0 }) {
  const depth = shape.defaults.depth
  return {
    name: shape.name,
    plane: { origin: [Math.round(at.x || 0), Math.round(at.y || 0), Math.round((at.z || 0) + depth)], normal: [0, 1, 0], xAxis: [1, 0, 0] },
    profile: shape.profile.map(([u, v]) => [u, v]),
    height: shape.height
  }
}
