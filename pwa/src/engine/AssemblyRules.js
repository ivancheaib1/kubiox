// Reglas de ensamblaje de mueblería (spec §6). Unidades: mm.
// Coordenadas de módulo: origen esquina inferior-izquierda-trasera; x=ancho, y=alto, z=profundidad.

export const DEFAULT_CLEARANCES = {
  door_edge: 1.5,
  door_door: 2.0,
  drawer_side: 12.7,
  drawer_back: 10,
  front_top: 3, // entre frentes de cajón (en alto): mínimo 3 mm para que no se choquen
  shelf_groove: 15,
  groove_width: 3
}

// Mínimos de luz de los frentes (valen aunque el proyecto tenga guardado menos):
// entre un frente de cajón y otro, en alto; y de una puerta/frente sobrepuesto al
// borde de arriba y de abajo del mueble (también en alacenas).
export const MIN_DRAWER_GAP = 3
export const MIN_FRONT_EDGE = 1.5

export const BACK_GROOVE = { from_edge: 15, width: 3, depth: 10 }
// Ranura del fondo del cajón (ranurado): desde el borde de abajo de la caja.
export const DRAWER_BOTTOM_GROOVE = { from_edge: 12, width: 3, depth: 10 }
export const BACK_THICKNESS = 3

// Anclaje francés (spec 2026-09-11): medidas del listón. El espesor NO es fijo:
// es el `recess` elegido por el usuario (ver frenchCleatBoxes). Va pegado a la
// tapa por dentro y de lateral a lateral (todo el ancho interior), sin márgenes.
export const FRENCH_CLEAT = { stripWidth: 70 }

const BACK_MODES = ['grooved', 'inside', 'outside']

// Placa del fondo del mueble (panel → Fondo del mueble): material elegido y su
// espesor (structure.back_thickness), o MDF crudo de 3mm como siempre.
export const DEFAULT_BACK_MATERIAL = 'MDF-BLA-3'
export function backBoard(structure = {}) {
  const th = +structure.back_thickness
  return {
    // Fondo por defecto: MDF blanco de 3 mm (se cambia en el panel, Fondo del mueble).
    material: structure.back_material_id || DEFAULT_BACK_MATERIAL,
    thickness: structure.back_material_id && th > 0 ? th : BACK_THICKNESS
  }
}

// Fondo del mueble (spec 2026-09-11 §3): 3 modos de montaje, mismo patrón que
// distributeDrawers/drawer_bottom. Coordenadas de módulo: Z=0 es la parte
// TRASERA, Z=D es el FRENTE — el fondo vive cerca de Z=0; `recessMm` (0 = sin
// anclaje francés) lo corre hacia Z más grande (hacia el interior/frente).
// `groove` (machining de sides/base/techo) solo aplica a 'grooved'.
// backTh: espesor de la placa del fondo (3mm por defecto; ver backBoard en ModuleTemplate.js).
export function backPanelBox(back, params, recessMm = 0, backTh = BACK_THICKNESS) {
  if (!BACK_MODES.includes(back)) return null
  const { width: W, height: H, thickness: T } = params
  if (back === 'grooved') {
    const fromEdge = BACK_GROOVE.from_edge + recessMm
    return {
      width: W - 2 * fromEdge,
      height: H - 2 * fromEdge,
      thickness: backTh,
      cz: fromEdge + backTh / 2,
      groove: { from_edge: fromEdge, width: Math.max(BACK_GROOVE.width, backTh), depth: BACK_GROOVE.depth }
    }
  }
  if (back === 'inside') {
    return {
      width: W - 2 * T,
      height: H - 2 * T,
      thickness: backTh,
      cz: backTh / 2 + recessMm,
      groove: null
    }
  }
  // 'outside': clavado/atornillado por detrás, tamaño exterior completo,
  // sobresale por detrás de Z=0 (cz negativo) cuando no hay recess.
  return {
    width: W,
    height: H,
    thickness: backTh,
    cz: -backTh / 2 + recessMm,
    groove: null
  }
}

// Cuánta profundidad interior (desde Z=0) queda inutilizable por el fondo —
// usado para acortar shelfDepth y para dónde empiezan estantes/divisores en Z.
export function occupiedBackDepth(back, boardThickness, recessMm = 0, backTh = BACK_THICKNESS) {
  if (!BACK_MODES.includes(back)) return 0
  // Ranurado con fondo grueso: el fondo termina más adentro que el canto trasero del lateral.
  const grooved = backTh > BACK_THICKNESS ? Math.max(boardThickness, BACK_GROOVE.from_edge + backTh) : boardThickness
  const base = back === 'grooved' ? grooved : back === 'inside' ? backTh : 0
  return base + recessMm
}

