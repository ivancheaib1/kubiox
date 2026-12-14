// Diseñá con IA: arma ambientes completos con los módulos de la biblioteca.
// Recibe una "receta" (DesignSpec) — del formulario, de la IA (Claude) o pegada
// desde otra IA — y devuelve un plan { spec, modules, accessories, warnings }
// que el proyecto aplica con applyKitchenPlan(). Puro (sin Pinia ni THREE.js).
//
// DesignSpec = { type: 'kitchen'|'bedroom'|'closet'|'living'|'dining'|'office'|'laundry'|'bathroom',
//                room, plinth, ...opciones del tipo }
// Ambiente: interior x = 0..largo, z = 0..ancho; pared del fondo en z = 0.
// Accesorios (camas, sofás…): transform = esquina mínima SIN girar + rotation_y.
// Los muebles de piso llevan el zócalo elegido (plinth) con los de la biblioteca.
import { planKitchen, normalizeSpec as normalizeKitchen, placeOnRun, footprint, normalizePlinth, plinthTemplate, plinthSlats, KITCHEN } from './KitchenPlanner.js'

export const ROOM_TYPES = [
  { id: 'kitchen', label: 'Cocina', icon: '🍳' },
  { id: 'bedroom', label: 'Dormitorio', icon: '🛏️' },
  { id: 'closet', label: 'Placares / vestidor', icon: '🚪' },
  { id: 'living', label: 'Living / sala', icon: '🛋️' },
  { id: 'dining', label: 'Comedor', icon: '🍽️' },
  { id: 'office', label: 'Escritorio / oficina', icon: '💼' },
  { id: 'laundry', label: 'Lavadero', icon: '🧺' },
  { id: 'bathroom', label: 'Baño', icon: '🚿' }
]

export const ROOM_DEFAULTS = {
  bedroom: { bed: 'queen', wardrobe: 'sliding', wardrobe_wall: 'left', wardrobe_width: 0, nightstands: true, dresser: true,
    desk: false, desk_type: 'simple', shelves: false, tv: false, shoe_rack: false },
  closet: { layout: 'L', doors: 'sliding', height: 'standard', drawers: true, shoe_rack: true, island: false },
  living: { tv: true, rack_width: 0, shelves: true, floating_shelves: false, wall_cabinets: false, glass_cabinet: false,
    bar: false, desk: false, sofa: '3', armchair: true, coffee_table: true },
  dining: { seats: 6, shape: 'rect', legs: 'wood', sideboard: true, glass_cabinet: false, bar: false },
  office: { desk: 'drawers', desk_width: 1400, drawer_unit: false, bookshelves: 2, floating_shelves: true, cabinet: false, chair: true },
  laundry: { washer: true, sink: true, tower: true, uppers: true, countertop: 'granite' },
  bathroom: { vanity_width: 800, sinks: 1, mount: 'floor', mirror_cabinet: true, tower: false }
}
// Zócalo por defecto de los muebles de piso (en la cocina va el de KitchenPlanner).
export const ROOM_PLINTH = { type: 'armado', height: 100 }

const TYPES = ROOM_TYPES.map((t) => t.id)
const num = (v, d, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(+v) && +v > 0 ? +v : d))
const pick = (v, list, d) => (list.includes(v) ? v : d)
const ROOM_SIZE = { closet: [2400, 2000], laundry: [2400, 1800], bathroom: [2000, 1800], office: [3200, 2800] }

