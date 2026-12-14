// Pedidos del proveedor (solo los que le mandaron), compartido por las vistas del panel.
// Para que el panel se sienta inmediato, lo último que se cargó queda en memoria: al
// volver a una lista o a un pedido se muestra eso al instante y se actualiza por detrás.
import { ref } from 'vue'
import axios from 'axios'
import { useAuthStore } from '../stores/auth'

const lists = new Map() // params → pedidos
const details = new Map() // id → pedido completo

export const cachedOrder = (id) => details.get(String(id)) || null
export function rememberOrder(o) {
  details.set(String(o.id), o)
  // la fila de la lista también se actualiza (estado, cotización, nombre)
  for (const list of lists.values()) {
    const i = list.findIndex((x) => x.id === o.id)
    if (i >= 0) list[i] = { ...list[i], ...o, items: undefined, auto_quote: undefined }
  }
}
export function forgetOrder(id) {
  details.delete(String(id))
  for (const [k, list] of lists) lists.set(k, list.filter((x) => x.id !== id))
}

export function useSupplierOrders() {
  const auth = useAuthStore()
  const orders = ref([])
  const loaded = ref(false)
  const error = ref('')
  async function load(params = {}) {
    const key = JSON.stringify(params)
    if (lists.has(key)) {
      orders.value = lists.get(key)
      loaded.value = true
    }
    try {
      const data = (await axios.get('/api/v1/supplier/orders', { headers: auth.authHeader, params })).data
      lists.set(key, data)
      orders.value = data
      error.value = ''
    } catch (e) {
      error.value = e.response?.data?.detail || 'No se pudieron cargar los pedidos.'
    } finally {
      loaded.value = true
    }
  }
  async function update(o, patch) {
    const { data } = await axios.patch(`/api/v1/supplier/orders/${o.id}`, patch, { headers: auth.authHeader })
    Object.assign(o, data)
    rememberOrder(data)
    return data
  }
  return { orders, loaded, error, load, update }
}
