// Migración de proyectos guardados con versiones anteriores del motor: al abrirlos se
// completan los campos que hoy se esperan y se regeneran las piezas de cada módulo con
// el motor actual, así un proyecto viejo puede usar TODAS las opciones nuevas (puertas
// por espacio, alturas de cajones, push open, cubertero, etc.) desde el primer momento.
// Nunca rompe la carga: si un módulo no se puede regenerar, conserva sus piezas guardadas.
import { generateModule } from './ModuleTemplate.js'
import { applyPiecePaint } from './paint.js'
import { pruneSpaceDoors } from './SpaceDoors.js'
import { backBoard } from './AssemblyRules.js'

export function migrateStructure(structure) {
  const s = structure || {}
  s.compartment = { type: 'open', count: 0, ...(s.compartment || {}) }
  if (!s.compartment.type) s.compartment.type = 'open'
  if (!Number.isFinite(s.compartment.count)) s.compartment.count = 0
  if (!Number.isFinite(s.shelves)) s.shelves = 0
  // Las puertas por espacio solo tienen sentido con un árbol de espacios: se limpian las huérfanas.
  s.space_doors = pruneSpaceDoors(s.space_doors, s.space_tree)
  if (s.space_doors === undefined) delete s.space_doors
  // Frentes: antes eran embutidos por defecto y ahora son exteriores a media placa. Un
  // mueble guardado antes (sin la marca fronts_v2) conserva el montaje que tenía.
  if (!s.fronts_v2) {
    if (!s.front?.mount) s.front = { ...(s.front || {}), mount: 'inside' }
    s.fronts_v2 = true
  }
  // Fondo: antes era MDF crudo por defecto y ahora es MDF blanco. Un mueble guardado
  // antes conserva el crudo (fondo del mueble y de los cajones).
  if (!s.backs_v2) {
    if (!s.back_material_id) { s.back_material_id = 'MDF-CRU-3'; s.back_thickness = 3 }
    s.backs_v2 = true
  }
  // Fondo de cajón: antes copiaba el fondo del mueble (3mm, ranurado); ahora es la placa
  // del mueble. Un mueble guardado antes conserva la placa y el montaje que tenía.
  if (!s.drawers_v2) {
    if (!s.drawer_bottom_material_id) {
      s.drawer_bottom_material_id = s.back_material_id || 'MDF-CRU-3'
      s.drawer_bottom_thickness = s.back_material_id ? (+s.back_thickness > 0 ? +s.back_thickness : 3) : 3
    }
    if (!s.drawer_bottom) s.drawer_bottom = 'grooved'
    // Caja sin holgura de montaje y travesaño tapado 5mm por el frente de arriba, como antes.
    if (s.drawer_box_fit == null) s.drawer_box_fit = 0
    if (s.drawer_rail_top_lap == null) s.drawer_rail_top_lap = 5
    // Cajón de abajo: antes arrancaba en automático (no a 18mm de la base).
    if (s.drawer_first_gap == null) s.drawer_first_gap = 'auto'
    s.drawers_v2 = true
  }
  // Fondos finos (3 a 6 mm): ahora van por fuera, clavados. Fondo de los cajones: siempre
  // la placa del mueble (mismo espesor que el proyecto), por dentro.
  if (!s.backs_v3) {
    if (s.back === 'grooved' && backBoard(s).thickness <= 6) s.back = 'outside'
    delete s.drawer_bottom_material_id
    delete s.drawer_bottom_thickness
    if (s.drawer_slide !== 'under') s.drawer_bottom = 'inside'
    s.backs_v3 = true
  }
  // Puertas al ras: ahora dejan 1.5mm por lado (3mm entre muebles). Las de antes quedan pegadas como estaban.
  if (!s.gaps_v2) {
    if (s.front?.overlay === 'flush' && s.front.side_gap == null) s.front = { ...s.front, side_gap: 0 }
    s.gaps_v2 = true
  }
  // Proporciones de cajones que ya no coinciden con la cantidad: vuelven a "iguales".
  if (s.drawer_heights && (!Array.isArray(s.drawer_heights) || s.drawer_heights.length !== s.compartment.count)) delete s.drawer_heights
  return s
}

export function migrateModule(m, clearances, cantos = {}) {
  if (!m || typeof m !== 'object') return false
  m.parameters = { thickness: 18, ...(m.parameters || {}) }
  m.transform = { x: 0, y: 0, z: 0, rotation_y: 0, ...(m.transform || {}) }
  m.structure = migrateStructure(m.structure)
  try {
    const r = generateModule({ structure: m.structure }, m.parameters, clearances, cantos)
    m.pieces = applyPiecePaint(r.pieces, m.piece_paint)
    m.compartments = r.compartments
    return true
  } catch {
    return false // conserva las piezas guardadas
  }
}

export function migrateModules(modules, clearances, cantos = {}) {
  let ok = 0
  for (const m of modules || []) if (migrateModule(m, clearances, cantos)) ok++
  return ok
}
