<template>
  <aside class="panel" v-if="env">
    <div class="head">
      <h3>Piso</h3>
      <button class="lock-btn" :class="{ on: env.locked }" @click="project.toggleLock('floor')"
        :title="env.locked ? 'Bloqueado: tocá para desbloquear' : 'Bloquear la medida del ambiente'">{{ env.locked ? '🔒' : '🔓' }}</button>
      <button class="close" @click="project.selectModule(null)" aria-label="Cerrar">✕</button>
    </div>
    <p v-if="env.locked" class="lock-note">🔒 Bloqueado: la medida del ambiente no se puede cambiar.</p>

    <details class="dd" open v-remember-open="'floor-size'">
      <summary>Medida (huella del ambiente)</summary>
      <label v-for="f in dimFields" :key="f.key">
        {{ f.label }}
        <input type="number" step="50" min="1000" max="20000" :disabled="env.locked"
          :value="env.dimensions[f.key]"
          @change="project.updateEnvironment({ dimensions: { [f.key]: clamp(+$event.target.value, 1000, 20000) } })" />
      </label>
      <p class="cut-info">El piso siempre ocupa todo el ambiente — cambiar acá el largo/ancho cambia el ambiente entero.</p>
    </details>

    <details class="dd" open v-remember-open="'floor-look'">
      <summary>Apariencia</summary>
      <label class="color-row">
        Color
        <input type="color" :value="env.colors?.floor || '#e7e8ea'"
          @input="project.updateEnvironment({ colors: { floor: $event.target.value } })" />
      </label>

      <div class="presets">
        <button v-for="c in COLOR_PRESETS" :key="c" type="button" class="swatch" :style="{ background: c }" :title="c"
          :class="{ on: !floor.texture && (env.colors?.floor || '').toLowerCase() === c }"
          @click="project.updateFloor({ texture: null, texture_preset: null }); project.updateEnvironment({ colors: { floor: c } })"></button>
      </div>

      <span class="sub">Pisos listos</span>
      <div class="tex-grid">
        <button v-for="p in FLOOR_PRESETS" :key="p.key" type="button" class="tex" :class="{ on: floor.texture_preset === p.key }"
          @click="pickPreset(p)">
          <img :src="thumb(p.key)" alt="" />
          <span>{{ p.label }}</span>
        </button>
      </div>

      <label class="color-row">
        Textura propia (imagen)
        <span class="color-inputs">
          <input type="file" accept="image/*" class="file-input" @change="onTexture" />
          <button v-if="floor.texture" class="clear" @click="project.updateFloor({ texture: null, texture_preset: null })">Quitar</button>
        </span>
      </label>

      <label v-if="floor.texture">
        Tamaño real de la textura (mm)
        <input type="number" step="50" min="50" max="5000"
          :value="floor.texture_size_mm ?? 600"
          @change="project.updateFloor({ texture_size_mm: clamp(+$event.target.value, 50, 5000) })" />
      </label>

      <label>
        Transparencia (%)  <span class="hint-inline">0 = sólido · 100 = invisible</span>
        <input type="number" min="0" max="100" step="5"
          :value="100 - (floor.opacity ?? 100)"
          @change="project.updateFloor({ opacity: 100 - clamp(+$event.target.value, 0, 100) })" />
      </label>
    </details>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { useProjectStore } from '../../stores/project'
import { FLOOR_PRESETS, floorPresetImage } from './floorPresets.js'

const project = useProjectStore()
const env = computed(() => project.current.environments?.[0])
const floor = computed(() => env.value?.floor || { opacity: 100 })


const dimFields = [
  { key: 'length', label: 'Largo (mm)' },
  { key: 'width', label: 'Ancho (mm)' }
]

const COLOR_PRESETS = ['#e7e8ea', '#f5f2ec', '#d6cbb8', '#b8b2a7', '#8d8a85', '#5f5b55', '#3a3632', '#b07d4f']
const thumb = (key) => floorPresetImage(key)
function pickPreset(p) {
  project.updateFloor({ texture: floorPresetImage(p.key), texture_size_mm: p.size, texture_preset: p.key })
}

