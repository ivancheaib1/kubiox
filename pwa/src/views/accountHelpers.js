// Lógica pura de las pantallas Proyectos / Clientes de la app (sin Vue ni red).

// Filtra por nombre, sin distinguir mayúsculas ni tildes.
const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
export function filterByName(list, query) {
  const q = fold(query).trim()
  if (!q) return list
  return list.filter((x) => fold(x.name).includes(q))
}

// Más recientes primero (por updated_at, o created_at si no hay).
export function sortRecent(list) {
  const t = (x) => Date.parse(x.updated_at || x.created_at || 0) || 0
  return [...list].sort((a, b) => t(b) - t(a))
}

// Mensaje entendible para un error de axios de estas pantallas.
// kind: 'plan' (sin plan activo) | 'auth' (sesión vencida) | 'offline' | 'other'
export function friendlyError(err) {
  const st = err?.response?.status
  const raw = err?.response?.data?.detail
  const detail = typeof raw === 'object' && raw?.message ? raw.message : raw // límites del plan: { code, message }
  if (!err?.response) return { kind: 'offline', message: 'Sin conexión. Reintentá cuando vuelvas a tener internet.' }
  if (st === 403) return { kind: 'plan', message: typeof detail === 'string' ? detail : 'Necesitás un plan activo para usar esta sección.' }
  if (st === 401) return { kind: 'auth', message: 'Tu sesión venció. Volvé a ingresar desde el editor.' }
  return { kind: 'other', message: typeof detail === 'string' ? detail : 'Ocurrió un error. Probá de nuevo.' }
}

// Datos de un cliente desde el formulario: recorta espacios y manda null en lo vacío.
export function clientPayload(form) {
  const clean = (v) => { const t = String(v ?? '').trim(); return t === '' ? null : t }
  return { name: String(form.name ?? '').trim(), email: clean(form.email), phone: clean(form.phone), address: clean(form.address), notes: clean(form.notes) }
}

// Nombre de archivo seguro para exportar un proyecto.
export function exportFileName(name) {
  const base = String(name || 'proyecto').trim().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '')
  return `${base || 'proyecto'}.kubiox.json`
}
