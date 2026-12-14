// Perfiles de exportación a máquinas del proveedor (Máquinas y exportación): se cargan
// una vez por página y el último elegido queda recordado en este navegador.
import { ref, watch } from 'vue'
import axios from 'axios'
import { useAuthStore } from '../stores/auth'

const KEY = 'kubapp_export_profile'
let cache = null

export function useExportProfiles() {
  const auth = useAuthStore()
  const profiles = ref(cache || [])
  let saved = ''
  try { saved = localStorage.getItem(KEY) || '' } catch { /* sin almacenamiento */ }
  const selected = ref(saved || 'scm_star')

  if (!cache) {
    axios.get('/api/v1/supplier/export-profiles', { headers: auth.authHeader }).then(({ data }) => {
      cache = data.profiles
      profiles.value = cache
      if (!cache.some((p) => p.id === selected.value)) selected.value = cache[0]?.id || ''
    }).catch(() => {})
  }
  watch(selected, (v) => { try { localStorage.setItem(KEY, v) } catch { /* sin almacenamiento */ } })

  async function download(order, profileId) {
    const { data } = await axios.get(`/api/v1/supplier/orders/${order.id}/export/${profileId}`, { headers: auth.authHeader, responseType: 'blob' })
    const ext = (profiles.value.find((p) => p.id === profileId)?.ext) || 'csv'
    const a = document.createElement('a')
    a.href = URL.createObjectURL(data)
    a.download = `pedido-${order.number}-${profileId}.${ext}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return { profiles, selected, download }
}

// Al guardar perfiles nuevos, las demás pantallas los ven sin recargar.
export function resetExportProfiles() { cache = null }
