// Plano de ensamblaje: silueta de cada mueble en elevación frontal, con cada pieza
// marcada con el número de su fila de corte (P-001 → 1). Es el mismo número que
// lleva su etiqueta, así en el taller se ve qué pieza va en qué lugar. Piezas
// iguales (mismo corte) comparten número. Sin jsPDF ni Three: solo geometría 2D.
import { pieceCutParts } from './BOM.js'
import { lNotchBoxes } from './PieceShape.js'
import { projectPiece } from './thumbnail.js'
import { backPanelBox, backBoard, DRAWER_BOTTOM_GROOVE as DG } from './AssemblyRules.js'
import { drawerRaise, drawerBottomMode } from './ModuleTemplate.js'
import { HINGE_TYPES } from './Hinges.js'

// Puertas y frentes de cajón tapan la estructura: van en su propia vista.
const FRONT_TYPES = new Set(['door', 'drawer_front'])
const NOT_DRAWN = new Set(['groove'])
const round1 = (v) => Math.round(v * 10) / 10

// `cut:...` → número de fila (P-003 → 3), desde las filas de corte del BOM.
export function cutNumbers(bom) {
  const map = new Map()
  for (const r of bom) {
    if (r.category === 'Corte') map.set(r.key, parseInt(r.code.slice(2), 10))
  }
  return map
}

// Rectángulo en elevación frontal (mm, y hacia abajo) de cada pieza, ordenados
// de atrás hacia adelante: lo que está después tapa a lo anterior.
function frontRects(pieces) {
  const items = []
  for (const it of pieces) {
    const b = it.piece.box
    if (!b) continue
    const pr = projectPiece(b, 'front')
    if (![pr.cx, pr.w, b.cy, b.sy].every(Number.isFinite) || pr.w <= 0 || b.sy <= 0) continue
    items.push({ ...it, x0: pr.cx - pr.w / 2, x1: pr.cx + pr.w / 2, y0: b.cy - b.sy / 2, y1: b.cy + b.sy / 2, depth: pr.depth })
  }
  items.sort((a, b) => a.depth - b.depth)
  return items
}

function toView(title, items, minX, maxX, minY, maxY) {
  return {
    title,
    width: maxX - minX,
    height: maxY - minY,
    yTop: maxY, // altura (mm del mueble) del borde de arriba de la vista: y de la vista = yTop − y
    rects: items.map((i) => ({
      x: i.x0 - minX, y: maxY - i.y1, w: i.x1 - i.x0, h: i.y1 - i.y0,
      type: i.piece.type, label: i.numbered ? i.label : null,
      // Cazoletas de bisagra de la puerta (en la vista de frentes): centro, radio y
      // lado de las bisagras, en mm de la vista; hy = altura desde abajo del mueble.
      cups: i.numbered && i.piece.type === 'door' && i.piece.hinges?.holes?.length
        ? i.piece.hinges.holes.map((h) => ({ x: i.x0 - minX + h.x, y: maxY - (i.y0 + h.y), r: i.piece.hinges.cup / 2, hy: Math.round(i.y0 + h.y), edge: i.piece.hinges.edge }))
        : null
    }))
  }
}

