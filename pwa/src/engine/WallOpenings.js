// Aberturas (puertas/ventanas) en paredes-módulo — funciones puras, sin THREE.js,
// mismo patrón que engine/Placement.js / engine/Fronts.js.

// Descarta las aberturas que apuntaban (por wallModuleId) a un módulo-pared ya
// eliminado, para no dejar datos huérfanos en environment.openings.
export function removeOpeningsForModule(openings, moduleId) {
  return openings.filter((o) => o.wallModuleId !== moduleId)
}

// Transform mundial (posición + rotación Y) de una abertura embutida en una
// pared-módulo, dado el transform del módulo (x/y/z en mm, rotation_y en
// grados) y sus dimensiones (width/depth en mm, depth=espesor). Usa la MISMA
// convención de rotación alrededor del centro del módulo que
// engine/GeometryEngine.js (toRenderObjects), para que la abertura quede
// exactamente sobre la superficie de la pared aunque esté rotada — no es una
// convención nueva, es la misma que ya posiciona cada pieza del módulo.
export function wallModuleOpeningTransform(transform, dims, opening) {
  const theta = ((transform.rotation_y || 0) * Math.PI) / 180
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  const WC = dims.width / 2
  const DC = dims.depth / 2
  const lx = opening.x + opening.width / 2
  const ly = (opening.sill || 0) + opening.height / 2
  const ox = lx - WC
  // El punto se ubica en lz = DC (plano medio del espesor de la pared), igual
  // que las aberturas de las paredes fijas quedan embutidas a mitad de pared.
  const rx = WC + ox * cos
  const rz = DC - ox * sin
  return {
    x: transform.x + rx,
    y: (transform.y || 0) + ly,
    z: transform.z + rz,
    rotationY: theta
  }
}

// Vector unitario (mundo, plano XZ) en la dirección del ancho de la
// pared-módulo (hacia donde crece `opening.x`) — para proyectar el arrastre
// del mouse al mover/redimensionar una abertura.
export function wallModuleAxis(transform) {
  const theta = ((transform.rotation_y || 0) * Math.PI) / 180
  return { x: Math.cos(theta), z: -Math.sin(theta) }
}

// Vector unitario (mundo, plano XZ) normal a la cara de la pared-módulo —
// para construir el plano de arrastre.
export function wallModuleNormal(transform) {
  const theta = ((transform.rotation_y || 0) * Math.PI) / 180
  return { x: Math.sin(theta), z: Math.cos(theta) }
}

// Ciclo ordenado de referencias de pared ("Cambiar de pared" del menú
// contextual): la siguiente de la lista, dando la vuelta al llegar al final.
// Si `current` no está en `refs` (ej. apuntaba a un módulo ya eliminado),
// devuelve la primera.
export function cycleWallRef(refs, current) {
  const idx = refs.indexOf(current)
  return refs[(idx + 1 + refs.length) % refs.length]
}

// Ancho y alto disponibles de una referencia de pared (clave fija
// 'back'/'left'/'right' o id de módulo-pared) — usado para acotar la
// posición/tamaño de una abertura al área real de la pared a la que
// apunta, sea fija o un módulo (que puede tener una altura distinta a la
// del ambiente).
export function wallRefExtent(ref, env, modules) {
  const wallMod = modules.find((m) => m.id === ref && m.isWall)
  if (wallMod) return { length: wallMod.parameters.width, height: wallMod.parameters.height }
  if (ref === 'back') return { length: env.dimensions.length, height: env.dimensions.height }
  return { length: env.dimensions.width, height: env.dimensions.height }
}
