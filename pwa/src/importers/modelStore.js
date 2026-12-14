// Modelos 3D importados como decoración: se guardan como .glb en el servidor
// (/api/v1/assets/models) y en el dispositivo (IndexedDB) para abrir el proyecto
// sin internet. El proyecto solo guarda el id (accessory.model.asset_id).
import axios from 'axios'
import { db } from '../db/local'
import { useAuthStore } from '../stores/auth'
import { fromGLB } from './modelImport.js'

const parsed = new Map() // asset_id → Promise<THREE.Object3D>
const headers = () => ({ Authorization: `Bearer ${useAuthStore().accessToken}` })

// Se sube comprimido (gzip) si el navegador puede: un .glb baja a ~⅓.
async function gzip(buf) {
  if (typeof CompressionStream === 'undefined') return null
  try {
    return await new Response(new Blob([buf]).stream().pipeThrough(new CompressionStream('gzip'))).blob()
  } catch {
    return null
  }
}

export async function uploadModel(glb) {
  const form = new FormData()
  const gz = await gzip(glb)
  if (gz) form.append('file', gz, 'modelo.glb.gz')
  else form.append('file', new Blob([glb], { type: 'model/gltf-binary' }), 'modelo.glb')
  const { data } = await axios.post('/api/v1/assets/models', form, { headers: headers() })
  await db.kv.put({ key: `model:${data.asset_id}`, value: glb })
  return data.asset_id
}

async function loadBuffer(assetId) {
  const local = (await db.kv.get(`model:${assetId}`))?.value
  if (local) return local
  const { data } = await axios.get(`/api/v1/assets/models/${assetId}`, { headers: headers(), responseType: 'arraybuffer' })
  await db.kv.put({ key: `model:${assetId}`, value: data })
  return data
}

// Objeto 3D del modelo (compartido: clonarlo antes de agregarlo a la escena).
export function getModelObject(assetId) {
  if (!parsed.has(assetId)) {
    const p = loadBuffer(assetId).then(fromGLB)
    p.catch(() => parsed.delete(assetId)) // reintenta la próxima vez
    parsed.set(assetId, p)
  }
  return parsed.get(assetId)
}

// Ya cargado (sin esperar): para dibujar en la misma pasada si está listo.
const ready = new Map()
export function getLoadedModel(assetId) {
  return ready.get(assetId) || null
}
export function ensureModel(assetId, onReady) {
  if (ready.has(assetId)) return
  getModelObject(assetId).then((obj) => { ready.set(assetId, obj); onReady?.() }, () => {})
}
