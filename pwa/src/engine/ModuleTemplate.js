import { Piece } from './Piece.js'
import { Compartment } from './Compartment.js'
import {
  DEFAULT_CLEARANCES, BACK_GROOVE, DRAWER_BOTTOM_GROOVE, DRAWER_BOX_GAP, DRAWER_FINGER_GAP, DRAWER_RAIL_GAP, DRAWER_RAIL_LAP, RAIL_LAP, DRAWER_BOX_FIT, DRAWER_FIRST_GAP, splitWhole,
  backPanelBox, occupiedBackDepth, frenchCleatBoxes, distributeShelves, drawerBoxSlot, backBoard, MIN_DRAWER_GAP, MIN_FRONT_EDGE
} from './AssemblyRules.js'
import { layoutSpaceTree } from './SpaceTree.js'
import { ledFor, ledGeometry } from './Led.js'
import { applyHinges } from './Hinges.js'
import { jointScrews } from './Screws.js'
import { normalizeDoor, nodeBox, pathKey, spaceDoorLayout, spaceDoorShelfClearance, SLIDE_DEFAULTS, SLIDE_SHELF_GAP, slideRailDepth, sideGapOf } from './SpaceDoors.js'

// Frentes (puertas y frentes de cajón) por defecto: exteriores a media placa (bisagra
// acodada). En el panel se cambian a embutidos o exteriores al ras / a medida.
export const FRONT_DEFAULTS = { mount: 'outside', overlay: 'half', gap: null }
export { FRONT_SIDE_GAP, sideGapOf } from './SpaceDoors.js'

// Corredizas del placard (puertas generales): ver SLIDE_DEFAULTS en SpaceDoors.js.
const numOr = (v, d, lo, hi) => (Number.isFinite(+v) && v !== '' && v != null ? Math.max(lo, Math.min(hi, +v)) : d)
export function slidingLayout(structure, params, n) {
  const { width: W, height: H, depth: D, thickness: T } = params
  const S = SLIDE_DEFAULTS
  const gap = numOr(structure.slide_gap, S.gap, 1, 20)
  const bottom = numOr(structure.slide_bottom_gap, S.bottom, 0, 60)
  const top = numOr(structure.slide_top_gap, S.top, 5, 80)
  const overlap = numOr(structure.slide_overlap, S.overlap, 0, 100)
  const pitch = T + gap
  const railDepth = slideRailDepth(n, T, gap)
  const innerW = W - 2 * T
  const x0 = T + S.side
  const w = innerW - 2 * S.side
  return {
    gap, pitch, overlap, railDepth, innerW, x0,
    bottomRailH: Math.min(S.bottomRailH, bottom),
    topRailH: Math.max(S.topRailH, top + 10),
    y0: T + bottom,
    doorW: (w + (n - 1) * overlap) / n,
    doorH: H - 2 * T - bottom - top,
    // Hoja i: la última va adelante; las demás, una vía más atrás cada una.
    trackCz: (i) => D - S.front - T / 2 - (n - 1 - i) * pitch
  }
}

// Escritorio: distancia del canto trasero de la tapa a la cara de atrás de la faja
// (acotada a la profundidad). Sin dato, la de siempre: centro de la faja a 30mm.
export function fajaSetback(structure, T, D) {
  const v = structure.faja_setback
  if (v == null || v === '' || !Number.isFinite(+v)) return 30 - T / 2
  return Math.max(0, Math.min(+v, D - T))
}
const round1 = (v) => Math.round(v * 10) / 10
// Ángulos muy cercanos a 0/180 producen un bisel casi paralelo al canto (geometría
// degenerada); se acota a un rango seguro para siempre obtener una punta real.
const clampCutAngle = (a) => Math.max(5, Math.min(175, a))

// Proporciones de alto de los cajones (structure.drawer_heights, ordenadas de ARRIBA
// hacia ABAJO como las ve el usuario). Devuelve n pesos en el orden del motor
// (índice 0 = cajón de abajo). Sin dato válido -> todos iguales.
export function drawerWeights(heights, n) {
  const ok = Array.isArray(heights) && heights.length === n && heights.every((w) => Number.isFinite(w) && w > 0)
  const topDown = ok ? heights : Array(n).fill(1)
  return [...topDown].reverse()
}

// Área que cubren los frentes (puertas/frentes de cajón) según montaje:
// inside: embutido en el hueco con holgura por lado (default 1.5mm, medida FINAL con canto puesto)
// outside al ras: cubre todo el frente del módulo (bisagra recta), menos la holgura del
//   lateral (front.side_gap, 1.5mm por lado): entre dos muebles vecinos quedan 3mm y las
//   puertas no se chocan
// outside media placa: cubre hasta la mitad del espesor de los laterales (bisagra curva)
// outside custom: separación configurable desde el borde exterior
export function frontArea(structure, params, clearances) {
  const { width: W, height: H, thickness: T } = params
  const front = { ...FRONT_DEFAULTS, ...(structure.front || {}) }
  const gap = front.gap ?? clearances.door_edge
  if (front.mount === 'outside') {
    const edge = front.overlay === 'flush' ? 0 : front.overlay === 'half' ? T / 2 : gap
    const ex = front.overlay === 'flush' ? sideGapOf(front) : edge
    // Arriba y abajo, al menos 1,5 mm del borde del mueble (al ras incluido).
    const ey = Math.max(edge, MIN_FRONT_EDGE)
    return { front, gap, x0: ex, y0: ey, w: W - 2 * ex, h: H - 2 * ey }
  }
  return { front, gap, x0: T + gap, y0: T + gap, w: (W - 2 * T) - 2 * gap, h: (H - 2 * T) - 2 * gap }
}

// Tapacanto "de una vez" (panel → Tapacantos del mueble): reglas guardadas en
// la estructura, para que sigan valiendo aunque cambie la cantidad de piezas
// (más cajones, estantes...). El canto puesto a mano en una pieza
// (banding_overrides) siempre gana sobre la regla.
//   banding_all:     4 lados de cada pieza de placa del mueble (laterales, base,
//                    tapa, estantes, divisores, puertas, frentes) — sin las cajas
//                    de cajón, fondos, tiradores ni vidrios.
//   banding_drawers: solo el canto de arriba de las piezas de la caja de cada
//                    cajón (laterales, frente interior y trasero).
//   banding_doors / banding_drawer_fronts: canto de las puertas / frentes de
//                    cajón (panel de la pieza → "Aplicar este canto a…"); ganan
//                    sobre banding_all. Guardan sus lados (4 si no dicen).
export const ALL_SIDES = ['top', 'bottom', 'left', 'right']
// Largo (mm) de los cantos de una pieza tal como se ven en el 3D: 'tb' = los
// lados Arriba/Abajo, 'lr' = Izq./Der. (mismo criterio que addBandingStrips del visor).
export function bandFaceLengths(box) {
  if (!box) return null
  const { sx, sy, sz } = box
  const thin = sx <= sy && sx <= sz ? 'x' : sy <= sz ? 'y' : 'z'
  return { tb: thin === 'x' ? sz : sx, lr: thin === 'y' ? sz : sy }
}
// Lados que se ven (Arriba/Abajo/Izq./Der.) para un modo: 'all' | 'long' | 'short'.
export function sidesForMode(mode, box) {
  if (mode === 'all') return [...ALL_SIDES]
  const L = bandFaceLengths(box)
  if (!L) return mode === 'short' ? ['left', 'right'] : ['top', 'bottom']
  const tbLong = L.tb >= L.lr
  return (mode === 'long') === tbLong ? ['top', 'bottom'] : ['left', 'right']
}
// La lista de corte y los exportadores (MAVEQ, CSV) usan T/B = cantos del LARGO
// de la pieza y L/R = del ancho. Los lados elegidos en pantalla son los que se
// ven (en una puerta alta, Izq./Der. son los largos): se traducen acá. Antes en
// una puerta alta el canto pedido salía en los lados cortos.
export function physicalToCutSides(sides, box) {
  const L = bandFaceLengths(box)
  if (!L || L.lr <= L.tb + 0.5) return [...sides]
  const m = { top: 'left', bottom: 'right', left: 'top', right: 'bottom' }
  const out = sides.map((x) => m[x] || x)
  return [...ALL_SIDES.filter((x) => out.includes(x)), ...out.filter((x) => !ALL_SIDES.includes(x))]
}
const isDrawerBoxPart = (p) => p.type === 'drawer_part' && !/^Fondo cajón/.test(p.name)
const isBoardPiece = (p) => ['panel', 'shelf', 'door', 'drawer_front'].includes(p.type) && !p.glass
export function bandingRuleFor(piece, structure) {
  if (structure.banding_drawers && isDrawerBoxPart(piece)) return { ...structure.banding_drawers, sides: ['top'] }
  const front = piece.glass ? null
    : piece.type === 'door' ? structure.banding_doors
    : piece.type === 'drawer_front' ? structure.banding_drawer_fronts : null
  if (front) return { ...front, sides: front.sides?.length ? [...front.sides] : [...ALL_SIDES] }
  if (structure.banding_all && isBoardPiece(piece)) return { ...structure.banding_all, sides: [...ALL_SIDES], fromAll: piece.type !== 'door' && piece.type !== 'drawer_front' }
  return null
}

// Piezas eliminadas por el usuario + cantos por pieza. El canto NO modifica las
// medidas de la pieza: se exporta exactamente la medida asignada en el diseño
// (ej. escritorio 1400×600 → tapa 1400×600, no 1399×599). Solo cambia si el
// usuario modifica la pieza en sí.
// --- Cantos que no se ven (no llevan tapacanto en "todo el mueble") ---
// Cara de cada canto de la pieza: eje, coordenada, hacia dónde mira y el
// rectángulo que ocupa en los otros dos ejes. Mismo criterio de lados que el
// visor (addBandingStrips): en un lateral Izq. = frente y Der. = atrás; en una
// tapa/estante Arriba = frente y Abajo = atrás.
function edgeFaces(box) {
  const { sx, sy, sz, cx, cy, cz } = box
  const thin = sx <= sy && sx <= sz ? 'x' : sy <= sz ? 'y' : 'z'
  const R = { x: [cx - sx / 2, cx + sx / 2], y: [cy - sy / 2, cy + sy / 2], z: [cz - sz / 2, cz + sz / 2] }
  const f = (axis, dir) => ({ axis, dir, at: R[axis][dir > 0 ? 1 : 0], R })
  if (thin === 'z') return { top: f('y', 1), bottom: f('y', -1), left: f('x', -1), right: f('x', 1) }
  if (thin === 'x') return { top: f('y', 1), bottom: f('y', -1), left: f('z', 1), right: f('z', -1) }
  return { top: f('z', 1), bottom: f('z', -1), left: f('x', -1), right: f('x', 1) }
}
// Piezas que tapan cantos ajenos: placas del cuerpo, fondo, zócalo, travesaños
// (no puertas ni frentes: un canto detrás de una puerta igual se ve al abrirla).
const COVER_SKIP = new Set(['door', 'drawer_front', 'handle', 'drawer_part', 'hardware', 'accessory', 'led'])
function edgeCovered(face, others, onFloor) {
  const { axis, dir, at, R } = face
  // Apoyado en el piso (o en el zócalo/patas): el canto de abajo no se ve.
  if (axis === 'y' && dir < 0 && onFloor && at <= 1) return true
  const [u, v] = ['x', 'y', 'z'].filter((k) => k !== axis)
  const area = (R[u][1] - R[u][0]) * (R[v][1] - R[v][0])
  if (area <= 0) return false
  let covered = 0
  for (const b of others) {
    const B = { x: [b.cx - b.sx / 2, b.cx + b.sx / 2], y: [b.cy - b.sy / 2, b.cy + b.sy / 2], z: [b.cz - b.sz / 2, b.cz + b.sz / 2] }
    // La otra placa arranca pegada a esta cara (±1 mm) y sigue hacia afuera.
    const touches = dir > 0 ? (B[axis][0] <= at + 1 && B[axis][1] >= at + 1) : (B[axis][1] >= at - 1 && B[axis][0] <= at - 1)
    if (!touches) continue
    const ou = Math.min(R[u][1], B[u][1]) - Math.max(R[u][0], B[u][0])
    const ov = Math.min(R[v][1], B[v][1]) - Math.max(R[v][0], B[v][0])
    if (ou > 0 && ov > 0) covered += ou * ov
    if (covered >= area * 0.6) return true
  }
  return false
}
// Lados visibles de una pieza del cuerpo (para la regla "todo el mueble").
export function visibleBandSides(piece, pieces, structure) {
  if (!piece.box || piece.type === 'door' || piece.type === 'drawer_front' || piece.pieceRotY || piece.box.ry) return [...ALL_SIDES]
  const others = pieces.filter((q) => q !== piece && q.box && !COVER_SKIP.has(q.type) && !q.glass).map((q) => q.box)
  const onFloor = structure.mount !== 'wall'
  const faces = edgeFaces(piece.box)
  return ALL_SIDES.filter((k) => !edgeCovered(faces[k], others, onFloor))
}

// Medidas propias de una pieza (panel → "Medidas de esta pieza"):
// structure.size_overrides[nombre] = { sx, sy, sz, dx, dy, dz } en mm. sx/sy/sz =
// tamaño final en cada eje (ancho X, alto Y, profundidad Z); crece o se achica desde
// la izquierda y desde abajo (queda fija la esquina de abajo a la izquierda) y en Z
// queda fija la cara de adelante. dx/dy/dz = la corre. El tirador de una puerta o
// frente acompaña a su pieza. Se mantienen aunque se cambie la medida del mueble.
export function applySizeOverrides(pieces, structure) {
  const so = structure.size_overrides
  if (!so || !Object.keys(so).length) return
  for (const p of pieces) {
    const o = so[p.name]
    if (!o || !p.box) continue
    const old = { ...p.box }
    const b = { ...p.box }
    const centered = !!(b.ry || b.rx)
    for (const [a, anchor] of [['x', 'min'], ['y', 'min'], ['z', 'max']]) {
      const v = +o[`s${a}`]
      if (!(v > 0)) continue
      const d = v - b[`s${a}`]
      b[`s${a}`] = round1(v)
      if (!centered) b[`c${a}`] += anchor === 'min' ? d / 2 : -d / 2
    }
    for (const a of ['x', 'y', 'z']) b[`c${a}`] += +o[`d${a}`] || 0
    p.box = b
    // Medida de corte: cada lado que cambió se busca por su medida vieja.
    if (p.dimensions) {
      const dims = { ...p.dimensions }
      const used = new Set()
      for (const a of ['x', 'y', 'z']) {
        if (Math.abs(b[`s${a}`] - old[`s${a}`]) < 0.05) continue
        const k = ['width', 'height', 'depth'].find((key) => !used.has(key) && Math.abs(+dims[key] - old[`s${a}`]) < 0.6)
        if (k) { dims[k] = b[`s${a}`]; used.add(k) }
      }
      p.dimensions = dims
    }
    p.size_override = true
    // El tirador de esta puerta/frente se mueve con ella (y su bisagra de referencia).
    if (p.type === 'door' || p.type === 'drawer_front') {
      const moved = ['x', 'y', 'z'].map((a) => b[`c${a}`] - old[`c${a}`])
      for (const h of pieces) {
        if (h.type !== 'handle' || !h.box) continue
        const ref = h.hinge_ref
        const linked = h.attach_to === p.name ||
          (ref && ((ref.cx != null && Math.abs(ref.cx - old.cx) < 0.6 && Math.abs(ref.sx - old.sx) < 0.6) ||
            (ref.cy != null && Math.abs(ref.cy - old.cy) < 0.6 && Math.abs(ref.sy - old.sy) < 0.6))) ||
          (!ref && h.drawer_index && h.drawer_index === p.drawer_index)
        if (!linked) continue
        // Se corre con la pieza y, si la pieza se achicó, no queda afuera de ella.
        const nb = { ...h.box, cx: h.box.cx + (+o.dx || 0), cy: h.box.cy + (+o.dy || 0), cz: h.box.cz + moved[2] }
        for (const a of ['x', 'y']) {
          const lo = b[`c${a}`] - b[`s${a}`] / 2 + nb[`s${a}`] / 2, hi = b[`c${a}`] + b[`s${a}`] / 2 - nb[`s${a}`] / 2
          if (lo <= hi) nb[`c${a}`] = Math.min(hi, Math.max(lo, nb[`c${a}`]))
        }
        h.box = nb
        if (ref) {
          h.hinge_ref = ref.cx != null ? { ...ref, cx: b.cx, sx: b.sx } : { ...ref, cy: b.cy, sy: b.sy }
        }
      }
    }
  }
}

