// Lista de materiales automática (spec §10): agrupa piezas idénticas y auto-cuenta ferretería (§9).

import { cornerConfig } from './ModuleTemplate.js'
import { ledGeometry, ledCutLabel } from './Led.js'
import { cantoTone, cantoRowName } from './maveqPrices.js'

const normName = (name) => name.replace(/\s+\d+$/, '')

// Medidas de corte: las dos dimensiones mayores; la menor es el espesor.
// Se exporta la medida exacta de la pieza (a 0.1mm): redondear a mm entero
// cambiaba medidas asignadas (ej. 731.55 → 732 o 1399.1 → 1399).
const round1 = (v) => Math.round(v * 10) / 10
function cutDims(d) {
  const v = [d.width, d.height, d.depth].sort((a, b) => b - a)
  return { w: round1(v[0]), h: round1(v[1]), t: round1(v[2]) }
}

// Veta de la pieza respecto de su medida de corte: 'L' = corre a lo largo (la
// medida mayor), 'A' = a lo ancho (la segunda), null = sin veta (se puede rotar
// al cortar). Solo cuenta si el material tiene veta o el usuario la fijó en
// Apariencia (grain_set). grain_direction es en coordenadas del mueble:
// 'vertical' = a lo alto, 'horizontal' = a lo ancho; si ese eje es el espesor
// de la pieza (ej. veta vertical en una tapa acostada), corre de frente a fondo.
export function vetaOf(p, materialHasGrain = false) {
  if (!p.grain_direction || !(p.grain_set || materialHasGrain)) return null
  const d = p.dimensions || {}
  const dims = { width: d.width || 0, height: d.height || 0, depth: d.depth || 0 }
  const thick = ['width', 'height', 'depth'].reduce((a, b) => (dims[b] < dims[a] ? b : a))
  let axis = p.grain_direction === 'horizontal' ? 'width' : 'height'
  if (axis === thick) axis = 'depth'
  const longest = Math.max(dims.width, dims.height, dims.depth)
  return dims[axis] === longest ? 'L' : 'A'
}

// Fase 4: la caja simple de cajón se expande en sus piezas reales de corte
function expandPiece(p, T) {
  if (p.type !== 'drawer_box') return [p]
  const { width: W, height: H, depth: D } = p.dimensions
  const side = { name: 'Lateral caja cajón', dimensions: { width: T, height: H, depth: D }, material_id: p.material_id, grain_direction: null }
  const cross = { dimensions: { width: W - 2 * T, height: H, depth: T }, material_id: p.material_id, grain_direction: null }
  return [
    { ...side }, { ...side },
    { name: 'Frente interior caja', ...cross }, { name: 'Trasera caja', ...cross },
    { name: 'Fondo caja cajón', dimensions: { width: W, height: 3, depth: D }, material_id: 'MDF-CRU-3', grain_direction: null }
  ]
}
const expandPieces = (module) => module.pieces.flatMap((p) => expandPiece(p, module.parameters.thickness))

const BEVEL_EDGE_TEXT = { top: 'arriba', bottom: 'abajo', left: 'izquierda', right: 'derecha' }
const CALADO_EDGE_TEXT = { bottom: 'abajo', left: 'izquierda', right: 'derecha' } // arriba es lo normal: no se aclara

// Tiradores y patas de caño son ferretería: no se cortan de placa.
// Tampoco la mesada de granito, el anafe, las banquetas ni el caño de hierro (isla).
// Cara grande de una placa (las dos medidas mayores), en mm².
const faceArea = (b) => { const [, m, l] = [b.sx, b.sy, b.sz].sort((x, y) => x - y); return m * l }
const islandBase = (mod) => mod.structure.island?.base || 'cabinet'
const NOT_CUT = new Set(['leg_adjustable', 'drawer_slide', 'handle', 'leg_square_tube', 'leg_round_tube', 'stone_top', 'cooktop', 'stool_seat', 'stool_post', 'iron_tube', 'slide_rail', 'angle_bracket'])
const isCutPiece = (p) => !NOT_CUT.has(p.type)

