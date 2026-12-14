// Partners (Admin → Partners): se piden una sola vez y los comparten la landing
// (carrusel), el footer y la página /partners. En el pre-generado (SSR) no hay
// red: la lista arranca vacía y se completa en el navegador.
import { ref } from 'vue'
import axios from 'axios'

const partners = ref([])
const loaded = ref(false)
let pending = null

export function usePartners() {
  function load() {
    if (loaded.value || pending || typeof window === 'undefined') return pending
    pending = axios.get('/api/v1/partners')
      .then(({ data }) => { partners.value = Array.isArray(data) ? data : []; loaded.value = true })
      .catch(() => { partners.value = [] })
      .finally(() => { pending = null })
    return pending
  }
  return { partners, loaded, load }
}