function applyOverrides(pieces, structure, cantos = {}) {
  applySizeOverrides(pieces, structure)
  const removed = structure.removed || []
  const overrides = structure.banding_overrides || {}
  const shapeOverrides = structure.shape_overrides || {}
  const out = []
  const live = pieces.filter((q) => !removed.includes(q.name))
  for (const p of pieces) {
    if (removed.includes(p.name)) continue
    let o = overrides[p.name] || bandingRuleFor(p, structure)
    // "Todo el mueble": solo los cantos que se ven (no los atornillados contra
    // otra placa, ni los de atrás con fondo clavado, ni los apoyados en el piso o el zócalo).
    if (o && !overrides[p.name] && o.fromAll) o = { ...o, sides: visibleBandSides(p, live, structure) }
    const canto = o?.canto_id ? cantos[o.canto_id] : null
    const th = canto?.thickness ?? o?.thickness ?? 0
    // 'Largos' / 'Cortos' (sides_mode) se resuelven con la medida de cada pieza:
    // aplicado a todas las puertas, en una alta van los verticales y en una baja los horizontales.
    const shown = o?.sides_mode && o.sides_mode !== 'custom' ? sidesForMode(o.sides_mode, p.box) : o?.sides
    if (o && th > 0 && shown?.length) {
      p.banding_sides_3d = [...shown]
      p.edge_banding = physicalToCutSides(shown, p.box)
      p.banding_thickness = th
      p.banding_color = canto?.color || o.color || '#84cc16'
      p.banding_name = canto?.name || o.name || `${th}mm`
      p.banding_profile = canto?.profile || o.profile || 'flat'
    }
    // Veta (Apariencia): del mueble (structure.grain) o de la pieza
    // (structure.grain_overrides). 'auto' = la de cada pieza (laterales/puertas
    // vertical, tapas/estantes horizontal); 'none' = sin veta (se puede rotar).
    // Puertas y frentes de cajón pueden llevar su propia veta (structure.grain_fronts).
    const isFront = p.type === 'door' || p.type === 'drawer_front'
    const grain = structure.grain_overrides?.[p.name] ?? (isFront && structure.grain_fronts ? structure.grain_fronts : structure.grain)
    if (grain === 'vertical' || grain === 'horizontal') {
      p.grain_direction = grain
      p.grain_set = true
    } else if (grain === 'auto') {
      p.grain_set = true
    } else if (grain === 'none') {
      p.grain_direction = null
    }
    const shape = shapeOverrides[p.name]
    if (shape) p.shape = { ...shape, corner_radii: { ...(shape.corner_radii || {}) } }
    // Luz LED empotrada (ver Led.js): ranura + perfil + tira en piezas de placa.
    const led = isBoardPiece(p) ? ledFor(p, structure) : null
    if (led) {
      p.led = led
      const g = ledGeometry(p.box, led)
      const half = p.box[`s${g.across}`] / 2
      p.machining = [...(p.machining || []), {
        type: 'led_groove', width: g.width, depth: g.depth, length: round1(g.length), margin: led.margin,
        from_edge: round1(half - g.groove.pos[g.across]), cable_hole: led.cable_hole
      }]
    }
    out.push(p)
  }
  return out
}

// Placa del fondo del cajón: la elegida en el panel (structure.drawer_bottom_material_id
// + su espesor), o la misma del fondo del mueble.
export { backBoard }
// Fondo clavado por fuera "elevado" (guías comunes de rueditas): la cara de abajo
// del fondo queda al menos `drawer_bottom_raise` mm (15 por defecto) por encima del
// borde de abajo del frente del cajón, así el fondo y las guías no se ven desde
// adelante. El frente no cambia: se achica la caja. 0 si no es ese modo.
export const DRAWER_RAISE_DEFAULT = 15
export function drawerRaise(structure) {
  if (structure.drawer_bottom !== 'outside_raised' || structure.drawer_slide === 'under') return 0
  const v = +structure.drawer_bottom_raise
  return Number.isFinite(v) && v >= 0 ? Math.min(v, 60) : DRAWER_RAISE_DEFAULT
}
// Placa del fondo de los cajones: la elegida en el panel o, por defecto, la misma placa
// del mueble (mismo material, color y espesor). Antes copiaba el fondo del mueble: los
// muebles guardados así quedan fijados por migrate.js (drawers_v2).
export function drawerBottomBoard(structure, material, T) {
  const th = +structure.drawer_bottom_thickness
  if (structure.drawer_bottom_material_id) {
    return { material: structure.drawer_bottom_material_id, thickness: th > 0 ? th : 3 }
  }
  if (material && T > 0) return { material, thickness: T }
  return backBoard(structure)
}
// Montaje del fondo del cajón: el elegido o, si no, embutido en ranura para placas finas
// y por dentro (entre los 4 lados, atornillado) para placas gruesas.
// Holgura de montaje de la caja (total): la elegida o DRAWER_BOX_FIT.
export function boxFitOf(structure) {
  const v = parseFloat(structure.drawer_box_fit)
  return Number.isFinite(v) ? Math.max(0, Math.min(10, v)) : DRAWER_BOX_FIT
}
// Con guías ocultas bajo el cajón el fondo va siempre por dentro y levantado 13mm
// ('under'): la guía va en ese rebaje.
export function drawerBottomMode(structure, thickness) {
  if (structure.drawer_slide === 'under') return 'under'
  return structure.drawer_bottom || (thickness > 6 ? 'inside' : 'grooved')
}

// Guías de cajón (structure.drawer_slide):
// - 'side' (por defecto): telescópica lateral a bolillas, 45mm de alto y 12.7mm de
//   espesor, en la holgura de cada lado (slide_clearance, 13mm); la caja sale además
//   la holgura de montaje más angosta.
// - 'under': oculta bajo el cajón (tipo Blum Tandem / Hettich Quadro): 5mm por lado,
//   el fondo levantado 13mm (la guía va en ese rebaje) y la caja del largo de la guía.
// Largos comerciales; sin largo elegido, el mayor que entra en la profundidad.
export const SLIDE_LENGTHS = [250, 300, 350, 400, 450, 500, 550, 600]
export const UNDER_SLIDE = { gap: 5, recess: 13 }
export function slideSetup(structure, boxDepth) {
  const under = structure.drawer_slide === 'under'
  const fits = SLIDE_LENGTHS.filter((l) => l <= boxDepth + 0.01)
  const want = +structure.drawer_slide_length
  const length = want && fits.includes(want) ? want : (fits[fits.length - 1] || Math.max(150, Math.floor(boxDepth / 10) * 10))
  return {
    kind: under ? 'under' : 'side',
    gap: under ? UNDER_SLIDE.gap : (structure.slide_clearance ?? 13),
    fit: under ? 0 : boxFitOf(structure),
    length,
    // La guía oculta manda el largo de la caja; la lateral entra en la caja que haya.
    boxDepth: under ? length : boxDepth,
    close: structure.drawer_slide_close === 'push' ? 'push' : 'soft'
  }
}

// Las guías dibujadas (no se cortan): la parte fija va atornillada al lateral del mueble;
// la móvil va con la caja y sale con el cajón (drawer_index).
function slidePieces({ idx, boxW, bh, cx, cy, boxFrontZ, T, SL, tag = '', tray = false }) {
  const out = []
  const zc = boxFrontZ - SL.length / 2
  const mk = (name, box, moving) => {
    const p = new Piece({ name: name + tag, type: 'drawer_slide', dimensions: { width: round1(box.sx), height: round1(box.sy), depth: round1(box.sz) }, box, grain_direction: null })
    p.slide_kind = SL.kind
    p.slide_length = SL.length
    if (moving) p.drawer_index = idx
    if (tray && moving) p.tray = true
    return p
  }
  const y0 = cy - bh / 2
  for (const side of [-1, 1]) {
    const lbl = side < 0 ? 'izq' : 'der'
    const face = cx + side * (boxW / 2) // cara de afuera del lateral del cajón
    if (SL.kind === 'side') {
      const h = Math.min(45, bh - 6)
      const yc = bh > 90 ? y0 + 12 + h / 2 : cy
      const t = Math.min(6.2, SL.gap / 2)
      out.push(mk(`Guía telescópica ${lbl} cajón ${idx} (fija)`, { sx: t, sy: h, sz: SL.length, cx: face + side * (SL.gap + SL.fit / 2 - t / 2), cy: yc, cz: zc }, false))
      out.push(mk(`Guía telescópica ${lbl} cajón ${idx} (móvil)`, { sx: t, sy: h - 6, sz: SL.length - 10, cx: face + side * (t / 2), cy: yc, cz: zc + 5 }, true))
    } else {
      // Riel bajo el fondo, pegado al lateral por dentro, en el rebaje de 13mm.
      out.push(mk(`Guía oculta ${lbl} cajón ${idx} (riel)`, { sx: 24, sy: UNDER_SLIDE.recess - 1, sz: SL.length - 10, cx: face - side * (T + 12), cy: y0 + UNDER_SLIDE.recess / 2, cz: zc + 5 }, true))
      // Perfil fijo al lateral del mueble, en los 5mm de holgura.
      out.push(mk(`Guía oculta ${lbl} cajón ${idx} (fija)`, { sx: SL.gap - 0.6, sy: 28, sz: SL.length, cx: face + side * (SL.gap / 2), cy: y0 + 4, cz: zc }, false))
    }
  }
  return out
}

// Despiece real del cajón: laterales de largo completo, frente interior y trasero
// entre laterales, y fondo (3mm por defecto, o la placa elegida) según modo:
// 'grooved' (embutido 10mm en los 4 lados), 'inside' (medida interna, apoyado),
// 'outside' (mismo tamaño del cajón, clavado por debajo) u 'outside_raised' (igual,
// pero la caja va levantada: ver drawerRaise). Con fondo grueso la ranura se hace
// del ancho de la placa.
function drawerParts({ idx, boxW, bh, boxDepth, cx, cy, boxFrontZ, T, material, bottom, bottomBoard, tag = '' }) {
  const cz = boxFrontZ - boxDepth / 2
  const bTh = bottomBoard.thickness
  const groove = bottom === 'grooved'
    ? [{ type: 'groove', ...DRAWER_BOTTOM_GROOVE, width: Math.max(DRAWER_BOTTOM_GROOVE.width, bTh), axis: 'bottom' }]
    : []
  const mk = (name, dims, box, machining = []) => {
    const p = new Piece({ name: name + tag, type: 'drawer_part', dimensions: dims, material_id: material, box, machining })
    p.drawer_index = idx
    return p
  }
  const innerBW = boxW - 2 * T
  const parts = [
    mk(`Lateral izq cajón ${idx}`, { width: T, height: bh, depth: boxDepth },
      { sx: T, sy: bh, sz: boxDepth, cx: cx - boxW / 2 + T / 2, cy, cz }, groove),
    mk(`Lateral der cajón ${idx}`, { width: T, height: bh, depth: boxDepth },
      { sx: T, sy: bh, sz: boxDepth, cx: cx + boxW / 2 - T / 2, cy, cz }, groove),
    mk(`Frente interior cajón ${idx}`, { width: round1(innerBW), height: bh, depth: T },
      { sx: innerBW, sy: bh, sz: T, cx, cy, cz: boxFrontZ - T / 2 }, groove),
    bottom === 'under'
      // Guía oculta: el trasero va apoyado sobre el fondo (los rieles pasan por debajo).
      ? mk(`Trasero cajón ${idx}`, { width: round1(innerBW), height: round1(bh - UNDER_SLIDE.recess - bTh), depth: T },
        { sx: innerBW, sy: bh - UNDER_SLIDE.recess - bTh, sz: T, cx, cy: cy + (UNDER_SLIDE.recess + bTh) / 2, cz: boxFrontZ - boxDepth + T / 2 })
      : mk(`Trasero cajón ${idx}`, { width: round1(innerBW), height: bh, depth: T },
        { sx: innerBW, sy: bh, sz: T, cx, cy, cz: boxFrontZ - boxDepth + T / 2 }, groove)
  ]
  let fw, fd, fcy
  if (bottom === 'under') {
    // Guía oculta: por dentro, levantado el rebaje de la guía.
    fw = innerBW; fd = boxDepth - 2 * T; fcy = cy - bh / 2 + UNDER_SLIDE.recess + bTh / 2
  } else if (bottom === 'outside' || bottom === 'outside_raised') {
    fw = boxW; fd = boxDepth; fcy = cy - bh / 2 - bTh / 2
  } else if (bottom === 'inside') {
    fw = innerBW; fd = boxDepth - 2 * T; fcy = cy - bh / 2 + bTh / 2
  } else {
    fw = innerBW + 20; fd = boxDepth - 2 * T + 20; fcy = cy - bh / 2 + DRAWER_BOTTOM_GROOVE.from_edge + bTh / 2 - 1.5
  }
  const fondo = mk(`Fondo cajón ${idx}`, { width: round1(fw), height: bTh, depth: round1(fd) },
    { sx: fw, sy: bTh, sz: fd, cx, cy: fcy, cz })
  fondo.material_id = bottomBoard.material
  parts.push(fondo)
  return parts
}

// Tirador sobre puerta o frente de cajón. Barra: vertical en posición lateral,
// horizontal arriba/centro/abajo. Botón: cualquier lugar. Gola/uñera: borde superior.
// Calado: corte en un borde del frente del cajón (ver caladoContour en
// PieceShape.js). Medidas acotadas al frente para que siempre quede material.
export const CALADO_DEFAULTS = { width: 150, height: 30, edge: 'top', align: 'center', slant: 0, radius: 5 }
export function caladoSize(cfg, frontW, frontH) {
  const edge = ['top', 'bottom', 'left', 'right'].includes(cfg.calado_edge) ? cfg.calado_edge : CALADO_DEFAULTS.edge
  const along = edge === 'top' || edge === 'bottom' ? frontW : frontH
  const across = edge === 'top' || edge === 'bottom' ? frontH : frontW
  const w = +cfg.calado_width || CALADO_DEFAULTS.width
  const h = +cfg.calado_height || CALADO_DEFAULTS.height
  return {
    width: Math.round(Math.max(30, Math.min(w, along * 0.95))),
    height: Math.round(Math.max(5, Math.min(h, across * 0.5))),
    edge,
    align: ['center', 'start', 'end'].includes(cfg.calado_align) ? cfg.calado_align : CALADO_DEFAULTS.align,
    slant: Math.max(0, Math.min(+(cfg.calado_slant ?? CALADO_DEFAULTS.slant) || 0, 75)),
    radius: Math.max(0, +(cfg.calado_radius ?? CALADO_DEFAULTS.radius) || 0)
  }
}

// Perfiles tirador de Amalgama (medidas del catálogo, sección en mm):
//  - "p/ placa": calza sobre el canto del frente (la placa entra en su canal de
//    abajo) y arriba tiene el labio para agarrar. 15mm: 50 × 17,6; 18mm: 49,25 × 20,6.
//    La placa se corta más corta (alto del perfil − lo que entra en el canal), así
//    el frente completo mantiene su medida.
//  - "Versatile" (Contatto, anodizado): perfil de aluminio a lo ancho del frente,
//    atornillado sobre la cara, junto al canto de agarre.
// Se venden por barra (5,90 m / 3 m): el materiales los suma en metros.
export const HANDLE_PROFILES = {
  placa15: { height: 50, depth: 17.6, board: 15 },
  placa18: { height: 49.25, depth: 20.6, board: 18 },
  versatile: { height: 30, depth: 16 }
}
// Cuánto de la placa entra en el canal del perfil p/ placa (mm).
export const PROFILE_ENGAGE_MM = 12
export const placaProfileFor = (T) => (T <= 16.5 ? HANDLE_PROFILES.placa15 : HANDLE_PROFILES.placa18)
export const isProfileHandle = (type) => type === 'perfil_placa' || type === 'perfil_versatile'
// Borde del frente donde va el perfil: arriba; abajo en alacenas y en puertas que
// se levantan (bisagra arriba). 'top' | 'bottom' también se pueden elegir a mano.
function profileEdge(front, cfg) {
  if (cfg.position === 'top-center' || cfg.position === 'top') return 'top'
  if (cfg.position === 'bottom-center' || cfg.position === 'bottom') return 'bottom'
  if (front.hinge === 'top') return 'bottom'
  return cfg.wall && front.type === 'door' ? 'bottom' : 'top'
}

// Perfil tirador en un frente. Trabaja en el marco propio del frente (ancho en
// "a", alto en y, espesor en "n" = la normal de su cara) para que valga igual en
// un frente común (ancho en X, cara hacia +Z), en la puerta del brazo B del
// esquinero (ancho en Z, cara hacia +X) y en la puerta diamante (girada 45°).
function frontFrame(front) {
  const b = front.box
  if (b.ry) return { width: b.sx, normal: [Math.sin(b.ry), Math.cos(b.ry)], along: [Math.cos(b.ry), -Math.sin(b.ry)], ry: b.ry }
  if (b.sz > b.sx) return { width: b.sz, normal: [1, 0], along: [0, 1], zWide: true }
  return { width: b.sx, normal: [0, 1], along: [1, 0] }
}
function makeProfileHandle(front, cfg, T) {
  const f = frontFrame(front)
  const edge = profileEdge(front, cfg)
  const b = front.box
  const top0 = b.cy + b.sy / 2, bot0 = b.cy - b.sy / 2
  let dims, cy, nOff, profile
  if (cfg.type === 'perfil_placa') {
    const P = placaProfileFor(T)
    const cut = Math.max(0, P.height - PROFILE_ENGAGE_MM)
    // La placa se acorta del lado del perfil; el frente completo no cambia de alto.
    front.dimensions.height = round1(front.dimensions.height - cut)
    b.sy = round1(b.sy - cut)
    b.cy = round1(edge === 'top' ? b.cy - cut / 2 : b.cy + cut / 2)
    front.handle_profile_cut = { edge, mm: round1(cut) }
    dims = [f.width, P.height, P.depth]
    cy = edge === 'top' ? top0 - P.height / 2 : bot0 + P.height / 2
    nOff = 0 // envuelve el canto: centrado en el espesor de la placa
    profile = { kind: 'placa', edge, engage: PROFILE_ENGAGE_MM, board: P.board }
  } else {
    const P = HANDLE_PROFILES.versatile
    dims = [f.width, P.height, P.depth]
    cy = edge === 'top' ? top0 - P.height / 2 : bot0 + P.height / 2
    nOff = T / 2 + P.depth / 2 // sobre la cara del frente
    profile = { kind: 'versatile', edge }
  }
  const cx = b.cx + f.normal[0] * nOff, cz = b.cz + f.normal[1] * nOff
  const box = f.zWide
    ? { sx: dims[2], sy: dims[1], sz: dims[0], cx, cy, cz }
    : { sx: dims[0], sy: dims[1], sz: dims[2], cx, cy, cz, ...(f.ry ? { ry: f.ry } : {}) }
  const h = new Piece({
    name: `Tirador ${front.name}`, type: 'handle',
    dimensions: { width: round1(dims[0]), height: dims[1], depth: dims[2] },
    box
  })
  h.handle_profile = profile
  h.profile_length = round1(dims[0])
  if (f.zWide) h.profile_axis = 'z'
  return h
}