export function normalizeDesign(raw = {}) {
  const type = TYPES.includes(raw.type) ? raw.type : 'kitchen'
  if (type === 'kitchen') return { ...normalizeKitchen(raw), type }
  const r = raw.room || {}
  const [dl, dw] = ROOM_SIZE[type] || [3600, 3200]
  const room = {
    length: num(r.length, dl, 1500, 12000),
    width: num(r.width, dw, 1500, 12000),
    height: num(r.height, 2600, 2100, 4000)
  }
  const d = ROOM_DEFAULTS[type]
  const o = { ...d, ...(raw[type] || {}) }
  // Números y opciones cerradas acotados (la receta puede venir de una IA).
  if (type === 'bedroom') o.wardrobe_width = Math.round(+o.wardrobe_width > 0 ? num(o.wardrobe_width, 0, 900, 6000) : 0)
  if (type === 'living') o.rack_width = Math.round(+o.rack_width > 0 ? num(o.rack_width, 0, 800, 4000) : 0)
  if (type === 'dining') {
    o.seats = [4, 6, 8, 10].includes(+o.seats) ? +o.seats : d.seats
    o.shape = o.seats === 4 ? pick(o.shape, ['rect', 'square'], 'rect') : 'rect'
    o.legs = pick(o.legs, ['wood', 'iron', 'round'], d.legs)
  }
  if (type === 'office') {
    o.desk = pick(o.desk, ['simple', 'drawers', 'two_drawers'], d.desk)
    o.desk_width = Math.round(num(o.desk_width, d.desk_width, 900, 2400))
    o.bookshelves = Math.round(Math.min(4, Math.max(0, +o.bookshelves || 0)))
  }
  if (type === 'bathroom') {
    o.vanity_width = Math.round(num(o.vanity_width, d.vanity_width, 500, 2000))
    o.sinks = +o.sinks === 2 ? 2 : 1
    o.mount = o.mount === 'wall' ? 'wall' : 'floor'
  }
  if (type === 'laundry') o.countertop = o.countertop === 'board' ? 'board' : 'granite'
  return { type, room, [type]: o, plinth: normalizePlinth(raw.plinth, ROOM_PLINTH), notes: typeof raw.notes === 'string' ? raw.notes : '' }
}

const ACC = {
  cama_1_plaza: [900, 550, 1950], cama_2_plazas: [1400, 550, 1950], cama_queen: [1600, 550, 2000], cama_king: [2000, 550, 2000],
  sofa_3: [2100, 850, 900], sofa_2: [1600, 850, 900], sillon: [850, 850, 850], silla: [450, 900, 500], tv: [1240, 720, 80]
}
// Accesorio por su CENTRO en planta (más fácil de pensar), con giro.
function acc(id, cx, cz, rot = 0, y = 0) {
  const [w, h, d] = ACC[id]
  return { catalog_id: id, dimensions: { width: w, height: h, depth: d }, transform: { x: cx - w / 2, y, z: cz - d / 2, rotation_y: rot } }
}
// Módulo contra una pared, desde la posición s a lo largo de esa pared.
function onWall(wall, room, template_id, s, params, extra = {}) {
  return { template_id, run: wall, params, transform: placeOnRun({ wall }, room, s, params.width, params.depth, extra.y || 0), ...(extra.name ? { name: extra.name } : {}), ...(extra.structure ? { structure: extra.structure } : {}) }
}
// Reparte un largo en módulos de entre 800 y 1200 mm.
function splitWide(len, target = 1000) {
  if (len < 450) return []
  const n = Math.max(1, Math.round(len / target))
  return Array.from({ length: n }, () => Math.round((len / n) * 10) / 10)
}

// Huellas en planta de lo que ya está en el piso (para no pisarse).
const fpOf = (it) => it.catalog_id
  ? footprint(it.transform, it.dimensions.width, it.dimensions.depth)
  : footprint(it.transform, it.params.width, it.params.depth)
const hits = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1 && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 1
// Agrega un módulo de piso si no choca con nada de lo que ya hay; si choca, avisa.
function tryPlace(plan, item, warning) {
  const f = fpOf(item)
  const { length: L, width: W } = plan.room
  const inside = f.x0 > -1 && f.z0 > -1 && f.x1 < L + 1 && f.z1 < W + 1
  const floor = [...plan.modules.filter((m) => !m.wallMounted), ...plan.accessories.filter((a) => !(a.transform.y > 0))]
  if (inside && !floor.some((o) => hits(f, fpOf(o)))) { plan.modules.push(item); return true }
  if (warning) plan.warnings.push(warning)
  return false
}
// Cursor a lo largo de una pared lateral: pone módulos uno tras otro desde `from`.
function sideCursor(plan, wall, from) {
  let s = from
  return (template_id, params, extra = {}, warning) => {
    const item = onWall(wall, plan.room, template_id, s, params, extra)
    if (extra.wallMounted) item.wallMounted = true
    const ok = tryPlace(plan, item, warning)
    if (ok) s += params.width + 50
    return ok
  }
}

