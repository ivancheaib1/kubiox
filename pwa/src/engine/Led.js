// Luces LED empotradas: ranura (canal) en una placa para un perfil de aluminio
// con tira LED. Medidas recomendadas: ranura de 17-20 mm de ancho y 15 mm de
// profundidad en placa de 18 mm (queda una pestaña de 3 mm); al ancho del cuerpo
// del perfil se le suma 0,5 mm de holgura. Pasacable de 8-10 mm en un extremo
// para llevar el cable a la fuente (atrás del mueble).
//
// Dónde se configura: structure.led_overrides[nombre de pieza] (pieza por pieza)
// o structure.led_rules.{shelves,base} (todos los estantes / la base del mueble,
// p.ej. luz bajo alacena). Un override con enabled:false apaga la regla en esa pieza.

export const LED_PRESETS = [
  { id: 'std', label: 'Perfil 17×15 con ala (recomendado)', width: 17.5, depth: 15, profile: 'flange' },
  { id: 'slim', label: 'Perfil bajo 17×8 con ala', width: 17.5, depth: 8, profile: 'flange' },
  { id: 'flat16', label: 'Perfil plano 16×12 sin ala', width: 16.5, depth: 12, profile: 'flat' },
  { id: 'wide', label: 'Perfil ancho 23×10 con ala', width: 23.5, depth: 10, profile: 'flange' },
  { id: 'custom', label: 'Medidas propias' }
]

export const LED_COLORS = {
  warm: { label: 'Cálida 3000K', hex: '#ffc874' },
  neutral: { label: 'Neutra 4000K', hex: '#fff0d0' },
  cold: { label: 'Fría 6000K', hex: '#dce9ff' }
}

export const LED_DEFAULTS = {
  enabled: true,
  preset: 'std',
  width: 17.5, // ancho de la ranura (mm)
  depth: 15, // profundidad de la ranura (mm)
  profile: 'flange', // flange (con ala) | flat (sin ala)
  face: 'below', // below/above (piezas horizontales) · inner/outer (verticales)
  position: 'front', // front | center | back (a lo ancho de la pieza)
  offset: 40, // distancia del borde al canto de la ranura (mm), con front/back
  margin: 20, // la ranura termina a esta distancia de cada extremo (mm)
  cable_hole: 10, // pasacable (mm, 0 = sin)
  color: 'warm'
}

export function ledConfig(cfg) {
  const c = { ...LED_DEFAULTS, ...(cfg || {}) }
  // Con un perfil de la lista, las medidas salen del perfil; "Medidas propias" usa las cargadas.
  const preset = LED_PRESETS.find((p) => p.id === c.preset && p.width)
  if (preset) Object.assign(c, { width: preset.width, depth: preset.depth, profile: preset.profile })
  return c
}

// LED que corresponde a una pieza (o null).
export function ledFor(piece, structure = {}) {
  const own = structure.led_overrides?.[piece.name]
  if (own) return own.enabled === false ? null : ledConfig(own)
  const rules = structure.led_rules || {}
  if (rules.shelves && piece.type === 'shelf') return ledConfig(rules.shelves)
  if (rules.base && piece.name === 'Base') return ledConfig(rules.base)
  return null
}

const AXES = ['x', 'y', 'z']

// Geometría de la ranura en coordenadas de la pieza (centro de la pieza = 0, mm).
// box: {sx,sy,sz,cx,cy,cz} de la pieza; moduleCenter: {x,y,z} para saber qué cara
// es la de adentro en piezas verticales.
// -> { length, groove: {pos, size}, strip: {pos, size}, thin, along, warning }
export function ledGeometry(box, cfg, moduleCenter = { x: 0, y: 0, z: 0 }) {
  const c = ledConfig(cfg)
  const s = { x: box.sx, y: box.sy, z: box.sz }
  const thin = AXES.reduce((a, k) => (s[k] < s[a] ? k : a), 'x')
  const [p, q] = AXES.filter((k) => k !== thin)
  const along = s[p] >= s[q] ? p : q
  const across = along === p ? q : p
  const length = Math.max(0, s[along] - 2 * c.margin)
  const width = Math.min(c.width, s[across])
  const depth = Math.min(c.depth, s[thin] - 1)

  // Cara (signo sobre el eje fino)
  let faceSign
  if (thin === 'y') faceSign = c.face === 'above' ? 1 : -1
  else {
    const center = thin === 'x' ? box.cx : box.cz
    const mc = thin === 'x' ? moduleCenter.x : moduleCenter.z
    const inward = center > mc ? -1 : 1
    faceSign = c.face === 'outer' ? -inward : inward
  }
  // Posición a lo ancho: "frente" = lado positivo (z adelante, y arriba, x derecha)
  const half = s[across] / 2
  const acrossPos = c.position === 'center' ? 0
    : (c.position === 'back' ? -1 : 1) * Math.max(0, half - c.offset - width / 2)

  const pos = { x: 0, y: 0, z: 0 }
  pos[across] = acrossPos
  pos[thin] = faceSign * (s[thin] / 2 - depth / 2)
  const size = { x: 0, y: 0, z: 0 }
  size[along] = length
  size[across] = width
  size[thin] = depth

  // Para dibujar: el perfil (aluminio) hundido en la ranura y la luz (difusor)
  // al ras de la cara, así se ve desde afuera.
  const channelPos = { ...pos, [thin]: faceSign * (s[thin] / 2 - 2 - (depth - 2) / 2) }
  const channelSize = { ...size, [thin]: Math.max(1, depth - 2) }
  const stripPos = { ...pos, [thin]: faceSign * (s[thin] / 2 - 0.75) }
  const stripSize = { ...size, [across]: Math.max(4, width - 3), [thin]: 1.5 }

  const warning = c.depth > s[thin] - 3
    ? `La ranura de ${c.depth} mm deja menos de 3 mm en una placa de ${s[thin]} mm`
    : null
  return { length, width, depth, thin, along, across, faceSign, groove: { pos, size }, channel: { pos: channelPos, size: channelSize }, strip: { pos: stripPos, size: stripSize }, warning, cfg: c }
}

// Texto para la lista de cortes (y clave para no mezclar piezas con/sin ranura).
export function ledCutLabel(cfg) {
  const c = ledConfig(cfg)
  return `ranura LED ${c.width}×${c.depth}${c.cable_hole ? ` + pasacable Ø${c.cable_hole}` : ''}`
}