// Tirador de una puerta del esquinero. La del brazo A es un frente común; la del
// brazo B (ancho en Z) y la diamante (girada 45°) se arman sobre un frente plano
// "virtual" y se pasan a su marco. Esos tiradores no giran por su cuenta: van
// colgados de su puerta (attach_to) y el visor los mueve con ella al abrirla.
function makeCornerHandle(door, cfg, T) {
  if (!cfg || cfg.type === 'none' || cfg.type === 'calado' || cfg.type.startsWith('gola')) return null
  const f = frontFrame(door)
  if (!f.zWide && !f.ry) return makeHandle(door, cfg, T)
  let h
  if (isProfileHandle(cfg.type)) h = makeProfileHandle(door, cfg, T)
  else {
    const b = door.box
    const hinge = door.hinge === 'near' ? 'left' : door.hinge === 'far' ? 'right' : door.hinge
    const flat = { name: door.name, type: 'door', hinge, dimensions: { ...door.dimensions }, box: { sx: f.width, sy: b.sy, sz: T, cx: 0, cy: b.cy, cz: 0 } }
    h = makeHandle(flat, cfg, T)
    if (!h) return null
    const lb = h.box
    const cx = b.cx + f.along[0] * lb.cx + f.normal[0] * lb.cz
    const cz = b.cz + f.along[1] * lb.cx + f.normal[1] * lb.cz
    h.box = f.zWide ? { sx: lb.sz, sy: lb.sy, sz: lb.sx, cx, cy: lb.cy, cz } : { sx: lb.sx, sy: lb.sy, sz: lb.sz, cx, cy: lb.cy, cz, ry: f.ry }
  }
  delete h.hinge
  delete h.hinge_ref
  h.attach_to = door.name
  return h
}

function makeHandle(front, cfg, T) {
  if (!cfg || cfg.type === 'none') return null
  if (isProfileHandle(cfg.type)) {
    const h = makeProfileHandle(front, cfg, T)
    if (front.type === 'door') {
      const flap = front.hinge === 'top' || front.hinge === 'bottom'
      h.hinge = front.hinge
      h.hinge_ref = flap ? { hinge: front.hinge, cy: front.box.cy, sy: front.box.sy } : { hinge: front.hinge, cx: front.box.cx, sx: front.box.sx }
      // La bisagra de la puerta abatible queda en su canto real (con el perfil incluido).
      if (flap && front.handle_profile_cut) {
        const c = front.handle_profile_cut.mm
        h.hinge_ref = { hinge: front.hinge, cy: front.box.cy + (front.handle_profile_cut.edge === 'top' ? c / 2 : -c / 2), sy: front.box.sy + c }
      }
    }
    if (front.drawer_index) h.drawer_index = front.drawer_index
    return h
  }
  // Calado: no es una pieza de ferretería, es un corte en el frente del cajón.
  // Se dibuja en el visor (front.calado) y figura en el corte.
  if (cfg.type === 'calado') {
    if (front.type === 'drawer_front') front.calado = caladoSize(cfg, front.box.sx, front.box.sy)
    return null
  }
  const { cx, cy, cz, sx, sy } = front.box
  const faceZ = cz + T / 2
  const flap = front.hinge === 'top' || front.hinge === 'bottom'
  // Abatible: el tirador va en el borde que se agarra (abajo si abre hacia arriba).
  const pos = !cfg.position || cfg.position === 'auto'
    ? (front.type === 'door' ? (flap ? (front.hinge === 'top' ? 'bottom-center' : 'top-center') : 'side') : 'top-center')
    : cfg.position
  let hx = cx
  let hy = cy
  // Lado de apertura (el contrario a la bisagra); en cajones, el derecho.
  const openSide = front.hinge === 'right' ? 'left' : 'right'
  const manual = pos === 'manual'
  const lateral = pos === 'side' || pos === 'side-left' || pos === 'side-right' || pos === 'side-upper' || pos === 'side-lower' ||
    (manual && !!cfg.manual_vertical)
  const L = cfg.size || 128
  let dims
  if (cfg.type === 'boton') dims = [28, 28, 30]
  else if (cfg.type === 'barra') dims = lateral ? [14, Math.min(L, sy - 40), 30] : [Math.min(L, sx - 40), 14, 30]
  else if (cfg.type === 'unera') dims = lateral ? [14, Math.min(120, sy - 20), 8] : [Math.min(120, sx - 20), 14, 8]
  const E = 40 // distancia del tirador al canto del frente (mm)
  const hw = dims ? dims[0] / 2 : 0, hh = dims ? dims[1] / 2 : 0
  const atLeft = cx - sx / 2 + E, atRight = cx + sx / 2 - E
  const atTop = cy + sy / 2 - E, atBottom = cy - sy / 2 + E
  if (pos === 'side') hx = front.hinge === 'right' ? atLeft : atRight
  else if (pos === 'side-left') hx = atLeft
  else if (pos === 'side-right') hx = atRight
  else if (pos === 'side-upper' || pos === 'side-lower') {
    // Vertical en el lado de apertura, arrimado arriba (bajos) o abajo (alacenas).
    hx = openSide === 'left' ? atLeft : atRight
    hy = pos === 'side-upper' ? atTop - hh + 14 / 2 : atBottom + hh - 14 / 2
  }
  else if (pos === 'top-center') hy = atTop
  else if (pos === 'bottom-center') hy = atBottom
  else if (pos === 'top-left' || pos === 'top-right' || pos === 'bottom-left' || pos === 'bottom-right') {
    hy = pos.startsWith('top') ? atTop : atBottom
    hx = pos.endsWith('left') ? atLeft + hw - 14 / 2 : atRight - hw + 14 / 2
  }
  else if (pos === 'top-open' || pos === 'bottom-open') {
    // Horizontal en la esquina del lado de apertura (puertas altas).
    hy = pos === 'top-open' ? atTop : atBottom
    hx = openSide === 'left' ? atLeft + hw - 14 / 2 : atRight - hw + 14 / 2
  }
  else if (manual) {
    // Posición a mano: centro del tirador a manual_x mm del canto izquierdo y
    // manual_y mm del canto de ARRIBA del frente (mirándolo de frente; así vale
    // igual para cajones de distinta altura), sin salirse del frente.
    let mx = cfg.manual_x != null && Number.isFinite(+cfg.manual_x) ? +cfg.manual_x : sx / 2
    // Espejado (por defecto): en las puertas con bisagra a la derecha la medida
    // se toma desde el canto derecho → un par de puertas queda simétrico.
    if (cfg.manual_mirror !== false && front.type === 'door' && front.hinge === 'right') mx = sx - mx
    const my = cfg.manual_y != null && Number.isFinite(+cfg.manual_y) ? +cfg.manual_y : E
    hx = cx - sx / 2 + Math.min(Math.max(mx, hw), Math.max(sx - hw, hw))
    hy = cy + sy / 2 - Math.min(Math.max(my, hh), Math.max(sy - hh, hh))
  }
  if (cfg.type === 'boton' || cfg.type === 'barra') { /* dims ya calculadas */ }
  else if (cfg.type === 'gola') { dims = [sx, 18, 20]; hx = cx; hy = cy + sy / 2 - 9 }
  else if (cfg.type === 'gola_vertical') {
    // Perfil "U"/gola de aluminio, corrido en todo el alto de la puerta, en el
    // canto vertical de agarre (borde de apertura). Ancho de ala real 30-35mm,
    // encastre 5-8mm — se corta siempre de una tira de 3000mm de stock.
    const width = cfg.width || 32
    const edge = front.handleEdge || (front.hinge === 'right' ? 'left' : 'right')
    dims = [width, sy, cfg.depth || 6]
    hx = edge === 'left' ? cx - sx / 2 + width / 2 : cx + sx / 2 - width / 2
    hy = cy
  }
  else if (cfg.type !== 'unera') return null
  const h = new Piece({
    name: `Tirador ${front.name}`, type: 'handle',
    dimensions: { width: dims[0], height: dims[1], depth: dims[2] },
    box: { sx: dims[0], sy: dims[1], sz: dims[2], cx: hx, cy: hy, cz: faceZ + dims[2] / 2 }
  })
  if (front.type === 'door') {
    h.hinge = front.hinge
    h.hinge_ref = flap ? { hinge: front.hinge, cy: front.box.cy, sy } : { hinge: front.hinge, cx: front.box.cx, sx }
  }
  if (front.drawer_index) h.drawer_index = front.drawer_index
  return h
}

// Agujeros de la placa de cada bisagra en el lateral donde va (sistema 32: dos
// tornillos Ø5 a `plate_setback` mm del canto delantero —más el espesor de la puerta
// si es embutida— y `plate_spacing` mm entre sí, centrados en la altura de la cazoleta).
function addHingePlateHoles(pieces, T, removed = []) {
  for (const d of pieces) {
    const h = d.hinges
    if (d.type !== 'door' || !h || (h.edge !== 'left' && h.edge !== 'right')) continue
    if (removed?.includes(d.name)) continue // puerta eliminada: sin agujeros en el lateral
    const lat = pieces.find((p) => p.name === (h.edge === 'left' ? 'Lateral izquierdo' : 'Lateral derecho'))
    if (!lat?.box) continue
    const edgeX = d.box.cx + (h.edge === 'left' ? -1 : 1) * d.box.sx / 2
    if (Math.abs(edgeX - lat.box.cx) > 2 * T) continue // puerta del medio: va a un parante
    const doorBottom = d.box.cy - d.box.sy / 2, latBottom = lat.box.cy - lat.box.sy / 2
    const setback = h.plate_setback + (h.type === 'superacodada' ? d.box.sz : 0)
    lat.machining = [...(lat.machining || []), ...h.positions.map((p) => ({
      type: 'hinge_plate', y: round1(doorBottom + p - latBottom), setback, spacing: h.plate_spacing, diameter: 5, depth: 12, door: d.name
    }))]
  }
}

// Puertas por espacio (structure.space_doors): una o más hojas sobre un espacio (o sobre
// varios, con `up`) del space_tree. Batientes (bisagra) o corredizas (colgantes con
// rueditas o con riel inferior), de melamina o vidrio, embutidas o superpuestas.
function buildSpaceDoors(structure, { T, D, innerW, innerH, material, clearances }) {
  const out = []
  const map = structure.space_doors
  if (!structure.space_tree || !map) return out
  const box = { x: T, y: T, width: innerW, height: innerH }
  const { leaves } = layoutSpaceTree(structure.space_tree, box, T)
  for (const leaf of leaves) {
    const key = pathKey(leaf.path)
    const raw = map[key]
    if (!raw || raw.kind === 'none') continue
    const cfg = normalizeDoor(raw)
    const target = nodeBox(structure.space_tree, box, T, leaf.path.slice(0, Math.max(0, leaf.path.length - cfg.up))) || leaf.box
    const L = spaceDoorLayout(target, cfg, { T, D, W: innerW + 2 * T, H: innerH + 2 * T, clearances })
    const isGlass = cfg.material === 'glass'
    const base = `${cfg.kind === 'sliding' ? 'Puerta corrediza' : 'Puerta'}${isGlass ? ' vidrio' : ''}`
    const handleCfg = cfg.handle === 'none' ? null
      : cfg.handle === 'auto'
        ? (cfg.kind === 'sliding' ? { type: 'gola_vertical', width: 32, position: 'auto', ...(structure.front?.handle || {}) } : { type: 'barra', size: 128, position: 'auto', ...(structure.front?.handle || {}) })
        : { type: cfg.handle, size: 128, width: 32, position: 'auto' }
    // Corrediza embutida: riel superior (y el inferior si no es colgante) a lo ancho del hueco.
    if (cfg.kind === 'sliding' && cfg.mount === 'inside') {
      const rd = slideRailDepth(cfg.leaves, L.t)
      const rails = [['Riel superior corrediza', SLIDE_DEFAULTS.topRailH, target.y + target.height - SLIDE_DEFAULTS.topRailH / 2]]
      if (!cfg.hanging) rails.push(['Riel inferior corrediza', SLIDE_DEFAULTS.bottomRailH, target.y + SLIDE_DEFAULTS.bottomRailH / 2])
      for (const [rn, sy, cy] of rails) {
        out.push(new Piece({
          name: `${rn} (${key})`, type: 'slide_rail',
          dimensions: { width: round1(target.width), height: sy, depth: round1(rd) },
          material_id: null,
          box: { sx: round1(target.width), sy, sz: round1(rd), cx: round1(target.x + target.width / 2), cy: round1(cy), cz: round1(D - rd / 2) }
        }))
      }
    }
    L.doors.forEach((d, i) => {
      const name = `${base}${L.doors.length > 1 ? ` ${i + 1}` : ''} (${key})`
      const piece = new Piece({
        name, type: 'door',
        dimensions: { width: round1(d.w), height: round1(d.h), depth: L.t },
        material_id: isGlass ? `VID-TRA-${cfg.glassThickness}` : material,
        box: { sx: d.w, sy: d.h, sz: L.t, cx: d.cx, cy: d.cy, cz: d.z }
      })
      piece.hinge = d.hinge
      piece.space_door_key = key
      piece.space_door_path = leaf.path
      piece.hanging = cfg.hanging
      piece.track_len = round1(L.w)
      if (isGlass) { piece.glass = true; piece.glass_tint = cfg.tint; piece.glass_thickness = cfg.glassThickness }
      if (d.sliding) {
        piece.sliding = true
        piece.slideDistance = round1(d.slideDistance)
        piece.handleEdge = d.handleEdge
      } else {
        const front = cfg.mount === 'inside' ? { mount: 'inside' }
          : cfg.mount === 'outside' ? { mount: 'outside', overlay: 'half' }
          : { mount: 'outside', overlay: 'custom', gap: cfg.edgeGap }
        applyHinges(piece, structure, front, T)
      }
      out.push(piece)
      const handle = handleCfg ? makeHandle(piece, handleCfg, L.t) : null
      if (handle) {
        handle.space_door_key = key
        if (d.sliding) { handle.sliding = true; handle.slideDistance = round1(d.slideDistance) }
        out.push(handle)
      }
    })
  }
  return out
}

// Esquinero: en L (90°, dos puertas por brazo) o diamante (puerta diagonal a 45°).
// Brazo A corre en X (largo = width), brazo B corre en Z (largo = corner.arm).
// corner.side 'right' (default) o 'left' (espejado).
// Opciones de puertas del esquinero (panel "Esquinero"):
//   doors: 'two' (una por brazo) | 'joined' (puerta en L: dos hojas unidas) |
//          'one_a' (solo brazo A; el B lleva un frente fijo) | 'none'
//   door_mount: 'inside' (embutidas entre laterales) | 'outside' (sobrepuestas)
//   hinge_a / hinge_b: 'end' (en el lateral extremo) | 'corner' (en la esquina)
//   hinge_type: 'standard' (bisagra común 110°) | 'wide160' (gran apertura 160°,
//          codo curvo, cazoleta 35 mm). Puerta en L: las hojas van unidas con
//          bisagras dobles de unión (BOM.js las suma).
export const WIDE_HINGE_RAD = (160 * Math.PI) / 180
// Separadores del esquinero diamante (corner.fillers): activados salvo que se apaguen.
export const CORNER_FILLER_DEFAULT = 50
export function cornerFillersOf(structure) {
  const c = structure?.corner
  if (!c || c.type !== 'diamond' || c.fillers === false) return null
  const w = Number.isFinite(+c.filler_width) && +c.filler_width > 0 ? +c.filler_width : CORNER_FILLER_DEFAULT
  return { width: Math.max(20, Math.min(150, w)), narrow: c.filler_face === 'narrow' }
}

export function cornerConfig(structure) {
  const c = structure.corner || {}
  const hasDoors = structure.compartment?.type === 'doors'
  return {
    doors: c.doors || (hasDoors ? 'two' : 'none'),
    // Sin elección propia del esquinero, sigue el montaje de puertas del mueble /
    // proyecto (structure.front: "por fuera al ras", "embutidas"…), como las demás puertas.
    // Sin nada elegido, el montaje por defecto de todas las puertas (por fuera, FRONT_DEFAULTS).
    door_mount: (c.door_mount || structure.front?.mount || FRONT_DEFAULTS.mount) === 'outside' ? 'outside' : 'inside',
    hinge_a: c.hinge_a === 'corner' ? 'corner' : 'end',
    hinge_b: c.hinge_b === 'corner' ? 'corner' : 'end',
    hinge_type: c.hinge_type === 'wide160' ? 'wide160' : 'standard'
  }
}

