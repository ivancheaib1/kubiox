// Decide el nuevo estado de openFronts al abrir/cerrar TODAS las puertas de un
// módulo de una sola vez ("Abrir puertas" del menú contextual, spec Fase 2). Puro
// (sin Pinia) para poder testearlo — mismo patrón que engine/Placement.js.
//
// Regla: si TODAS las puertas nombradas ya están abiertas, la acción cierra todas;
// en cualquier otro caso (ninguna o solo algunas abiertas) abre todas las que faltan.
export function toggleAllDoorFronts(openFronts, moduleId, doorNames) {
  const allOpen = doorNames.every((name) => openFronts[`${moduleId}|${name}`])
  const next = { ...openFronts }
  for (const name of doorNames) next[`${moduleId}|${name}`] = !allOpen
  return next
}

// Apertura parcial de cajones: openFronts guarda `true` (100%) o un número 0..1.
export function openFraction(v) {
  if (v === true) return 1
  if (typeof v === 'number' && Number.isFinite(v)) return Math.min(1, Math.max(0, v))
  return 0
}

// Recorrido (m) de un cajón abierto al 100%: sale ENTERO, todos por igual
// (guía de extensión total: recorre su largo). travelM = largo de la guía del
// cajón; sin ese dato, el 90% de la profundidad del mueble. Antes era en cascada
// (55% el de abajo y cada vez menos) y los de arriba nunca se abrían del todo.
export function drawerFullTravel(moduleDepthM, idx0, travelM = 0) {
  return travelM > 0 ? travelM : moduleDepthM * 0.9
}

// Desplazamiento total (m) de una pieza de cajón. El cubertero es un cajón
// independiente (guías propias al cuerpo del mueble) tapado por el frente del cajón
// de abajo: sale con su propio recorrido, que NUNCA supera el del cajón de abajo
// (mientras ese esté cerrado, el cubertero no sale: el frente lo tapa).
export function drawerPieceOffset({ depthM, idx0, drawerOpen, trayOpen, isTray, travelM = 0, trayTravelM = 0 }) {
  const d = openFraction(drawerOpen)
  const full = drawerFullTravel(depthM, idx0, travelM)
  // El cubertero sale con su guía, pero nunca más que el cajón que lo tapa.
  if (isTray) return Math.min(drawerFullTravel(depthM, idx0, trayTravelM || travelM) * openFraction(trayOpen), full * d)
  return full * d
}