// Muebles que van al piso (llevan zócalo o patas); escritorios, mesas, estantes y colgantes no.
const FLOOR_TPL = /^(placard_|biblioteca|rack_tv|mesa_luz|comoda_|zapatero|cajonero_|base_|torre_|mod_)/

// Zócalo de la biblioteca debajo de cada mueble de piso (o patas regulables). El
// alto total del mueble no cambia: el cuerpo se achica lo que mide el zócalo.
export function applyFloorPlinth(modules, plinth) {
  const out = []
  const h = plinth.type === 'none' ? 0 : plinth.height
  for (const m of modules) {
    if (!FLOOR_TPL.test(m.template_id) || m.wallMounted || (m.transform.y || 0) > 0 || m.params.height - h < 200) { out.push(m); continue }
    const st = { ...(m.structure || {}) }
    if (/^placard_/.test(m.template_id)) st.inner_plinth = { enabled: false } // el placard ya no lleva su zócalo interno
    if (plinth.type === 'none') { out.push({ ...m, structure: st }); continue }
    if (plinth.type === 'patas') { out.push({ ...m, structure: { ...st, legs: { enabled: true, height: h } } }); continue }
    const { width: w, depth: d } = m.params
    const rot = ((m.transform.rotation_y || 0) * Math.PI) / 180
    const cx = m.transform.x + w / 2, cz = m.transform.z + d / 2
    // Hacia el frente del mueble (z local +), girado como el mueble.
    const fx = Math.sin(rot), fz = Math.cos(rot)
    const S = KITCHEN.PLINTH_SETBACK
    const frente = plinth.type === 'frente'
    const pd = frente ? 18 : d - S
    const shift = frente ? d / 2 - S - 9 : -S / 2 // del centro del mueble al centro del zócalo
    const pcx = cx + fx * shift, pcz = cz + fz * shift
    out.push({
      template_id: plinthTemplate(plinth.type, h), run: m.run,
      params: { width: w, height: frente ? h - 10 : h, depth: pd },
      ...(frente ? {} : { structure: { plinth_frame: { slats: plinthSlats(w), back: plinth.type === 'armado' } } }),
      transform: { x: pcx - w / 2, y: 0, z: pcz - pd / 2, rotation_y: m.transform.rotation_y || 0 }
    })
    out.push({ ...m, structure: st, params: { ...m.params, height: m.params.height - h }, transform: { ...m.transform, y: h } })
  }
  return out
}

