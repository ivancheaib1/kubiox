// Armador automático de cocinas. Recibe una "receta" (KitchenSpec) — la arma el
// usuario con el formulario o una IA (Claude, Codex, Gemini, vía la API) — y
// devuelve un plan con los módulos de la biblioteca ya ubicados en el ambiente.
// Puro: sin Pinia ni THREE.js (se prueba y se usa igual en cualquier lado).
//
// Ambiente: interior de x = 0..largo y z = 0..ancho; pared del fondo en z = 0,
// laterales en x = 0 (izquierda) y x = largo (derecha). Los muebles miran hacia
// adentro. Medidas en mm.
//
// KitchenSpec = {
//   room: { length, width, height },
//   layout: 'linear' | 'L' | 'U' | 'parallel',
//   corner_side: 'left' | 'right',            // en L: qué pared lateral
//   fridge: { enabled, position: 'start' | 'end' },
//   tall_oven: boolean,                       // torre de horno junto a la heladera
//   sink: boolean, cooktop: 'anafe' | 'none',
//   uppers: boolean,                          // alacenas
//   drawers: 'auto' | 'few' | 'some' | 'many' | 'custom',
//   drawer_units: { c3, c4, c2p1g, cubertero },  // en 'custom': cuántos cajoneros de cada tipo
//   countertop: 'granite' | 'board',
//   island: { enabled, size: 'auto'|'small'|'medium'|'large', cooktop, seats, base, top, bar, rounded },
//   plinth: { type: 'armado'|'armado_sin_fondo'|'frente'|'patas'|'none', height },  // zócalos de la biblioteca
//   notes: string
// }

export const KITCHEN = {
  // BASE_H: el armador lo deriva de la mesada (COUNTER_H − TOP_TH − zócalo) = 720 con zócalo 150.
  BASE_D: 550, BASE_H: 720, PLINTH_H: 150, TOP_TH: 30, TOP_D: 600,
  UPPER_D: 350, UPPER_H: 700, UPPER_Y: 1450,
  FRIDGE_W: 700, FRIDGE_D: 700, FRIDGE_H: 1800, TOWER_W: 600, TOWER_H: 2100,
  SINK_W: 800, COOK_W: 600, PASSAGE: 1000, MIN_MOD: 300,
  CORNER_ARM: 900, HOOD_H: 180, // esquinero en L: brazo sobre cada pared
  BOARD_LEN: 2750, // largo de placa por defecto (zócalo en tramos)
  COUNTER_H: 900, // la mesada queda siempre a esta altura, sea cual sea el zócalo
  PLINTH_SETBACK: 50 // el zócalo va retirado del frente de los bajos
}

// Zócalos: los de la biblioteca (categoría Zócalos). armado = frente, fondo,
// laterales y listones con los muebles apoyados arriba; frente = solo la tira;
// patas = patas regulables en cada mueble (structure.legs); none = sin nada.
export const PLINTH_TYPES = ['armado', 'armado_sin_fondo', 'frente', 'patas', 'none']
export function normalizePlinth(raw, d = { type: 'armado', height: 150 }) {
  const type = PLINTH_TYPES.includes(raw?.type) ? raw.type : d.type
  return { type, height: type === 'none' ? 0 : Math.round(num(raw?.height, d.height, 50, 200)) }
}
// Módulo de la biblioteca para un zócalo de ese tipo y alto.
export function plinthTemplate(type, height) {
  if (type === 'frente') return 'zocalo_frente'
  if (type === 'armado_sin_fondo') return 'zocalo_armado_sin_fondo'
  return height >= 125 ? 'zocalo_armado_15' : 'zocalo_armado_10'
}
// Listones de un zócalo armado: uno cada ~40 cm (1200 → 2, 2400 → 5).
export const plinthSlats = (len) => Math.max(1, Math.ceil(len / 400) - 1)
// Altura donde apoyan los muebles y cuánto del alto total es zócalo o patas.
export function plinthLift(p) {
  return p.type === 'patas' || p.type === 'none' ? 0 : p.height
}

export const DEFAULT_SPEC = {
  room: { length: 3600, width: 3000, height: 2600 },
  layout: 'L',
  corner_side: 'left',
  fridge: { enabled: true, position: 'end' },
  tall_oven: false,
  sink: true,
  cooktop: 'anafe',
  uppers: true,
  drawers: 'auto',
  drawer_units: { c3: 0, c4: 0, c2p1g: 0, cubertero: 0 },
  countertop: 'granite',
  island: { enabled: false, size: 'auto', cooktop: false, seats: true, base: 'cabinet', top: 'granite', bar: false, rounded: false },
  plinth: { type: 'armado', height: 150 },
  notes: ''
}

