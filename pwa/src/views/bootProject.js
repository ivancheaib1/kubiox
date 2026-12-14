// Decide qué fuente usa el editor al arrancar (Fase 1 del spec
// 2026-08-13-editor-fixes-and-features-design.md): la nube tiene prioridad si la URL
// trae ?project=<id>; si no, se restaura el autoguardado local (Dexie,
// offline.loadLocal) en vez de arrancar siempre en blanco — así no se pierde el
// trabajo si la pestaña se recarga sin ese parámetro (ej. al volver de exportar un
// PDF en una tablet, ver Task 2 del mismo plan).
export function pickBootSource(remoteId, hasLocalTree, forceNew = false) {
  if (forceNew) return 'blank'
  if (remoteId) return 'cloud'
  if (hasLocalTree) return 'local'
  return 'blank'
}

// Proyecto de la nube (?project=<id>) y la copia del dispositivo (autoguardado):
// local = { data, synced } o null. Si la copia es de ESE proyecto y tiene cambios
// que no llegaron a la nube (trabajo sin internet), o no hay conexión, se abre la
// copia (se sube sola al volver internet). Si no, la nube; y si la nube falla y
// la copia es de ese proyecto, la copia.
//   'local' | 'cloud-or-local' | 'cloud'
export function remoteBootPlan(remoteId, local, online) {
  const sameProject = !!local && local.data?.metadata?.remote_id === remoteId
  if (sameProject && (local.synced === false || !online)) return 'local'
  return sameProject ? 'cloud-or-local' : 'cloud'
}