// -> { views: [{ title, width, height, yTop, rects:[{x,y,w,h,type,label}] }], iso, drawers,
//      parts: [{ num, name, dims, qty }] }
// Vista "Estructura" (sin puertas ni frentes) y, si el mueble los tiene, vista
// "Frente" con puertas y frentes numerados. Las dos vistas comparten escala y
// origen (la caja envolvente del mueble completo). `iso`: la misma estructura en
// 3D (ver isoView), `drawers` / `rails`: dónde empieza y termina cada caja de
// cajón y cada travesaño.
export function assemblyPlan(module, numbers, { materialsByCode = {}, excludedKeys = [] } = {}) {
  const partsByNum = new Map()
  const pieces = []
  for (const p of module.pieces || []) {
    if (NOT_DRAWN.has(p.type)) continue
    const nums = []
    for (const part of pieceCutParts(p, module, materialsByCode, excludedKeys)) {
      const num = numbers.get(part.key)
      if (num == null) continue // marcada "No pedir": sin número
      if (!nums.includes(num)) nums.push(num)
      const row = partsByNum.get(num) || { num, names: new Set(), dims: part.dims, qty: 0 }
      row.names.add(part.name)
      row.qty++
      partsByNum.set(num, row)
    }
    nums.sort((a, b) => a - b)
    pieces.push({ piece: p, label: nums.length ? nums.join(',') : null })
  }

  const all = frontRects(pieces)
  const views = []
  if (all.length) {
    const minX = Math.min(...all.map((i) => i.x0)), maxX = Math.max(...all.map((i) => i.x1))
    const minY = Math.min(...all.map((i) => i.y0)), maxY = Math.max(...all.map((i) => i.y1))
    const isFront = (i) => FRONT_TYPES.has(i.piece.type)
    const hasFronts = all.some(isFront)
    const structure = all.filter((i) => !isFront(i) && i.piece.type !== 'handle' && i.piece.type !== 'slide_rail').map((i) => ({ ...i, numbered: true }))
    views.push(toView(hasFronts ? 'Estructura (sin puertas ni frentes)' : 'Vista frontal', structure, minX, maxX, minY, maxY))
    if (hasFronts) {
      views.push(toView('Frente (puertas y frentes)', all.map((i) => ({ ...i, numbered: isFront(i) })), minX, maxX, minY, maxY))
    }
  }

  const parts = [...partsByNum.values()]
    .sort((a, b) => a.num - b.num)
    .map((r) => ({ num: r.num, name: [...r.names].join(' / '), dims: r.dims, qty: r.qty }))
  const structurePieces = pieces.filter((i) => !FRONT_TYPES.has(i.piece.type) && i.piece.type !== 'handle' && i.piece.type !== 'slide_rail')
  const base = (module.pieces || []).find((p) => p.name === 'Base' && p.box)
  return {
    views, parts, iso: isoView(structurePieces),
    drawers: drawerSpans(module.pieces || []),
    rails: railSpans(module.pieces || []),
    backs: backPanels(module),
    hinges: hingeRows(module),
    plinth: plinthRows(module),
    baseTop: base ? round1(base.box.cy + base.box.sy / 2) : null // cara de arriba de la base
  }
}

// Bisagras de cada puerta (las iguales van juntas): tipo, cazoleta, a cuánto del canto
// y en qué alturas; y dónde va la placa en el lateral (medido desde abajo del lateral,
// a `plate` mm del canto delantero; en puertas embutidas se suma el espesor de la puerta).
// -> [{ names, edges, width, height, edge, type, cup, depth, centerFromEdge, positions, lateral, plate, spacing, qty }]
// Zócalo interno (placares): sus piezas y cómo se arma, con cuántos tornillos y dónde.
// -> [{ label, dims, qty, how }] (vacío si el mueble no tiene zócalo interno)
export function plinthRows(module) {
  const ps = module.pieces || []
  const front = ps.find((p) => p.name === 'Zócalo frontal')
  if (!front) return []
  const back = ps.find((p) => p.name === 'Zócalo trasero')
  const sides = ps.filter((p) => /^Lateral zócalo/.test(p.name))
  const trav = ps.filter((p) => /^Travesaño zócalo/.test(p.name))
  const base = ps.find((p) => p.name === 'Base')
  const baseScrews = (base?.machining || []).filter((m) => m.type === 'screw')
  const toFront = baseScrews.filter((m) => m.into === 'frente del zócalo').length
  const toRibs = baseScrews.length - toFront
  const backScrews = (back?.machining || []).filter((m) => m.type === 'screw').length
  const dims = (p) => dimsText(p.dimensions)
  const rows = [
    { label: 'Zócalo frontal', dims: dims(front), qty: 1, how: `Cubre todo el ancho interior, retirado del frente. No se atornilla por delante: se fija desde arriba con ${toFront} tornillos que pasan por la base del mueble.` },
    back && { label: 'Zócalo trasero', dims: dims(back), qty: 1, how: `Cubre todo el ancho interior, al fondo. Se atornilla por detrás a cada lateral y travesaño: ${backScrews} tornillos (2 por pieza).` },
    sides.length && { label: 'Laterales del zócalo', dims: dims(sides[0]), qty: sides.length, how: 'Van entre el frente y el fondo, por dentro de los laterales del mueble.' },
    trav.length && { label: 'Travesaños del zócalo', dims: dims(trav[0]), qty: trav.length, how: `Entre el frente y el fondo, repartidos a lo ancho. La base lleva ${toRibs} tornillos desde arriba a los laterales y travesaños (2 por pieza).` }
  ]
  return rows.filter(Boolean)
}

