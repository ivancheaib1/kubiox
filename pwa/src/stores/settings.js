import { defineStore } from 'pinia'

// Preferencias del editor por dispositivo (localStorage): atajos de teclado
// configurables y sensibilidad de la cámara. Los atajos se guardan como
// combinación normalizada: modificadores en orden fijo + tecla en minúscula,
// ej. 'p', 'ctrl+z', 'shift+z', 'delete', 'space' (ver comboFromEvent).

const STORAGE_KEY = 'kubapp_editor_settings'

// Catálogo de acciones con atajo. `run` recibe { project, viewer } y
// DesignerView lo ejecuta al detectar la combinación.
export const SHORTCUT_ACTIONS = [
  { id: 'select', label: 'Seleccionar', group: 'Herramientas', run: ({ project }) => project.setTool(null) },
  { id: 'move', label: 'Mover', group: 'Herramientas', run: ({ project }) => project.setTool('move') },
  { id: 'rotate', label: 'Rotar', group: 'Herramientas', run: ({ project }) => project.setTool('rotate') },
  { id: 'push', label: 'Empujar / Estirar', group: 'Herramientas', run: ({ project }) => project.setTool('push') },
  { id: 'ruler', label: 'Medir', group: 'Herramientas', run: ({ project }) => project.setTool('ruler') },
  { id: 'tape', label: 'Metro', group: 'Herramientas', run: ({ project }) => project.setTool('tape') },
  { id: 'paint', label: 'Pintar', group: 'Herramientas', run: ({ project }) => project.setTool('paint') },
  { id: 'section', label: 'Sección', group: 'Herramientas', run: ({ project }) => project.setTool('section') },
  { id: 'hole', label: 'Hueco', group: 'Herramientas', run: ({ project }) => project.setTool('hole') },
  { id: 'sketch', label: 'Croquis / Lápiz', group: 'Herramientas', run: ({ project }) => project.setTool('sketch') },
  { id: 'orbit', label: 'Órbita', group: 'Cámara', run: ({ project }) => project.setTool('orbit') },
  { id: 'pan', label: 'Pan', group: 'Cámara', run: ({ project }) => project.setTool('pan') },
  { id: 'zoom', label: 'Zoom', group: 'Cámara', run: ({ project }) => project.setTool('zoom') },
  { id: 'zoomExtents', label: 'Encuadrar todo', group: 'Cámara', run: ({ viewer }) => viewer?.zoomExtents?.() },
  { id: 'exploded', label: 'Explotar / Armar', group: 'Vista', run: ({ project }) => project.toggleExploded() },
  { id: 'focusShape', label: 'Forma de la pieza', group: 'Edición', run: ({ project }) => { if (project.selectedPieceId) project.focusShape() } },
  { id: 'delete', label: 'Eliminar selección', group: 'Edición', run: ({ project }) => deleteSelection(project) },
  { id: 'undo', label: 'Deshacer', group: 'Edición', run: ({ project }) => project.undo() },
  { id: 'redo', label: 'Rehacer', group: 'Edición', run: ({ project }) => project.redo() }
]

export const TOOLBAR_DOCKS = ['left', 'right', 'top', 'bottom', 'float']
export function normalizeToolbar(t = {}) {
  const dock = TOOLBAR_DOCKS.includes(t?.dock) ? t.dock : 'left'
  const num = (v, d) => (Number.isFinite(+v) ? Math.max(0, Math.round(+v)) : d)
  // Herramientas sacadas de la barra (Personalizar): lista de ids. Sin guardar → las de por defecto.
  const hidden = Array.isArray(t?.hidden) ? t.hidden.filter((x) => typeof x === 'string').slice(0, 80) : [...TOOLBAR_DEFAULT_HIDDEN]
  return { dock, x: num(t?.x, 120), y: num(t?.y, 80), hidden, labels: t?.labels !== false }
}
// Lo que la barra lateral NO muestra de entrada (sigue en los menús y se agrega
// con clic derecho → Personalizar): menos íconos, como IngeTrazo.
export const TOOLBAR_DEFAULT_HIDDEN = ['multi', 'draw:arc', 'draw:polygon', 'duplicate', 'section', 'front',
  'solid:outer_shell', 'solid:union', 'solid:subtract', 'solid:trim', 'solid:intersect', 'solid:split']
export const TRAY_TABS = ['props', 'nav']
function clampNum(v, d, min, max) { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 10) / 10)) : d }

