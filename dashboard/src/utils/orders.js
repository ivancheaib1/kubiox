// Pedidos a proveedores aliados (Maveq S.A. u otros): estados, montos y descargas,
// compartido por "Mis pedidos" (carpintero) y el panel del proveedor.
import axios from 'axios'
import { toDate } from './format.js'

export const ORDER_STATUSES = [
  { id: 'enviado', tone: '', icon: 'send', label: 'Enviado', cls: 'bg-ink/10 text-ink' },
  { id: 'recibido', tone: 'info', icon: 'check', label: 'Recibido', cls: 'bg-blue-100 text-blue-800' },
  { id: 'cotizado', tone: 'warn', icon: 'money', label: 'Cotizado', cls: 'bg-amber-100 text-amber-800' },
  { id: 'en_produccion', tone: 'accent', icon: 'machine', label: 'En producción', cls: 'bg-violet-100 text-violet-800' },
  { id: 'listo', tone: 'ok', icon: 'truck', label: 'Listo para retirar/enviar', cls: 'bg-emerald-100 text-emerald-800' },
  { id: 'entregado', tone: 'ok', icon: 'check', label: 'Entregado', cls: 'bg-emerald-600 text-white' },
  { id: 'cancelado', tone: 'danger', icon: 'ban', label: 'Cancelado', cls: 'bg-accent-100 text-accent-600 line-through' }
]
export const statusOf = (id) => ORDER_STATUSES.find((s) => s.id === id) || { id, label: id, cls: 'bg-ink/10', tone: '', icon: 'dot' }

export function money(v, currency = 'Gs') {
  if (v == null) return '—'
  const n = Number(v)
  if (currency === 'Gs') return `Gs. ${Math.round(n).toLocaleString('es-PY')}`
  return `${currency} ${n.toLocaleString('es-PY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
export const dateText = (iso) => (iso ? toDate(iso).toLocaleString('es-PY', { dateStyle: 'medium', timeStyle: 'short' }) : '—')

// Descarga un archivo del pedido (CSV/PDF) con el token (no sirve un <a href> directo).
export async function downloadOrderFile(url, filename, headers) {
  const { data } = await axios.get(url, { headers, responseType: 'blob' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(data)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