export function hingeRows(module) {
  const rows = new Map()
  for (const p of module.pieces || []) {
    if (p.type !== 'door' || !p.hinges?.positions?.length) continue
    const h = p.hinges
    const vertical = h.edge === 'left' || h.edge === 'right'
    const doorBottom = p.box ? p.box.cy - p.box.sy / 2 : 0
    // Izquierda y derecha con las mismas bisagras van en la misma fila.
    const key = [p.dimensions.width, p.dimensions.height, vertical ? 'v' : h.edge, h.type, h.cup, h.positions.join(','), Math.round(doorBottom)].join('|')
    const row = rows.get(key) || {
      names: [], edges: [], width: p.dimensions.width, height: p.dimensions.height, edge: h.edge, type: h.type,
      typeLabel: HINGE_TYPES[h.type]?.short || h.type, cup: h.cup, depth: h.depth, k: h.k,
      centerFromEdge: h.centerFromEdge, positions: h.positions, holes: h.holes,
      // Alturas en el lateral (desde abajo del mueble); en abatibles van a lo ancho.
      lateral: vertical ? h.positions.map((y) => round1(doorBottom + y)) : null,
      plate: h.plate_setback + (h.type === 'superacodada' ? p.dimensions.depth : 0),
      spacing: h.plate_spacing, qty: 0
    }
    row.names.push(p.name)
    if (!row.edges.includes(h.edge)) row.edges.push(h.edge)
    row.qty++
    rows.set(key, row)
  }
  return [...rows.values()]
}

// Fondos del mueble y de los cajones, con su medida de corte y cómo se montan
// (mismos 3 modos que el motor: 'grooved' embutido en ranura, 'inside' por dentro a
// medida interna, 'outside' clavado por fuera). Los fondos de cajón iguales van en
// una fila con su cantidad. -> [{ label, dims, qty, mount, detail }]
const MOUNT_TEXT = { grooved: 'Embutido (ranura)', inside: 'Por dentro', outside: 'Por fuera (clavado)', outside_raised: 'Por fuera, elevado (guías de rueditas)', under: 'Por dentro, levantado 13mm (guía oculta)' }
const dimsText = (d) => [d.width, d.height, d.depth].sort((a, b) => b - a).map(round1).join('×')
export function backPanels(module) {
  const out = []
  const st = module.structure || {}
  const P = module.parameters || {}
  const back = (module.pieces || []).find((p) => p.type === 'back' && p.name === 'Fondo')
  if (back && MOUNT_TEXT[st.back]) {
    const recess = st.french_cleat?.enabled ? (st.french_cleat.recess || 15) : 0
    const g = backPanelBox(st.back, P, recess, backBoard(st).thickness)?.groove
    const detail = st.back === 'grooved' && g
      ? `Ranura de ${g.width}mm × ${g.depth}mm de profundidad, a ${g.from_edge}mm del canto trasero, en laterales, base y tapa.`
      : st.back === 'inside'
        ? `Va entre laterales, base y tapa (medida interior)${recess ? `, ${recess}mm adentro por el anclaje francés` : ''}; se fija con clavos o tornillos.`
        : 'Medida exterior del mueble: se clava o atornilla por detrás, al ras de los cantos.'
    out.push({ label: 'Fondo del mueble', dims: dimsText(back.dimensions), qty: 1, mount: MOUNT_TEXT[st.back], detail })
  }
  const groups = new Map()
  for (const p of module.pieces || []) {
    if (p.type !== 'drawer_part' || !/^Fondo cajón/.test(p.name)) continue
    const dims = dimsText(p.dimensions)
    const key = `${dims}|${p.tray ? 1 : 0}`
    const g = groups.get(key) || { label: p.tray ? 'Fondo del cubertero' : 'Fondo de cajón', dims, qty: 0 }
    g.qty++
    groups.set(key, g)
  }
  // La ranura se hace del espesor de la placa del fondo (3mm por defecto, más si se eligió otra placa).
  const bottomTh = (module.pieces || []).find((p) => /^Fondo cajón/.test(p.name))?.dimensions.height || DG.width
  const grooveW = Math.max(DG.width, bottomTh)
  const mode = drawerBottomMode(st, bottomTh)
  const drawerDetail = mode === 'under'
    ? `Placa de ${bottomTh}mm entre laterales y frente interior, levantada 13mm del borde de abajo de los laterales: en ese rebaje van las guías ocultas. El trasero va apoyado sobre el fondo.`
    : mode === 'grooved'
    ? `Ranura de ${grooveW}mm × ${DG.depth}mm de profundidad, a ${DG.from_edge}mm del borde de abajo, en laterales, frente interior y trasero de la caja.`
    : mode === 'inside'
      ? (bottomTh > 6
        ? `Placa de ${bottomTh}mm entre laterales, frente interior y trasero (medida interior de la caja), atornillada desde los laterales.`
        : 'Va entre laterales, frente interior y trasero (medida interior de la caja), apoyado y clavado.')
      : mode === 'outside_raised'
        ? `Medida exterior de la caja: se clava por debajo, al ras de los bordes. La caja va levantada: la cara de abajo del fondo queda a ${drawerRaise(st)}mm del borde de abajo del frente (no se ve el fondo ni las guías de rueditas).`
        : 'Medida exterior de la caja: se clava por debajo, al ras de los bordes.'
  for (const g of groups.values()) out.push({ ...g, mount: MOUNT_TEXT[mode], detail: drawerDetail })
  return out
}

