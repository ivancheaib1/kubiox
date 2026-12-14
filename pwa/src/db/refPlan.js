// Guarda/lee el raster del plano de referencia (sub-proyecto C) como una fila
// más del store kv existente. NO cambia el schema de Dexie. La key incluye el
// id del proyecto ('current' para el proyecto local, ver plan Ruling 3).
import { db } from './local.js'

const keyFor = (projectId) => `refplan:${projectId}`

export async function saveRefPlan(projectId, dataURL) {
  await db.kv.put({ key: keyFor(projectId), value: dataURL })
}

export async function loadRefPlan(projectId) {
  const row = await db.kv.get(keyFor(projectId))
  return row?.value ?? null
}

export async function deleteRefPlan(projectId) {
  await db.kv.delete(keyFor(projectId))
}