// Fila de corte a la que va una pieza: piezas iguales para cortar = misma medida,
// material, veta y canto (cuántos lados largos y cortos, y cuál tapacanto), aunque
// se llamen distinto (Lateral izquierdo / derecho): van en UNA fila con su cantidad.
// El color del canto entra en la key para no mezclar cantos de colores distintos.
function cutEntry(p, materialsByCode, excludedKeys) {
  const { w, h, t } = cutDims(p.dimensions)
  // El corte a 45° va en la lista (y separa la fila de los frentes rectos).
  const name = normName(p.name) + (p.led ? ` (${ledCutLabel(p.led)})` : '') + (p.edge_bevel ? ` (corte 45° ${BEVEL_EDGE_TEXT[p.edge_bevel.edge] || p.edge_bevel.edge})` : '') +
    (p.calado ? ` (calado ${p.calado.width}×${p.calado.height}${CALADO_EDGE_TEXT[p.calado.edge] ? ' ' + CALADO_EDGE_TEXT[p.calado.edge] : ''})` : '')
  const bandSides = p.banding_thickness > 0 ? p.edge_banding || [] : []
  const bandColor = bandSides.length ? (p.banding_color || '#84cc16') : null
  const bandName = bandSides.length ? (p.banding_name || null) : null
  const bandThickness = bandSides.length ? Number(p.banding_thickness) : 0
  const veta = vetaOf(p, !!materialsByCode[p.material_id]?.has_grain)
  const bandL = bandSides.filter((s) => s === 'top' || s === 'bottom').length
  const bandA = bandSides.length - bandL
  const legacyKey = `${name}|${w}|${h}|${t}|${p.material_id}|${bandSides.join(',')}|${bandColor || ''}`
  const key = excludedKeys.includes(`cut:${legacyKey}`)
    ? legacyKey
    : `${w}|${h}|${t}|${p.material_id}|veta:${veta || '-'}|canto:L${bandL}A${bandA}|${bandColor || ''}|${bandName || ''}${p.edge_bevel ? `|bisel:${p.edge_bevel.edge}` : ''}${p.calado ? `|calado:${JSON.stringify(p.calado)}` : ''}${p.led ? `|led:${ledCutLabel(p.led)}` : ''}`
  return { key, name, w, h, t, veta, bandSides, bandColor, bandName, bandThickness }
}

// Partes de corte de una pieza del mueble, con la clave de su fila del BOM
// (`cut:...`), para numerarla en el plano de ensamblaje con el mismo número que
// su fila de corte y su etiqueta. Un cajón armado (drawer_box) devuelve sus
// piezas reales; la ferretería, ninguna. -> [{ key, name, dims }]
export function pieceCutParts(p, module, materialsByCode = {}, excludedKeys = []) {
  return expandPiece(p, module.parameters?.thickness)
    .filter(isCutPiece)
    .map((q) => {
      const e = cutEntry(q, materialsByCode, excludedKeys)
      return { key: `cut:${e.key}`, name: e.name, dims: `${e.w}×${e.h}×${e.t}` }
    })
}

// Piezas de corte de un mueble, una por pieza física, con su fila del BOM y su
// mecanizado (ranuras, ranura LED, cazoletas de bisagra, agujeros) — para el
// CSV de mecanizado que se manda al proveedor. -> [{ key, name, w, h, t, material_id,
// veta, bandSides, bandName, machining, module }]
export function pieceCutRows(module, materialsByCode = {}, excludedKeys = []) {
  const out = []
  for (const p of module.pieces || []) {
    for (const q of expandPiece(p, module.parameters?.thickness).filter(isCutPiece)) {
      const e = cutEntry(q, materialsByCode, excludedKeys)
      if (excludedKeys.includes(`cut:${e.key}`)) continue
      out.push({ ...e, key: `cut:${e.key}`, material_id: q.material_id, machining: q.machining || [], module: module.name || '' })
    }
  }
  return out
}