const clamp = (v, min, max) => Math.min(Math.max(Number.isFinite(v) ? v : min, min), max)

// Imagen chica convertida a dataURL, solo para el 3D (mismo criterio que la
// textura de módulo en RightPanel.vue).
function onTexture(event) {
  const file = event.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => project.updateFloor({ texture: reader.result, texture_preset: null })
  reader.readAsDataURL(file)
  event.target.value = ''
}
</script>

<style scoped>
/* Candado: bloquea mover/rotar/estirar/borrar */
.lock-btn {
  flex-shrink: 0; width: 42px; height: 42px; border-radius: 8px; cursor: pointer; font-size: 1.15rem;
  border: 1px solid var(--su-border); background: var(--su-panel-2);
}
.lock-btn.on { background: #fff4d6; border-color: #e0a800; }
.lock-note { font-size: 0.72rem; color: #8a6d00; background: #fff4d6; border-radius: 6px; padding: 5px 8px; }

.panel {
  position: absolute; right: 0; top: 0; bottom: 0; z-index: var(--su-z-tray);
  width: 260px; padding: 12px; overflow-y: auto;
  background: var(--su-panel); border-left: 1px solid var(--su-border); color: var(--su-text);
  display: flex; flex-direction: column; gap: 10px;
  box-shadow: var(--su-shadow-float);
}
.head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.head h3 { flex: 1; min-width: 0; }
.close {
  background: none; border: none; color: var(--su-text-dim); font-size: 1rem; cursor: pointer;
}
h3 { font-size: 1rem; color: var(--su-text); }
.dd {
  border: 1px solid var(--su-border); border-radius: 8px; padding: 8px;
  display: flex; flex-direction: column; gap: 8px;
}
.dd summary { cursor: pointer; font-size: 0.8rem; color: var(--su-text); font-weight: 600; }
label { display: flex; flex-direction: column; gap: 3px; font-size: 0.75rem; color: var(--su-text-dim); }
input, select {
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px;
  color: var(--su-text); padding: 7px; font-size: 0.85rem; min-height: 38px;
}
input:focus, select:focus { border-color: var(--su-accent); outline: none; }
input[type='color'] { width: 48px; padding: 2px; min-height: 34px; }
.color-row { }
.color-inputs { display: flex; align-items: center; gap: 8px; }
.file-input { border: none; padding: 4px 0; font-size: 0.72rem; }
.clear {
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px;
  color: var(--su-text); padding: 5px 9px; font-size: 0.7rem; cursor: pointer;
}
.presets { display: flex; flex-wrap: wrap; gap: 6px; }
.swatch { width: 26px; height: 26px; border-radius: 6px; border: 1px solid var(--su-border); cursor: pointer; padding: 0; }
.swatch.on, .tex.on { outline: 2px solid var(--su-accent); outline-offset: 1px; }
.sub { font-size: 0.72rem; font-weight: 600; color: var(--su-text-dim); }
.tex-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; }
.tex {
  display: flex; flex-direction: column; gap: 3px; padding: 4px; border-radius: 8px; cursor: pointer;
  background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); font-size: 0.7rem;
}
.tex img { width: 100%; aspect-ratio: 2 / 1; object-fit: cover; border-radius: 5px; }
.cut-info { color: var(--su-text-faint); font-size: 0.7rem; }
.hint-inline { color: var(--su-text-faint); font-size: 0.65rem; font-weight: 400; }

@media (max-width: 1024px) {
  .panel {
    position: absolute; top: 64px; right: 12px; bottom: 12px; z-index: 44;
    width: min(72vw, 280px); border-radius: 14px; border-left: none;
    box-shadow: var(--su-shadow);
  }
  input, select { min-height: var(--su-tap); }
}
</style>
