<!-- Configuración del editor: atajos de teclado (cada acción con la tecla que
     el usuario quiera) y sensibilidad/suavizado de la cámara. Se guarda por
     dispositivo (stores/settings.js). -->
<template>
  <div class="st-backdrop" @click.self="$emit('close')">
    <div class="st-modal" role="dialog" aria-label="Configuración">
      <header class="st-head">
        <strong>⚙ Configuración</strong>
        <button class="st-x" @click="$emit('close')" aria-label="Cerrar">✕</button>
      </header>

      <nav class="st-tabs">
        <button :class="{ on: tab === 'keys' }" @click="tab = 'keys'">Atajos de teclado</button>
        <button :class="{ on: tab === 'camera' }" @click="tab = 'camera'">Cámara</button>
        <button :class="{ on: tab === 'quality' }" @click="tab = 'quality'">Calidad del 3D</button>
      </nav>

      <div v-if="tab === 'quality'" class="st-body">
        <p class="st-hint">El 3D se dibuja en este dispositivo (no en el servidor) y solo cuando algo cambia. Si el equipo es lento, bajá la calidad.</p>
        <label v-for="q in QUALITIES" :key="q.id" class="st-quality" :class="{ on: settings.quality3d === q.id }">
          <input type="radio" name="quality3d" :value="q.id" :checked="settings.quality3d === q.id" @change="settings.setQuality3d(q.id)" />
          <span><b>{{ q.label }}</b><small>{{ q.hint }}</small></span>
        </label>
      </div>

      <div v-else-if="tab === 'keys'" class="st-body">
        <p class="st-hint">Hacé clic en una tecla y presioná la nueva combinación (Esc cancela). Si la tecla ya estaba en otra acción, se le quita a esa.</p>
        <p v-if="notice" class="st-notice">{{ notice }}</p>
        <section v-for="g in groups" :key="g.name" class="st-group">
          <h4>{{ g.name }}</h4>
          <div v-for="a in g.actions" :key="a.id" class="st-row">
            <span>{{ a.label }}</span>
            <div class="st-keys">
              <button class="st-key" :class="{ capturing: capturing === a.id, empty: !settings.shortcuts[a.id] }"
                @click="startCapture(a.id)">
                {{ capturing === a.id ? 'Presioná una tecla…' : (comboLabel(settings.shortcuts[a.id]) || 'Sin asignar') }}
              </button>
              <button v-if="settings.shortcuts[a.id]" class="st-clear" title="Quitar atajo" @click="clear(a.id)">✕</button>
            </div>
          </div>
        </section>
        <button class="st-btn" @click="resetKeys">Restaurar atajos por defecto</button>
      </div>

      <div v-else class="st-body">
        <label class="st-slider">
          <span>Velocidad de giro <b>{{ settings.camera.rotateSpeed.toFixed(1) }}</b></span>
          <input type="range" min="0.2" max="2" step="0.1" :value="settings.camera.rotateSpeed"
            @input="settings.setCamera({ rotateSpeed: +$event.target.value })" />
        </label>
        <label class="st-slider">
          <span>Velocidad de zoom <b>{{ settings.camera.zoomSpeed.toFixed(1) }}</b></span>
          <input type="range" min="0.2" max="3" step="0.1" :value="settings.camera.zoomSpeed"
            @input="settings.setCamera({ zoomSpeed: +$event.target.value })" />
        </label>
        <label class="st-slider">
          <span>Velocidad de desplazamiento (pan) <b>{{ settings.camera.panSpeed.toFixed(1) }}</b></span>
          <input type="range" min="0.2" max="3" step="0.1" :value="settings.camera.panSpeed"
            @input="settings.setCamera({ panSpeed: +$event.target.value })" />
        </label>
        <label class="st-slider">
          <span>Suavizado (inercia) <b>{{ smoothingLabel }}</b></span>
          <input type="range" min="0" max="0.9" step="0.05" :value="settings.camera.smoothing"
            @input="settings.setCamera({ smoothing: +$event.target.value })" />
        </label>
        <p class="st-hint">Sin suavizado la cámara responde al instante; con más suavizado sigue deslizándose un poco al soltar.</p>
        <button class="st-btn" @click="settings.resetCamera()">Restaurar cámara por defecto</button>
      </div>
    </div>
  </div>
</template>

<script setup>
// Calidad del 3D (stores/settings.js → ThreeViewer applyQuality).
const QUALITIES = [
  { id: 'auto', label: 'Automática', hint: 'Buena en PC; básica en celulares, tablets y equipos con poca memoria.' },
  { id: 'basic', label: 'Básica', hint: 'La más liviana: sin sombras ni reflejos.' },
  { id: 'good', label: 'Buena', hint: 'Sombras suaves de los muebles y reflejos del ambiente.' },
  { id: 'high', label: 'Alta', hint: 'Sombras más nítidas y resolución completa. Para PC con buena placa de video.' }
]
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useSettingsStore, SHORTCUT_ACTIONS, comboFromEvent, comboLabel } from '../../stores/settings'

const emit = defineEmits(['close'])
const settings = useSettingsStore()
const tab = ref('keys')
const capturing = ref(null)
const notice = ref('')