function generateCorner(structure, params, clearances, material, cantos) {
  const { width: WA, height: H, depth: D, thickness: T } = params
  const c = structure.corner
  const cc = cornerConfig(structure)
  const withDoors = structure.compartment?.type === 'doors' && cc.doors !== 'none'
  // Puertas embutidas: los estantes se retiran del frente para que la puerta cierre.
  const shelfRecess = withDoors && cc.door_mount === 'inside' ? Math.max(T, 25) : 0
  const WB = c.arm || WA
  const isDiamond = c.type === 'diamond'
  // Luz al borde: la elegida en el montaje (ej. al ras con 1,5 mm) o la de siempre.
  const frontGap = Number(structure.front?.gap)
  const gap = cc.door_mount === 'outside' && Number.isFinite(frontGap) && frontGap >= 0 ? frontGap : clearances.door_edge
  const innerH = H - 2 * T
  const pieces = []
  const add = (name, dims, box, type = 'panel') => {
    const p = new Piece({ name, type, dimensions: dims, material_id: material, box })
    pieces.push(p)
    return p
  }
  // Traseras contra las dos paredes
  add('Trasera brazo B', { width: T, height: H, depth: WB },
    { sx: T, sy: H, sz: WB, cx: T / 2, cy: H / 2, cz: WB / 2 })
  add('Trasera brazo A', { width: WA - T, height: H, depth: T },
    { sx: WA - T, sy: H, sz: T, cx: T + (WA - T) / 2, cy: H / 2, cz: T / 2 })
  // Laterales en los extremos de cada brazo
  add('Lateral extremo A', { width: T, height: H, depth: D },
    { sx: T, sy: H, sz: D, cx: WA - T / 2, cy: H / 2, cz: D / 2 })
  add('Lateral extremo B', { width: D, height: H, depth: T },
    { sx: D, sy: H, sz: T, cx: D / 2, cy: H / 2, cz: WB - T / 2 })
  // Base, tapa y estantes: UNA placa por nivel, del cuadrado entero (x de T a
  // WA−T, z de T a WB−T) con el corte en L (shape.l_notch: el rectángulo que se
  // saca en la esquina de afuera, u = en z, v = en x). En el diamante el corte
  // es en diagonal (la placa llega hasta la puerta diagonal). Bajos de cocina
  // (structure.top 'rails'): sin tapa, listones arriba (adelante y atrás de
  // cada brazo), como los demás bajos.
  const rails = isDiamond ? null : cornerTopRails(structure, H)
  const levels = [['Base', T / 2, 'panel']]
  if (!rails) levels.push(['Tapa', H - T / 2, 'panel'])
  if ((structure.shelves || 0) > 0) {
    distributeShelves(T, innerH, structure.shelves, T).forEach((cy, i) =>
      levels.push([`Estante L ${i + 1}`, cy, 'shelf'])
    )
  }
  const sqW = WA - 2 * T, sqD = WB - 2 * T
  for (const [nm, cy, type] of levels) {
    const rec = type === 'shelf' && !isDiamond ? shelfRecess : 0
    const dA = D - T - rec // fondo de cada brazo (desde la trasera)
    const nv = sqW - dA, nu = sqD - dA
    const lv = add(nm, { width: sqW, height: T, depth: sqD },
      { sx: sqW, sy: T, sz: sqD, cx: T + sqW / 2, cy, cz: T + sqD / 2 }, type)
    if (nv > 0 && nu > 0) lv.shape = { l_notch: { u: nu, v: nv, corner: 'uv11', diagonal: isDiamond } }
  }
  if (rails) {
    const rw = Math.min(rails.width, D / 3)
    const f = cc.door_mount === 'inside' && withDoors ? T : 0 // detrás de las puertas embutidas
    const rail = (name, box, dims) => { const r = add(name, dims, box); r.top_rail = true; r.edge_banding = []; return r }
    if (rails.front === 'vertical') {
      const ax0 = D - T - f, bz0 = D - f
      rail('Faja delantera A', { sx: WA - T - ax0, sy: rw, sz: T, cx: (ax0 + WA - T) / 2, cy: H - rw / 2, cz: D - f - T / 2 },
        { width: round1(WA - T - ax0), height: rw, depth: T })
      rail('Faja delantera B', { sx: T, sy: rw, sz: WB - T - bz0, cx: D - f - T / 2, cy: H - rw / 2, cz: (bz0 + WB - T) / 2 },
        { width: round1(WB - T - bz0), height: rw, depth: T })
    } else {
      rail('Faja delantera A', { sx: WA - T - (D - rw), sy: T, sz: rw, cx: (D - rw + WA - T) / 2, cy: H - T / 2, cz: D - rw / 2 },
        { width: round1(WA - T - (D - rw)), height: T, depth: rw })
      rail('Faja delantera B', { sx: rw, sy: T, sz: WB - T - D, cx: D - rw / 2, cy: H - T / 2, cz: (D + WB - T) / 2 },
        { width: round1(WB - T - D), height: T, depth: rw })
    }
    rail('Faja trasera A', { sx: WA - 2 * T, sy: T, sz: rw, cx: WA / 2, cy: H - T / 2, cz: T + rw / 2 },
      { width: WA - 2 * T, height: T, depth: rw })
    rail('Faja trasera B', { sx: rw, sy: T, sz: WB - 2 * T - rw, cx: T + rw / 2, cy: H - T / 2, cz: T + rw + (WB - 2 * T - rw) / 2 },
      { width: round1(WB - 2 * T - rw), height: T, depth: rw })
  }

  // La puerta del diamante va siempre por fuera (tapa los cantos de base, tapa y laterales).
  const outside = isDiamond || cc.door_mount === 'outside'
  // Separadores del diamante: un listón vertical a cada costado, del alto del
  // mueble, POR FUERA del lateral de cada brazo (pegado a su cara de afuera), al ras
  // de los frentes. Separa al mueble de al lado para que la puerta diagonal abra
  // sin chocar; su ancho cuenta en la huella del mueble (Placement.footprintRect).
  // Se activan o desactivan en el panel.
  const fillers = isDiamond && withDoors ? cornerFillersOf(structure) : null
  if (fillers) {
    const fw = fillers.width
    // Cara de adelante al ras de los cantos del cuerpo: la puerta diagonal tapa el
    // canto entero del lateral y su punta pasa por delante del separador sin pisarlo.
    const front = D
    if (fillers.narrow) {
      // De canto: se ve solo el espesor (T) y el ancho va hacia atrás. Solo separa.
      add('Separador lateral A', { width: fw, height: H, depth: T },
        { sx: T, sy: H, sz: fw, cx: WA + T / 2, cy: H / 2, cz: front - fw / 2 }).edge_banding = ['front']
      add('Separador lateral B', { width: fw, height: H, depth: T },
        { sx: fw, sy: H, sz: T, cx: front - fw / 2, cy: H / 2, cz: WB + T / 2 }).edge_banding = ['front']
    } else {
      add('Separador lateral A', { width: fw, height: H, depth: T },
        { sx: fw, sy: H, sz: T, cx: WA + fw / 2, cy: H / 2, cz: front - T / 2 }).edge_banding = ['front']
      add('Separador lateral B', { width: fw, height: H, depth: T },
        { sx: T, sy: H, sz: fw, cx: front - T / 2, cy: H / 2, cz: WB + fw / 2 }).edge_banding = ['front']
    }
  }
  // Alto de las puertas: el MISMO que las de los demás muebles (frontArea), así la
  // puerta del esquinero queda alineada arriba y abajo con las de al lado.
  const fa = frontArea({ ...structure, front: { ...(structure.front || {}), mount: outside ? 'outside' : 'inside' } }, params, clearances)
  const doorH = Math.round(fa.h)
  const doorCy = fa.y0 + doorH / 2
  if (withDoors) {
    if (isDiamond) {
      // Puerta diagonal a 45° SIEMPRE por fuera: su cara de atrás apoya en los cantos
      // de los laterales y llega hasta 1,5 mm (la holgura del frente) de su borde de
      // afuera, como cualquier puerta. Los separadores la apartan del mueble de al lado.
      // Holgura de cada punta: la del frente del mueble/proyecto (al ras: la holgura
      // en el lateral, 1,5 mm por defecto; separación elegida; media tapa: T/2).
      const edgeGap = fa.x0
      const span = Math.round(Math.SQRT2 * (WA - D) - 2 * edgeGap)
      const off = T / 2 / Math.SQRT2 // su cara de atrás toca los cantos
      const dcx = (WA + D) / 2 + off
      const dcz = (WB + D) / 2 + off
      const hinge = cc.hinge_a === 'corner' ? 'left' : 'right' // 'right' = punta del brazo A
      if (span > 60) {
        const dd = add('Puerta diamante', { width: span, height: doorH, depth: T },
          { sx: span, sy: doorH, sz: T, cx: dcx, cy: doorCy, cz: dcz, ry: Math.PI / 4 })
        dd.type = 'door'
        dd.hinge = hinge
        applyHinges(dd, structure, { ...(structure.front || {}), mount: 'outside' }, T) // cazoletas (se ven en el 3D)
      }
      // Soporte de bisagra, SOLO del lado de la bisagra: un listón recto puesto como
      // faja, a 90° del lateral (su cara mira al frente, al ras del canto del lateral),
      // atornillado desde afuera del lateral a su canto. Las bisagras van en él.
      // Cortado en cada estante: uno debajo y otro arriba.
      const sideA = hinge === 'right'
      const sw = Math.max(40, Math.min(120, +cc.support_width > 0 ? +cc.support_width : 70))
      const shelfYs = levels.filter(([, , type]) => type === 'shelf').map(([, cy]) => cy).sort((p, q) => p - q)
      const segs = []
      let y0 = T
      for (const cy of shelfYs) { segs.push([y0, cy - T / 2]); y0 = cy + T / 2 }
      segs.push([y0, H - T])
      const runs = segs.filter(([a, b]) => b - a > 20)
      const nm = sideA ? 'Soporte bisagra A' : 'Soporte bisagra B'
      runs.forEach(([a, b], i) => {
        const sh = round1(b - a)
        const box = sideA
          ? { sx: sw, sy: sh, sz: T, cx: WA - T - sw / 2, cy: (a + b) / 2, cz: D - T / 2 }
          : { sx: T, sy: sh, sz: sw, cx: D - T / 2, cy: (a + b) / 2, cz: WB - T - sw / 2 }
        const name = runs.length > 1 ? `${nm} ${i + 1}` : nm
        const sp = add(name, { width: sw, height: sh, depth: T }, box)
        sp.edge_banding = ['front']
        sp.hinge_support = true
        // Tornillos: unión a tope (canto del listón contra la cara de adentro del
        // lateral): los marca jointScrews, entran por la cara de afuera del lateral.
      })
    } else {
      // Embutidas: en la cara de adentro de cada brazo, entre laterales.
      // Sobrepuestas: por delante, tapando el canto de los laterales; las dos
      // hojas se encuentran en la esquina formando una L.
      const doorAW = Math.round(outside ? WA - D - T - 2 * gap : WA - T - D - 2 * gap)
      const doorBW = Math.round(outside ? WB - D - 2 * gap : WB - T - D - 2 * gap)
      const aX0 = outside ? D + T + gap : D + gap
      const aCz = outside ? D + T / 2 : D - T / 2
      const bCx = outside ? D + T / 2 : D - T / 2
      if (doorAW > 60) {
        const joined = cc.doors === 'joined'
        const dA = add(joined ? 'Puerta L hoja A' : 'Puerta esquinero A', { width: doorAW, height: doorH, depth: T },
          { sx: doorAW, sy: doorH, sz: T, cx: aX0 + doorAW / 2, cy: doorCy, cz: aCz })
        dA.type = 'door'
        dA.hinge = cc.hinge_a === 'corner' && !joined ? 'left' : 'right'
        if (doorBW > 60) {
          if (cc.doors === 'one_a') {
            // Brazo B cerrado con un frente fijo (sin bisagras)
            add('Frente fijo B', { width: doorBW, height: doorH, depth: T },
              { sx: T, sy: doorH, sz: doorBW, cx: bCx, cy: doorCy, cz: D + gap + doorBW / 2 })
          } else {
            const dB = add(joined ? 'Puerta L hoja B' : 'Puerta esquinero B', { width: doorBW, height: doorH, depth: T },
              { sx: T, sy: doorH, sz: doorBW, cx: bCx, cy: doorCy, cz: D + gap + doorBW / 2 })
            dB.type = 'door'
            // Puerta en L: la hoja B gira junto a la A desde la esquina.
            dB.hinge = joined || cc.hinge_b === 'corner' ? 'near' : 'far'
            dB.hinge_axis = 'z'
          }
        }
      }
    }
  }

  // Tiradores de las puertas del esquinero (el mismo tipo que se elige para el
  // mueble: barra, botón, uñera o perfil tirador). Puerta en L: uno solo, en la hoja A.
  if (withDoors) {
    const hcfg = { type: 'barra', size: 128, position: 'auto', ...(structure.front?.handle || {}), wall: structure.mount === 'wall' }
    for (const d of pieces.filter((p) => p.type === 'door')) {
      if (cc.doors === 'joined' && /hoja B/.test(d.name)) continue
      const h = makeCornerHandle(d, hcfg, T)
      if (h) pieces.push(h)
    }
  }

  // Bisagra de gran apertura: la puerta abre hasta 160° (el visor la deja girar más).
  if (cc.hinge_type === 'wide160') for (const p of pieces) if (p.type === 'door') p.swing_max = WIDE_HINGE_RAD

  // Espejado: esquina del lado izquierdo
  if (c.side === 'left') {
    // El espejado solo invierte X (Z queda igual) — el corte diagonal del
    // triángulo diamante (corner_cut) vive en el plano local u=z,v=x (ver
    // cornerCutPieceGeometry en ThreeViewer.vue), así que invertir X invierte
    // el componente v de esa esquina: uv11<->uv10, uv01<->uv00.
    const FLIP_V = { uv11: 'uv10', uv10: 'uv11', uv01: 'uv00', uv00: 'uv01' }
    for (const p of pieces) {
      p.box.cx = WA - p.box.cx
      if (p.box.ry) p.box.ry = -p.box.ry
      // Tornillos marcados en la pieza (p. ej. los del taco de bisagra): también se espejan.
      if (p.machining?.length) {
        p.machining = p.machining.map((m) => (m.type === 'screw' && m.pos
          ? { ...m, pos: { ...m.pos, x: -m.pos.x }, normal: m.normal ? [-m.normal[0], m.normal[1], m.normal[2]] : m.normal } : m))
      }
      if (p.type === 'door' && !p.hinge_axis) p.hinge = p.hinge === 'left' ? 'right' : 'left'
      // Tirador de la puerta del brazo A: su bisagra de referencia también se espeja.
      if (p.type === 'handle' && p.hinge_ref && p.hinge_ref.cx != null) {
        p.hinge = p.hinge === 'left' ? 'right' : 'left'
        p.hinge_ref = { ...p.hinge_ref, hinge: p.hinge, cx: WA - p.hinge_ref.cx }
      }
      if (p.hinge_axis === 'z') p.mirrored = true // el brazo B mira hacia el otro lado: gira al revés
      if (p.shape?.corner_cut) p.shape = { ...p.shape, corner_cut: FLIP_V[p.shape.corner_cut] || p.shape.corner_cut }
      if (p.shape?.l_notch) p.shape = { ...p.shape, l_notch: { ...p.shape.l_notch, corner: FLIP_V[p.shape.l_notch.corner] } }
    }
  }
  // Puerta en L (hojas unidas): la hoja B va abisagrada a la A, así que al abrir
  // gira JUNTO con ella sobre la bisagra de la A (si giraba sola sobre la
  // esquina quedaba metida adentro del mueble). joined = bisagra de la A
  // (mm, coords del mueble) y su sentido de giro.
  const hA = pieces.find((p) => p.name === 'Puerta L hoja A')
  const hB = pieces.find((p) => p.name === 'Puerta L hoja B')
  if (hA && hB) {
    hA.joined_with = hB.name
    hB.joined = { with: hA.name, hx: hA.box.cx + (hA.hinge === 'left' ? -1 : 1) * hA.box.sx / 2, hz: hA.box.cz, sign: hA.hinge === 'left' ? -1 : 1 }
  }
  return { pieces: applyOverrides(pieces, structure, cantos), compartments: [] }
}

const LEG_DEFAULTS = { profile: 'wood', size: 60, style: 'straight' }

// Escuadras (angulitos) bajo una tapa apoyada por encima: 2 por cada placa vertical
// que llega a la tapa (laterales y divisores, cerca del frente y del fondo, del lado
// de adentro) y en la faja trasera (cerca de cada punta y al medio si es larga).
const BRACKET = 30 // mm: lado de la escuadra
export function topBrackets(pieces, { yTop, D, W }) {
  const out = []
  let n = 0
  const add = (cx, cz, alongX) => {
    out.push(new Piece({
      name: `Escuadra ${++n}`, type: 'angle_bracket', material_id: null,
      dimensions: { width: BRACKET, height: BRACKET, depth: BRACKET },
      box: { sx: alongX ? BRACKET : 16, sy: BRACKET, sz: alongX ? 16 : BRACKET, cx, cy: yTop - BRACKET / 2, cz }
    }))
  }
  for (const p of pieces) {
    if (p.type !== 'panel' || !p.box || Math.abs(p.box.cy + p.box.sy / 2 - yTop) > 0.6) continue
    const b = p.box
    if (b.sx < b.sz && b.sx < b.sy) {
      // Placa vertical de canto al frente (lateral, divisor): escuadras del lado de adentro.
      const inner = b.cx < W / 2 ? 1 : -1
      const x = b.cx + inner * (b.sx / 2 + 8)
      const z0 = b.cz - b.sz / 2, z1 = b.cz + b.sz / 2
      for (const z of [z0 + 70, z1 - 70]) if (z1 - z0 > 180) add(x, z, false)
    } else if (b.sz < b.sx && b.sz < b.sy) {
      // Faja trasera: escuadras por delante de la faja.
      const z = b.cz + b.sz / 2 + 8
      const x0 = b.cx - b.sx / 2, x1 = b.cx + b.sx / 2
      const xs = x1 - x0 > 900 ? [x0 + 100, (x0 + x1) / 2, x1 - 100] : [x0 + 100, x1 - 100]
      for (const x of xs) add(x, z, true)
    }
  }
  return out
}