export const DEFAULT_SHORTCUTS = {
  select: 'space',
  move: 'm',
  rotate: 'q',
  push: 'p',
  ruler: 't',
  tape: 'g',
  paint: 'b',
  section: '',
  hole: '',
  sketch: 'l',
  orbit: 'o',
  pan: 'h',
  zoom: 'z',
  zoomExtents: 'shift+z',
  exploded: '',
  focusShape: 'c',
  delete: 'delete',
  undo: 'ctrl+z',
  redo: 'ctrl+y'
}

// Cámara: velocidades de OrbitControls + suavizado (inercia). smoothing 0 =
// sin inercia (respuesta inmediata); valores altos = más "flotante".
export const DEFAULT_CAMERA = { rotateSpeed: 0.8, zoomSpeed: 1.0, panSpeed: 1.0, smoothing: 0.2 }

function deleteSelection(project) {
  if (project.groupCount > 1) project.removeGroup() // selección por recuadro: borra todo el grupo
  else if (project.selectedPieceId) project.removeSelectedPiece()
  else if (project.selectedModuleId) project.removeSelected()
  else if (project.selectedAccessoryId) project.removeAccessory(project.selectedAccessoryId)
  else if (project.selectedOpeningIndex !== null) project.removeOpening(project.selectedOpeningIndex)
  else if (project.selectedDetachedPieceId) project.removeDetachedPiece(project.selectedDetachedPieceId)
}

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta'])

// Combinación normalizada de un KeyboardEvent; null si solo se apretó un modificador.
export function comboFromEvent(e) {
  if (MODIFIER_KEYS.has(e.key)) return null
  let key = e.key === ' ' ? 'space' : e.key.toLowerCase()
  if (key === 'esc') key = 'escape'
  const mods = []
  if (e.ctrlKey || e.metaKey) mods.push('ctrl')
  if (e.altKey) mods.push('alt')
  if (e.shiftKey) mods.push('shift')
  return [...mods, key].join('+')
}

const KEY_LABELS = { space: 'Espacio', delete: 'Supr', backspace: 'Retroceso', enter: 'Enter', tab: 'Tab', arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→' }

// Texto legible para mostrar un atajo: 'ctrl+z' -> 'Ctrl + Z'.
export function comboLabel(combo) {
  if (!combo) return ''
  return combo.split('+').map((k) => {
    if (k === 'ctrl') return 'Ctrl'
    if (k === 'alt') return 'Alt'
    if (k === 'shift') return 'Shift'
    return KEY_LABELS[k] || (k.length === 1 ? k.toUpperCase() : k.charAt(0).toUpperCase() + k.slice(1))
  }).join(' + ')
}

function loadStored() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}
  } catch {
    return {}
  }
}

const coarsePointer = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
const defaultUiMode = () => (typeof window !== 'undefined' && window.innerWidth < 768 ? 'classic' : 'pro')
function normalizeControls(c) {
  const v = c && typeof c === 'object' ? c : {}
  const num = (x) => (Number.isFinite(+x) && x !== null && x !== '' ? +x : null)
  const step = num(v.step)
  return {
    open: typeof v.open === 'boolean' ? v.open : coarsePointer(),
    x: num(v.x), y: num(v.y),
    step: step && step > 0 ? Math.min(step, 10000) : 10
  }
}