function planBedroom(spec) {
  const { room } = spec
  const o = spec.bedroom
  const plan = { room, modules: [], accessories: [], warnings: [] }
  const bedId = { single: 'cama_1_plaza', double: 'cama_2_plazas', queen: 'cama_queen', king: 'cama_king' }[o.bed] || 'cama_queen'
  const [bw, , bd] = ACC[bedId]
  // Placard en una pared lateral (o al fondo), dejando 800 mm de paso hacia la puerta.
  let x0 = 0, x1 = room.length
  const side = o.wardrobe_wall === 'right' ? 'right' : o.wardrobe_wall === 'back' ? 'back' : 'left'
  if (o.wardrobe !== 'none') {
    const avail = side === 'back' ? room.length : room.width - 800
    const w = Math.min(avail, o.wardrobe_width || 2700)
    if (w < 900) plan.warnings.push('No hay lugar para el placard.')
    else {
      if (o.wardrobe_width > avail) plan.warnings.push(`El placard se achicó a ${Math.round(w)} mm para dejar el paso.`)
      const sliding = o.wardrobe === 'sliding'
      const h = Math.min(2400, room.height - 100)
      // De más de 2,7 m se arma en dos cuerpos.
      const parts = w > 2700 ? splitWide(w, 2000) : [w]
      let s = side === 'back' ? (room.length - w) / 2 : 0
      for (const pw of parts) {
        const tpl = sliding ? (pw >= 2100 ? 'placard_corredizo_3' : 'placard_corredizo_2') : (pw >= 2100 ? 'placard_3_puertas_bat' : 'placard_2_puertas_bat')
        plan.modules.push(onWall(side, room, tpl, s, { width: pw, height: h, depth: 600 }))
        s += pw
      }
      if (side === 'left') x0 = 600
      else if (side === 'right') x1 = room.length - 600
    }
  }
  // Cama con la cabecera contra la pared del fondo (o la de enfrente si el placard está al fondo).
  const backBusy = o.wardrobe !== 'none' && side === 'back'
  const bedCx = (x0 + x1) / 2
  const nsW = 500
  if (x1 - x0 < bw + 200) plan.warnings.push('La cama queda muy justa con el placard.')
  if (backBusy) {
    plan.accessories.push(acc(bedId, bedCx, room.width - bd / 2, 180))
  } else {
    plan.accessories.push(acc(bedId, bedCx, bd / 2))
    if (o.nightstands && x1 - x0 >= bw + 2 * (nsW + 60)) {
      for (const s of [bedCx - bw / 2 - 50 - nsW, bedCx + bw / 2 + 50]) {
        plan.modules.push(onWall('back', room, 'mesa_luz', s, { width: nsW, height: 550, depth: 400 }))
      }
    } else if (o.nightstands) plan.warnings.push('No entran las mesas de luz al lado de la cama.')
  }
  // TV frente a la cama, en la pared de enfrente.
  if (o.tv) {
    if (backBusy) plan.warnings.push('Con el placard al fondo la TV no tiene pared libre frente a la cama.')
    else if (room.width - bd - 400 < 600) plan.warnings.push('No hay lugar para el rack de TV frente a la cama.')
    else {
      const rw = Math.min(1400, x1 - x0 - 200)
      if (tryPlace(plan, onWall('front', room, 'rack_tv', bedCx - rw / 2, { width: rw, height: 500, depth: 400 }), 'No entra el rack de TV.')) {
        plan.accessories.push(acc('tv', bedCx, room.width - 200, 180, 500))
      }
    }
  }
  // Cómoda, escritorio y zapatero en la pared libre, desde la puerta hacia el fondo.
  const freeWall = side === 'right' ? 'left' : 'right'
  const items = []
  if (o.dresser) items.push(['comoda_4_cajones', { width: 1000, height: 800, depth: 500 }, {}, 'No entra la cómoda.'])
  if (o.desk) items.push([o.desk_type === 'drawers' ? 'escritorio_cajonera' : 'escritorio_simple', { width: 1200, height: 750, depth: 550 }, {}, 'No entra el escritorio.'])
  if (o.shoe_rack) items.push(['zapatero', { width: 800, height: 1200, depth: 350 }, {}, 'No entra el zapatero.'])
  // Se ponen de la puerta (900 mm libres) hacia el fondo: el cursor va hacia atrás.
  let s = room.width - 900
  for (const [tpl, params, extra, warn] of items) {
    s -= params.width
    const item = onWall(freeWall, room, tpl, s, params, extra)
    if (tryPlace(plan, item, warn)) {
      if (o.shelves && /^escritorio/.test(tpl)) {
        const sh = onWall(freeWall, room, 'estante_flotante', s, { width: params.width, height: 250, depth: 200 }, { y: 1150 })
        sh.wallMounted = true
        plan.modules.push(sh)
      }
      s -= 50
    } else s += params.width
  }
  return plan
}