// Mesa: una tapa (corte de placa normal) + 4 patas rectas en las esquinas.
// Perfil de pata: 'wood' (se corta de placa, va al listado de corte normal),
// 'square_tube' o 'round_tube' (caño de hierro, ferretería — ver BOM.js).
function generateTable(structure, params, material, cantos) {
  const { width: W, height: H, depth: D, thickness: T } = params
  const cfg = { ...LEG_DEFAULTS, ...(structure.legs || {}) }
  const size = Math.max(15, cfg.size || LEG_DEFAULTS.size)
  const legH = Math.max(50, H - T)
  const margin = Math.min(size * 1.5, Math.min(W, D) / 2 - 10)
  const pieces = []

  pieces.push(new Piece({
    name: 'Tapa mesa', type: 'panel',
    dimensions: { width: W, height: T, depth: D },
    material_id: material, grain_direction: 'horizontal',
    box: { sx: W, sy: T, sz: D, cx: W / 2, cy: H - T / 2, cz: D / 2 }
  }))

  const legType = cfg.profile === 'square_tube' ? 'leg_square_tube'
    : cfg.profile === 'round_tube' ? 'leg_round_tube' : 'leg_wood'
  // Las patas de madera se cortan de la misma placa del módulo; las de hierro
  // no tienen material de catálogo — el visor les asigna un color metálico por tipo.
  const legMaterial = legType === 'leg_wood' ? material : null

  // Bases de hierro armadas (caño cuadrado): un marco a cada lado de la mesa, en el
  // plano de la profundidad. 'frame' rectangular cerrado, 'trapezoid' más ancho abajo,
  // 'x' en cruz, 'u' invertida (sin caño abajo). `stretcher`: travesaño entre los dos
  // marcos, abajo, para que no se abra. Van por metro de caño en la ferretería.
  const IRON_STYLES = ['frame', 'trapezoid', 'x', 'u']
  if (cfg.profile !== 'wood' && IRON_STYLES.includes(cfg.style)) {
    const t = size
    const inset = Math.max(0, Math.min(+cfg.inset || 60, W / 2 - t - 50)) // del borde de la tapa al marco
    const zIn = Math.min(40, D / 4) // los marcos entran un poco desde el frente y el fondo
    const z0 = zIn, z1 = D - zIn, span = z1 - z0
    const tube = (name, box) => pieces.push(new Piece({ name, type: 'iron_tube', material_id: null, dimensions: { width: Math.max(box.sx, box.sy, box.sz), height: t, depth: t }, box }))
    // Caño recto entre dos puntos del plano lateral (z, y), a la altura x del marco.
    const strut = (name, x, [za, ya], [zb, yb]) => {
      const dz = zb - za, dy = yb - ya
      const len = Math.hypot(dz, dy)
      tube(name, { sx: t, sy: len, sz: t, cx: x, cy: (ya + yb) / 2, cz: (za + zb) / 2, rx: Math.atan2(dz, dy) })
    }
    for (const [side, x] of [['izquierdo', inset + t / 2], ['derecho', W - inset - t / 2]]) {
      const top = legH - t / 2
      // Travesaño de arriba: apoya la tapa (atornillada desde abajo al marco).
      if (cfg.style === 'trapezoid') {
        const k = Math.min(span * 0.18, 160)
        tube(`Marco ${side} arriba`, { sx: t, sy: t, sz: span - 2 * k, cx: x, cy: top, cz: D / 2 })
        tube(`Marco ${side} abajo`, { sx: t, sy: t, sz: span, cx: x, cy: t / 2, cz: D / 2 })
        strut(`Marco ${side} pata delantera`, x, [z1 - t / 2, t], [z1 - k - t / 2, legH - t])
        strut(`Marco ${side} pata trasera`, x, [z0 + t / 2, t], [z0 + k + t / 2, legH - t])
      } else if (cfg.style === 'x') {
        tube(`Marco ${side} arriba`, { sx: t, sy: t, sz: span, cx: x, cy: top, cz: D / 2 })
        tube(`Marco ${side} pie`, { sx: t, sy: t, sz: span, cx: x, cy: t / 2, cz: D / 2 })
        strut(`Marco ${side} diagonal 1`, x, [z0 + t / 2, t], [z1 - t / 2, legH - t])
        strut(`Marco ${side} diagonal 2`, x, [z1 - t / 2, t], [z0 + t / 2, legH - t])
      } else {
        tube(`Marco ${side} arriba`, { sx: t, sy: t, sz: span, cx: x, cy: top, cz: D / 2 })
        const vh = cfg.style === 'u' ? legH - t : legH - 2 * t
        const vy = cfg.style === 'u' ? vh / 2 : t + vh / 2
        tube(`Marco ${side} pata delantera`, { sx: t, sy: vh, sz: t, cx: x, cy: vy, cz: z1 - t / 2 })
        tube(`Marco ${side} pata trasera`, { sx: t, sy: vh, sz: t, cx: x, cy: vy, cz: z0 + t / 2 })
        if (cfg.style === 'frame') tube(`Marco ${side} abajo`, { sx: t, sy: t, sz: span, cx: x, cy: t / 2, cz: D / 2 })
      }
    }
    if (cfg.stretcher) {
      const len = W - 2 * inset - 2 * t
      tube('Travesaño entre marcos', { sx: len, sy: t, sz: t, cx: W / 2, cy: Math.min(180, legH / 3), cz: D / 2 })
    }
    // Bastidor / estante usan los marcos como patas (margen = posición del marco).
    return finishTable({ pieces, structure, cantos, W, H, D, T, legH, margin: inset + t / 2, size: t, material })
  }

  const positions = [
    [margin, margin], [W - margin, margin],
    [margin, D - margin], [W - margin, D - margin]
  ]
  positions.forEach(([lx, lz], i) => {
    pieces.push(new Piece({
      name: `Pata ${i + 1}`, type: legType,
      dimensions: { width: size, height: legH, depth: size },
      material_id: legMaterial,
      box: { sx: size, sy: legH, sz: size, cx: lx, cy: legH / 2, cz: lz }
    }))
  })

  return finishTable({ pieces, structure, cantos, W, H, D, T, legH, margin, size, material })
}

// Bastidor y estante inferior de las mesas (patas sueltas o bases de hierro).
function finishTable({ pieces, structure, cantos, W, H, D, T, legH, margin, size, material }) {
  // Bastidor (fajas bajo la tapa, entre patas): rigidiza la mesa. De la placa del módulo.
  const apronH = structure.apron ? Math.max(40, Math.min(+structure.apron.height || 80, Math.round(legH / 3))) : 0
  if (apronH) {
    const AT = 18
    const spanX = W - 2 * margin - size, spanZ = D - 2 * margin - size
    const yA = H - T - apronH / 2
    // Centradas en la línea de las patas, entre sus caras internas.
    for (const [name, cz] of [['Faja delantera', D - margin], ['Faja trasera', margin]]) {
      pieces.push(new Piece({
        name, type: 'panel', dimensions: { width: spanX, height: apronH, depth: AT }, material_id: material, grain_direction: 'horizontal',
        box: { sx: spanX, sy: apronH, sz: AT, cx: W / 2, cy: yA, cz }
      }))
    }
    for (const [name, x] of [['Faja lateral izquierda', margin], ['Faja lateral derecha', W - margin]]) {
      pieces.push(new Piece({
        name, type: 'panel', dimensions: { width: AT, height: apronH, depth: spanZ }, material_id: material,
        box: { sx: AT, sy: apronH, sz: spanZ, cx: x, cy: yA, cz: D / 2 }
      }))
    }
  }
  // Estante inferior entre las patas (mesas ratonas, de TV, auxiliares).
  if (structure.lower_shelf) {
    const sh = Math.max(60, Math.min(+structure.lower_shelf.height || 120, legH - 150))
    // Entre las caras internas de las patas (va sobre tacos o soportes).
    const sw = W - 2 * margin - size, sd = D - 2 * margin - size
    pieces.push(new Piece({
      name: 'Estante inferior', type: 'shelf', dimensions: { width: sw, height: T, depth: sd }, material_id: material, grain_direction: 'horizontal',
      box: { sx: sw, sy: T, sz: sd, cx: W / 2, cy: sh + T / 2, cz: D / 2 }
    }))
  }

  return { pieces: applyOverrides(pieces, structure, cantos), compartments: [] }
}

// --- Isla de cocina ---------------------------------------------------------
// Mesada (granito o placa) sobre una base: mueble con cajones/puertas (el mismo
// cuerpo de siempre, editable en "Estructura"), estructura de hierro o cascada
// (laterales del mismo material de la mesada). Opcional: voladizo para asientos
// (lado de atrás, z=0), zócalo, anafe integrado, barra a doble altura, banquetas
// y esquinas redondeadas. Frente del mueble en z = D, como todos los módulos.
export const ISLAND_DEFAULTS = {
  base: 'cabinet', // cabinet | iron | waterfall
  top: 'granite', // granite | board
  top_thickness: 20, // granito (la placa usa el espesor del módulo)
  top_color: '#3b3b3b',
  lip: 20, // vuelo de la mesada sobre el mueble, frente y lados
  overhang: 300, // voladizo del lado de los asientos (0 = sin)
  plinth: { enabled: true, height: 100, setback: 50 },
  back_panel: true, // cierre del lado de los asientos
  cooktop: { enabled: false, width: 580, depth: 510, offset: 0 },
  bar: { enabled: false, height: 1100, depth: 350 },
  seats: { enabled: true, count: 0 }, // 0 = automático (uno cada 600 mm)
  corner_radius: 0, // mm
  iron_size: 40, // caño cuadrado
  lower_shelf: false // estante bajo (base de hierro)
}

export function islandConfig(structure) {
  const c = structure?.island || {}
  const d = ISLAND_DEFAULTS
  return {
    ...d, ...c,
    plinth: { ...d.plinth, ...(c.plinth || {}) },
    cooktop: { ...d.cooktop, ...(c.cooktop || {}) },
    bar: { ...d.bar, ...(c.bar || {}) },
    seats: { ...d.seats, ...(c.seats || {}) }
  }
}

const clampN = (v, lo, hi) => Math.min(hi, Math.max(lo, +v || 0))

// Radio en mm → % de redondeo de PieceShape (relativo a la mitad del lado más corto).
function roundCorners(piece, radiusMm, w, d) {
  if (!(radiusMm > 0)) return
  const pct = Math.min(100, (radiusMm / (Math.min(w, d) / 2)) * 100)
  piece.shape = { corner_radii: { uv00: pct, uv10: pct, uv01: pct, uv11: pct } }
}

function generateIsland(structure, params, clearances, material, cantos) {
  const cfg = islandConfig(structure)
  const { width: W, height: H, depth: D, thickness: T } = params
  const stone = cfg.top === 'granite'
  const topTh = stone ? clampN(cfg.top_thickness, 10, 60) : T
  const lip = clampN(cfg.lip, 0, 100)
  const backPanel = cfg.base === 'cabinet' && cfg.back_panel
  const over = clampN(cfg.overhang, backPanel ? T : 0, Math.max(0, D - 300))
  const bx0 = lip
  const bodyW = Math.max(200, W - 2 * lip)
  const bz0 = over
  const bodyD = Math.max(200, D - lip - over)
  const topY = H - topTh
  const body = []
  const extras = []

  const slab = (name, w, h, d, cx, cy, cz, grain = 'horizontal') => stone
    ? new Piece({
      name, type: 'stone_top', dimensions: { width: w, height: d, depth: h }, material_id: null,
      custom_color: cfg.top_color, box: { sx: w, sy: h, sz: d, cx, cy, cz }, grain_direction: null
    })
    : new Piece({
      name, type: 'panel', dimensions: { width: w, height: d, depth: h }, material_id: material,
      grain_direction: grain, box: { sx: w, sy: h, sz: d, cx, cy, cz }
    })

  // Mesada
  const cw = clampN(cfg.cooktop.width, 300, Math.max(300, bodyW - 100))
  const cd = clampN(cfg.cooktop.depth, 300, Math.max(300, bodyD - 60))
  const topName = (stone ? 'Mesada de granito' : 'Mesada') + (cfg.cooktop.enabled ? ` (calado anafe ${cw}×${cd})` : '')
  const top = slab(topName, W, topTh, D, W / 2, H - topTh / 2, D / 2)
  roundCorners(top, cfg.corner_radius, W, D)
  extras.push(top)

  if (cfg.base === 'cabinet') {
    const plinthH = cfg.plinth.enabled ? clampN(cfg.plinth.height, 50, 200) : 0
    const bodyH = Math.max(200, topY - plinthH)
    const { island, space_tree, space_doors, ...rest } = structure
    const sub = generateModule({ structure: { ...rest, back: 'none', mount: undefined } },
      { ...params, width: bodyW, height: bodyH, depth: bodyD }, clearances, cantos)
    for (const p of sub.pieces) {
      p.box = { ...p.box, cx: p.box.cx + bx0, cy: p.box.cy + plinthH, cz: p.box.cz + bz0 }
      if (p.hinge_ref) p.hinge_ref = { ...p.hinge_ref, cx: p.hinge_ref.cx + bx0 }
      body.push(p)
    }
    if (backPanel) {
      extras.push(new Piece({
        name: 'Panel trasero isla', type: 'panel', dimensions: { width: bodyW, height: bodyH, depth: T },
        material_id: material, grain_direction: 'vertical', edge_banding: ['top', 'left', 'right'],
        box: { sx: bodyW, sy: bodyH, sz: T, cx: bx0 + bodyW / 2, cy: plinthH + bodyH / 2, cz: bz0 - T / 2 }
      }))
    }
    if (plinthH > 0) {
      const sb = clampN(cfg.plinth.setback, 0, 150)
      const zw = bodyW - 2 * sb
      const zd = bodyD - 2 * sb - 2 * T
      const z = (name, w, cx, cz, alongZ) => new Piece({
        name, type: 'panel', dimensions: { width: w, height: plinthH, depth: T }, material_id: material,
        grain_direction: 'horizontal', edge_banding: ['top'],
        box: alongZ ? { sx: T, sy: plinthH, sz: w, cx, cy: plinthH / 2, cz } : { sx: w, sy: plinthH, sz: T, cx, cy: plinthH / 2, cz }
      })
      extras.push(z('Zócalo frente', zw, bx0 + bodyW / 2, bz0 + bodyD - sb - T / 2))
      extras.push(z('Zócalo atrás', zw, bx0 + bodyW / 2, bz0 + sb + T / 2))
      if (zd > 0) {
        extras.push(z('Zócalo lateral izquierdo', zd, bx0 + sb + T / 2, bz0 + bodyD / 2, true))
        extras.push(z('Zócalo lateral derecho', zd, bx0 + bodyW - sb - T / 2, bz0 + bodyD / 2, true))
      }
    }
  } else if (cfg.base === 'iron') {
    const t = clampN(cfg.iron_size, 20, 100)
    const legH = topY - t
    const corners = [[bx0 + t / 2, bz0 + t / 2], [bx0 + bodyW - t / 2, bz0 + t / 2],
      [bx0 + t / 2, bz0 + bodyD - t / 2], [bx0 + bodyW - t / 2, bz0 + bodyD - t / 2]]
    corners.forEach(([cx, cz], i) => extras.push(new Piece({
      name: `Pata ${i + 1}`, type: 'leg_square_tube', dimensions: { width: t, height: legH, depth: t },
      material_id: null, box: { sx: t, sy: legH, sz: t, cx, cy: legH / 2, cz }
    })))
    // Marco bajo la mesada (y abajo si lleva estante)
    const rail = (name, len, cx, cy, cz, alongZ) => new Piece({
      name, type: 'iron_tube', dimensions: { width: len, height: t, depth: t }, material_id: null,
      box: alongZ ? { sx: t, sy: t, sz: len, cx, cy, cz } : { sx: len, sy: t, sz: t, cx, cy, cz }
    })
    const frame = (label, cy) => {
      extras.push(rail(`Travesaño ${label} frente`, bodyW, bx0 + bodyW / 2, cy, bz0 + bodyD - t / 2))
      extras.push(rail(`Travesaño ${label} atrás`, bodyW, bx0 + bodyW / 2, cy, bz0 + t / 2))
      extras.push(rail(`Travesaño ${label} izquierdo`, bodyD - 2 * t, bx0 + t / 2, cy, bz0 + bodyD / 2, true))
      extras.push(rail(`Travesaño ${label} derecho`, bodyD - 2 * t, bx0 + bodyW - t / 2, cy, bz0 + bodyD / 2, true))
    }
    frame('superior', topY - t / 2)
    if (cfg.lower_shelf) {
      frame('inferior', 150)
      extras.push(new Piece({
        name: 'Estante inferior', type: 'panel', dimensions: { width: bodyW - 2 * t, height: bodyD - 2 * t, depth: T },
        material_id: material, grain_direction: 'horizontal', edge_banding: ['front', 'back'],
        box: { sx: bodyW - 2 * t, sy: T, sz: bodyD - 2 * t, cx: bx0 + bodyW / 2, cy: 150 + t / 2 + T / 2, cz: bz0 + bodyD / 2 }
      }))
    }
  } else if (cfg.base === 'waterfall') {
    // Cascada: la mesada baja por los dos lados hasta el piso.
    for (const [name, cx] of [['Lateral cascada izquierdo', topTh / 2], ['Lateral cascada derecho', W - topTh / 2]]) {
      extras.push(slab(name, D, topTh, topY, cx, topY / 2, D / 2, 'vertical'))
      const sp = extras[extras.length - 1]
      sp.box = { sx: topTh, sy: topY, sz: D, cx, cy: topY / 2, cz: D / 2 }
      sp.dimensions = { width: topY, height: D, depth: topTh }
    }
  }

  // Barra a doble altura, del lado de los asientos
  const bar = cfg.bar.enabled && cfg.bar.height > H + topTh + 50
  if (bar) {
    const bd = clampN(cfg.bar.depth, 200, D - 200)
    const bt = slab(stone ? 'Barra de granito' : 'Barra', W, topTh, bd, W / 2, cfg.bar.height - topTh / 2, bd / 2)
    roundCorners(bt, cfg.corner_radius, W, bd)
    extras.push(bt)
    const ph = cfg.bar.height - topTh - H
    extras.push(new Piece({
      name: 'Frente de barra', type: 'panel', dimensions: { width: W, height: ph, depth: T },
      material_id: material, grain_direction: 'horizontal', edge_banding: ['left', 'right'],
      box: { sx: W, sy: ph, sz: T, cx: W / 2, cy: H + ph / 2, cz: bd - T / 2 }
    }))
  }

  // Anafe integrado (solo de referencia: el calado va en el nombre de la mesada)
  if (cfg.cooktop.enabled) {
    const zMid = bar ? (clampN(cfg.bar.depth, 200, D - 200) + D) / 2 : bz0 + bodyD / 2
    extras.push(new Piece({
      name: 'Anafe', type: 'cooktop', dimensions: { width: cw, height: 8, depth: cd }, material_id: null,
      box: { sx: cw, sy: 8, sz: cd, cx: W / 2 + (+cfg.cooktop.offset || 0), cy: H + 4, cz: zMid }
    }))
  }

  // Banquetas
  if (cfg.seats.enabled) {
    const n = cfg.seats.count > 0 ? Math.round(cfg.seats.count) : Math.max(1, Math.floor(W / 600))
    const seatH = bar ? 760 : (H >= 1000 ? 760 : 650)
    const step = W / n
    const cz = over > 250 ? over - 180 : -220
    for (let i = 0; i < n; i++) {
      const cx = step * (i + 0.5)
      extras.push(new Piece({
        name: `Asiento banqueta ${i + 1}`, type: 'stool_seat', dimensions: { width: 360, height: 50, depth: 360 },
        material_id: null, box: { sx: 360, sy: 50, sz: 360, cx, cy: seatH - 25, cz }
      }))
      extras.push(new Piece({
        name: `Pie banqueta ${i + 1}`, type: 'stool_post', dimensions: { width: 45, height: seatH - 50, depth: 45 },
        material_id: null, box: { sx: 45, sy: seatH - 50, sz: 45, cx, cy: (seatH - 50) / 2, cz }
      }))
    }
  }

  return {
    pieces: [...body, ...applyOverrides(extras, structure, cantos)],
    compartments: cfg.base === 'cabinet' && structure.compartment ? [structure.compartment] : []
  }
}