const LAYOUTS = ['linear', 'L', 'U', 'parallel']

// Tipos de cajonero bajo para elegir en la receta (drawers = 'custom').
export const DRAWER_UNITS = {
  c3: { label: '3 cajones', template_id: 'base_cajonera_3' },
  c4: { label: '4 cajones', template_id: 'base_cajonera_4' },
  c2p1g: { label: '2 chicos + 1 grande', template_id: 'base_cajonera_3', structure: { drawer_heights: [1, 1, 2] } },
  cubertero: { label: 'Con cubertero (push open)', template_id: 'base_cajonera_3', structure: { drawer_heights: [2, 1.5, 1.5], drawer_push_open: true, drawer_cutlery: true } }
}
const num = (v, d, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(+v) && +v > 0 ? +v : d))

// Completa y acota una receta (viene de una IA: no confiar en nada).
export function normalizeSpec(raw = {}) {
  const d = DEFAULT_SPEC
  const r = raw.room || {}
  return {
    ...d, ...raw,
    room: { length: num(r.length, d.room.length, 1500, 12000), width: num(r.width, d.room.width, 1500, 12000), height: num(r.height, d.room.height, 2100, 4000) },
    layout: LAYOUTS.includes(raw.layout) ? raw.layout : d.layout,
    corner_side: raw.corner_side === 'right' ? 'right' : 'left',
    fridge: { ...d.fridge, ...(raw.fridge || {}) },
    island: { ...d.island, ...(raw.island || {}) },
    drawers: ['auto', 'few', 'some', 'many', 'custom'].includes(raw.drawers) ? raw.drawers : d.drawers,
    drawer_units: Object.fromEntries(Object.keys(DRAWER_UNITS).map((k) => [k, Math.round(num(raw.drawer_units?.[k], 0, 0, 20))])),
    countertop: raw.countertop === 'board' ? 'board' : 'granite',
    cooktop: raw.cooktop === 'none' ? 'none' : 'anafe',
    plinth: normalizePlinth(raw.plinth, d.plinth)
  }
}

// Tramo (run) = pared con muebles: posición s a lo largo, de start a end.
// Convierte (s, ancho w, fondo d) a la transform del módulo (esquina mínima sin
// rotar + rotación alrededor del centro, como el resto del editor). inset =
// distancia de la pared a la cara de atrás del módulo.
export function placeOnRun(run, room, s, w, d, y = 0, inset = 0) {
  const c = inset + d / 2 // centro, medido desde la pared
  if (run.wall === 'back') return { x: s, y, z: c - d / 2, rotation_y: 0 }
  if (run.wall === 'front') return { x: s, y, z: room.width - c - d / 2, rotation_y: 180 }
  const cz = s + w / 2
  const cx = run.wall === 'left' ? c : room.length - c
  return { x: cx - w / 2, y, z: cz - d / 2, rotation_y: run.wall === 'left' ? 90 : -90 }
}

// Huella en planta (para chequear superposiciones): rectángulo en x/z.
export function footprint(t, w, d) {
  const swap = Math.abs(t.rotation_y || 0) % 180 === 90
  const cx = t.x + w / 2, cz = t.z + d / 2
  const fw = swap ? d : w, fd = swap ? w : d
  return { x0: cx - fw / 2, x1: cx + fw / 2, z0: cz - fd / 2, z1: cz + fd / 2 }
}

// En L/U las esquinas llevan un esquinero (brazo CORNER_ARM sobre cada pared):
// la pared del fondo lo reserva en su punta (cornerStart = izquierda, cornerEnd
// = derecha) y las laterales arrancan después de su brazo.
function runsFor(spec) {
  const { length: L, width: Wd } = spec.room
  const { CORNER_ARM } = KITCHEN
  const sideEnd = Wd - 100
  const corners = spec.layout === 'L' ? [spec.corner_side] : spec.layout === 'U' ? ['left', 'right'] : []
  const runs = [{ wall: 'back', start: 0, end: L, main: true, cornerStart: corners.includes('left'), cornerEnd: corners.includes('right') }]
  for (const side of corners) runs.push({ wall: side, start: CORNER_ARM, end: sideEnd, fromCorner: true })
  if (spec.layout === 'parallel') runs.push({ wall: 'front', start: 0, end: L })
  return runs
}

