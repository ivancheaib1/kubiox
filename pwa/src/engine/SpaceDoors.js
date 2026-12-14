import { MIN_FRONT_EDGE } from './AssemblyRules.js'
// Puertas por espacio: cada espacio (o grupo de espacios) de un mueble puede llevar
// su propia puerta — batiente o corrediza, de melamina/madera o de vidrio, montada
// por dentro (embutida) o por fuera (superpuesta). Puro: sin Three ni Vue.
// structure.space_doors = { [pathKey]: config } con la clave del espacio (hoja) del
// space_tree donde se puso; `up` la hace cubrir también sus espacios "contenedores".
import { layoutSpaceTree, shelvesToTree } from './SpaceTree.js'

// Corredizas: medidas de las hojas y del riel. Todo dentro del hueco:
//  - vías: una por hoja, separadas por el espesor de la puerta + la luz para que
//    corran sin rozarse (slide_gap, 4 mm); el riel ocupa todas las vías más un
//    borde: 8 mm adelante (la hoja de adelante queda 8 mm hacia adentro, así el
//    perfil tirador no sobresale del mueble) y 3 mm atrás;
//  - alto: la hoja apoya sobre el riel inferior (slide_bottom_gap, 10 mm desde la
//    base) y entra en el riel superior dejando lugar para levantarla y sacarla
//    (slide_top_gap, 20 mm hasta la tapa);
//  - ancho: hueco entre laterales menos 2 mm por lado; cada hoja tapa a la vecina
//    slide_overlap mm (25).
export const SLIDE_DEFAULTS = { gap: 4, bottom: 10, top: 20, overlap: 25, side: 2, front: 8, back: 3, bottomRailH: 8, topRailH: 35 }
export const SLIDE_SHELF_GAP = 5 // luz entre el riel y los estantes/divisiones
export const slideRailDepth = (n, t, gap = SLIDE_DEFAULTS.gap) => n * t + (n - 1) * gap + SLIDE_DEFAULTS.front + SLIDE_DEFAULTS.back

export const GLASS_THICKNESSES = [4, 5, 6, 8, 10]
export const GLASS_TINTS = { clear: '#cfe8ef', bronze: '#b08d57', grey: '#8a9199' }
export const HANDLE_TYPES = ['auto', 'barra', 'boton', 'unera', 'gola_vertical', 'perfil_placa', 'perfil_versatile', 'none']

export const DOOR_DEFAULTS = {
  kind: 'hinged',        // 'hinged' (batiente con bisagra) | 'sliding' (corrediza)
  material: 'panel',     // 'panel' (melamina/madera del mueble) | 'glass'
  glassThickness: 6,     // mm (solo vidrio)
  tint: 'clear',         // 'clear' | 'bronze' | 'grey' (solo vidrio)
  mount: 'outside',      // 'outside' (superpuesta, media placa: por defecto) | 'inside' (embutida en el hueco) | 'custom' (exterior a medida)
  edgeGap: 1.5,          // mm: holgura al borde del hueco (inside) o distancia al borde exterior del mueble (custom)
  doorGap: 3,            // mm: separación entre puertas (entre hojas y contra la puerta del espacio vecino)
  leaves: 1,             // hojas: batiente 1-6, corrediza 2-3
  hinge: 'left',         // lado de la bisagra (batiente de 1 hoja); 'top' = basculante (abre hacia arriba)
  hanging: true,         // corrediza COLGANTE (rueditas en riel superior, sin riel inferior)
  handle: 'auto',        // tirador
  up: 0,                 // niveles hacia arriba del árbol que cubre (0 = solo este espacio)
}

// Puertas al ras: holgura en cada lateral (1.5mm: entre dos muebles vecinos quedan 3mm).
export const FRONT_SIDE_GAP = 1.5
export function sideGapOf(front) {
  const v = parseFloat(front?.side_gap)
  return Number.isFinite(v) ? Math.max(0, Math.min(10, v)) : FRONT_SIDE_GAP
}

const r1 = (v) => Math.round(v * 10) / 10
const int = (v, d) => (Number.isFinite(+v) ? Math.floor(+v) : d)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

export const pathKey = (path) => (path && path.length ? path.join('.') : 'root')

export function normalizeDoor(raw = {}) {
  const d = { ...DOOR_DEFAULTS, ...raw }
  d.kind = d.kind === 'sliding' ? 'sliding' : 'hinged'
  d.material = d.material === 'glass' ? 'glass' : 'panel'
  d.glassThickness = GLASS_THICKNESSES.includes(+d.glassThickness) ? +d.glassThickness : 6
  d.tint = GLASS_TINTS[d.tint] ? d.tint : 'clear'
  d.mount = d.mount === 'outside' || d.mount === 'custom' ? d.mount : 'inside'
  d.edgeGap = Number.isFinite(+d.edgeGap) ? clamp(+d.edgeGap, 0, 50) : DOOR_DEFAULTS.edgeGap
  // Exterior a medida: los laterales pueden llevar su propia distancia (puertas al ras).
  d.sideGap = d.sideGap == null || !Number.isFinite(+d.sideGap) ? null : clamp(+d.sideGap, 0, 50)
  d.doorGap = Number.isFinite(+d.doorGap) ? clamp(+d.doorGap, 0, 30) : DOOR_DEFAULTS.doorGap
  d.leaves = d.kind === 'sliding' ? clamp(int(d.leaves, 2), 2, 3) : clamp(int(d.leaves, 1), 1, 6)
  d.hinge = ['right', 'top'].includes(d.hinge) && !(d.hinge === 'top' && d.leaves > 1) ? d.hinge : 'left'
  d.hanging = d.hanging !== false
  d.handle = HANDLE_TYPES.includes(d.handle) ? d.handle : 'auto'
  d.up = Math.max(0, int(d.up, 0))
  return d
}