export const useSettingsStore = defineStore('settings', {
  state: () => {
    const stored = loadStored()
    const uiMode = ['pro', 'classic'].includes(stored.uiMode) ? stored.uiMode : defaultUiMode()
    return {
      shortcuts: { ...DEFAULT_SHORTCUTS, ...(stored.shortcuts || {}) },
      camera: { ...DEFAULT_CAMERA, ...(stored.camera || {}) },
      // Apariencia: 'light' | 'dark' | 'auto' (sigue el modo del sistema)
      // La Interfaz Pro arranca oscura (como un CAD); la clásica, clara. Después manda lo elegido.
      theme: ['light', 'dark', 'auto'].includes(stored.theme) ? stored.theme : (uiMode === 'pro' ? 'dark' : 'light'),
      // Calidad del 3D (se dibuja en el dispositivo, no en el servidor):
      // 'auto' = buena en PC y básica en celulares/tablets o equipos con poca memoria.
      quality3d: ['auto', 'basic', 'good', 'high'].includes(stored.quality3d) ? stored.quality3d : 'auto',
      // Panel flotante "Controles" (mover con flechas): abierto/cerrado, dónde quedó
      // en la pantalla (null = lugar por defecto) y el paso en mm.
      controls: normalizeControls(stored.controls),
      // Interfaz: 'pro' (cinta con pestañas + navegador + tema oscuro, estilo CAD) o
      // 'classic' (la de siempre). Por defecto Pro, salvo en celulares (pantalla chica).
      uiMode,
      // El navegador arranca oculto: se abre con su botón (barra de módulos).
      proNavigator: typeof stored.proNavigatorV2 === 'boolean' ? stored.proNavigatorV2 : false,
      // Barra de herramientas lateral (Interfaz Pro): dónde está acoplada
      // ('left' por defecto, 'right', 'top', 'bottom') o flotando ('float', en x/y px).
      proToolbar: normalizeToolbar(stored.proToolbar),
      // Bandeja de la derecha (propiedades, estilo SketchUp): abierta o achicada.
      proTray: typeof stored.proTray === 'boolean' ? stored.proTray : true,
      proTrayTab: TRAY_TABS.includes(stored.proTrayTab) ? stored.proTrayTab : 'props',
      // Paso de Empujar/Tirar (mm) y de Rotar (°): 1 mm = libre, milímetro a milímetro.
      pushStep: clampNum(stored.pushStep, 1, 1, 500),
      rotateStep: clampNum(stored.rotateStep, 15, 0, 90),
      showScrews: typeof stored.showScrews === 'boolean' ? stored.showScrews : true // puntos de los tornillos en el 3D
    }
  },
  getters: {
    // combinación -> id de acción (para resolver una tecla en O(1))
    actionByCombo: (s) => {
      const map = {}
      for (const [id, combo] of Object.entries(s.shortcuts)) if (combo) map[combo] = id
      return map
    }
  },
  actions: {
    setUiMode(mode) {
      this.uiMode = mode === 'classic' ? 'classic' : 'pro'
      this.persist()
      this.applyTheme()
    },
    setShowScrews(v) {
      this.showScrews = !!v
      this.persist()
    },
    setProTray(v) {
      this.proTray = !!v
      this.persist()
    },
    setPushStep(v) { this.pushStep = clampNum(v, 1, 1, 500); this.persist() },
    setRotateStep(v) { this.rotateStep = clampNum(v, 15, 0, 90); this.persist() },
    setProTrayTab(t) {
      if (!TRAY_TABS.includes(t)) return
      this.proTrayTab = t
      this.proTray = true
      this.persist()
    },
    setProToolbar(partial) {
      this.proToolbar = normalizeToolbar({ ...this.proToolbar, ...partial })
      this.persist()
    },
    setProNavigator(v) {
      this.proNavigator = !!v
      this.persist()
    },
    setControls(partial) {
      this.controls = normalizeControls({ ...this.controls, ...partial })
      this.persist()
    },
    setQuality3d(q) {
      this.quality3d = q
      this.persist()
    },
    setTheme(theme) {
      this.theme = theme
      this.persist()
      this.applyTheme()
    },
    // Pone <html data-theme="dark|light">: lo usan los colores (styles/theme.css) y el visor 3D.
    applyTheme() {
      if (typeof document === 'undefined') return
      const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
      // La Interfaz Pro tiene su propia paleta (data-ui="pro"), clara u oscura según el tema.
      const pro = this.uiMode === 'pro'
      const resolved = this.theme === 'auto' ? (mq?.matches ? 'dark' : 'light') : this.theme
      document.documentElement.dataset.theme = resolved
      if (pro) document.documentElement.dataset.ui = 'pro'
      else delete document.documentElement.dataset.ui
      if (mq && !mq._kubioxBound) {
        mq._kubioxBound = true
        mq.addEventListener?.('change', () => { if (this.theme === 'auto') this.applyTheme() })
      }
    },
    persist() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ shortcuts: this.shortcuts, camera: this.camera, theme: this.theme, quality3d: this.quality3d, controls: this.controls, uiMode: this.uiMode, proNavigatorV2: this.proNavigator, proToolbar: this.proToolbar, proTray: this.proTray, proTrayTab: this.proTrayTab, pushStep: this.pushStep, rotateStep: this.rotateStep, showScrews: this.showScrews }))
      } catch {
        // sin storage (modo privado): las preferencias duran solo esta sesión
      }
    },
    // Asigna la combinación a la acción; si otra acción la tenía, se la quita
    // (una tecla = una acción). Devuelve el id de la acción desplazada, si hubo.
    setShortcut(actionId, combo) {
      let displaced = null
      if (combo) {
        for (const [id, c] of Object.entries(this.shortcuts)) {
          if (id !== actionId && c === combo) { this.shortcuts[id] = ''; displaced = id }
        }
      }
      this.shortcuts[actionId] = combo || ''
      this.persist()
      return displaced
    },
    setCamera(partial) {
      Object.assign(this.camera, partial)
      this.persist()
    },
    resetShortcuts() {
      this.shortcuts = { ...DEFAULT_SHORTCUTS }
      this.persist()
    },
    resetCamera() {
      this.camera = { ...DEFAULT_CAMERA }
      this.persist()
    }
  }
})
