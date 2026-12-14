// Miniaturas de la biblioteca: elevación (vista frontal o lateral) dibujada en 2D
// a partir de las piezas REALES que genera el motor para cada plantilla. Sin
// Three, sin Vue, sin WebGL: solo rectángulos. Así cualquier mueble nuevo o
// personalizado obtiene su imagen sin tener que dibujarla a mano.
import { generateModule } from './ModuleTemplate.js'

// Piezas que no se ven desde afuera / no aportan a la silueta.
const HIDDEN = new Set(['groove', 'drawer_part', 'french_cleat'])

export const THUMB_FILL = {
  door: '#ebe5d8', drawer_front: '#ebe5d8', panel: '#f4f1ea', shelf: '#f4f1ea',
  back: '#d9c7a4', handle: '#59626e', barra: '#9ca3af', gola_vertical: '#c9c3b6',
  leg_square_tube: '#2b2b2b', leg_round_tube: '#2b2b2b', iron_tube: '#2b2b2b', angle_bracket: '#8a8f96', default: '#f4f1ea'
}

// Rectángulo 2D de una pieza vista de frente ('front': ejes X/Y) o de costado
// ('side': ejes Z/Y). Una pieza girada en Y (ry, radianes) ensancha su huella.
export function projectPiece(box, view) {
  const ry = box.ry || 0
  const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry))
  if (view === 'side') {
    const w = box.sz * c + box.sx * s
    return { cx: box.cz, w, depth: box.cx }
  }
  const w = box.sx * c + box.sz * s
  return { cx: box.cx, w, depth: box.cz }
}

// -> { width, height, rects:[{x,y,w,h,type}] } en mm, y hacia ABAJO (SVG), origen
// arriba-izquierda de la caja envolvente. Las piezas se ordenan de atrás hacia
// adelante para que puertas y frentes tapen lo que hay detrás.
export function thumbnailShapes(pieces, view = 'front') {
  const items = []
  for (const p of pieces || []) {
    if (!p?.box || HIDDEN.has(p.type)) continue
    const pr = projectPiece(p.box, view)
    if (![pr.cx, pr.w, p.box.cy, p.box.sy].every(Number.isFinite) || pr.w <= 0 || p.box.sy <= 0) continue
    items.push({ x0: pr.cx - pr.w / 2, x1: pr.cx + pr.w / 2, y0: p.box.cy - p.box.sy / 2, y1: p.box.cy + p.box.sy / 2, depth: pr.depth, type: p.type })
  }
  if (!items.length) return { width: 0, height: 0, rects: [] }
  const minX = Math.min(...items.map((i) => i.x0)), maxX = Math.max(...items.map((i) => i.x1))
  const minY = Math.min(...items.map((i) => i.y0)), maxY = Math.max(...items.map((i) => i.y1))
  items.sort((a, b) => a.depth - b.depth)
  return {
    width: maxX - minX,
    height: maxY - minY,
    rects: items.map((i) => ({ x: i.x0 - minX, y: maxY - i.y1, w: i.x1 - i.x0, h: i.y1 - i.y0, type: i.type }))
  }
}

const cache = new Map()

// Miniatura de una plantilla de la biblioteca. Si el motor falla o no devuelve
// piezas, cae a una caja lisa con las medidas por defecto (nunca rompe la lista).
export function templateThumbnail(template, view = 'front') {
  const key = `${template.id}|${view}|${JSON.stringify(template.defaults)}|${JSON.stringify(template.structure || null)}`
  if (cache.has(key)) return cache.get(key)
  const d = template.defaults || { width: 600, height: 600, depth: 400 }
  let shape = { width: 0, height: 0, rects: [] }
  try {
    if (template.structure) {
      const { pieces } = generateModule(template, { ...d, material_id: 'MEL-BLA-18' })
      shape = thumbnailShapes(pieces, view)
    }
  } catch { /* cae a la caja lisa */ }
  if (!shape.rects.length) {
    const w = view === 'side' ? d.depth : d.width
    shape = { width: w, height: d.height, rects: [{ x: 0, y: 0, w, h: d.height, type: 'default' }] }
  }
  cache.set(key, shape)
  return shape
}
