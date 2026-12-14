// Confirmación propia (en vez de window.confirm): await confirmDialog('¿Borrar?', { danger: true })
// devuelve true/false. La muestra KConfirmHost (montado una vez en AppShell).
import { reactive } from 'vue'

export const confirmState = reactive({ open: false, title: '', text: '', okLabel: 'Aceptar', danger: false, resolve: null })

export function confirmDialog(text, { title = '¿Seguro?', okLabel, danger = false } = {}) {
  // Sin host montado (página sin AppShell, o SSR): el confirm del navegador.
  if (!confirmState.hostReady) return Promise.resolve(typeof window !== 'undefined' ? window.confirm(text) : false)
  return new Promise((resolve) => {
    Object.assign(confirmState, { open: true, title, text, okLabel: okLabel || (danger ? 'Eliminar' : 'Aceptar'), danger, resolve })
  })
}

export function answerConfirm(ok) {
  const r = confirmState.resolve
  confirmState.open = false
  confirmState.resolve = null
  r?.(ok)
}