// Caja (mm, coords del mueble) de un nodo del árbol de espacios — misma cuenta que
// layoutSpaceTree, para poder cubrir un nodo con hijos (varios espacios) con una puerta.
export function nodeBox(tree, box, thickness, path) {
  let node = tree
  let b = box
  const half = thickness / 2
  for (const idx of path) {
    if (!node || !node.split) return null
    const isH = node.split === 'h'
    const sizeA = (isH ? b.height : b.width) * node.ratio
    if (idx === 0) b = isH ? { x: b.x, y: b.y, width: b.width, height: sizeA - half } : { x: b.x, y: b.y, width: sizeA - half, height: b.height }
    else b = isH ? { x: b.x, y: b.y + sizeA + half, width: b.width, height: b.height - sizeA - half } : { x: b.x + sizeA + half, y: b.y, width: b.width - sizeA - half, height: b.height }
    node = node.children[idx]
  }
  return b
}

// Geometría de la(s) hoja(s) de una puerta sobre `box`. Devuelve { cfg, t, x0, y0, w, h,
// doors:[{ cx, cy, w, h, z, hinge, sliding, slideDistance?, handleEdge? }] } en mm.
//  - inside: embutida, con holgura `edgeGap` por lado; plano al ras del frente.
//  - outside: superpuesta por delante, cubriendo media placa del contorno (deja doorGap/2 con
//    la puerta vecina).
//  - custom (exterior a medida): superpuesta; en los lados que coinciden con el borde exterior del
//    mueble la puerta queda a `edgeGap` mm de ese borde (0 = al ras); en los lados que dan a otro
//    espacio, como "outside".
//  - hojas batientes separadas `doorGap` mm; corrediza: ver SLIDE_DEFAULTS (hojas solapadas, una
//    vía por hoja separada espesor + luz); colgante = sin riel inferior.
// Dimensiones del mueble: W (ancho) y H (alto); si faltan se suponen simétricas alrededor de `box`.
export function spaceDoorLayout(box, rawCfg, { T, D, W, H, clearances }) {
  const cfg = normalizeDoor(rawCfg)
  const t = cfg.material === 'glass' ? cfg.glassThickness : T
  const dg = cfg.doorGap
  const eg = cfg.edgeGap
  const outside = cfg.mount !== 'inside'
  const Wm = W ?? (2 * box.x + box.width), Hm = H ?? (2 * box.y + box.height)
  const half = Math.max(0, T / 2 - dg / 2)
  const near = (a, b) => Math.abs(a - b) < 0.5
  let gl, gr, gb, gt // cuánto crece la puerta sobre cada lado del hueco (negativo = se achica)
  if (cfg.mount === 'inside') { gl = gr = gb = gt = -eg }
  else if (cfg.mount === 'outside') { gl = gr = gb = gt = half }
  else {
    const sg = cfg.sideGap ?? eg
    gl = near(box.x, T) ? T - sg : half
    gr = near(box.x + box.width, Wm - T) ? T - sg : half
    // Arriba y abajo contra el borde del mueble: al menos 1,5 mm (no se chocan).
    const ev = Math.max(eg, MIN_FRONT_EDGE)
    gb = near(box.y, T) ? T - ev : half
    gt = near(box.y + box.height, Hm - T) ? T - ev : half
  }
  const x0 = box.x - gl, y0 = box.y - gb
  const w = box.width + gl + gr, h = box.height + gb + gt
  const baseZ = outside ? D + t / 2 : D - t / 2
  const doors = []
  if (cfg.kind === 'hinged') {
    const n = cfg.leaves
    const pw = r1((w - (n - 1) * dg) / n) // a 0,1 mm, igual que las puertas generales
    for (let i = 0; i < n; i++) {
      doors.push({
        cx: x0 + i * (pw + dg) + pw / 2, cy: y0 + h / 2, w: pw, h: r1(h), z: baseZ,
        hinge: n === 1 ? cfg.hinge : (i < n / 2 ? 'left' : 'right'), sliding: false,
      })
    }
  } else {
    // Corrediza: hojas que se tapan SLIDE_DEFAULTS.overlap mm, todas dentro del ancho
    // (la primera arranca en el borde izquierdo, la última termina en el derecho), cada
    // una en su vía (espesor + luz). Con riel inferior: 10 mm sobre el piso del hueco
    // y 20 mm hasta el techo; colgante: 10 mm abajo y 25 mm de riel arriba.
    const S = SLIDE_DEFAULTS
    const n = cfg.leaves
    const pitch = t + S.gap
    const pw = r1((w + (n - 1) * S.overlap) / n)
    let bottomY, ph
    if (cfg.hanging) { bottomY = y0 + 10; ph = r1(h - 35) }
    else if (cfg.mount === 'inside') { bottomY = box.y + S.bottom; ph = r1(box.height - S.bottom - S.top) }
    else { bottomY = y0 + S.bottom; ph = r1(h - S.bottom - S.top) }
    const frontZ = outside ? baseZ : D - S.front - t / 2
    for (let i = 0; i < n; i++) {
      const grab = i < n / 2 ? 'left' : 'right'
      doors.push({
        cx: r1(x0 + i * (pw - S.overlap) + pw / 2), cy: r1(bottomY + ph / 2), w: pw, h: ph,
        z: outside ? frontZ + i * pitch : frontZ - (n - 1 - i) * pitch,
        hinge: grab === 'right' ? 'left' : 'right', sliding: true, slideDistance: r1(pw - S.overlap), handleEdge: grab,
      })
    }
  }
  return { cfg, t, x0, y0, w, h, doors }
}