function planCloset(spec) {
  const { room } = spec
  const o = spec.closet
  const plan = { room, modules: [], accessories: [], warnings: [] }
  const h = o.height === 'ceiling' ? Math.min(2800, room.height) : Math.min(2400, room.height - 100)
  const D = 600
  const walls = [{ wall: 'back', start: 0, end: room.length }]
  if (o.layout === 'L' || o.layout === 'U') walls.push({ wall: 'left', start: D, end: room.width - 700 })
  if (o.layout === 'U') walls.push({ wall: 'right', start: D, end: room.width - 700 })
  if (o.layout === 'U' && room.length - 2 * D < 900) plan.warnings.push('El paso dentro del vestidor queda de menos de 90 cm.')
  // Zapatero al final de la primera pared lateral (o en la derecha, si no hay laterales).
  const shoeWall = o.shoe_rack ? (walls.find((w) => w.wall !== 'back') || null) : null
  if (shoeWall) shoeWall.end -= 850
  const tpl = o.doors === 'sliding' ? 'placard_corredizo_2' : o.doors === 'open' ? 'biblioteca_modulo' : 'placard_2_puertas_bat'
  for (const w of walls) {
    let s = w.start
    const parts = splitWide(w.end - w.start, o.doors === 'sliding' ? 1600 : 1000)
    parts.forEach((pw, i) => {
      // Un módulo de cajones en el tramo principal (ropa doblada).
      const t = w.wall === 'back' && o.drawers && i === Math.floor(parts.length / 2) && parts.length > 1 ? 'cajonero_5' : tpl
      const params = t === 'cajonero_5' ? { width: Math.min(pw, 900), height: 1000, depth: 550 } : { width: pw, height: h, depth: D }
      plan.modules.push(onWall(w.wall, room, t, s + (pw - params.width) / 2, params))
      s += pw
    })
  }
  if (o.shoe_rack) {
    if (shoeWall) plan.modules.push(onWall(shoeWall.wall, room, 'zapatero', shoeWall.end + 50, { width: 800, height: 1200, depth: 350 }))
    else tryPlace(plan, onWall('right', room, 'zapatero', room.width - 1500, { width: 800, height: 1200, depth: 350 }), 'No entra el zapatero.')
  }
  // Isla de cajones al medio (vestidor grande), con 80 cm de paso alrededor.
  if (o.island) {
    const xa = walls.some((w) => w.wall === 'left') ? D : 0
    const xb = walls.some((w) => w.wall === 'right') ? room.length - D : room.length
    const iw = 1200, id = 600
    const cx = (xa + xb) / 2, cz = D + 800 + id / 2
    if (xb - xa < iw + 1600 || cz + id / 2 + 800 > room.width) plan.warnings.push('No hay lugar para la isla de cajones (hace falta 80 cm de paso alrededor).')
    else plan.modules.push({ template_id: 'cajonero_4', run: 'island', name: 'Isla de cajones', params: { width: iw, height: 900, depth: id },
      transform: { x: cx - iw / 2, y: 0, z: cz - id / 2, rotation_y: 0 } })
  }
  return plan
}

function planLiving(spec) {
  const { room } = spec
  const o = spec.living
  const plan = { room, modules: [], accessories: [], warnings: [] }
  const rackW = Math.min(o.rack_width || 1800, room.length - 1000)
  const cx = room.length / 2
  if (o.tv) {
    plan.modules.push(onWall('back', room, 'rack_tv', cx - rackW / 2, { width: rackW, height: 500, depth: 400 }))
    plan.accessories.push(acc('tv', cx, 400 / 2, 0, 500))
    // Arriba de la TV: estantes flotantes o muebles colgantes (desde 1,45 m).
    if (o.wall_cabinets) {
      const parts = splitWide(rackW, 900)
      let s = cx - rackW / 2
      for (const pw of parts) {
        const m = onWall('back', room, pw >= 700 ? 'alto_2_puertas' : 'alto_1_puerta', s, { width: pw, height: 400, depth: 350 }, { y: Math.min(1700, room.height - 500), name: 'Colgante' })
        m.wallMounted = true
        plan.modules.push(m)
        s += pw
      }
    } else if (o.floating_shelves) {
      for (const [k, y] of [[0, 1350], [1, 1650]]) {
        const w = Math.min(1200, rackW)
        const m = onWall('back', room, 'estante_flotante', cx - rackW / 2 + (k ? rackW - w : 0), { width: w, height: 250, depth: 200 }, { y })
        m.wallMounted = true
        plan.modules.push(m)
      }
    }
  }
  if (o.shelves || o.glass_cabinet) {
    const side = (room.length - rackW) / 2 - 100
    const bw = Math.min(800, side)
    const bh = Math.min(2100, room.height - 200)
    if (bw >= 400) {
      // Vitrina a la derecha del rack si se pidió; biblioteca del otro lado (o de los dos).
      const left = o.shelves ? ['biblioteca_modulo', { width: bw, height: bh, depth: 350 }] : null
      const right = o.glass_cabinet ? ['mod_vitrina_vidrio', { width: bw, height: Math.min(1800, bh), depth: 350 }] : left
      if (left) plan.modules.push(onWall('back', room, left[0], cx - rackW / 2 - 50 - bw, left[1]))
      if (right) plan.modules.push(onWall('back', room, right[0], cx + rackW / 2 + 50, right[1]))
    } else plan.warnings.push('No entran las bibliotecas al lado del rack.')
  }
  const sofaId = o.sofa === '2' ? 'sofa_2' : 'sofa_3'
  const [sw, , sd] = ACC[sofaId]
  // Sofá mirando a la TV, a ~2,6 m de la pantalla (o lo que permita el ambiente).
  const sofaCz = Math.min(room.width - sd / 2 - 100, 400 + 2600 + sd / 2)
  if (o.sofa !== 'none' && sofaCz - sd / 2 < 1800) plan.warnings.push('El sofá queda cerca de la TV: conviene un ambiente más profundo.')
  if (o.sofa !== 'none') plan.accessories.push(acc(sofaId, cx, sofaCz, 180))
  if (o.coffee_table) {
    // A 45 cm del sofá (o al medio, si el espacio es chico).
    const sofaFront = sofaCz - sd / 2
    const tz = Math.max((400 + sofaFront) / 2, sofaFront - 450 - 300)
    plan.modules.push({ template_id: 'mesa_ratona_cano_redondo', run: 'center', params: { width: 1100, height: 400, depth: 600 },
      transform: { x: cx - 550, y: 0, z: tz - 300, rotation_y: 0 } })
  }
  if (o.armchair) {
    const ax = cx + sw / 2 + 600
    if (ax + 425 < room.length) plan.accessories.push(acc('sillon', ax, sofaCz - 700, -90))
  }
  // Pared izquierda: barra/bar y rincón de escritorio.
  const put = sideCursor(plan, 'left', 600)
  if (o.bar) put('mod_puertas_mixto', { width: 1200, height: 900, depth: 400 }, { name: 'Bar' }, 'No entra el mueble bar en la pared izquierda.')
  if (o.desk) put('escritorio_simple', { width: 1200, height: 750, depth: 550 }, {}, 'No entra el escritorio en la pared izquierda.')
  return plan
}