// Zócalo interno (placares): el cuerpo apoya sobre un zócalo armado de `height` mm (100)
// que está `setback` mm (50) adentro del frente y llega hasta el fondo —frente, fondo,
// laterales propios y travesaños—; los laterales del mueble bajan hasta el piso y lo
// tapan de los costados. Alto del mueble = alto total.
export const INNER_PLINTH_DEFAULTS = { enabled: true, height: 100, setback: 50 }
export function innerPlinth(structure) {
  const c = structure?.inner_plinth
  if (!c || c.enabled === false) return null
  const n = (v, d, lo, hi) => (Number.isFinite(+v) && v !== '' && v != null ? Math.max(lo, Math.min(hi, +v)) : d)
  return {
    height: n(c.height, INNER_PLINTH_DEFAULTS.height, 40, 250), setback: n(c.setback, INNER_PLINTH_DEFAULTS.setback, 0, 150),
    slats: c.slats == null || c.slats === '' ? null : Math.round(n(c.slats, 0, 0, 12)) // travesaños (null = automático, uno cada ~60 cm)
  }
}

// Recubrimiento externo (encajonado): placas de otro color/material que cubren el
// mueble por fuera, de un lado, de los dos, arriba y/o abajo. La medida del mueble es
// la TOTAL: el cuerpo se achica hacia adentro el espesor del recubrimiento (así no
// choca con los muebles de al lado). Los laterales del recubrimiento van de piso a
// techo del mueble; arriba/abajo entre ellos. De fondo llegan al ras de los frentes
// (front: 'doors', por defecto) o al ras del cuerpo ('body').
export const CLADDING_SIDES = ['left', 'right', 'top', 'bottom']

// Tapa de arriba: 'panel' (tapa completa, por defecto) o 'rails' (fajas de los bajos de
// cocina: la mesada o la bacha va encima). front: 'horizontal' (acostada) | 'vertical'.
export const TOP_RAILS_DEFAULTS = { front: 'vertical', width: 100 }
export function topRailsOf(structure) {
  if (structure?.top !== 'rails' || structure.desk) return null
  const r = { ...TOP_RAILS_DEFAULTS, ...(structure.top_rails || {}) }
  // Con cajones la delantera va acostada por defecto: parada bajaba ~100 mm por
  // delante y se metía en los laterales del cajón de arriba. Si se eligió a mano, manda eso.
  const chosen = structure.top_rails?.front
  const front = chosen ? chosen : structure.compartment?.type === 'drawers' ? 'horizontal' : r.front
  return { front: front === 'horizontal' ? 'horizontal' : 'vertical', width: Math.max(50, Math.min(200, +r.width || 100)) }
}
// Luz mínima entre la caja del cajón de arriba y las fajas (para que abra y cierre sin rozar).
export const DRAWER_RAIL_CLEAR = 15

// Esquinero de piso (no diamante, no torre): arriba va con fajas como cualquier bajo
// — salvo que se pida tapa completa (top 'panel'). Las fajas de cada brazo llegan
// hasta la esquina, igual que en un módulo recto.
export function cornerTopRails(structure, height) {
  const c = structure?.corner
  if (!c || c.type === 'diamond' || structure.mount === 'wall' || structure.desk) return null
  if (structure.top === 'rails' || (structure.top !== 'panel' && height <= 1000)) return topRailsOf({ ...structure, top: 'rails' })
  return null
}

// Patas regulables (structure.legs): el mueble se apoya en patas de `height` mm (100 por
// defecto). La altura del mueble es la total: el cuerpo va arriba de las patas.
export const LEGS_DEFAULTS = { height: 100 }
export function legsOf(structure) {
  const l = structure?.legs
  if (!l?.enabled || structure.mount === 'wall' || structure.desk || structure.table) return null
  return { height: Math.max(50, Math.min(200, +l.height || LEGS_DEFAULTS.height)) }
}
function withLegs(template, params, clearances, cantos, lg) {
  const { width: W, height: H, depth: D } = params
  const res = generateModuleRaw({ ...template, structure: { ...template.structure, legs: undefined } }, { ...params, height: H - lg.height }, clearances, cantos)
  for (const p of res.pieces) {
    if (p.box) p.box = { ...p.box, cy: p.box.cy + lg.height }
    if (p.hinge_ref?.cy != null) p.hinge_ref = { ...p.hinge_ref, cy: p.hinge_ref.cy + lg.height }
  }
  for (const c of res.compartments) if (c.space) c.space = { ...c.space, y: (c.space.y || 0) + lg.height }
  // 4 patas (6 si el mueble pasa de 1m): 50mm adentro de los costados y del fondo, 60 del frente.
  const xs = [50, W - 50, ...(W > 1000 ? [W / 2] : [])]
  let n = 0
  for (const x of xs) for (const z of [50, D - 60]) {
    const leg = new Piece({ name: `Pata regulable ${++n}`, type: 'leg_adjustable', dimensions: { width: 30, height: lg.height, depth: 30 }, box: { sx: 30, sy: lg.height, sz: 30, cx: x, cy: lg.height / 2, cz: z }, grain_direction: null })
    res.pieces.push(leg)
  }
  return res
}
export function claddingOf(structure, params = {}) {
  const c = structure?.cladding
  if (!c || !CLADDING_SIDES.some((k) => c[k])) return null
  const th = +c.thickness > 0 ? +c.thickness : (+params.thickness || 18)
  return { ...c, thickness: th, material_id: c.material_id || params.material_id || 'MEL-BLA-18', front: c.front === 'body' ? 'body' : 'doors' }
}

// Alacena sin tirador: la base sube `base_raise` mm (36 por defecto) para meter
// el dedo y tirar de la puerta desde abajo; la puerta NO cambia de medida. Abajo
// de la base va una faja (ancho de la base × lo que subió) retirada 30 mm hacia
// adentro: cierra el hueco y deja el bolsillo para el dedo detrás de la puerta.
export const FINGER_PULL = { raise: 36, setback: 30 }
export function fingerPullRaise(structure) {
  const st = structure || {}
  if (st.mount !== 'wall' || st.corner || st.isWall || (st.front?.handle?.type || 'barra') !== 'none') return 0
  const r = st.base_raise ?? FINGER_PULL.raise
  return Number.isFinite(+r) && +r > 0 ? +r : 0
}
function withFingerPull(res, structure, params, cantos) {
  const raise = fingerPullRaise(structure)
  const base = raise && res.pieces.find((p) => p.name === 'Base')
  if (!base) return res
  const T = params.thickness
  base.box.cy += raise
  // Puertas embutidas: la base subida quedaría metida en la puerta → se acorta.
  if ({ ...FRONT_DEFAULTS, ...(structure.front || {}) }.mount === 'inside') {
    const cut = T + 2
    base.box.sz -= cut
    base.box.cz -= cut / 2
    base.dimensions.depth = round1(base.dimensions.depth - cut)
  }
  const front = base.box.cz + base.box.sz / 2
  const faja = new Piece({
    name: 'Faja inferior', type: 'panel',
    dimensions: { width: base.box.sx, height: raise, depth: T },
    material_id: base.material_id, grain_direction: 'horizontal',
    box: { sx: base.box.sx, sy: raise, sz: T, cx: base.box.cx, cy: base.box.cy - base.box.sy / 2 - raise / 2, cz: front - FINGER_PULL.setback - T / 2 }
  })
  return { ...res, pieces: [...res.pieces, ...applyOverrides([faja], structure, cantos)] }
}

export function generateModule(template, params, clearances = DEFAULT_CLEARANCES, cantos = {}) {
  return withFingerPull(generateModuleRaw(template, params, clearances, cantos), template.structure || {}, params, cantos)
}

function generateModuleRaw(template, params, clearances = DEFAULT_CLEARANCES, cantos = {}) {
  const st = template.structure || {}
  const lg = legsOf(st)
  if (lg && !st.single && !st.island && !st.countertop && !st.plinth_frame && params.height - lg.height >= 200) {
    return withLegs(template, params, clearances, cantos, lg)
  }
  const cl = claddingOf(st, params)
  if (!cl || st.single || st.table || st.island || st.countertop || st.plinth_frame || st.corner) {
    return generateModuleBody(template, params, clearances, cantos)
  }
  const t = cl.thickness
  const tl = cl.left ? t : 0, tr = cl.right ? t : 0, tt = cl.top ? t : 0, tb = cl.bottom ? t : 0
  const { width: W, height: H, depth: D } = params
  const bodyW = W - tl - tr, bodyH = H - tt - tb
  if (bodyW < 100 || bodyH < 100) return generateModuleBody(template, params, clearances, cantos)
  const res = generateModuleBody({ ...template, structure: { ...st, cladding: undefined } }, { ...params, width: bodyW, height: bodyH }, clearances, cantos)
  for (const p of res.pieces) {
    if (p.box) p.box = { ...p.box, cx: p.box.cx + tl, cy: p.box.cy + tb }
    if (p.hinge_ref) p.hinge_ref = { ...p.hinge_ref, ...(p.hinge_ref.cx != null ? { cx: p.hinge_ref.cx + tl } : {}), ...(p.hinge_ref.cy != null ? { cy: p.hinge_ref.cy + tb } : {}) }
  }
  for (const c of res.compartments) {
    if (c.space) c.space = { ...c.space, ...(c.space.x != null ? { x: c.space.x + tl } : {}), y: (c.space.y || 0) + tb }
  }
  // Hasta dónde llega de fondo: la cara de los frentes (puertas/cajones por fuera) o el cuerpo.
  const fronts = res.pieces.filter((p) => (p.type === 'door' || p.type === 'drawer_front') && p.box)
  const zFront = cl.front === 'doors' && fronts.length ? Math.max(D, ...fronts.map((p) => p.box.cz + p.box.sz / 2)) : D
  const depth = round1(zFront)
  const mk = (name, w, h, d, box, grain) => new Piece({
    name, type: 'panel', material_id: cl.material_id, grain_direction: grain,
    dimensions: { width: round1(w), height: round1(h), depth: round1(d) }, box
  })
  const out = []
  if (cl.left) out.push(mk('Recubrimiento izquierdo', t, H, depth, { sx: t, sy: H, sz: depth, cx: t / 2, cy: H / 2, cz: depth / 2 }, 'vertical'))
  if (cl.right) out.push(mk('Recubrimiento derecho', t, H, depth, { sx: t, sy: H, sz: depth, cx: W - t / 2, cy: H / 2, cz: depth / 2 }, 'vertical'))
  if (cl.top) out.push(mk('Recubrimiento superior', bodyW, t, depth, { sx: bodyW, sy: t, sz: depth, cx: tl + bodyW / 2, cy: H - t / 2, cz: depth / 2 }, 'horizontal'))
  if (cl.bottom) out.push(mk('Recubrimiento inferior', bodyW, t, depth, { sx: bodyW, sy: t, sz: depth, cx: tl + bodyW / 2, cy: t / 2, cz: depth / 2 }, 'horizontal'))
  for (const p of out) p.cladding = true
  // Se fija desde adentro del mueble: 4 tornillos cortos por cara del cuerpo que toca.
  const T = +params.thickness || 18
  const screwsInto = (bodyName, normal, into) => {
    const b = res.pieces.find((p) => p.name === bodyName && p.box)
    if (!b) return
    const along = normal[0] ? ['y', 'z'] : ['x', 'z']
    const size = { x: b.box.sx, y: b.box.sy, z: b.box.sz }
    const pts = []
    for (const f1 of [0.2, 0.8]) for (const f2 of [0.25, 0.75]) {
      const pos = { x: 0, y: 0, z: 0 }
      pos[along[0]] = round1((f1 - 0.5) * size[along[0]])
      pos[along[1]] = round1((f2 - 0.5) * size[along[1]])
      const ax = normal[0] ? 'x' : 'y'
      pos[ax] = round1(-Math.sign(normal[0] || normal[1]) * (T / 2))
      pts.push({ type: 'screw', diameter: 4, length: Math.round(T + t * 0.7), into, normal: normal.map((v) => -v), pos })
    }
    b.machining = [...(b.machining || []), ...pts]
  }
  if (cl.left) screwsInto('Lateral izquierdo', [-1, 0, 0], 'Recubrimiento izquierdo')
  if (cl.right) screwsInto('Lateral derecho', [1, 0, 0], 'Recubrimiento derecho')
  if (cl.top) screwsInto('Tapa', [0, 1, 0], 'Recubrimiento superior')
  if (cl.bottom) screwsInto('Base', [0, -1, 0], 'Recubrimiento inferior')
  return { pieces: [...res.pieces, ...applyOverrides(out, st, cantos)], compartments: res.compartments }
}

function generateModuleBody(template, params, clearances = DEFAULT_CLEARANCES, cantos = {}) {
  const ip = innerPlinth(template.structure)
  const { single, plinth_frame, countertop, table, island, corner } = template.structure || {}
  if (!ip || single || plinth_frame || countertop || table || island || corner || params.height - ip.height < 300) {
    const r = generateModuleCore(template, params, clearances, cantos)
    if (!single) jointScrews(r.pieces) // dónde va cada tornillo de armado
    return r
  }
  const ph = ip.height
  const { width: W, height: H, depth: D, thickness: T } = params
  const material = params.material_id || 'MEL-BLA-18'
  // Cuerpo con el alto que queda arriba del zócalo, levantado `ph`.
  const res = generateModuleCore({ ...template, structure: { ...template.structure, inner_plinth: undefined } }, { ...params, height: H - ph }, clearances, cantos)
  for (const p of res.pieces) {
    if (p.box) p.box = { ...p.box, cy: p.box.cy + ph }
    if (p.hinge_ref?.cy != null) p.hinge_ref = { ...p.hinge_ref, cy: p.hinge_ref.cy + ph }
    // Laterales hasta el piso (tapan el zócalo de los costados).
    if (p.name === 'Lateral izquierdo' || p.name === 'Lateral derecho') {
      p.dimensions = { ...p.dimensions, height: H }
      p.box = { ...p.box, sy: H, cy: H / 2 }
      p.machining = (p.machining || []).map((m) => (m.type === 'hinge_plate' ? { ...m, y: round1(m.y + ph) } : m))
    }
  }
  for (const c of res.compartments) if (c.space) c.space = { ...c.space, y: c.space.y + ph }
  // Zócalo armado como un bastidor: frente y fondo cubren todo el ancho interior (entre
  // los laterales del mueble); sus laterales propios y los travesaños van entre el
  // frente y el fondo. Se arma por dentro: el frente NO se atornilla por delante (se
  // fija desde arriba con la base del mueble); el fondo sí, por detrás, a cada lateral
  // y travesaño. Los tornillos quedan marcados (machining 'screw') en el fondo del
  // zócalo y en la base del mueble.
  const innerW = W - 2 * T
  const depthF = D - ip.setback // del fondo del mueble a la cara del frente del zócalo
  const inner = depthF - 2 * T // laterales y travesaños: entre frente y fondo
  const span = innerW - 2 * T // entre los laterales del zócalo
  const slats = ip.slats ?? Math.max(0, Math.ceil(span / 600) - 1)
  const board = (name, w, cx, cz, alongZ, extra = {}) => new Piece({
    name, type: 'panel', material_id: material, grain_direction: 'horizontal',
    dimensions: { width: round1(w), height: ph, depth: T }, ...extra,
    box: alongZ ? { sx: T, sy: ph, sz: round1(w), cx, cy: ph / 2, cz } : { sx: round1(w), sy: ph, sz: T, cx, cy: ph / 2, cz }
  })
  const ribsX = [T + T / 2, W - T - T / 2] // laterales del zócalo
  for (let i = 1; i <= slats; i++) ribsX.push(round1(2 * T + (span * i) / (slats + 1)))
  const front = board('Zócalo frontal', innerW, W / 2, depthF - T / 2, false, { edge_banding: ['top'] })
  const back = board('Zócalo trasero', innerW, W / 2, T / 2, false)
  const sides = [board('Lateral zócalo izquierdo', inner, ribsX[0], T + inner / 2, true), board('Lateral zócalo derecho', inner, ribsX[1], T + inner / 2, true)]
  const trav = ribsX.slice(2).map((x, i) => board(`Travesaño zócalo ${i + 1}`, inner, x, T + inner / 2, true))
  // Tornillos del fondo del zócalo: 2 por lateral/travesaño, entrando por detrás.
  const screw = (piece, wx, wy, wz, normal, into) => ({
    type: 'screw', diameter: 4, length: 50, into, normal,
    pos: { x: round1(wx - piece.box.cx), y: round1(wy - piece.box.cy), z: round1(wz - piece.box.cz) }
  })
  back.machining = ribsX.flatMap((x) => [0.28, 0.72].map((f) => screw(back, x, ph * f, 0, [0, 0, -1], 'lateral / travesaño del zócalo')))
  // Base del mueble: tornillos desde arriba al canto del frente (cada ~30 cm) y a cada
  // lateral/travesaño (2 por pieza).
  const base = res.pieces.find((p) => p.name === 'Base')
  if (base?.box) {
    const top = base.box.cy + base.box.sy / 2
    const nF = Math.max(2, Math.round(innerW / 300) + 1)
    const fx = Array.from({ length: nF }, (_, k) => T + 40 + ((innerW - 80) * k) / (nF - 1))
    base.machining = [
      ...(base.machining || []),
      ...fx.map((x) => screw(base, x, top, depthF - T / 2, [0, 1, 0], 'frente del zócalo')),
      ...ribsX.flatMap((x) => [0.25, 0.75].map((f) => screw(base, x, top, T + inner * f, [0, 1, 0], 'lateral / travesaño del zócalo')))
    ]
  }
  const plinthPieces = [front, back, ...sides, ...trav]
  const extra = applyOverrides(plinthPieces, template.structure, cantos)
  const pieces = jointScrews([...res.pieces, ...extra])
  return { pieces, compartments: res.compartments }
}

