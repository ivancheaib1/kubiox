// v-remember-open="'clave'" en un <details>: recuerda si el usuario lo dejó
// abierto o cerrado y lo restaura cada vez que la sección vuelve a aparecer
// (al tocar otro módulo/pieza, al recargar, en cualquier panel). Se guarda por
// dispositivo en localStorage. Sin dato guardado, vale el `open` del template.
const STORAGE_KEY = 'kubapp_sections_open'

let cache = null
function load() {
  if (cache) return cache
  try {
    cache = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}
  } catch {
    cache = {}
  }
  return cache
}

function save(key, open) {
  const state = load()
  if (state[key] === open) return
  state[key] = open
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // sin storage (modo privado): se recuerda solo en esta sesión
  }
}

export const rememberOpen = {
  mounted(el, binding) {
    const key = binding.value
    if (!key) return
    const saved = load()[key]
    if (typeof saved === 'boolean') el.open = saved
    el._rememberOpen = () => save(el._rememberOpenKey, el.open)
    el._rememberOpenKey = key
    el.addEventListener('toggle', el._rememberOpen)
  },
  updated(el, binding) {
    // Misma sección con otra clave (no debería pasar): aplicar la de la nueva.
    if (binding.value === el._rememberOpenKey) return
    el._rememberOpenKey = binding.value
    const saved = load()[binding.value]
    if (typeof saved === 'boolean') el.open = saved
  },
  unmounted(el) {
    if (el._rememberOpen) el.removeEventListener('toggle', el._rememberOpen)
  }
}