// Travesaños entre frentes (cajones con corte a 45°): dónde empiezan y terminan,
// en mm desde abajo del mueble, de abajo hacia arriba.
export function railSpans(pieces) {
  return pieces
    .filter((p) => /^Travesaño/.test(p.name) && p.box)
    .map((p) => {
      const k = parseInt(p.name.match(/(\d+)\s*$/)?.[1], 10)
      return {
        label: Number.isFinite(k) ? `Travesaño (entre cajón ${k} y ${k + 1})` : 'Travesaño',
        y0: round1(p.box.cy - p.box.sy / 2),
        y1: round1(p.box.cy + p.box.sy / 2),
        height: round1(p.box.sy)
      }
    })
    .sort((a, b) => a.y0 - b.y0)
}

// Dónde empieza y termina cada caja de cajón, en mm desde abajo del mueble (el
// canto de abajo de los laterales, desde donde se marcan las guías), de abajo
// hacia arriba. El cubertero cuenta como una caja más.
export function drawerSpans(pieces) {
  const spans = new Map()
  for (const p of pieces) {
    const isBox = p.type === 'drawer_box' || (p.type === 'drawer_part' && /^Lateral izq/.test(p.name))
    if (!isBox || !p.box) continue
    const key = `${p.drawer_index || 0}|${p.tray ? 1 : 0}|${p.box.cx}`
    if (spans.has(key)) continue
    spans.set(key, { index: p.drawer_index || 0, tray: !!p.tray, y0: round1(p.box.cy - p.box.sy / 2), y1: round1(p.box.cy + p.box.sy / 2) })
  }
  const list = [...spans.values()].sort((a, b) => a.y0 - b.y0)
  return list.map((d, i) => ({ ...d, label: d.tray ? `Cubertero (cajón ${d.index})` : `Cajón ${d.index || i + 1}`, height: round1(d.y1 - d.y0) }))
}


// ---------------------------------------------------------------------------
// Vista 3D (axonométrica): el mueble visto desde arriba, de frente y desde el
// costado derecho, para ver en volumen qué pieza va dónde. Cada pieza es una
// caja alineada a los ejes (x = ancho, y = alto, z = profundidad, frente en z
// mayor) de la que se ven 3 caras: frente, arriba y costado derecho.
const VIEW_DIR = [0.55, 0.8, 1] // hacia el observador (todas positivas)
const norm = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l) }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const C = norm(VIEW_DIR)
const RIGHT = norm(cross([-C[0], -C[1], -C[2]], [0, 1, 0]))
const UP = cross(RIGHT, [-C[0], -C[1], -C[2]])
// Punto 3D → pantalla (mm, y hacia abajo).
const toScreen = (p) => ({ x: dot(p, RIGHT), y: -dot(p, UP) })

// Caja envolvente de una pieza (un giro en Y ensancha su huella, como en thumbnail.js).
function aabb(b) {
  const ry = b.ry || 0
  const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry))
  const ex = (b.sx * c + b.sz * s) / 2, ez = (b.sx * s + b.sz * c) / 2
  return { min: [b.cx - ex, b.cy - b.sy / 2, b.cz - ez], max: [b.cx + ex, b.cy + b.sy / 2, b.cz + ez] }
}

