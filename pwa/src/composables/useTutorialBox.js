import { ref } from 'vue'

// Cajita de "Tutoriales" (abajo a la izquierda del diseñador). Cerrarla se
// recuerda en este dispositivo; el menú de arriba la vuelve a mostrar.
export const TUTORIALS_URL = 'https://www.youtube.com/@kubiox3d'
const STORAGE_KEY = 'kubapp_tutorial_box_hidden'

function readHidden() {
  try { return localStorage.getItem(STORAGE_KEY) === '1' } catch { return false }
}

const visible = ref(!readHidden())

function setVisible(v) {
  visible.value = v
  try { localStorage.setItem(STORAGE_KEY, v ? '0' : '1') } catch { /* sin storage: solo esta sesión */ }
}

export function useTutorialBox() {
  return {
    visible,
    show: () => setVisible(true),
    hide: () => setVisible(false),
    toggle: () => setVisible(!visible.value)
  }
}