// Zócalo en tramos del largo máximo de la placa (+ el resto). Ej: 3600 con
// placa de 2750 → 2750 + 850.
export function plinthLengths(len, max = KITCHEN.BOARD_LEN) {
  const out = []
  let rest = Math.round(len * 10) / 10
  while (rest > max + 0.05) { out.push(max); rest = Math.round((rest - max) * 10) / 10 }
  if (rest > 0.05) out.push(rest)
  return out
}

// Parte un zócalo del plan (item con .plinth) en tramos de placa, uno al lado del otro.
export function splitPlinth(item, room, max = KITCHEN.BOARD_LEN) {
  const pl = item.plinth
  if (!pl || pl.len <= max + 0.05) return [item]
  let s = pl.s
  return plinthLengths(pl.len, max).map((w) => {
    const t = placeOnRun({ wall: pl.wall }, room, s, w, item.params.depth, 0, pl.inset)
    const part = { ...item, params: { ...item.params, width: w }, transform: t, plinth: { ...pl, s, len: w } }
    if (item.structure?.plinth_frame) part.structure = { ...item.structure, plinth_frame: { ...item.structure.plinth_frame, slats: plinthSlats(w) } }
    s += w
    return part
  })
}

// Reparte un hueco de largo G en módulos parecidos (300 a 900 mm). Ej: 2130 → 3 × 710.
export function splitGap(G) {
  if (G < KITCHEN.MIN_MOD) return []
  const n = Math.max(1, Math.round(G / 650))
  const w = Math.round((G / n) * 10) / 10
  return Array.from({ length: n }, () => w)
}

function doorTemplateFor(w) {
  return w >= 700 ? 'base_2_puertas' : 'base_1_puerta'
}

function baseTemplateFor(w, spec, nearCook) {
  if (spec.drawers === 'custom') return doorTemplateFor(w)
  if (w >= 700) return spec.drawers === 'many' ? 'base_cajonera_4' : 'base_2_puertas'
  if (spec.drawers === 'many' || nearCook) return w >= 500 ? 'base_cajonera_4' : 'base_cajonera_3'
  if ((spec.drawers === 'some' || spec.drawers === 'auto') && w <= 450) return 'base_cajonera_3'
  return 'base_1_puerta'
}