// Envolvente convexa (cadena monótona), antihoraria en pantalla con y hacia abajo invertida.
function hull(points) {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  const side = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const lower = []
  for (const p of pts) {
    while (lower.length >= 2 && side(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop()
    lower.push(p)
  }
  const upper = []
  for (const p of [...pts].reverse()) {
    while (upper.length >= 2 && side(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop()
    upper.push(p)
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

function insideConvex(poly, x, y, eps = 1e-6) {
  let sign = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length]
    const c = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)
    if (Math.abs(c) <= eps) return false // sobre el borde: no tapa
    const sg = Math.sign(c)
    if (sign === 0) sign = sg
    else if (sg !== sign) return false
  }
  return true
}

const overlap2D = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

// ¿Se pisan de verdad dos siluetas convexas? (ejes separadores; tocarse no cuenta)
function hullsOverlap(P, Q, eps = 1e-6) {
  for (const poly of [P, Q]) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length]
      const nx = a.y - b.y, ny = b.x - a.x
      let pMin = Infinity, pMax = -Infinity, qMin = Infinity, qMax = -Infinity
      for (const v of P) { const d = v.x * nx + v.y * ny; pMin = Math.min(pMin, d); pMax = Math.max(pMax, d) }
      for (const v of Q) { const d = v.x * nx + v.y * ny; qMin = Math.min(qMin, d); qMax = Math.max(qMax, d) }
      const tol = eps * Math.hypot(nx, ny)
      if (pMax <= qMin + tol || qMax <= pMin + tol) return false
    }
  }
  return true
}

// Orden de dibujo (de atrás hacia adelante). Entre dos cajas que no se cruzan hay
// un eje que las separa; la que queda del lado del observador en ese eje no puede
// quedar tapada por la otra. Con esas relaciones (solo entre piezas cuyas siluetas
// se pisan de verdad: relacionar piezas que no se tapan arma ciclos falsos) se
// ordena topológicamente, desempatando por profundidad. Si aun así queda un ciclo
// (piezas que se cruzan, ej. un fondo encastrado en la ranura), se saca la pieza
// con menos relaciones pendientes, no la más lejana de todas.
function paintOrder(items) {
  const n = items.length
  const before = items.map(() => new Set()) // before[j]: los que van antes que j
  const EPS = 0.01
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (!overlap2D(items[i].bbox, items[j].bbox) || !hullsOverlap(items[i].hull, items[j].hull)) continue
      const A = items[i].box, B = items[j].box
      for (let a = 0; a < 3; a++) {
        if (A.max[a] <= B.min[a] + EPS) { before[j].add(i); break }
        if (B.max[a] <= A.min[a] + EPS) { before[i].add(j); break }
      }
    }
  }
  const done = new Array(n).fill(false)
  const order = []
  while (order.length < n) {
    let pick = -1
    for (let k = 0; k < n; k++) {
      if (done[k]) continue
      const ready = [...before[k]].every((q) => done[q])
      if (ready && (pick < 0 || items[k].depth < items[pick].depth)) pick = k
    }
    if (pick < 0) { // ciclo: la que tenga menos relaciones pendientes (y la más lejana si empatan)
      let best = Infinity
      for (let k = 0; k < n; k++) {
        if (done[k]) continue
        const pending = [...before[k]].filter((q) => !done[q]).length
        if (pending < best || (pending === best && items[k].depth < items[pick].depth)) { best = pending; pick = k }
      }
    }
    done[pick] = true
    order.push(items[pick])
  }
  return order
}

// -> { title, width, height, polys:[{ faces:[{ pts:[{x,y}], shade }], hull, type, label, samples }] }
// en mm de pantalla, origen arriba-izquierda, ordenados de atrás hacia adelante.
export function isoView(pieces) {
  const items = []
  for (const it of pieces) for (const b of lNotchBoxes(it.piece)) {
    if (!b || ![b.sx, b.sy, b.sz, b.cx, b.cy, b.cz].every(Number.isFinite) || b.sx <= 0 || b.sy <= 0 || b.sz <= 0) continue
    const box = aabb(b)
    const [x0, y0, z0] = box.min, [x1, y1, z1] = box.max
    const P = (x, y, z) => toScreen([x, y, z])
    const corners = [P(x0, y0, z0), P(x1, y0, z0), P(x0, y1, z0), P(x1, y1, z0), P(x0, y0, z1), P(x1, y0, z1), P(x0, y1, z1), P(x1, y1, z1)]
    const faces = [
      { pts: [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], shade: 'front' },
      { pts: [P(x0, y1, z0), P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0)], shade: 'top' },
      { pts: [P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)], shade: 'side' }
    ]
    const xs = corners.map((c) => c.x), ys = corners.map((c) => c.y)
    items.push({
      type: it.piece.type, label: it.label, faces, hull: hull(corners), box,
      bbox: { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) },
      depth: dot([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], C)
    })
  }
  if (!items.length) return null
  const minX = Math.min(...items.map((i) => i.bbox.x0)), maxX = Math.max(...items.map((i) => i.bbox.x1))
  const minY = Math.min(...items.map((i) => i.bbox.y0)), maxY = Math.max(...items.map((i) => i.bbox.y1))
  const sh = (p) => ({ x: p.x - minX, y: p.y - minY })
  const polys = paintOrder(items).map((i) => {
    const faces = i.faces.map((f) => ({ pts: f.pts.map(sh), shade: f.shade }))
    // Puntos candidatos para el número: una grilla sobre cada cara visible.
    const samples = []
    for (const f of faces) {
      const [a, b, , d] = f.pts
      for (let u = 1; u <= 3; u++) {
        for (let v = 1; v <= 3; v++) {
          samples.push({ x: a.x + (b.x - a.x) * u / 4 + (d.x - a.x) * v / 4, y: a.y + (b.y - a.y) * u / 4 + (d.y - a.y) * v / 4 })
        }
      }
    }
    return { type: i.type, label: i.label, faces, hull: i.hull.map(sh), samples }
  })
  return { title: 'Vista 3D (desde arriba, frente y costado)', width: maxX - minX, height: maxY - minY, polys }
}