// Quita las puertas cuyo espacio ya no existe como hoja del árbol (se subdividió o se
// quitó el corte). Devuelve el mapa limpio (o undefined si no queda ninguna).
export function pruneSpaceDoors(map, tree) {
  if (!map) return undefined
  if (!tree) return undefined
  const { leaves } = layoutSpaceTree(tree, { x: 0, y: 0, width: 1, height: 1 }, 0)
  const keys = new Set(leaves.map((l) => pathKey(l.path)))
  const out = {}
  for (const [k, v] of Object.entries(map)) if (keys.has(k)) out[k] = v
  return Object.keys(out).length ? out : undefined
}

// Cuánto se retira el frente de los estantes por puertas EMBUTIDAS por espacio (para que
// no choquen): como las puertas generales — la placa, mínimo 25 mm; corredizas: todo
// el riel (una vía por hoja) más una luz.
export function spaceDoorShelfClearance(map, T) {
  let c = 0
  for (const raw of Object.values(map || {})) {
    if (!raw || raw.kind === 'none') continue
    const d = normalizeDoor(raw)
    if (d.mount !== 'inside') continue
    const t = d.material === 'glass' ? d.glassThickness : T
    const base = d.kind === 'sliding' ? slideRailDepth(d.leaves, t) + SLIDE_SHELF_GAP : Math.max(T, 25)
    if (base > c) c = base
  }
  return c
}

// Puertas GENERALES de un mueble (compartment 'doors' / 'sliding_doors', el modo de todos los
// muebles guardados antes de las puertas por espacio) -> la puerta por espacio EQUIVALENTE, para
// poder editarlas con todas las opciones nuevas SIN cambiar cómo se ven: misma cantidad de hojas,
// montaje, holgura, bisagra, tirador y separación. Cubre todo el frente (`up` = profundidad de la
// hoja elegida). Devuelve { path, cfg } o null si el mueble no tiene puertas generales.
export function convertGeneralDoors(structure, clearances = {}, T = 18) {
  const comp = structure?.compartment
  if (!comp || (comp.type !== 'doors' && comp.type !== 'sliding_doors') || !(comp.count > 0)) return null
  const tree = structure.space_tree || shelvesToTree(structure.shelves || 0)
  const leaf = layoutSpaceTree(tree, { x: 0, y: 0, width: 1, height: 1 }, 0).leaves[0]
  const front = { mount: 'outside', overlay: 'half', gap: null, ...(structure.front || {}) }
  const gap = front.gap ?? clearances.door_edge ?? 1.5
  // Media placa = la puerta llega a T/2 del borde del mueble: se reproduce con "a medida".
  let mount = 'inside', edgeGap = gap, sideGap = null
  if (front.mount === 'outside') {
    mount = 'custom'
    edgeGap = front.overlay === 'flush' ? 0 : front.overlay === 'half' ? T / 2 : gap
    if (front.overlay === 'flush') sideGap = sideGapOf(front)
  }
  // El tirador 'auto' ya toma la configuración del mueble (structure.front.handle): no cambia.
  const handle = 'auto'
  const base = { mount, edgeGap, sideGap, handle, up: leaf.path.length, doorGap: clearances.door_door ?? 2 }
  if (comp.type === 'sliding_doors') {
    return { path: leaf.path, tree, cfg: normalizeDoor({ ...base, mount: 'inside', edgeGap: SLIDE_DEFAULTS.side, kind: 'sliding', leaves: comp.count, hanging: false }) }
  }
  return { path: leaf.path, tree, cfg: normalizeDoor({ ...base, kind: 'hinged', leaves: comp.count, hinge: structure.door_hinge === 'right' ? 'right' : 'left' }) }
}
