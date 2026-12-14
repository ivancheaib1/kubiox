import axios from 'axios'

// Etapas del embudo (mismo orden que el backend, app/models/crm.py).
export const STAGES = [
  { key: 'contacto', label: 'Contacto', color: '#64748b' },
  { key: 'presupuesto', label: 'Presupuesto enviado', color: '#2e3df5' },
  { key: 'negociacion', label: 'Negociación', color: '#7c3aed' },
  { key: 'aprobado', label: 'Aprobado / Seña', color: '#0891b2' },
  { key: 'produccion', label: 'En producción', color: '#d97706' },
  { key: 'instalado', label: 'Instalado', color: '#16a34a' },
  { key: 'cobrado', label: 'Cobrado', color: '#15803d' },
  { key: 'perdido', label: 'Perdido', color: '#b91c1c' }
]
export const STAGE_BY_KEY = Object.fromEntries(STAGES.map((s) => [s.key, s]))

export const ACTIVITY_KINDS = [
  { key: 'llamada', kicon: 'phone', label: 'Llamada', icon: '📞' },
  { key: 'whatsapp', kicon: 'whatsapp', label: 'WhatsApp', icon: '💬' },
  { key: 'visita', kicon: 'home', label: 'Visita / medición', icon: '📐' },
  { key: 'email', kicon: 'mail', label: 'Email', icon: '✉️' },
  { key: 'nota', kicon: 'note', label: 'Nota', icon: '📝' }
]
export const KIND_BY_KEY = Object.fromEntries(ACTIVITY_KINDS.map((k) => [k.key, k]))

export const fmtMoney = (n, cur = 'Gs') => `${Math.round(Number(n) || 0).toLocaleString('es-PY')} ${cur}`
export const fmtDate = (d) => (d ? new Date(String(d).length === 10 ? `${d}T12:00:00` : d).toLocaleDateString('es-PY', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
export const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Teléfono → link de WhatsApp. Números locales paraguayos (09xx...) se pasan a +595.
export function waLink(phone, text = '') {
  let digits = String(phone || '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('0')) digits = '595' + digits.slice(1)
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}
export const telLink = (phone) => (phone ? `tel:${String(phone).replace(/[^\d+]/g, '')}` : '')

// ¿El plan actual incluye CRM? Se consulta una vez por sesión de página
// (se olvida al cerrar sesión: resetCrmAccess).
let accessPromise = null
export function resetCrmAccess() { accessPromise = null }
export function fetchCrmAccess(authHeader, { refresh = false } = {}) {
  if (!accessPromise || refresh) {
    accessPromise = axios.get('/api/v1/crm/access', { headers: authHeader })
      .then(({ data }) => data)
      .catch(() => { accessPromise = null; return { enabled: false, upgrade_plans: [] } })
  }
  return accessPromise
}