// Números de la vista 3D: en un punto visible (no tapado por las piezas que se
// dibujan después) de la pieza, sin pisar otro número si hay lugar. Mismo
// resultado que placeLabels: { placed:[{x,y,label}], hidden:[label] }.
export function placeIsoLabels(view, minGap = 0) {
  const placed = []
  const hidden = []
  const order = view.polys
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.label)
    .sort((a, b) => polyArea(a.p.hull) - polyArea(b.p.hull)) // primero las chicas, que tienen menos lugar
  for (const { p, i } of order) {
    const front = view.polys.slice(i + 1)
    const visible = p.samples.filter((c) => !front.some((f) => insideConvex(f.hull, c.x, c.y)))
    if (!visible.length) { hidden.push(p.label); continue }
    const free = visible.find((c) => placed.every((q) => Math.hypot(q.x - c.x, q.y - c.y) >= minGap)) || visible[0]
    placed.push({ x: free.x, y: free.y, label: p.label })
  }
  const shown = new Set(placed.map((q) => q.label))
  return { placed, hidden: [...new Set(hidden)].filter((l) => !shown.has(l)) }
}

function polyArea(pts) {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length]
    a += p.x * q.y - q.x * p.y
  }
  return Math.abs(a) / 2
}

const inside = (r, x, y) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h

// Dónde poner el número de cada pieza: en una parte VISIBLE de su rectángulo (no
// tapada por las piezas de adelante), lo más cerca posible del centro, sin pisar
// otro número ya puesto (minGap, en mm del mueble) y, si se puede, lejos de las
// líneas guía horizontales (avoidY: y de la vista; avoidDist: distancia mínima).
// Primero se ubican las piezas chicas, que tienen menos lugar.
// -> { placed:[{x,y,label}], hidden:[label] }
export function placeLabels(view, minGap = 0, grid = 9, { avoidY = [], avoidDist = 0 } = {}) {
  const placed = []
  const hidden = []
  const order = view.rects
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => r.label)
    .sort((a, b) => a.r.w * a.r.h - b.r.w * b.r.h)
  for (const { r, i } of order) {
    const front = view.rects.slice(i + 1)
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2
    const candidates = [{ x: cx, y: cy }]
    for (let a = 0; a < grid; a++) {
      for (let b = 0; b < grid; b++) {
        candidates.push({ x: r.x + ((a + 0.5) / grid) * r.w, y: r.y + ((b + 0.5) / grid) * r.h })
      }
    }
    candidates.sort((p, q) => Math.hypot(p.x - cx, p.y - cy) - Math.hypot(q.x - cx, q.y - cy))
    const visible = candidates.filter((c) => !front.some((f) => inside(f, c.x, c.y)))
    if (!visible.length) {
      hidden.push(r.label)
      continue
    }
    const apart = (c) => placed.every((p) => Math.hypot(p.x - c.x, p.y - c.y) >= minGap)
    const offLines = (c) => avoidY.every((y) => Math.abs(c.y - y) >= avoidDist)
    const free = visible.find((c) => apart(c) && offLines(c)) || visible.find(apart) || visible[0]
    placed.push({ x: free.x, y: free.y, label: r.label })
  }
  const shown = new Set(placed.map((p) => p.label))
  return { placed, hidden: [...new Set(hidden)].filter((l) => !shown.has(l)) }
}