export function planKitchen(rawSpec) {
  const spec = normalizeSpec(rawSpec)
  const K = KITCHEN
  const room = spec.room
  const modules = []
  const accessories = []
  const warnings = []
  const runs = runsFor(spec)
  const pl = spec.plinth
  const baseY = plinthLift(pl)
  const baseH = K.COUNTER_H - K.TOP_TH - baseY // con patas, el alto del bajo incluye las patas
  const counterTopY = baseY + baseH
  const baseMods = [] // bajos que van sobre patas (spec.plinth.type = 'patas')
  const upperH = Math.min(K.UPPER_H, room.height - K.UPPER_Y - 50)

  if (spec.layout === 'parallel' && room.width - 2 * K.BASE_D < K.PASSAGE) warnings.push('El paso entre los dos frentes queda de menos de 1 m.')
  if (spec.layout === 'U' && room.length - 2 * K.BASE_D < K.PASSAGE) warnings.push('El paso dentro de la U queda de menos de 1 m.')

  // ¿Dónde va el anafe? En L/U al tramo lateral (triángulo de trabajo), si no al principal.
  const islandCook = spec.island.enabled && spec.island.cooktop
  const cookRunIdx = spec.cooktop === 'none' || islandCook ? -1 : runs.length > 1 ? 1 : 0
  // Heladera/torre: en la pared del fondo, en la punta que no tenga esquinero;
  // en U (las dos puntas con esquinero) van al final de la última lateral.
  const tallRunIdx = runs[0].cornerStart && runs[0].cornerEnd ? runs.length - 1 : 0

  // Cajoneros elegidos (drawers = 'custom'): se reparten al final entre los
  // bajos de relleno, primero bajo el anafe, después al lado y después el resto.
  const slots = []

  // Esquineros (bajo y alacena) en las puntas de la pared del fondo.
  const main = runs[0]
  for (const [on, side] of [[main.cornerStart, 'left'], [main.cornerEnd, 'right']]) {
    if (!on) continue
    const x = side === 'left' ? 0 : room.length - K.CORNER_ARM
    baseMods.push(modules.length)
    modules.push({
      template_id: side === 'left' ? 'esquinero_inferior' : 'esquinero_inferior_izq', run: 'corner',
      params: { width: K.CORNER_ARM, height: baseH, depth: K.BASE_D },
      structure: { corner: { arm: K.CORNER_ARM, side: side === 'left' ? 'right' : 'left', type: 'L' } },
      transform: { x, y: baseY, z: 0, rotation_y: 0 }
    })
    if (spec.uppers && upperH >= 300) {
      modules.push({
        template_id: 'esquinero_superior', run: 'corner',
        params: { width: K.CORNER_ARM, height: upperH, depth: K.UPPER_D },
        structure: { corner: { arm: K.CORNER_ARM, side: side === 'left' ? 'right' : 'left', type: 'L' } },
        transform: { x, y: K.UPPER_Y, z: 0, rotation_y: 0 }
      })
    }
  }

  runs.forEach((run, idx) => {
    // Elementos fijos en el tramo: [s0, s1, kind]
    const fixed = []
    let a = run.start + (run.cornerStart ? K.CORNER_ARM : 0)
    let b = run.end - (run.cornerEnd ? K.CORNER_ARM : 0)
    if (idx === tallRunIdx && (spec.fridge.enabled || spec.tall_oven)) {
      let atEnd = !run.main || !spec.fridge.enabled || spec.fridge.position !== 'start'
      if (atEnd && run.cornerEnd) atEnd = false
      else if (!atEnd && run.cornerStart) atEnd = true
      const take = (w, kind) => {
        fixed.push({ s: atEnd ? b - w : a, w, kind })
        if (atEnd) b -= w
        else a += w
      }
      if (spec.fridge.enabled) take(K.FRIDGE_W, 'fridge')
      if (spec.tall_oven) take(K.TOWER_W, 'tower')
    }
    const len = b - a
    if (len < K.MIN_MOD) { warnings.push(`La pared ${run.wall} no tiene lugar para muebles bajos.`); return }
    // Pileta al centro del tramo principal; anafe separado de la pileta (≥ 600 mm de mesada).
    const items = []
    if (run.main && spec.sink) items.push({ kind: 'sink', w: Math.min(K.SINK_W, len) })
    if (idx === cookRunIdx) items.push({ kind: 'cook', w: K.COOK_W })
    const itemsW = items.reduce((t, i) => t + i.w, 0)
    if (itemsW > len) { warnings.push(`No entran la pileta y el anafe en la pared ${run.wall}.`); items.length = 0 }
    // Posiciones: sink al centro; cook a 1/4 del otro lado (o al centro si está solo).
    const sink = items.find((i) => i.kind === 'sink')
    const cook = items.find((i) => i.kind === 'cook')
    if (sink && cook) {
      sink.s = a + Math.max(0, Math.round(len * 0.62 - sink.w / 2))
      cook.s = a + Math.max(0, Math.round(len * 0.2 - cook.w / 2))
      if (cook.s + cook.w + 600 > sink.s) cook.s = Math.max(a, sink.s - 600 - cook.w)
    } else if (sink) sink.s = a + Math.round((len - sink.w) / 2)
    else if (cook) cook.s = a + Math.round((len - cook.w) / 2)
    const placed = items.filter((i) => i.s !== undefined).sort((p, q) => p.s - q.s)

    // Rellenos entre elementos
    const segs = []
    let cursor = a
    for (const it of placed) {
      for (const w of splitGap(it.s - cursor)) segs.push({ w })
      segs.push(it)
      cursor = it.s + it.w
    }
    for (const w of splitGap(b - cursor)) segs.push({ w })
    // Si sobran milímetros por redondeo, se suman al último módulo de relleno.
    const used = segs.reduce((t, sg) => t + sg.w, 0)
    const slack = Math.round((b - a - used) * 10) / 10
    const lastFill = [...segs].reverse().find((sg) => !sg.kind)
    if (lastFill && Math.abs(slack) > 0.05) lastFill.w = Math.round((lastFill.w + slack) * 10) / 10

    let s = a
    segs.forEach((sg, i) => {
      const nearCook = segs[i - 1]?.kind === 'cook' || segs[i + 1]?.kind === 'cook'
      const custom = spec.drawers === 'custom'
      const tpl = sg.kind === 'sink' ? 'base_fregadero' : sg.kind === 'cook' ? (custom ? doorTemplateFor(sg.w) : 'base_cajonera_3') : baseTemplateFor(sg.w, spec, nearCook)
      if (custom && sg.kind !== 'sink') slots.push({ i: modules.length, prio: sg.kind === 'cook' ? 0 : nearCook ? 1 : 2 })
      baseMods.push(modules.length)
      modules.push({
        template_id: tpl, run: run.wall,
        params: { width: sg.w, height: baseH, depth: K.BASE_D },
        transform: placeOnRun(run, room, s, sg.w, K.BASE_D, baseY)
      })
      if (sg.kind === 'cook') {
        const t = placeOnRun(run, room, s, sg.w, K.BASE_D)
        const fp = footprint(t, sg.w, K.BASE_D)
        const side = run.wall === 'left' || run.wall === 'right'
        accessories.push({ catalog_id: 'anafe', dimensions: side ? { width: 520, height: 50, depth: 580 } : { width: 580, height: 50, depth: 520 },
          transform: { x: (fp.x0 + fp.x1) / 2 - (side ? 260 : 290), y: counterTopY + K.TOP_TH, z: (fp.z0 + fp.z1) / 2 - (side ? 290 : 260) } })
      }
      s += sg.w
    })

    // Mesada y zócalo del tramo (en una pieza; la del fondo cubre también los
    // esquineros). En las paredes laterales la mesada arranca después de la del
    // fondo (no se pisan).
    const cuts = { cooktop_cut: segs.some((sg) => sg.kind === 'cook') ? '560×490' : null, sink_cut: segs.some((sg) => sg.kind === 'sink') ? '760×430' : null }
    const ta = run.fromCorner ? K.TOP_D : run.cornerStart ? run.start : a
    const tb = run.cornerEnd ? run.end : b
    modules.push({
      template_id: 'mesada_cocina', run: run.wall,
      params: { width: tb - ta, height: K.TOP_TH, depth: K.TOP_D },
      structure: { countertop: { top: spec.countertop, color: '#3b3b3b', ...cuts } },
      transform: placeOnRun(run, room, ta, tb - ta, K.TOP_D, counterTopY)
    })
    // Zócalo de la biblioteca, retirado 50 mm del frente de los bajos. Al
    // aplicarlo al proyecto se corta en tramos del largo de la placa (splitPlinth).
    const FD = K.BASE_D - K.PLINTH_SETBACK
    if (pl.type === 'frente') {
      // Solo la tira: sigue por delante del esquinero y se encuentra a tope con la de la otra pared.
      const inset = FD - 18
      const pa = run.fromCorner ? FD : run.cornerStart ? run.start + inset : a
      const pb = run.cornerEnd ? run.end - inset : b
      modules.push({
        template_id: 'zocalo_frente', run: run.wall,
        params: { width: pb - pa, height: pl.height - 10, depth: 18 },
        plinth: { wall: run.wall, s: pa, len: pb - pa, inset },
        transform: placeOnRun(run, room, pa, pb - pa, 18, 0, inset)
      })
    } else if (pl.type === 'armado' || pl.type === 'armado_sin_fondo') {
      // Armado, contra la pared: el del fondo cubre los esquineros y el de la
      // lateral arranca donde termina el del fondo.
      const pa = run.fromCorner ? FD : run.cornerStart ? run.start : a
      const pb = run.cornerEnd ? run.end : b
      modules.push({
        template_id: plinthTemplate(pl.type, pl.height), run: run.wall,
        params: { width: pb - pa, height: pl.height, depth: FD },
        structure: { plinth_frame: { slats: plinthSlats(pb - pa), back: pl.type === 'armado' } },
        plinth: { wall: run.wall, s: pa, len: pb - pa, inset: 0 },
        transform: placeOnRun(run, room, pa, pb - pa, FD, 0, 0)
      })
    }

    // Heladera y torre
    for (const f of fixed) {
      if (f.kind === 'fridge') {
        const t = placeOnRun(run, room, f.s, K.FRIDGE_W, K.FRIDGE_D)
        const fp = footprint(t, K.FRIDGE_W, K.FRIDGE_D)
        accessories.push({ catalog_id: 'heladera', dimensions: { width: fp.x1 - fp.x0, height: K.FRIDGE_H, depth: fp.z1 - fp.z0 }, transform: { x: fp.x0, y: 0, z: fp.z0 } })
      } else {
        modules.push({ template_id: 'torre_horno', run: run.wall, params: { width: K.TOWER_W, height: K.TOWER_H, depth: K.BASE_D }, transform: placeOnRun(run, room, f.s, K.TOWER_W, K.BASE_D) })
      }
    }

    // Alacenas: sobre el tramo de bajos (no sobre heladera/torre); sobre el anafe
    // va la alacena de campana (puertas, sin estantes) con la campana adentro.
    if (spec.uppers && upperH >= 300) {
      const ua = run.wall === 'back' ? a : Math.max(a, K.UPPER_D)
      let us = ua
      const intervals = []
      let pos = a
      for (const sg of segs) {
        if (sg.kind === 'cook') {
          intervals.push([us, pos]); us = pos + sg.w
          const hw = [900, 800, 600].find((v) => v <= sg.w) || sg.w
          modules.push({ template_id: `alto_campana_${hw >= 600 ? hw / 10 : 60}`, run: run.wall,
            params: { width: sg.w, height: upperH, depth: K.UPPER_D },
            transform: placeOnRun(run, room, pos, sg.w, K.UPPER_D, K.UPPER_Y) })
          accessories.push({ catalog_id: 'campana', dimensions: { width: hw, height: K.HOOD_H, depth: K.UPPER_D - 18 },
            transform: placeOnRun(run, room, pos + (sg.w - hw) / 2, hw, K.UPPER_D - 18, K.UPPER_Y, 0) })
        }
        pos += sg.w
      }
      intervals.push([us, b])
      for (const [x0, x1] of intervals) {
        let p = x0
        for (const w of splitGap(x1 - x0)) {
          modules.push({ template_id: w >= 700 ? 'alto_2_puertas' : 'alto_1_puerta', run: run.wall,
            params: { width: w, height: upperH, depth: K.UPPER_D },
            transform: placeOnRun(run, room, p, w, K.UPPER_D, K.UPPER_Y) })
          p += w
        }
      }
    }
  })

  if (spec.drawers === 'custom') {
    const wanted = Object.entries(spec.drawer_units).flatMap(([k, n]) => Array(n).fill(k))
    const order = slots.map((sl, n) => ({ ...sl, n })).sort((p, q) => p.prio - q.prio || p.n - q.n)
    wanted.slice(0, order.length).forEach((k, j) => {
      const m = modules[order[j].i]
      const u = DRAWER_UNITS[k]
      m.template_id = u.template_id
      if (u.structure) m.structure = { ...u.structure }
    })
    if (wanted.length > order.length) warnings.push(`Entraron ${order.length} de los ${wanted.length} cajoneros pedidos (no hay más lugar en los bajos).`)
  }
  if (pl.type === 'patas') {
    for (const i of baseMods) modules[i].structure = { ...(modules[i].structure || {}), legs: { enabled: true, height: pl.height } }
  }

  // Isla
  if (spec.island.enabled) {
    const isl = spec.island
    const freeL = room.length - 2 * K.PASSAGE
    const backFront = K.BASE_D + K.PASSAGE
    const frontLimit = spec.layout === 'parallel' ? room.width - K.BASE_D - K.PASSAGE : room.width - 800
    const freeD = frontLimit - backFront
    const sizes = { small: [1200, 800], medium: [1800, 1000], large: [2400, 1100] }
    let size = isl.size in sizes ? isl.size : null
    if (!size) size = ['large', 'medium', 'small'].find((k) => sizes[k][0] <= freeL && sizes[k][1] <= freeD) || null
    if (!size || sizes[size][0] > freeL + 1 || sizes[size][1] > freeD + 1) {
      warnings.push('No hay lugar para una isla con 1 m de paso alrededor.')
    } else {
      const [iw, idp] = sizes[size]
      const island = {
        base: ['cabinet', 'iron', 'waterfall'].includes(isl.base) ? isl.base : 'cabinet',
        top: isl.top === 'board' ? 'board' : 'granite',
        overhang: isl.seats ? 300 : 0,
        seats: { enabled: !!isl.seats, count: 0 },
        cooktop: { enabled: !!isl.cooktop },
        bar: { enabled: !!isl.bar },
        corner_radius: isl.rounded ? 120 : 0
      }
      modules.push({
        template_id: size === 'large' ? 'isla_grande_anafe' : size === 'medium' ? 'isla_mediana_cajones' : 'isla_pequena',
        run: 'island',
        params: { width: iw, height: 900, depth: idp },
        structure: { island },
        // El lado de los asientos (atrás del módulo, z=0) mira a la puerta: se gira 180°.
        transform: { x: (room.length - iw) / 2, y: 0, z: backFront + (freeD - idp) / 2, rotation_y: 180 }
      })
    }
  }

  return { spec, modules, accessories, warnings }
}