const groups = computed(() => {
  const out = []
  for (const a of SHORTCUT_ACTIONS) {
    let g = out.find((x) => x.name === a.group)
    if (!g) out.push(g = { name: a.group, actions: [] })
    g.actions.push(a)
  }
  return out
})

const smoothingLabel = computed(() => {
  const s = settings.camera.smoothing
  return s === 0 ? 'ninguno' : s < 0.3 ? 'bajo' : s < 0.6 ? 'medio' : 'alto'
})

const labelOf = (id) => SHORTCUT_ACTIONS.find((a) => a.id === id)?.label || id

function startCapture(id) {
  notice.value = ''
  capturing.value = capturing.value === id ? null : id
}

function clear(id) {
  settings.setShortcut(id, '')
  notice.value = ''
}

function resetKeys() {
  settings.resetShortcuts()
  notice.value = 'Atajos restaurados.'
}

// En fase de captura sobre window: mientras el modal está abierto ninguna
// tecla llega a los atajos del editor (DesignerView/ThreeViewer).
function onKeyDown(e) {
  const tag = e.target.tagName
  const typing = tag === 'INPUT' && e.target.type !== 'range'
  if (capturing.value) {
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Escape') { capturing.value = null; return }
    const combo = comboFromEvent(e)
    if (!combo) return // solo un modificador: esperar la tecla
    const id = capturing.value
    const displaced = settings.setShortcut(id, combo)
    notice.value = displaced ? `${comboLabel(combo)} se quitó de "${labelOf(displaced)}" y ahora es "${labelOf(id)}".` : ''
    capturing.value = null
    return
  }
  if (e.key === 'Escape') { e.stopPropagation(); emit('close'); return }
  if (!typing) e.stopPropagation()
}

onMounted(() => window.addEventListener('keydown', onKeyDown, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeyDown, true))
</script>

<style scoped>
.st-backdrop {
  position: fixed; inset: 0; z-index: var(--su-z-modal, 100);
  background: rgba(0, 0, 0, 0.55); display: flex; align-items: center; justify-content: center;
  padding: 16px;
}
.st-modal {
  width: min(96vw, 560px); max-height: min(92vh, 760px);
  display: flex; flex-direction: column;
  background: var(--su-panel); border: 1px solid var(--su-border);
  border-radius: var(--su-radius); box-shadow: var(--su-shadow-float); overflow: hidden;
  color: var(--su-text);
}
.st-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 10px 14px; border-bottom: 1px solid var(--su-border);
}
.st-x {
  width: 36px; height: 36px; border: none; border-radius: 8px;
  background: var(--su-danger); color: #fff; font-size: 1.2rem; font-weight: 700; cursor: pointer;
}
.st-x:hover { filter: brightness(1.12); }
.st-tabs { display: flex; border-bottom: 1px solid var(--su-border); }
.st-tabs button {
  flex: 1; padding: 10px; background: none; border: none; cursor: pointer;
  color: var(--su-text-dim); font-weight: 600; border-bottom: 2px solid transparent;
}
.st-tabs button.on { color: var(--su-accent); border-bottom-color: var(--su-accent); }
.st-body { overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 12px; }
.st-quality { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border: 1px solid var(--su-border); border-radius: 10px; cursor: pointer; margin-bottom: 6px; }
.st-quality.on { border-color: var(--su-accent); background: var(--su-accent-soft); }
.st-quality span { display: flex; flex-direction: column; gap: 2px; }
.st-quality small { color: var(--su-text-dim); font-size: 0.76rem; }
.st-hint { font-size: 0.8rem; color: var(--su-text-dim); }
.st-notice { font-size: 0.8rem; color: var(--su-accent); }
.st-group h4 {
  font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.04em;
  color: var(--su-text-faint); margin: 4px 0 6px;
}
.st-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 5px 0; border-bottom: 1px solid var(--su-panel-2); font-size: 0.88rem;
}
.st-keys { display: flex; align-items: center; gap: 4px; }
.st-key {
  min-width: 120px; min-height: 32px; padding: 0 10px;
  border: 1px solid var(--su-border-strong); border-radius: 6px;
  background: var(--su-panel-2); color: var(--su-text); font-family: ui-monospace, monospace; font-size: 0.82rem;
  cursor: pointer;
}
.st-key.empty { color: var(--su-text-faint); }
.st-key.capturing { border-color: var(--su-accent); background: var(--su-accent-soft); color: var(--su-accent); }
.st-clear {
  width: 28px; height: 28px; border: none; background: none; color: var(--su-text-faint); cursor: pointer;
}
.st-clear:hover { color: var(--su-danger); }
.st-slider { display: flex; flex-direction: column; gap: 4px; font-size: 0.88rem; }
.st-slider span { display: flex; justify-content: space-between; }
.st-slider input { width: 100%; }
.st-btn {
  align-self: flex-start; min-height: 36px; padding: 0 12px; border: 1px solid var(--su-border);
  border-radius: var(--su-radius); background: var(--su-panel-2); color: var(--su-text); cursor: pointer;
}
</style>