function planDining(spec) {
  const { room } = spec
  const o = spec.dining
  const plan = { room, modules: [], accessories: [], warnings: [] }
  const seats = o.seats
  const square = o.shape === 'square'
  const [tw, td] = square ? [1000, 1000] : { 4: [1200, 800], 6: [1600, 900], 8: [2000, 1000], 10: [2400, 1000] }[seats]
  const tpl = square
    ? (o.legs === 'wood' ? 'mesa_cuadrada_madera' : 'mesa_cuadrada_cano_cuadrado')
    : { wood: 'mesa_rect_madera', iron: 'mesa_rect_cano_cuadrado', round: 'mesa_rect_cano_redondo' }[o.legs]
  // Mesa en el medio del espacio libre (descontando el aparador o la vitrina del fondo).
  const backD = o.sideboard || o.glass_cabinet ? 450 : 0
  const cx = room.length / 2
  const cz = backD + (room.width - backD) / 2
  if (room.length < tw + 1600 || room.width - backD < td + 1600) plan.warnings.push('La mesa queda justa: conviene 80 cm de paso alrededor para correr las sillas.')
  plan.modules.push({ template_id: tpl, run: 'center', params: { width: tw, height: 750, depth: td },
    transform: { x: cx - tw / 2, y: 0, z: cz - td / 2, rotation_y: 0 } })
  // Sillas: a lo largo de los dos lados largos; con 6+ (o mesa cuadrada) también en las cabeceras.
  const ends = seats >= 6 || square ? 2 : 0
  const perSide = (seats - ends) / 2
  for (let i = 0; i < perSide; i++) {
    const x = cx - tw / 2 + (i + 0.5) * (tw / perSide)
    plan.accessories.push(acc('silla', x, cz - td / 2 - 260, 0))
    plan.accessories.push(acc('silla', x, cz + td / 2 + 260, 180))
  }
  if (ends) {
    plan.accessories.push(acc('silla', cx - tw / 2 - 260, cz, 90))
    plan.accessories.push(acc('silla', cx + tw / 2 + 260, cz, -90))
  }
  const aw = Math.min(1800, room.length - 1000)
  if (o.sideboard) {
    plan.modules.push(onWall('back', room, 'rack_tv', cx - aw / 2, { width: aw, height: 800, depth: 450 }, { name: 'Aparador' }))
  }
  if (o.glass_cabinet) {
    // Al lado del aparador, o sola al centro del fondo.
    const s = o.sideboard ? cx + aw / 2 + 100 : cx - 400
    if (!o.sideboard || room.length - aw >= 1800) plan.modules.push(onWall('back', room, 'mod_vitrina_vidrio', s, { width: 800, height: 1800, depth: 400 }))
    else plan.warnings.push('No entra la vitrina al lado del aparador.')
  }
  if (o.bar) {
    const put = sideCursor(plan, 'left', 300)
    put('mod_puertas_mixto', { width: 1200, height: 900, depth: 400 }, { name: 'Bar' }, 'No entra el mueble bar en la pared izquierda.')
  }
  return plan
}

