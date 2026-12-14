// Buscador rápido (Ctrl+K) de los paneles: pide cada listado una sola vez por
// sesión de página y filtra en el navegador (sin tildes, sin mayúsculas).
import axios from 'axios'

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

export function cachedSearch(auth, sources, limit = 8) {
  const cache = new Map()
  async function load(src) {
    if (!cache.has(src.url)) {
      cache.set(src.url, axios.get(src.url, { headers: auth.authHeader })
        .then(({ data }) => (Array.isArray(data) ? data : data?.items || []).map(src.map))
        .catch(() => { cache.delete(src.url); return [] }))
    }
    return cache.get(src.url)
  }
  return async (q) => {
    const n = norm(q)
    const lists = await Promise.all(sources.map(load))
    return lists.flat().filter((it) => norm(`${it.label} ${it.sub || ''}`).includes(n)).slice(0, limit)
  }
}