// Anclaje francés (spec 2026-09-11 §4): posición de los 2 listones de 45° en
// el bolsillo trasero. El listón "pared" queda SIEMPRE a Z=espesor/2 (pegado
// al borde trasero real, Z=0). El listón "mueble" sigue la cara trasera real
// del fondo (que ya incluye el recess). El espesor del listón ES el recess
// elegido (15 o 18mm), así el bolsillo queda dimensionado exacto: en modo
// 'inside' ambos listones caen en el mismo Z (encastre perfecto por sus
// biseles complementarios); en 'grooved'/'outside' queda un hueco residual
// pequeño, efecto secundario aceptado del offset propio de esos modos.
export function frenchCleatBoxes(back, params, recessMm, backTh = BACK_THICKNESS) {
  const back_ = backPanelBox(back, params, recessMm, backTh)
  if (!back_) return null
  const { width: W, height: H, thickness: T } = params
  const { stripWidth: Sc } = FRENCH_CLEAT
  const Tc = recessMm // el espesor del listón ES la profundidad del bolsillo elegida (15 o 18mm)
  const backRearFaceZ = back_.cz - back_.thickness / 2
  return {
    // Todo el ancho interior (entre laterales), con el canto de arriba contra la tapa.
    length: Math.max(0, W - 2 * T),
    cx: W / 2,
    cy: Math.max(Sc / 2, (H - T) - Sc / 2),
    stripWidth: Sc,
    thickness: Tc,
    wall: { cz: Tc / 2 },
    module: { cz: backRearFaceZ - Tc / 2 }
  }
}

// Puertas batientes (spec §6.3)
export function doorSizes(compWidth, compHeight, doorCount, clearances) {
  const height = compHeight - 2 * clearances.door_edge
  if (doorCount <= 1) {
    return { width: compWidth - 2 * clearances.door_edge, height }
  }
  return {
    width: (compWidth - 2 * clearances.door_edge - clearances.door_door) / doorCount,
    height
  }
}

// Cajones en compartimento vertical (spec §6.2). Devuelve frentes + cajas simples.
export function distributeDrawers(compartment, drawerCount, clearances) {
  const gap = clearances.front_top
  const availableHeight = compartment.height - 2 * gap
  const totalGaps = (drawerCount - 1) * gap
  const frontHeight = (availableHeight - totalGaps) / drawerCount
  const drawers = []
  for (let i = 0; i < drawerCount; i++) {
    const y = gap + i * (frontHeight + gap)
    drawers.push({
      front: {
        width: compartment.width - 2 * clearances.door_edge,
        height: frontHeight,
        y
      },
      box: {
        width: compartment.width - 2 * clearances.drawer_side,
        height: Math.max(frontHeight - 40, 60),
        depth: compartment.depth - clearances.drawer_back,
        y: y + 10
      }
    })
  }
  return drawers
}

// Luz vertical de la caja del cajón: cálculo tradicional de cajoneros, 20mm arriba
// y 20mm abajo de cada caja (40mm entre cajas consecutivas).
export const DRAWER_BOX_GAP = 20
// Caja del cajón de abajo: a cuántos mm de la cara de arriba de la base (adentro) arranca.
// 'auto' = como los demás (DRAWER_BOX_GAP desde el borde de su frente o la base).
export const DRAWER_FIRST_GAP = 18

// Separación entre frentes de cajón con corte a 45° (lugar para los dedos).
export const DRAWER_FINGER_GAP = 20

// Con corte a 45°: holgura entre la caja del cajón y cada travesaño (elegible),
// cuánto baja el travesaño por detrás del frente, medido desde la parte BAJA del
// corte a 45° (elegible), y cuánto lo tapa el frente de arriba por delante (elegible,
// para que no se vea la luz entre el frente y el travesaño).
export const DRAWER_RAIL_GAP = 15
export const DRAWER_RAIL_LAP = 15
export const RAIL_LAP = 3

// Holgura de montaje de la caja del cajón (mm en total, la mitad por lado), además de
// la holgura de las guías: para que entre justa pero sin forzar.
export const DRAWER_BOX_FIT = 2

// Reparte `total` mm en partes ENTERAS proporcionales a `weights` (índice 0 = abajo):
// cada parte es el entero de abajo y los mm que sobran se suman de a 1mm empezando
// por la primera. La suma es el total sin decimales (lo que no llega a 1mm queda
// sin repartir, como luz).
export function splitWhole(total, weights) {
  const n = weights.length
  const sum = weights.reduce((t, w) => t + w, 0)
  const parts = weights.map((w) => Math.floor((total * w) / sum + 1e-6))
  let left = Math.floor(total + 1e-6) - parts.reduce((t, v) => t + v, 0)
  for (let k = 0; left > 0; k = (k + 1) % n, left--) parts[k]++
  return parts
}

// Franja donde va la caja de un cajón: la de su frente RECORTADA al interior del
// cuerpo (entre base y tapa). Con frentes superpuestos (afuera / al ras) el frente
// de abajo arranca en el piso del mueble, y centrar la caja en el frente la dejaba
// apoyada sobre la base; recortada, la caja siempre queda a `gap` de base y tapa.
export function drawerBoxSlot(frontY, frontH, innerY0, innerY1) {
  return { y0: Math.max(frontY, innerY0), y1: Math.min(frontY + frontH, innerY1) }
}

// Estantes equidistantes: devuelve posiciones y (centro) dentro del interior
export function distributeShelves(innerBottomY, innerHeight, count, thickness) {
  const positions = []
  const step = innerHeight / (count + 1)
  for (let i = 1; i <= count; i++) {
    positions.push(innerBottomY + i * step - thickness / 2)
  }
  return positions
}