// Exportado para precargar precios (Materiales y precios de la cuenta).
export const HARDWARE_DEFS = {
  bisagra: { prefix: 'H', name: 'Bisagra cazoleta 35mm', catalogCode: 'BIS-CAZ-35', unit: 'unidad', description: 'Codo 0' },
  tirador: { prefix: 'H', name: 'Tirador barra 128mm', catalogCode: 'TIR-BAR-128', unit: 'unidad', description: 'Aluminio' },
  push_open: { prefix: 'H', name: 'Sistema push open (cajón)', catalogCode: 'PUSH-OPEN-01', unit: 'unidad', description: 'Apertura por presión, sin tirador' },
  guia: { prefix: 'H', name: 'Guía telescópica', catalogCode: 'GUIA-TEL-450', unit: 'par', description: 'Zincada' },
  guia_oculta: { prefix: 'H', name: 'Guía oculta bajo cajón', catalogCode: 'GUIA-OCU', unit: 'par', description: 'Extracción total, cierre suave' },
  guia_oculta_push: { prefix: 'H', name: 'Guía oculta bajo cajón con expulsor', catalogCode: 'GUIA-OCU-PUSH', unit: 'par', description: 'Extracción total, push to open' },
  confirmat: { prefix: 'A', name: 'Tornillo confirmat 7×50mm', catalogCode: 'TORN-CONF-50', unit: 'unidad', description: 'Armado' },
  pata: { prefix: 'A', name: 'Pata regulable 100mm', catalogCode: 'PATA-REG-100', unit: 'unidad', description: 'Armado' },
  pata_cano_cuadrado: { prefix: 'A', name: 'Pata caño cuadrado de hierro', catalogCode: 'PATA-CAN-CUAD', unit: 'unidad', description: 'Hierro pintado' },
  pata_cano_redondo: { prefix: 'A', name: 'Pata caño redondo de hierro', catalogCode: 'PATA-CAN-RED', unit: 'unidad', description: 'Hierro pintado' },
  riel_superior_std: { prefix: 'H', name: 'Riel superior corrediza', catalogCode: 'RIEL-SUP-STD', unit: 'metro', description: 'Sin freno' },
  riel_superior_freno: { prefix: 'H', name: 'Riel superior corrediza c/freno', catalogCode: 'RIEL-SUP-FRENO', unit: 'metro', description: 'Cierre suave' },
  riel_inferior: { prefix: 'H', name: 'Riel inferior guía', catalogCode: 'RIEL-INF-STD', unit: 'metro', description: 'Guía de piso' },
  rodamiento: { prefix: 'H', name: 'Rodamiento puerta corrediza', catalogCode: 'ROD-CORR-01', unit: 'unidad', description: 'Con ruleman' },
  perfil_gola: { prefix: 'H', name: 'Perfil tirador U/gola aluminio', catalogCode: 'PERF-GOLA-U', unit: 'metro', description: 'Ala 30-35mm, corte a medida (stock 3000mm)' },
  // Perfiles tirador de Amalgama (ver HANDLE_PROFILES en ModuleTemplate.js), en metros.
  perfil_placa_15: { prefix: 'H', name: 'Perfil tirador p/ placa 15mm', catalogCode: 'PERF-TIR-PLACA-15', unit: 'metro', description: 'Ferro 50×17,6×17,6, barra 5,90 m (Amalgama 22044)' },
  perfil_placa_18: { prefix: 'H', name: 'Perfil tirador p/ placa 18mm', catalogCode: 'PERF-TIR-PLACA-18', unit: 'metro', description: 'Ferro 49,25×20,6×18,4, barra 5,90 m (Amalgama 22045)' },
  perfil_versatile: { prefix: 'H', name: 'Perfil tirador Versatile', catalogCode: 'PERF-TIR-VERSATILE', unit: 'metro', description: 'Anodizado Contatto, barra 3 m (Amalgama 21386)' },
  mesada_granito: { prefix: 'A', name: 'Mesada de granito', catalogCode: 'MESADA-GRANITO', unit: 'm²', description: 'Con cortes y pulido de cantos' },
  cano_estructural: { prefix: 'A', name: 'Caño estructural de hierro', catalogCode: 'CANO-ESTRUCT-40', unit: 'metro', description: 'Cuadrado, pintado' },
  banqueta: { prefix: 'A', name: 'Banqueta alta', catalogCode: 'BANQUETA-ALTA', unit: 'unidad', description: 'Para isla o barra' },
  tira_led: { prefix: 'H', name: 'Tira LED 12V', catalogCode: 'TIRA-LED-12V', unit: 'metro', description: 'Empotrada en perfil' },
  perfil_led_ala: { prefix: 'H', name: 'Perfil de aluminio LED con ala', catalogCode: 'PERF-LED-ALA', unit: 'metro', description: 'Con difusor' },
  perfil_led_plano: { prefix: 'H', name: 'Perfil de aluminio LED sin ala', catalogCode: 'PERF-LED-PLANO', unit: 'metro', description: 'Con difusor, a presión' },
  fuente_led: { prefix: 'H', name: 'Fuente LED 12V', catalogCode: 'FUENTE-LED-12V', unit: 'unidad', description: 'Una cada 5 m de tira por mueble' },
  piston_abatible: { prefix: 'H', name: 'Pistón / compás para puerta abatible', catalogCode: 'PISTON-ABAT', unit: 'unidad', description: '2 por puerta abatible o rebatible' },
  bisagra_160: { prefix: 'H', name: 'Bisagra gran apertura 160° (codo curvo)', catalogCode: 'BIS-160', unit: 'unidad', description: 'Cazoleta 35mm, para esquineros' },
  bisagra_union: { prefix: 'H', name: 'Bisagra doble de unión (puerta en L)', catalogCode: 'BIS-UNION-L', unit: 'unidad', description: 'Une las dos hojas de la puerta en L' },
  escuadra: { prefix: 'H', name: 'Escuadra metálica (angulito)', catalogCode: 'ESCUADRA-30', unit: 'unidad', description: 'Fija la tapa por debajo (con 4 tornillos 3,5×16)' }
}