function planOffice(spec) {
  const { room } = spec
  const o = spec.office
  const plan = { room, modules: [], accessories: [], warnings: [] }
  // Escritorio al centro de la pared del fondo, con la cajonera a su derecha.
  const dw = Math.min(o.desk_width, room.length - 600)
  const cuW = o.drawer_unit ? 450 : 0
  const total = dw + (cuW ? cuW + 50 : 0)
  const s0 = (room.length - total) / 2
  const deskTpl = { simple: 'escritorio_simple', drawers: 'escritorio_cajonera', two_drawers: 'escritorio_2_cajones' }[o.desk]
  plan.modules.push(onWall('back', room, deskTpl, s0, { width: dw, height: 750, depth: 600 }))
  if (cuW) plan.modules.push(onWall('back', room, 'cajonero_3', s0 + dw + 50, { width: cuW, height: 700, depth: 500 }, { name: 'Cajonera' }))
  if (o.floating_shelves) {
    for (const y of [1150, 1500]) {
      const m = onWall('back', room, 'estante_flotante', s0, { width: dw, height: 250, depth: 200 }, { y })
      m.wallMounted = true
      plan.modules.push(m)
    }
  }
  if (o.chair) plan.accessories.push(acc('silla', s0 + dw / 2, 600 + 260, 180))
  // Bibliotecas en la pared izquierda; mueble de guardado en la derecha.
  const bh = Math.min(2100, room.height - 200)
  const left = sideCursor(plan, 'left', 700)
  for (let i = 0; i < o.bookshelves; i++) {
    if (!left('biblioteca_modulo', { width: 800, height: bh, depth: 350 }, {}, `Entraron ${i} de las ${o.bookshelves} bibliotecas.`)) break
  }
  if (o.cabinet) sideCursor(plan, 'right', 700)('mod_puertas_abajo', { width: 800, height: 1800, depth: 400 }, { name: 'Archivo' }, 'No entra el mueble de guardado.')
  return plan
}

function planLaundry(spec) {
  const { room } = spec
  const o = spec.laundry
  const plan = { room, modules: [], accessories: [], warnings: [] }
  const K = KITCHEN
  const baseH = K.COUNTER_H - K.TOP_TH // alto total del bajo (el zócalo sale de acá)
  let a = 0
  const b = room.length
  // Torre escobero en la punta izquierda.
  if (o.tower) {
    plan.modules.push(onWall('back', room, 'torre_puertas_abajo', 0, { width: 600, height: Math.min(2100, room.height - 300), depth: K.BASE_D }, { name: 'Escobero' }))
    a = 600
  }
  // Pileta, lugar para el lavarropas (sin mueble, debajo de la mesada) y bajos de relleno.
  const segs = []
  if (o.sink) segs.push({ kind: 'sink', w: 800 })
  if (o.washer) segs.push({ kind: 'washer', w: 650 })
  const fixedW = segs.reduce((t, sg) => t + sg.w, 0)
  if (fixedW > b - a) { plan.warnings.push('No entran la pileta y el lavarropas en la pared.'); segs.length = 0 }
  const rest = b - a - segs.reduce((t, sg) => t + sg.w, 0)
  const fills = rest < K.MIN_MOD ? [] : rest < 450 ? [rest] : splitWide(rest, 700)
  let s = a
  for (const sg of [...segs, ...fills.map((w) => ({ w }))]) {
    if (sg.kind !== 'washer') {
      plan.modules.push(onWall('back', room, sg.kind === 'sink' ? 'base_fregadero' : sg.w >= 700 ? 'base_2_puertas' : 'base_1_puerta', s, { width: sg.w, height: baseH, depth: K.BASE_D }))
    }
    s += sg.w
  }
  if (s - a > 0) {
    const top = onWall('back', room, 'mesada_cocina', a, { width: s - a, height: K.TOP_TH, depth: K.TOP_D }, {
      y: baseH, structure: { countertop: { top: o.countertop, color: '#3b3b3b', sink_cut: o.sink ? '760×430' : null } } })
    top.wallMounted = true
    plan.modules.push(top)
  }
  if (rest > 0 && rest < K.MIN_MOD) plan.warnings.push(`Sobran ${Math.round(rest)} mm al final de la pared.`)
  // Alacenas sobre todo lo que no es torre.
  if (o.uppers) {
    const upperH = Math.min(K.UPPER_H, room.height - K.UPPER_Y - 50)
    let p = a
    for (const w of splitWide(b - a, 800)) {
      const m = onWall('back', room, w >= 700 ? 'alto_2_puertas' : 'alto_1_puerta', p, { width: w, height: upperH, depth: K.UPPER_D }, { y: K.UPPER_Y })
      m.wallMounted = true
      plan.modules.push(m)
      p += w
    }
  }
  return plan
}

