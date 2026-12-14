<!-- Barra de estado de abajo (Interfaz Pro), como la de IngeTrazo / SketchUp:
     qué herramienta está activa y cómo se usa, en una línea. Los textos salen de
     las fichas de toolHelp.js (las mismas del Instructor de la barra lateral). -->
<template>
  <footer class="pro-status" role="status" aria-live="polite">
    <b>{{ info.label }}</b>
    <span v-if="info.text" class="ps-sep" aria-hidden="true">—</span>
    <span class="ps-text">{{ info.text }}</span>
    <label v-if="stepKind" class="ps-step" :title="stepKind === 'deg' ? 'De a cuántos grados gira (0 = libre). Con Mayús: libre.' : 'De a cuántos mm empuja (1 = libre, mm a mm). Con Mayús: la grilla del croquis.'">
      Paso
      <input type="number" :min="stepKind === 'deg' ? 0 : 1" :max="stepKind === 'deg' ? 90 : 500" :step="stepKind === 'deg' ? 5 : 1"
        :value="stepKind === 'deg' ? settings.rotateStep : settings.pushStep"
        @change="stepKind === 'deg' ? settings.setRotateStep($event.target.value) : settings.setPushStep($event.target.value)" @keydown.stop />
      {{ stepKind === 'deg' ? '°' : 'mm' }}
    </label>
    <span v-if="selection" class="ps-sel">{{ selection }}</span>
  </footer>
</template>

<script setup>
import { computed } from 'vue'
import { useProjectStore } from '../../stores/project'
import { TOOL_HELP } from './toolHelp.js'
import { useSettingsStore } from '../../stores/settings'

const project = useProjectStore()
const settings = useSettingsStore()
const stepKind = computed(() => project.tool === 'rotate' ? 'deg' : ['push', 'sketch', 'hole'].includes(project.tool) ? 'mm' : '')
const LABELS = { select: 'Seleccionar', move: 'Mover', rotate: 'Rotar', push: 'Empujar / Tirar', paint: 'Pintar', tape: 'Metro', ruler: 'Cota',
  hole: 'Hueco', section: 'Sección', orbit: 'Órbita', pan: 'Desplazar', zoom: 'Zoom',
  'draw:line': 'Línea', 'draw:rect': 'Rectángulo', 'draw:circle': 'Círculo', 'draw:arc': 'Arco', 'draw:polygon': 'Polígono' }
const toolId = computed(() => {
  const t = project.tool
  if (!t) return project.multiSelectMode ? 'multi' : 'select'
  if (t === 'sketch') return `draw:${project.sketchMode || 'line'}`
  return t
})
const info = computed(() => {
  const id = toolId.value
  const h = TOOL_HELP[id] || {}
  const label = LABELS[id] || (id === 'multi' ? 'Seleccionar varios' : id)
  const text = (h.how || []).join('  ·  ') || h.what || ''
  return { label, text: id === 'select' ? `${text}  ·  Esc = cancelar` : `${text}  ·  Esc = cancelar herramienta` }
})
const selection = computed(() => {
  if (project.selectedPieceId) return 'Pieza elegida'
  if (project.selectedModuleId) return 'Mueble elegido'
  if (project.selectedDrawnSolidId) return 'Sólido elegido'
  if (project.selectedCutId) return 'Hueco elegido'
  const n = project.groupSelection?.solids?.length || 0
  return n > 1 ? `${n} sólidos elegidos` : ''
})
</script>

<style scoped>
.pro-status { flex: none; display: flex; align-items: center; gap: 8px; min-height: 26px; padding: 0 10px; box-sizing: border-box;
  background: var(--pro-tabs, var(--su-panel-2)); border-top: 1px solid var(--su-border); color: var(--su-text); font-size: 12.5px; overflow: hidden; white-space: nowrap; }
.ps-sep { color: var(--su-text-faint); }
.ps-text { color: var(--su-text-dim); overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1; }
.ps-step { flex: none; display: flex; align-items: center; gap: 4px; color: var(--su-text-dim); padding-left: 10px; border-left: 1px solid var(--su-border); }
.ps-step input { width: 52px; padding: 1px 4px; background: var(--su-panel); border: 1px solid var(--su-border-strong); border-radius: 3px; color: var(--su-text); font: inherit; }
.ps-sel { flex: none; color: var(--su-text-dim); padding-left: 10px; border-left: 1px solid var(--su-border); }
</style>