// Uniones armadas con tornillo confirmat (spec §9: "auto-count por uniones").
// Cada panel horizontal (base/tapa, o sus mitades en un esquinero) se une a un
// panel vertical distinto a cada lado → 2 uniones por panel horizontal, 2
// tornillos por unión (estándar de armado en melamina).
function countConfirmat(pieces) {
  const horizontalPanels = pieces.filter((p) =>
    p.name === 'Base' || p.name === 'Tapa' || p.name.startsWith('Base brazo') || p.name.startsWith('Tapa brazo') || p.top_rail
  ).length
  // Tacos de bisagra del esquinero diamante: 2 tornillos cada uno desde el lateral.
  const supports = pieces.filter((p) => p.hinge_support).length
  return horizontalPanels * 2 * 2 + supports * 2
}

// excludedKeys: filas marcadas "No pedir" (config.excluded_bom_keys). Una pieza
// cuya clave VIEJA (con nombre, de antes de agrupar por medida) está excluida
// sigue en su propia fila con esa clave, para no perder lo que ya se marcó.
export function generateBOM(modules, materialsByCode = {}, extras = [], { excludedKeys = [] } = {}) {
  const cutMap = new Map()
  const slideLengths = new Set() // largos de guía que lleva el proyecto
  const hardware = {
    bisagra: 0, tirador: 0, perfil_placa_15: 0, perfil_placa_18: 0, perfil_versatile: 0, push_open: 0, guia: 0, guia_oculta: 0, guia_oculta_push: 0, confirmat: 0, pata: 0,
    pata_cano_cuadrado: 0, pata_cano_redondo: 0,
    riel_superior_std: 0, riel_superior_freno: 0, riel_inferior: 0, rodamiento: 0, perfil_gola: 0,
    mesada_granito: 0, cano_estructural: 0, banqueta: 0,
    tira_led: 0, perfil_led_ala: 0, perfil_led_plano: 0, fuente_led: 0, piston_abatible: 0,
    bisagra_160: 0, bisagra_union: 0, escuadra: 0
  }
  const cantoMeters = new Map() // 'espesor|tono' → mm lineales

  for (const mod of modules) {
    if (mod.isWall) continue // las paredes no son tableros a cortar ni se presupuestan
    for (const p of expandPieces(mod)) {
      if (!isCutPiece(p)) continue
      const { key, name, w, h, t, veta, bandSides, bandColor, bandName } = cutEntry(p, materialsByCode, excludedKeys)
      const entry = cutMap.get(key)
      if (entry) {
        entry.qty++
        entry.names.add(name)
      } else {
        cutMap.set(key, { names: new Set([name]), w, h, t, material: p.material_id, grain: p.grain_direction, veta, qty: 1, bandSides, bandColor, bandName })
      }
      // Metros lineales de tapacanto (top/bottom = ancho de cara; left/right = alto de cara)
      if (p.banding_thickness > 0 && p.edge_banding?.length) {
        let mm = 0
        for (const s of p.edge_banding) mm += (s === 'top' || s === 'bottom') ? w : h
        // Blanco / maderado / negro van separados: MAVEQ los cobra distinto.
        const tone = cantoTone(p.banding_name, p.banding_color)
        const ck = `${p.banding_thickness}|${tone || ''}`
        cantoMeters.set(ck, (cantoMeters.get(ck) || 0) + mm)
      }
    }
    // Luces LED (cualquier mueble): tira y perfil por metro, una fuente cada 5 m por mueble.
    const ledM = mod.pieces.filter((p) => p.led).reduce((t, p) => {
      const m = ledGeometry(p.box, p.led).length / 1000
      if (p.led.profile === 'flat') hardware.perfil_led_plano += m
      else hardware.perfil_led_ala += m
      return t + m
    }, 0)
    if (ledM > 0) {
      hardware.tira_led += ledM
      hardware.fuente_led += Math.ceil(ledM / 5)
    }
    // Granito (mesadas de cocina, islas): por m², no va a la lista de cortes.
    for (const p of mod.pieces) if (p.type === 'stone_top') hardware.mesada_granito += faceArea(p.box) / 1e6
    if (mod.structure?.plinth_frame) {
      // Zócalo armado: cada lateral y listón se atornilla al frente y al fondo (2 tornillos por unión).
      const ribs = mod.pieces.filter((p) => /^(Lateral|Listón) zócalo/.test(p.name)).length
      hardware.confirmat += ribs * (mod.structure.plinth_frame.back === false ? 1 : 2) * 2
      continue
    }
    if (mod.structure?.single || mod.structure?.countertop) continue // sin ferretería automática
    // Escuadras bajo la tapa (escritorio con tapa por encima) y caños de las bases de hierro.
    hardware.escuadra += mod.pieces.filter((p) => p.type === 'angle_bracket').length
    if (mod.structure?.island) {
      // Isla: granito por m² (mesada, barra y laterales en cascada), caño de hierro
      // por metro, patas y banquetas por unidad. El cuerpo (si lleva mueble) cuenta
      // bisagras/guías/tiradores como cualquier mueble (sigue abajo).
      for (const p of mod.pieces) {
        if (p.type === 'iron_tube') hardware.cano_estructural += Math.max(p.box.sx, p.box.sy, p.box.sz) / 1000
        else if (p.type === 'leg_square_tube') hardware.pata_cano_cuadrado += 1
        else if (p.type === 'stool_seat') hardware.banqueta += 1
      }
      if (islandBase(mod) !== 'cabinet') continue
    }
    if (mod.structure?.table) {
      // Mesa: las patas ya son piezas 3D reales (arriba); las de hierro se cuentan
      // como ferretería por unidad, las de madera van en el listado de corte.
      // Las bases de hierro (marco, trapecio, en X) van por metro de caño.
      const legType = mod.pieces.find((p) => p.type?.startsWith('leg_'))?.type
      if (legType === 'leg_square_tube') hardware.pata_cano_cuadrado += 4
      else if (legType === 'leg_round_tube') hardware.pata_cano_redondo += 4
      for (const p of mod.pieces) if (p.type === 'iron_tube') hardware.cano_estructural += Math.max(p.box.sx, p.box.sy, p.box.sz) / 1000
      continue
    }
    const comp = mod.structure?.compartment || {}
    // Cuenta las puertas/cajones/corredizas que quedan REALMENTE en mod.pieces
    // (no el nominal de comp.count) — si el usuario eliminó una puerta suelta
    // (RightPanel > Eliminar esta pieza), sus bisagras/tirador dejan de contarse.
    const doors = comp.type === 'doors' ? mod.pieces.filter((p) => p.type === 'door').length : 0
    const drawers = comp.type === 'drawers' ? mod.pieces.filter((p) => p.type === 'drawer_front').length : 0
    const slidingDoors = comp.type === 'sliding_doors' ? mod.pieces.filter((p) => p.type === 'door').length : 0
    // Tirador calado: es un corte en el frente del cajón, no ferretería (y en
    // puertas no se aplica, quedan sin tirador).
    const calado = mod.structure.front?.handle?.type === 'calado'
    const notchedFronts = mod.pieces.filter((p) => p.type === 'drawer_front' && p.calado).length
    if (mod.structure.corner) {
      // Esquinero: bisagras del tipo elegido (común o 160°). Puerta en L: la hoja B
      // no lleva bisagras al mueble, va unida a la A con 2 bisagras dobles.
      const cc = cornerConfig(mod.structure)
      const cornerDoors = mod.pieces.filter((p) => p.type === 'door')
      const hung = cc.doors === 'joined' ? Math.min(1, cornerDoors.length) : cornerDoors.length
      if (cc.hinge_type === 'wide160') hardware.bisagra_160 += 2 * hung
      else hardware.bisagra += 2 * hung
      if (cc.doors === 'joined' && cornerDoors.length > 1) hardware.bisagra_union += 2
    } else {
      // Tantas bisagras como cazoletas tiene cada puerta (2 a 5 según el alto, ver Hinges.js).
      hardware.bisagra += mod.pieces
        .filter((p) => comp.type === 'doors' && p.type === 'door' && !p.space_door_key)
        .reduce((t, p) => t + (p.hinges?.positions.length || 2), 0)
    }
    // Abatible / rebatible: además de las bisagras, dos pistones (o compases) por puerta.
    hardware.piston_abatible += 2 * mod.pieces.filter((p) => p.type === 'door' && (p.hinge === 'top' || p.hinge === 'bottom')).length
    if (!calado) hardware.tirador += doors
    // Cajones con push open: sin tirador, llevan el sistema de apertura por presión.
    // Con corte a 45° el agarre es el mismo frente: tampoco llevan tirador.
    // Guía oculta con expulsor: el push ya viene en la guía (no se suma aparte).
    const under = mod.structure.drawer_slide === 'under'
    const underPush = under && mod.structure.drawer_slide_close === 'push'
    if (mod.structure.drawer_push_open && !underPush) hardware.push_open += drawers
    else if (!mod.structure.drawer_push_open && !underPush && !mod.structure.drawer_bevel) hardware.tirador += drawers - notchedFronts
    // Perfil tirador: va en metros (el largo de cada frente), no como tirador por unidad.
    const profileHandles = mod.pieces.filter((p) => p.type === 'handle' && p.handle_profile && !p.space_door_key)
    if (profileHandles.length) {
      hardware.tirador = Math.max(0, hardware.tirador - profileHandles.length)
      for (const h of profileHandles) {
        const k = h.handle_profile.kind === 'placa' ? (h.handle_profile.board === 15 ? 'perfil_placa_15' : 'perfil_placa_18') : 'perfil_versatile'
        hardware[k] += (h.profile_length || 0) / 1000
      }
    }
    // El cubertero es un cajón más, con su propio par de guías.
    const pairs = drawers + (drawers > 0 && mod.pieces.some((p) => p.tray) ? 1 : 0)
    hardware[underPush ? 'guia_oculta_push' : under ? 'guia_oculta' : 'guia'] += pairs
    for (const p of mod.pieces) if (p.type === 'drawer_slide' && p.slide_length) slideLengths.add(p.slide_length)
    hardware.confirmat += countConfirmat(mod.pieces)
    // Patas regulables: las del mueble (structure.legs); los muebles de antes (sin legs_v2)
    // siguen sumando 4 si son bajos, como siempre.
    const legs = mod.pieces.filter((p) => p.type === 'leg_adjustable').length
    if (legs) hardware.pata += legs
    else if (!mod.structure.legs_v2 && mod.parameters.height <= 900) hardware.pata += 4
    // Puertas por espacio: bisagras (2/3/4 según el alto), tiradores y, en las corredizas,
    // riel superior + rueditas (y riel inferior si no son colgantes), un riel por espacio.
    const sd = mod.pieces.filter((p) => p.space_door_key && p.type === 'door')
    const railed = new Map()
    for (const d of sd) {
      if (d.sliding) {
        hardware.rodamiento += 2
        railed.set(d.space_door_key, d)
      } else {
        hardware.bisagra += d.hinges?.positions.length || (d.dimensions.height > 1800 ? 4 : d.dimensions.height > 1200 ? 3 : 2)
      }
    }
    for (const d of railed.values()) {
      const m = (d.track_len || 0) / 1000
      hardware.riel_superior_std += m
      if (!d.hanging) hardware.riel_inferior += m
    }
    hardware.tirador += mod.pieces.filter((p) => p.space_door_key && p.type === 'handle' && !p.sliding && !p.handle_profile).length
    hardware.perfil_gola += mod.pieces.filter((p) => p.space_door_key && p.type === 'handle' && p.sliding).reduce((t, h) => t + h.dimensions.height / 1000, 0)
    if (slidingDoors > 0) {
      const widthM = mod.parameters.width / 1000
      const railKey = mod.structure.slide_rail === 'brake' ? 'riel_superior_freno' : 'riel_superior_std'
      hardware[railKey] += widthM
      hardware.riel_inferior += widthM
      hardware.rodamiento += slidingDoors * 2
      const handleType = mod.structure.front?.handle?.type || 'gola_vertical'
      if (handleType === 'gola_vertical') hardware.perfil_gola += slidingDoors * (mod.parameters.height / 1000)
      else if (handleType !== 'none') hardware.tirador += slidingDoors
    }
  }

  const rows = []
  let pNum = 0
  // Piezas de corte agrupadas por espesor (más grueso primero: 18mm, 15mm...
  // los fondos de 3mm quedan al final natural de esta misma regla) y, dentro
  // de cada espesor, por tamaño (más grandes primero) — así el operador corta
  // primero las placas gruesas y las piezas grandes.
  const sortedCuts = [...cutMap.entries()].sort(([, a], [, b]) => {
    if (b.t !== a.t) return b.t - a.t
    return (b.w * b.h) - (a.w * a.h)
  })
  for (const [cutKey, e] of sortedCuts) {
    const matName = materialsByCode[e.material]?.name || e.material
    rows.push({
      key: `cut:${cutKey}`,
      code: `P-${String(++pNum).padStart(3, '0')}`,
      name: [...e.names].join(' / '),
      description: matName,
      qty: e.qty,
      unit: 'unidad',
      dims: `${e.w}×${e.h}×${e.t}`,
      material: e.material,
      w: e.w, h: e.h, t: e.t,
      grain: e.grain,
      veta: e.veta,
      bandSides: e.bandSides,
      bandColor: e.bandColor,
      bandName: e.bandName,
      category: 'Corte'
    })
  }

  const counters = { H: 0, A: 0 }
  for (const [hwKey, qty] of Object.entries(hardware)) {
    if (qty === 0) continue
    const def = HARDWARE_DEFS[hwKey]
    // Guías: con el largo (o los largos) que lleva el proyecto.
    const lens = hwKey.startsWith('guia') && slideLengths.size ? ` · ${[...slideLengths].sort((a, b) => a - b).join(' / ')}mm` : ''
    rows.push({
      key: `hw:${hwKey}`,
      code: `${def.prefix}-${String(++counters[def.prefix]).padStart(3, '0')}`,
      name: def.name,
      description: def.description + lens,
      qty: def.unit === 'metro' || def.unit === 'm²' ? Math.round(qty * 100) / 100 : qty,
      unit: def.unit,
      dims: '—',
      material: null,
      category: 'Ferretería'
    })
  }

  // Ferretería agregada a mano (bisagras/luces/tornillos/tarugos/etc. del catálogo
  // que no se calculan por geometría): se suman como filas propias de Ferretería.
  let xNum = 0
  for (const extra of extras) {
    if (!extra.qty) continue
    rows.push({
      key: `extra:${extra.id}`,
      code: `X-${String(++xNum).padStart(3, '0')}`,
      name: extra.name,
      description: 'Agregado manual',
      qty: extra.qty,
      unit: extra.unit || 'unidad',
      dims: '—',
      material: null,
      hardwareCode: extra.code,
      category: 'Ferretería'
    })
  }

  let cNum = 0
  for (const [ck, mm] of cantoMeters) {
    const [th, tone] = ck.split('|')
    rows.push({
      key: tone ? `canto:${th}:${tone}` : `canto:${th}`,
      code: `C-${String(++cNum).padStart(3, '0')}`,
      name: cantoRowName(th, tone),
      tone: tone || null,
      thickness: Number(th),
      description: th >= 2 ? 'ABS' : 'PVC',
      qty: Math.ceil((mm * 1.1) / 100) / 10, // +10% de desperdicio, redondeo a 0.1m
      unit: 'm',
      dims: '—',
      material: null,
      category: 'Canto'
    })
  }
  return rows
}