function planBathroom(spec) {
  const { room } = spec
  const o = spec.bathroom
  const plan = { room, modules: [], accessories: [], warnings: [] }
  const towerW = o.tower ? 400 : 0
  const vw = Math.min(o.vanity_width, room.length - towerW - 100)
  if (vw < o.vanity_width) plan.warnings.push(`El vanitory se achicó a ${Math.round(vw)} mm.`)
  const sinks = o.sinks === 2 && vw >= 1200 ? 2 : 1
  if (o.sinks === 2 && sinks === 1) plan.warnings.push('Para dos bachas el vanitory tiene que medir 1,20 m o más.')
  const s0 = (room.length - vw - (towerW ? towerW + 50 : 0)) / 2
  // Vanitory: de piso (con zócalo) o colgado (abajo libre, a 35 cm del piso).
  const VD = 480, top = 850, TH = 20
  const hung = o.mount === 'wall'
  const vh = hung ? 500 : top - TH
  const y = hung ? top - TH - vh : 0
  const parts = sinks === 2 ? [vw / 2, vw / 2] : [vw]
  let s = s0
  for (const pw of parts) {
    const m = onWall('back', room, 'base_fregadero', s, { width: pw, height: vh, depth: VD }, { y, name: 'Vanitory' })
    if (hung) m.wallMounted = true
    plan.modules.push(m)
    s += pw
  }
  const vt = onWall('back', room, 'mesada_cocina', s0, { width: vw, height: TH, depth: VD + 20 }, {
    y: top - TH, structure: { countertop: { top: 'granite', color: '#e8e4dc', sink_cut: sinks === 2 ? '2 × 450×350' : '450×350' } } })
  vt.wallMounted = true
  plan.modules.push(vt)
  // Botiquín sobre el vanitory (puertas con espejo, se pegan al frente).
  if (o.mirror_cabinet) {
    const m = onWall('back', room, vw >= 700 ? 'alto_2_puertas' : 'alto_1_puerta', s0, { width: vw, height: 700, depth: 150 }, { y: 1250, name: 'Botiquín' })
    m.wallMounted = true
    plan.modules.push(m)
  }
  if (o.tower) plan.modules.push(onWall('back', room, 'torre_puertas_abajo', s0 + vw + 50, { width: towerW, height: Math.min(1800, room.height - 300), depth: 350 }, { name: 'Columna' }))
  return plan
}

export function planRoom(rawSpec) {
  const spec = normalizeDesign(rawSpec)
  if (spec.type === 'kitchen') return { ...planKitchen(spec), spec }
  const fn = { bedroom: planBedroom, closet: planCloset, living: planLiving, dining: planDining, office: planOffice, laundry: planLaundry, bathroom: planBathroom }[spec.type]
  const { modules, accessories, warnings } = fn(spec)
  const clean = applyFloorPlinth(modules, spec.plinth).map(({ wallMounted, ...m }) => m)
  return { spec, modules: clean, accessories, warnings }
}

export { footprint }