function generateModuleCore(template, params, clearances = DEFAULT_CLEARANCES, cantos = {}) {
  const structure = template.structure
  const { width: W, height: H, depth: D, thickness: T } = params
  const material = params.material_id || 'MEL-BLA-18'

  // "Crear desde 0": pieza suelta con medidas libres (depth = espesor de la placa)
  if (structure.single) {
    const piece = new Piece({
      name: 'Pieza', type: 'panel',
      dimensions: { width: W, height: H, depth: D },
      material_id: material,
      box: { sx: W, sy: H, sz: D, cx: W / 2, cy: H / 2, cz: D / 2 }
    })
    // Corte en ángulo (bisel real) en los extremos de alto, para uniones tipo
    // marco/moldura (90° = corte recto, sin bisel; 45° = medio ángulo clásico)
    piece.cutAngleStart = clampCutAngle(structure.cut_angle_start ?? 90)
    piece.cutAngleEnd = clampCutAngle(structure.cut_angle_end ?? 90)
    const pieces = applyOverrides([piece], structure, cantos)
    return { pieces, compartments: [] }
  }

  // Zócalo armado (como un mueble): frente, fondo (opcional), laterales y
  // listones intermedios para apoyar los módulos. Ancho = largo, Alto = altura
  // del zócalo, Profundidad = fondo total.
  if (structure.plinth_frame) {
    const pf = { slats: 2, back: true, ...structure.plinth_frame }
    const n = Math.max(0, Math.min(20, Math.round(pf.slats || 0)))
    const inner = Math.max(10, D - (pf.back ? 2 : 1) * T)
    const z0 = pf.back ? T : 0
    const pieces = []
    const board = (name, w, cx, cz, alongZ) => new Piece({
      name, type: 'panel', material_id: material, grain_direction: 'horizontal',
      dimensions: { width: w, height: H, depth: T }, edge_banding: name.startsWith('Frente') ? ['top'] : [],
      box: alongZ ? { sx: T, sy: H, sz: w, cx, cy: H / 2, cz } : { sx: w, sy: H, sz: T, cx, cy: H / 2, cz }
    })
    pieces.push(board('Frente zócalo', W, W / 2, D - T / 2))
    if (pf.back) pieces.push(board('Fondo zócalo', W, W / 2, T / 2))
    pieces.push(board('Lateral zócalo izquierdo', inner, T / 2, z0 + inner / 2, true))
    pieces.push(board('Lateral zócalo derecho', inner, W - T / 2, z0 + inner / 2, true))
    for (let i = 1; i <= n; i++) {
      const cx = T + ((W - 2 * T) * i) / (n + 1)
      pieces.push(board(`Listón zócalo ${i}`, inner, cx, z0 + inner / 2, true))
    }
    return { pieces: applyOverrides(pieces, structure, cantos), compartments: [] }
  }

  // Mesada de cocina (tramo): una sola pieza de granito o de placa. Ancho = largo
  // del tramo, Alto = espesor, Profundidad = fondo. Con calado de anafe/pileta en el nombre.
  if (structure.countertop) {
    const ct = structure.countertop
    const stone = (ct.top || 'granite') === 'granite'
    const cut = [ct.cooktop_cut && `calado anafe ${ct.cooktop_cut}`, ct.sink_cut && `calado pileta ${ct.sink_cut}`].filter(Boolean).join(', ')
    const name = (stone ? 'Mesada de granito' : 'Mesada') + (cut ? ` (${cut})` : '')
    const piece = new Piece({
      name, type: stone ? 'stone_top' : 'panel', material_id: stone ? null : material,
      dimensions: { width: W, height: D, depth: H }, grain_direction: stone ? null : 'horizontal',
      custom_color: stone ? (ct.color || '#3b3b3b') : null,
      box: { sx: W, sy: H, sz: D, cx: W / 2, cy: H / 2, cz: D / 2 }
    })
    return { pieces: applyOverrides([piece], structure, cantos), compartments: [] }
  }

  // Isla de cocina: mesada + base (mueble, hierro o cascada) + extras
  if (structure.island) {
    return generateIsland(structure, params, clearances, material, cantos)
  }

  // Mesa: tapa + patas (madera, caño cuadrado o caño redondo de hierro)
  if (structure.table) {
    return generateTable(structure, params, material, cantos)
  }

  // Esquinero en L: geometría propia (dos brazos a 90°)
  if (structure.corner) {
    return generateCorner(structure, params, clearances, material, cantos)
  }

  const hasBack = ['grooved', 'inside', 'outside'].includes(structure.back)
  const recessMm = structure.french_cleat?.enabled ? (structure.french_cleat.recess || 15) : 0
  const backTh = backBoard(structure).thickness
  const occupied = occupiedBackDepth(structure.back, T, recessMm, backTh)
  const pieces = []
  // Escritorio (spec usuario): sin base inferior, tapa interna o sobre el mueble, faja trasera.
  // Con la tapa por encima, las patas (laterales) pueden entrar `leg_inset` mm desde
  // los extremos de la tapa; la faja y la cajonera se ajustan al ancho entre patas.
  const isDesk = !!structure.desk
  const topOutside = isDesk && structure.top_mount === 'outside'
  const legInset = topOutside ? Math.max(0, Math.min(+structure.leg_inset || 0, W / 2 - T - 100)) : 0
  const innerW = W - 2 * T - 2 * legInset
  const innerH = H - 2 * T
  // Con puerta interior (embutida), la puerta cerrada ocupa los últimos T mm de
  // profundidad (ver frontCz más abajo) — si el estante llegara hasta el borde
  // delantero, chocaría contra la puerta. Se retira al menos 25mm (o el espesor
  // de la puerta si fuera mayor) para dejarle lugar. Las corredizas necesitan
  // todavía más: el riel (una vía por hoja, ver slidingLayout) más una luz.
  const compType = structure.compartment?.type || 'open'
  const slidingCount = compType === 'sliding_doors' ? (structure.compartment.count || 2) : 0
  const slideLay = slidingCount ? slidingLayout(structure, params, slidingCount) : null
  const frontMount = { ...FRONT_DEFAULTS, ...(structure.front || {}) }.mount
  const doorClearance =
    compType === 'doors' && frontMount === 'inside' ? Math.max(T, 25)
    : slideLay ? slideLay.railDepth + SLIDE_SHELF_GAP
    : 0
  const shelfDepth = (D - occupied) - Math.max(doorClearance, structure.space_tree ? spaceDoorShelfClearance(structure.space_doors, T) : 0)
  const grooves = structure.back === 'grooved'
    ? [{ type: 'groove', from_edge: BACK_GROOVE.from_edge + recessMm, width: Math.max(BACK_GROOVE.width, backTh), depth: BACK_GROOVE.depth, axis: 'z' }]
    : []

  const sideH = topOutside ? H - T : H

  for (const [name, cx] of [['Lateral izquierdo', legInset + T / 2], ['Lateral derecho', W - legInset - T / 2]]) {
    pieces.push(new Piece({
      name, type: 'panel',
      dimensions: { width: T, height: sideH, depth: D },
      material_id: material,
      box: { sx: T, sy: sideH, sz: D, cx, cy: sideH / 2, cz: D / 2 },
      edge_banding: ['front'], machining: grooves
    }))
  }

  if (isDesk) {
    // Tapa: entre laterales o cubriendo todo el largo por encima
    const topW = topOutside ? W : innerW
    pieces.push(new Piece({
      name: 'Tapa', type: 'panel',
      dimensions: { width: topW, height: T, depth: D },
      material_id: material, grain_direction: 'horizontal',
      box: { sx: topW, sy: T, sz: D, cx: W / 2, cy: H - T / 2, cz: D / 2 },
      edge_banding: ['front'], machining: grooves
    }))
    // Faja/pollera trasera: % de la altura × ancho entre patas. `faja_setback` =
    // distancia del canto trasero de la tapa a la cara de atrás de la faja (sin
    // dato: como siempre, centro a 30mm del canto).
    const fajaRatio = structure.faja ?? 0.4
    if (fajaRatio > 0) {
      const fh = round1(H * fajaRatio)
      const setback = fajaSetback(structure, T, D)
      pieces.push(new Piece({
        name: 'Faja trasera', type: 'panel',
        dimensions: { width: innerW, height: fh, depth: T },
        material_id: material, grain_direction: 'horizontal',
        box: { sx: innerW, sy: fh, sz: T, cx: W / 2, cy: H - T - fh / 2, cz: setback + T / 2 }
      }))
    }
  } else {
    // Bajos de cocina (structure.top 'rails'): sin tapa, dos fajas arriba (adelante y
    // atrás) para fijar la mesada o la bacha; la de adelante acostada o parada.
    const rails = topRailsOf(structure)
    for (const [name, cy] of rails ? [['Base', T / 2]] : [['Base', T / 2], ['Tapa', H - T / 2]]) {
      pieces.push(new Piece({
        name, type: 'panel',
        dimensions: { width: innerW, height: T, depth: D },
        material_id: material, grain_direction: 'horizontal',
        box: { sx: innerW, sy: T, sz: D, cx: W / 2, cy, cz: D / 2 },
        edge_banding: ['front'], machining: grooves
      }))
    }
    if (rails) {
      const rw = Math.min(rails.width, D / 3)
      const frontInside = frontMount === 'inside'
      pieces.push(rails.front === 'vertical'
        ? new Piece({
          name: 'Faja delantera', type: 'panel',
          dimensions: { width: innerW, height: rw, depth: T },
          material_id: material, grain_direction: 'horizontal',
          box: { sx: innerW, sy: rw, sz: T, cx: W / 2, cy: H - rw / 2, cz: frontInside ? D - T - T / 2 : D - T / 2 },
          edge_banding: ['top']
        })
        : new Piece({
          name: 'Faja delantera', type: 'panel',
          dimensions: { width: innerW, height: T, depth: rw },
          material_id: material, grain_direction: 'horizontal',
          box: { sx: innerW, sy: T, sz: rw, cx: W / 2, cy: H - T / 2, cz: D - rw / 2 },
          edge_banding: ['front']
        }))
      pieces.push(new Piece({
        name: 'Faja trasera', type: 'panel',
        dimensions: { width: innerW, height: T, depth: rw },
        material_id: material, grain_direction: 'horizontal',
        box: { sx: innerW, sy: T, sz: rw, cx: W / 2, cy: H - T / 2, cz: rw / 2 },
        machining: grooves
      }))
      // Las fajas van atornilladas a los laterales como la tapa (BOM: confirmat).
      for (const p of pieces.slice(-2)) p.top_rail = true
    }
  }

  if (hasBack) {
    const back = backPanelBox(structure.back, params, recessMm, backTh)
    // Fondo semiabierto arriba (torre de horno/microondas): queda `back_vent` mm sin
    // fondo debajo de la tapa para que salga el calor.
    const vent = Math.max(0, Math.min(+structure.back_vent || 0, back.height - 100))
    const backH = round1(back.height - vent)
    const backPiece = new Piece({
      name: 'Fondo', type: 'back',
      dimensions: { width: back.width, height: backH, depth: back.thickness },
      material_id: backBoard(structure).material,
      box: {
        sx: back.width, sy: backH, sz: back.thickness,
        cx: W / 2, cy: H / 2 - vent / 2, cz: back.cz
      }
    })
    if (vent) backPiece.back_vent = vent
    pieces.push(backPiece)
    // Anclaje francés (spec 2026-09-11 §4): 2 piezas de 45° en el bolsillo
    // trasero. El corte real (45°) es visual, se aplica en ThreeViewer.vue —
    // acá solo se posiciona la caja (box) de cada listón.
    if (structure.french_cleat?.enabled) {
      const cl = frenchCleatBoxes(structure.back, params, recessMm, backTh)
      const cleatMaterial = material
      for (const [side, pos] of [['wall', cl.wall], ['module', cl.module]]) {
        const cleat = new Piece({
          name: side === 'wall' ? 'Listón anclaje francés (pared)' : 'Listón anclaje francés (mueble)',
          type: 'french_cleat',
          dimensions: { width: cl.length, height: cl.stripWidth, depth: cl.thickness },
          material_id: cleatMaterial,
          box: { sx: cl.length, sy: cl.stripWidth, sz: cl.thickness, cx: cl.cx, cy: cl.cy, cz: pos.cz }
        })
        cleat.cleat_side = side
        pieces.push(cleat)
      }
    }
  }

  // Parante central: todo mueble de placar/estantería de más de 800mm de ancho
  // necesita un divisor de piso a techo en el medio para no combarse — cada
  // lado se arma con su propio juego de estantes internos. Es una pieza
  // ESTRUCTURAL, independiente de cómo se organicen los estantes/divisores
  // internos (sigue apareciendo aunque el mueble use space_tree).
  const isWide = !isDesk && W > 800
  if (isWide) {
    pieces.push(new Piece({
      name: 'Parante central', type: 'panel',
      dimensions: { width: T, height: innerH, depth: shelfDepth },
      material_id: material,
      box: { sx: T, sy: innerH, sz: shelfDepth, cx: W / 2, cy: T + innerH / 2, cz: occupied + shelfDepth / 2 },
      edge_banding: ['front']
    }))
  }

  if (structure.space_tree) {
    // Mueble "graduado" al modelo de espacios seleccionables: el árbol manda,
    // structure.shelves queda sin efecto para este mueble.
    const innerBox = { x: T, y: T, width: innerW, height: innerH }
    const { pieces: splits } = layoutSpaceTree(structure.space_tree, innerBox, T)
    splits.forEach((s) => {
      const range = s.orientation === 'h'
        ? { start: s.parentBox.y, size: s.parentBox.height }
        : { start: s.parentBox.x, size: s.parentBox.width }
      let piece
      if (s.orientation === 'h') {
        piece = new Piece({
          // El nombre lleva el path (único por nodo) entre paréntesis para no
          // colisionar NUNCA con los nombres del camino legado ("Estante 3",
          // entero plano), que indexan structure.removed / banding_overrides /
          // shape_overrides — una colisión hacía desaparecer la pieza nueva.
          name: `Estante (${s.path.join('.')})`, type: 'shelf',
          dimensions: { width: s.box.width, height: T, depth: shelfDepth },
          material_id: material, grain_direction: 'horizontal',
          box: { sx: s.box.width, sy: T, sz: shelfDepth, cx: s.box.x + s.box.width / 2, cy: s.box.y, cz: occupied + shelfDepth / 2 },
          edge_banding: ['front']
        })
      } else {
        piece = new Piece({
          name: `Divisor (${s.path.join('.')})`, type: 'panel',
          dimensions: { width: T, height: s.box.height, depth: shelfDepth },
          material_id: material,
          box: { sx: T, sy: s.box.height, sz: shelfDepth, cx: s.box.x, cy: s.box.y + s.box.height / 2, cz: occupied + shelfDepth / 2 },
          edge_banding: ['front']
        })
      }
      piece.space_path = s.path
      piece.space_range = range
      pieces.push(piece)
    })
  } else {
    const shelfCount = structure.shelves || 0
    if (shelfCount > 0) {
      const ys = distributeShelves(T, innerH, shelfCount, T)
      if (isWide) {
        const halfInnerW = round1(W / 2 - 1.5 * T)
        const leftCx = round1(T + halfInnerW / 2)
        const rightCx = round1(W - T - halfInnerW / 2)
        let n = 0
        ys.forEach((cy) => {
          for (const cx of [leftCx, rightCx]) {
            pieces.push(new Piece({
              name: `Estante ${++n}`, type: 'shelf',
              dimensions: { width: halfInnerW, height: T, depth: shelfDepth },
              material_id: material, grain_direction: 'horizontal',
              box: { sx: halfInnerW, sy: T, sz: shelfDepth, cx, cy, cz: occupied + shelfDepth / 2 },
              edge_banding: ['front']
            }))
          }
        })
      } else {
        ys.forEach((cy, i) => {
          pieces.push(new Piece({
            name: `Estante ${i + 1}`, type: 'shelf',
            dimensions: { width: innerW, height: T, depth: shelfDepth },
            material_id: material, grain_direction: 'horizontal',
            box: { sx: innerW, sy: T, sz: shelfDepth, cx: W / 2, cy, cz: occupied + shelfDepth / 2 },
            edge_banding: ['front']
          }))
        })
      }
    }
  }

  const comp = new Compartment({
    type: structure.compartment?.type || 'open',
    count: structure.compartment?.count || 0,
    space: { x: T, y: T, z: 0, width: innerW, height: innerH, depth: D }
  })

  const area = frontArea(structure, params, clearances)
  const frontCz = area.front.mount === 'outside' ? D + T / 2 : D - T / 2
  const handleCfg = { type: 'barra', size: 128, position: 'auto', ...(area.front.handle || {}) }

  if (comp.type === 'doors') {
    const n = comp.count
    const physW = round1((area.w - (n - 1) * clearances.door_door) / n)
    const physH = round1(area.h)
    for (let i = 0; i < n; i++) {
      const cx = area.x0 + i * (physW + clearances.door_door) + physW / 2
      const door = new Piece({
        name: n > 1 ? `Puerta ${i + 1}` : 'Puerta', type: 'door',
        dimensions: { width: physW, height: physH, depth: T },
        material_id: material,
        box: { sx: physW, sy: physH, sz: T, cx, cy: area.y0 + physH / 2, cz: frontCz }
      })
      // Abatible: bisagra arriba (se levanta) o abajo (cae hacia adelante), en todas las hojas.
      const flap = structure.door_hinge === 'top' || structure.door_hinge === 'bottom'
      door.hinge = flap ? structure.door_hinge
        : n === 1 ? (structure.door_hinge === 'right' ? 'right' : 'left')
        : (i < n / 2 ? 'left' : 'right')
      applyHinges(door, structure, area.front, T)
      pieces.push(door)
      const handle = makeHandle(door, { ...handleCfg, wall: structure.mount === 'wall' }, T)
      if (handle) pieces.push(handle)
      if (door.handle_profile_cut) applyHinges(door, structure, area.front, T) // con el alto ya recortado
    }
    addHingePlateHoles(pieces, T, structure.removed)
  } else if (comp.type === 'sliding_doors') {
    // 2 o 3 hojas DENTRO del hueco (entre laterales, base y tapa) que se solapan y
    // corren cada una en su vía del riel: vías separadas por espesor + luz (ver
    // slidingLayout). Riel inferior sobre la base y riel superior bajo la tapa (la
    // terminación de arriba: tapa la parte alta de las hojas).
    const L = slideLay
    const n = slidingCount
    const physW = round1(L.doorW)
    const physH = round1(L.doorH)
    const slideDistance = round1(L.doorW - L.overlap)
    for (const [name, sy, cy] of [
      ['Riel inferior corrediza', L.bottomRailH, T + L.bottomRailH / 2],
      ['Riel superior corrediza', L.topRailH, H - T - L.topRailH / 2]
    ]) {
      pieces.push(new Piece({
        name, type: 'slide_rail',
        dimensions: { width: round1(L.innerW), height: sy, depth: round1(L.railDepth) },
        material_id: null,
        box: { sx: round1(L.innerW), sy, sz: round1(L.railDepth), cx: W / 2, cy, cz: round1(D - L.railDepth / 2) }
      }))
    }
    // Tirador por defecto: perfil U/gola vertical (uso estándar en corredizas);
    // configurable a barra/botón/uñera/ninguno vía structure.front.handle.type
    const handleCfgSlide = { type: 'gola_vertical', width: 32, position: 'auto', ...(area.front.handle || {}) }
    for (let i = 0; i < n; i++) {
      const left = L.x0 + i * (L.doorW - L.overlap)
      const cx = round1(left + L.doorW / 2)
      const door = new Piece({
        name: `Puerta corrediza ${i + 1}`, type: 'door',
        dimensions: { width: physW, height: physH, depth: T },
        material_id: material,
        box: { sx: physW, sy: physH, sz: T, cx, cy: round1(L.y0 + L.doorH / 2), cz: round1(L.trackCz(i)) }
      })
      door.sliding = true
      door.slideDistance = slideDistance
      // El tirador va en el borde EXTERIOR de cada hoja (el lado libre, pegado
      // al lateral del mueble) — nunca en el borde donde se solapa con la otra
      // puerta, que quedaría escondido en el medio.
      const grabEdge = i < n / 2 ? 'left' : 'right'
      door.handleEdge = grabEdge
      door.hinge = grabEdge === 'right' ? 'left' : 'right'
      pieces.push(door)
      const handle = makeHandle(door, handleCfgSlide, T)
      if (handle) {
        handle.sliding = true // se desliza junto con su puerta, no gira
        handle.slideDistance = slideDistance
        pieces.push(handle)
      }
    }
  } else if (comp.type === 'drawers') {
    const n = comp.count
    const topRails = topRailsOf(structure)
    // Push open: el cajón se abre presionando el frente -> sin tirador.
    // Guía oculta con expulsor: también se abre presionando (sin tirador).
    const pushOpen = !!structure.drawer_push_open || (structure.drawer_slide === 'under' && structure.drawer_slide_close === 'push')
    // Corte a 45°: el canto superior del frente va biselado por detrás (en todo
    // su espesor) y hace de agarre -> tampoco lleva tirador. Entre frentes se deja
    // lugar para meter los dedos (20mm por defecto) y detrás de cada separación va
    // un travesaño que tapa la vista hacia adentro del mueble.
    const bevelGrip = !pushOpen && !!structure.drawer_bevel
    const bevelSize = T
    // Medida libre (el panel la acota a 5–80mm); acá se vuelve a acotar por si llega
    // un valor raro de un proyecto guardado.
    const fgap = bevelGrip ? Math.max(MIN_DRAWER_GAP, Math.min(80, +structure.drawer_bevel_gap || DRAWER_FINGER_GAP)) : Math.max(MIN_DRAWER_GAP, +clearances.front_top || 0)
    const boxGap = structure.drawer_box_gap ?? DRAWER_BOX_GAP
    const railGap = Number.isFinite(parseFloat(structure.drawer_rail_gap)) ? Math.max(0, parseFloat(structure.drawer_rail_gap)) : DRAWER_RAIL_GAP
    const railLap = Number.isFinite(parseFloat(structure.drawer_rail_lap)) ? Math.max(0, parseFloat(structure.drawer_rail_lap)) : DRAWER_RAIL_LAP
    const railTopLap = Number.isFinite(parseFloat(structure.drawer_rail_top_lap)) ? Math.max(0, Math.min(30, parseFloat(structure.drawer_rail_top_lap))) : RAIL_LAP
    const firstGap = structure.drawer_first_gap === 'auto' ? null
      : Number.isFinite(parseFloat(structure.drawer_first_gap)) ? Math.max(0, parseFloat(structure.drawer_first_gap)) : DRAWER_FIRST_GAP
    const weights = drawerWeights(structure.drawer_heights, n)
    // Altos de los frentes en mm enteros (lo que sobra, de a 1mm desde abajo).
    const frontHs = splitWhole(area.h - (n - 1) * fgap, weights)
    const fys = []
    for (let i = 0, y = area.y0; i < n; i++) { fys.push(y); y += frontHs[i] + fgap }
    // Travesaños (solo con corte a 45°), entre el frente i y el i+1: tapan desde
    // railLap mm por debajo de la parte BAJA del corte a 45° del frente de abajo
    // (no desde la punta: ahí el bisel deja ver hacia adentro) hasta railTopLap mm por
    // encima del borde de abajo del frente de arriba.
    const rails = []
    if (bevelGrip) {
      for (let i = 0; i < n - 1; i++) {
        const lowerTop = fys[i] + frontHs[i]
        rails.push({ y0: lowerTop - bevelSize - railLap, y1: fys[i + 1] + railTopLap })
      }
    }
    const physW = round1(area.w)
    // Holgura por guía telescópica lateral: 13mm por lado (elegible 12/13)
    // La caja del cajón SIEMPRE queda dentro del módulo; el largo es elegible
    const boxFrontZ = (area.front.mount === 'outside' ? D : D - T) - 2
    let boxDepth = structure.drawer_depth || (D - clearances.drawer_back - occupied - 10)
    boxDepth = Math.max(100, Math.min(boxDepth, boxFrontZ - 5))
    const SL = slideSetup(structure, boxDepth)
    boxDepth = SL.boxDepth
    const bottom = drawerBottomMode(structure, drawerBottomBoard(structure, material, T).thickness)
    for (let i = 0; i < n; i++) {
      const fy = fys[i]
      const physH = frontHs[i]
      const front = new Piece({
        name: `Frente cajón ${i + 1}`, type: 'drawer_front',
        dimensions: { width: physW, height: physH, depth: T },
        material_id: material,
        box: { sx: physW, sy: physH, sz: T, cx: W / 2, cy: fy + physH / 2, cz: frontCz }
      })
      front.drawer_index = i + 1
      if (pushOpen) front.push_open = true
      if (bevelGrip) front.edge_bevel = { edge: 'top', size: bevelSize }
      pieces.push(front)
      // El calado es el agarre del frente: vale aunque haya quedado marcado push open.
      const handle = bevelGrip || (pushOpen && handleCfg.type !== 'calado') ? null : makeHandle(front, handleCfg, T)
      if (handle) pieces.push(handle)
      const boxW = innerW - 2 * SL.gap - SL.fit
      // Caja del cajón: dentro de la franja de su frente recortada al interior del
      // cuerpo, a boxGap de base/tapa; con travesaños, a railGap de cada travesaño.
      const slot = drawerBoxSlot(fy, physH, T, H - T)
      const slotH = slot.y1 - slot.y0
      let boxTop = rails[i] ? rails[i].y0 - railGap : slot.y1 - boxGap
      // Bajo de cocina con fajas: la caja queda al menos 15 mm debajo de ellas
      // (de la cara de abajo de la faja acostada, o del borde de abajo de la parada).
      if (topRails) boxTop = Math.min(boxTop, (topRails.front === 'vertical' ? H - Math.min(topRails.width, D / 3) : H - T) - DRAWER_RAIL_CLEAR)
      let boxBottom = rails[i - 1] ? rails[i - 1].y1 + railGap : slot.y0 + boxGap
      // Cajón de abajo: si se eligió, su caja arranca a `drawer_first_gap` mm de la
      // cara de arriba de la base (ej. el ancho de un retazo usado de taco para
      // montar la guía). Siempre deja al menos 60mm de caja.
      if (i === 0 && firstGap != null) boxBottom = Math.min(T + firstGap, boxTop - 60)
      // Fondo por fuera elevado: la caja (con su fondo debajo) arranca más arriba.
      const raise = drawerRaise(structure)
      if (raise) boxBottom = Math.min(Math.max(boxBottom, fy + raise + drawerBottomBoard(structure, material, T).thickness), boxTop - 60)
      // Alto de la caja en mm enteros (el sobrante queda arriba, como luz).
      let bh = Math.max(Math.floor(boxTop - boxBottom + 1e-6), 60)
      let boxCy = boxBottom + bh / 2
      // Cubertero: es OTRO cajón, independiente, dentro del cuerpo del mueble y
      // ENCIMA del cajón de este frente, con sus propias guías telescópicas
      // fijadas a los laterales del mueble (misma holgura 12/13 mm). No lleva
      // frente propio: el frente de este cajón es una sola tapa que cubre los dos
      // y lo muestra simbólicamente como uno solo.
      let cutlery = null
      if (structure.drawer_cutlery && i === n - 1) {
        const cutH = Math.round(Math.min(110, slotH * 0.4))
        const mainH = Math.floor(boxTop - boxBottom - 6 - cutH + 1e-6)
        if (cutH >= 45 && mainH >= 60) {
          bh = mainH
          boxCy = boxBottom + mainH / 2 // el cajón de este frente queda ABAJO
          cutlery = { h: cutH, cy: boxTop - cutH / 2 } // el cubertero, arriba
        }
      }
      pieces.push(...drawerParts({
        idx: i + 1, boxW, bh, boxDepth,
        cx: W / 2, cy: boxCy, boxFrontZ, T, material, bottom,
        bottomBoard: drawerBottomBoard(structure, material, T)
      }))
      pieces.push(...slidePieces({ idx: i + 1, boxW, bh, cx: W / 2, cy: boxCy, boxFrontZ, T, SL }))
      if (cutlery) {
        const cutParts = drawerParts({
          idx: i + 1, boxW, bh: cutlery.h, boxDepth,
          cx: W / 2, cy: cutlery.cy, boxFrontZ, T, material, bottom,
          bottomBoard: drawerBottomBoard(structure, material, T), tag: ' (cubertero)'
        })
        // Se abre aparte (openFronts `Cubertero cajón N`), tras abrir el cajón de abajo.
        cutParts.forEach((p) => { p.tray = true })
        pieces.push(...cutParts)
        pieces.push(...slidePieces({ idx: i + 1, boxW, bh: cutlery.h, cx: W / 2, cy: cutlery.cy, boxFrontZ, T, SL, tag: ' (cubertero)', tray: true }))
      }
      if (rails[i]) {
        // Travesaño: listón horizontal entre laterales, detrás de la separación,
        // al ras del frente del cuerpo (o detrás de los frentes si son embutidos).
        const travH = round1(rails[i].y1 - rails[i].y0)
        pieces.push(new Piece({
          name: `Travesaño cajón ${i + 1}`, type: 'panel',
          dimensions: { width: innerW, height: travH, depth: T },
          material_id: material, grain_direction: 'horizontal',
          box: { sx: innerW, sy: travH, sz: T, cx: W / 2, cy: (rails[i].y0 + rails[i].y1) / 2, cz: frontCz - T }
        }))
      }
    }
  }

  // Puertas por espacio (además de las generales del mueble, si las hubiera).
  pieces.push(...buildSpaceDoors(structure, { T, D, innerW, innerH, material, clearances }))

  // Cajonera lateral estructural (escritorios): divisor + cajones (o estantes
  // abiertos, kind 'shelves') en una zona; side 'both' = una a cada lado.
  // Cajón central (center_drawer): cajón bajo la tapa entre las cajoneras (o
  // entre las patas), colgado de sus correderas.
  if ((structure.pedestal || structure.center_drawer) && comp.type === 'open') {
    const ped = structure.pedestal
    const gap = Math.max(MIN_FRONT_EDGE, +clearances.door_edge || 0)
    const fgap = Math.max(MIN_DRAWER_GAP, +clearances.front_top || 0)
    const boxFrontZ = D - T - 2
    // Con faja trasera, el cajón termina antes de ella.
    const fajaBackZ = isDesk && (structure.faja ?? 0.4) > 0 ? fajaSetback(structure, T, D) + T + 5 : 0
    const boxDepthFor = () => {
      let bd = structure.drawer_depth || (D - clearances.drawer_back - occupied - 10)
      return Math.max(100, Math.min(bd, boxFrontZ - 5, boxFrontZ - fajaBackZ))
    }
    const bottomBoard = drawerBottomBoard(structure, material, T)
    const bottom = drawerBottomMode(structure, bottomBoard.thickness)
    const pedHandle = { type: 'barra', size: 128, position: 'auto', ...(structure.front?.handle || {}) }
    const sides = !ped ? [] : ped.side === 'both' ? ['left', 'right'] : [ped.side === 'right' ? 'right' : 'left']
    const both = sides.length === 2
    const pw = ped ? Math.min(ped.width || 400, both ? (innerW - 300 - T) / 2 : innerW - 100) : 0
    const n = ped?.drawers || 3
    let drawerIdx = 0
    // Un cajón: frente + caja + correderas en la zona [x0, x0 + zw], frente de alto fh desde fy.
    const addDrawer = (x0, zw, fy, physH) => {
      const idx = ++drawerIdx
      const physW = round1(zw - 2 * gap)
      const front = new Piece({
        name: `Frente cajón ${idx}`, type: 'drawer_front',
        dimensions: { width: physW, height: physH, depth: T },
        material_id: material,
        box: { sx: physW, sy: physH, sz: T, cx: x0 + gap + physW / 2, cy: fy + physH / 2, cz: D - T / 2 }
      })
      front.drawer_index = idx
      pieces.push(front)
      const handle = makeHandle(front, pedHandle, T)
      if (handle) pieces.push(handle)
      const SL = slideSetup(structure, boxDepthFor())
      const slot = drawerBoxSlot(fy, physH, T, T + innerH)
      const boxGap = structure.drawer_box_gap ?? DRAWER_BOX_GAP
      const raise = drawerRaise(structure)
      const y0 = raise ? Math.max(slot.y0 + boxGap, fy + raise + bottomBoard.thickness) : slot.y0 + boxGap
      const bh = Math.max(Math.floor(slot.y1 - boxGap - y0 + 1e-6), 60)
      const boxW = zw - 2 * SL.gap - SL.fit
      pieces.push(...drawerParts({
        idx, boxW, bh, boxDepth: SL.boxDepth,
        cx: x0 + zw / 2, cy: y0 + bh / 2, boxFrontZ, T, material, bottom, bottomBoard
      }))
      pieces.push(...slidePieces({ idx, boxW, bh, cx: x0 + zw / 2, cy: y0 + bh / 2, boxFrontZ, T, SL }))
    }
    const zones = []
    for (const side of sides) {
      const zoneX0 = side === 'right' ? W - legInset - T - pw : legInset + T
      const divCx = side === 'right' ? zoneX0 - T / 2 : zoneX0 + pw + T / 2
      zones.push({ side, x0: zoneX0 })
      pieces.push(new Piece({
        name: both ? `Divisor cajonera ${side === 'left' ? 'izquierda' : 'derecha'}` : 'Divisor cajonera', type: 'panel',
        dimensions: { width: T, height: innerH, depth: shelfDepth },
        material_id: material,
        box: { sx: T, sy: innerH, sz: shelfDepth, cx: divCx, cy: T + innerH / 2, cz: occupied + shelfDepth / 2 },
        edge_banding: ['front']
      }))
      if (ped.kind === 'shelves') {
        // Biblioteca lateral: estantes abiertos, repartidos parejo en el alto.
        const ns = Math.max(1, Math.min(6, ped.shelves || 2))
        const sd = shelfDepth - 2
        for (let k = 1; k <= ns; k++) {
          const cy = T + (innerH * k) / (ns + 1)
          pieces.push(new Piece({
            name: `Estante cajonera ${side === 'left' ? 'izq.' : 'der.'} ${k}`, type: 'shelf',
            dimensions: { width: pw, height: T, depth: sd },
            material_id: material, grain_direction: 'horizontal',
            box: { sx: pw, sy: T, sz: sd, cx: zoneX0 + pw / 2, cy, cz: occupied + sd / 2 },
            edge_banding: ['front']
          }))
        }
        continue
      }
      // Altos de los frentes en mm enteros (lo que sobra, de a 1mm desde abajo).
      const frontHs = splitWhole(innerH - 2 * gap - (n - 1) * fgap, Array(n).fill(1))
      for (let i = 0, fy = T + gap; i < n; fy += frontHs[i] + fgap, i++) addDrawer(zoneX0, pw, fy, frontHs[i])
    }
    if (structure.center_drawer) {
      // Entre las cajoneras (o entre las patas si no hay), pegado a la tapa.
      const left = zones.find((z) => z.side === 'left')
      const right = zones.find((z) => z.side === 'right')
      const x0 = left ? left.x0 + pw + T : legInset + T
      const x1 = right ? right.x0 - T : W - legInset - T
      const zw = x1 - x0
      const ch = Math.max(60, Math.min(+structure.center_drawer.height || 110, 200))
      const topY = H - T // cara de abajo de la tapa (exterior o interna)
      if (zw >= 250) addDrawer(x0, zw, topY - gap - ch, ch)
    }
  }

  // Escritorio con la tapa por encima: no se atornilla desde arriba (se verían los
  // tornillos); se fija con escuadras metálicas por debajo, en cada lateral, divisor
  // y en la faja trasera.
  if (topOutside) {
    const tapa = pieces.find((p) => p.name === 'Tapa')
    if (tapa) {
      tapa.fixing = 'brackets'
      pieces.push(...topBrackets(pieces, { yTop: H - T, D, W }))
    }
  }

  return { pieces: applyOverrides(pieces, structure, cantos), compartments: [comp] }
}
