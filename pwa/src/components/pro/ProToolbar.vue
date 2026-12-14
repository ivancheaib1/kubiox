<!-- Barra de herramientas (Interfaz Pro), como el "Conjunto de herramientas
     grandes" de SketchUp: selección, dibujo, edición, construcción, sólidos y
     cámara. Se agarra de la manija (⋮⋮) y se acopla a la izquierda (por defecto),
     derecha, arriba o abajo soltándola cerca de ese borde, o queda flotando donde
     se suelte; se recuerda (settings.proToolbar). Doble clic en la manija: vuelve
     a la izquierda. Cada herramienta muestra su ficha (como el Instructor de
     SketchUp): qué hace, cómo se usa y su atajo — al pasar el mouse, o
     manteniendo apretado con el dedo. -->
<template>
  <nav ref="bar" class="pro-tools" :class="[`dock-${dockShown}`, { touch, dragging: !!drag, labels }]" :style="floatStyle" aria-label="Herramientas"
    @contextmenu.prevent="openCustom($event)">
    <div class="pt-grip" role="button" tabindex="0" aria-label="Mover la barra de herramientas"
      title="Arrastrá para mover la barra: soltala cerca de un borde para acoplarla (doble clic: a la izquierda)"
      @pointerdown="onGripDown" @dblclick="settings.setProToolbar({ dock: 'left' })" @keydown="onGripKey">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path :d="horizontal ? 'M5 9h.01 M5 15h.01 M12 9h.01 M12 15h.01 M19 9h.01 M19 15h.01' : PRO_ICONS.grip" /></svg>
    </div>
    <template v-for="(g, gi) in shownGroups" :key="g.label">
      <div v-if="gi" class="pt-sep" role="separator"></div>
      <div class="pt-group" :aria-label="g.label">
        <button v-for="b in g.buttons" :key="b.id" class="pt-btn" :class="{ on: b.on }" :disabled="b.disabled"
          :aria-label="b.label" :aria-pressed="b.on ? 'true' : 'false'" :aria-describedby="help?.id === b.id ? 'pt-help' : undefined"
          @click="onClick(b)" @pointerenter="onEnter(b, $event)" @pointerleave="onLeave" @pointerdown="onBtnDown(b, $event)" @focus="showHelp(b, $event.currentTarget)" @blur="hideHelp">
          <svg class="pt-ico" width="24" height="24" viewBox="0 0 24 24" fill="none" :style="{ stroke: b.color || 'currentColor' }" stroke-width="1.8"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="PRO_ICONS[b.icon]" /></svg>
          <span v-if="labels" class="pt-lbl" aria-hidden="true">{{ shortOf(b) }}</span>
        </button>
      </div>
    </template>
    <div class="pt-sep" role="separator"></div>
    <button class="pt-btn pt-more" title="Personalizar la barra: agregar o quitar herramientas" aria-label="Personalizar la barra" @click="openCustom($event)">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 12h.01 M12 12h.01 M19 12h.01" /></svg>
    </button>
  </nav>
  <!-- Personalizar (clic derecho en la barra o ⋯): qué herramientas se ven. -->
  <div v-if="custom" class="pt-custom-back" @pointerdown.self="custom = null" @contextmenu.prevent="custom = null">
    <div class="pt-custom" role="dialog" aria-label="Personalizar la barra de herramientas" :style="{ left: custom.x + 'px', top: custom.y + 'px' }">
      <div class="pt-custom-head"><b>Barra de herramientas</b><button class="pt-x" aria-label="Cerrar" @click="custom = null">✕</button></div>
      <p class="pt-custom-hint">Marcá lo que querés ver en la barra. Todo sigue estando en los menús de arriba.</p>
      <div class="pt-custom-list">
        <template v-for="g in groups" :key="g.label">
          <div class="pt-custom-group">{{ g.label }}</div>
          <label v-for="b in g.buttons" :key="b.id" class="pt-custom-row">
            <input type="checkbox" :checked="!hidden.has(b.id)" @change="toggleShown(b.id, $event.target.checked)" />
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" :style="{ stroke: b.color || 'currentColor' }" stroke-width="1.8"
              stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="PRO_ICONS[b.icon]" /></svg>
            <span>{{ b.label }}</span>
          </label>
        </template>
      </div>
      <label class="pt-custom-row pt-custom-labels"><input type="checkbox" :checked="labels" @change="settings.setProToolbar({ labels: $event.target.checked })" /><span>Mostrar el nombre debajo de cada ícono</span></label>
      <div class="pt-custom-foot">
        <button @click="settings.setProToolbar({ hidden: [...TOOLBAR_DEFAULT_HIDDEN] })">Restablecer</button>
        <button @click="settings.setProToolbar({ hidden: [] })">Mostrar todo</button>
      </div>
    </div>
  </div>
  <div v-if="drag && drag.target" class="pt-dock-hint" :class="`to-${drag.target}`" aria-hidden="true"></div>
  <div v-if="help" id="pt-help" class="pt-help" role="tooltip" :style="{ left: help.x + 'px', top: help.y + 'px' }">
    <div class="pt-help-head"><b>{{ help.label }}</b><kbd v-if="help.key">{{ help.key }}</kbd></div>
    <p>{{ help.what }}</p>
    <ol v-if="help.how?.length"><li v-for="(h, i) in help.how" :key="i">{{ h }}</li></ol>
    <p v-if="help.disabledWhy && help.disabled" class="pt-help-off">{{ help.disabledWhy }}</p>
  </div>
</template>

<script setup>
import { ref, computed, onBeforeUnmount } from 'vue'
import { useProjectStore } from '../../stores/project'
import { useSettingsStore, TOOLBAR_DEFAULT_HIDDEN } from '../../stores/settings'
import { getViewerApi } from '../viewer/viewerApi.js'
import { PRO_ICONS } from './proIcons.js'
import { OPS, OP_LABELS } from '../../engine/solidTools.js'
import { TOOL_HELP, shortcutLabel } from './toolHelp.js'

defineProps({ touch: Boolean })
const project = useProjectStore()
const settings = useSettingsStore()

const BLUE = 'var(--pro-ico-blue)', RED = 'var(--pro-ico-red)', GREEN = 'var(--pro-ico-green)'
// Color por grupo (como los íconos a color de SketchUp): se reconoce cada
// herramienta de un vistazo. Un botón puede tener su propio color (Borrar, Sólidos).
const GROUP_COLORS = { 'Selección': BLUE, Dibujo: 'var(--pro-ico-orange)', 'Edición': GREEN, 'Construcción': 'var(--pro-ico-purple)', 'Cámara': 'var(--pro-ico-teal)' }
const tool = (id, label, icon, extra = {}) => ({
  id: id || 'select', label, icon, on: project.tool === id,
  run: () => project.setTool(project.tool === id && id ? null : id), ...extra
})
// Lápiz en un modo (línea, rectángulo, círculo, arco, polígono).
const draw = (mode, label, icon) => ({
  id: `draw:${mode}`, label, icon, on: project.tool === 'sketch' && project.sketchMode === mode,
  run: () => {
    if (project.tool === 'sketch' && project.sketchMode === mode) return project.setTool(null)
    if (project.tool !== 'sketch') project.setTool('sketch') // ya en el lápiz: solo cambia el modo
    project.setSketchMode(mode)
  }
})
const act = (id, label, icon, run, extra = {}) => ({ id, label, icon, run, ...extra })
const anySelected = computed(() => !!(project.selectedModuleId || project.selectedDrawnSolidId || project.selectedAccessoryId ||
  project.selectedDetachedPieceId || project.selectedCutId || project.selectedOpeningIndex !== null || project.selectedGuideId))
// Borrar lo elegido: misma lógica que la tecla Supr (muebles, sólidos, cortes, guías…).
const erase = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
const solids = computed(() => project.groupSelection.solids)
const SOLID_ICONS = { outer_shell: 'shell', union: 'union', subtract: 'subtract', trim: 'trim', intersect: 'intersect', split: 'split' }

// Un solo color para todos los íconos (menos ruido visual): se distinguen por la
// forma y por el nombre de abajo. Solo Borrar mantiene su rojo (acción destructiva).
void GROUP_COLORS
const groups = computed(() => rawGroups.value.map((g) => ({ ...g, buttons: g.buttons.map((b) => ({ ...b, color: b.id === 'erase' && !b.disabled ? RED : null })) })))
// Nombre corto bajo el ícono (más claro que solo el dibujo).
const SHORT = { select: 'Elegir', multi: 'Varios', erase: 'Borrar', paint: 'Pintar', 'draw:line': 'Línea', 'draw:rect': 'Rect.', 'draw:circle': 'Círculo',
  'draw:arc': 'Arco', 'draw:polygon': 'Polígono', push: 'Empujar', move: 'Mover', rotate: 'Rotar', duplicate: 'Duplicar', tape: 'Metro', ruler: 'Cota',
  hole: 'Hueco', section: 'Sección', orbit: 'Órbita', pan: 'Mano', zoom: 'Zoom', zoomExtents: 'Todo', front: 'Frente' }
const shortOf = (b) => SHORT[b.id] || (b.id.startsWith('solid:') ? b.label.split(' ')[0] : b.label)
const rawGroups = computed(() => [
  { label: 'Selección', buttons: [
    tool(null, 'Seleccionar', 'select'),
    act('multi', 'Seleccionar varios', 'multi', () => { project.setTool(null); project.setMultiSelectMode(!project.multiSelectMode) }, { on: project.multiSelectMode }),
    act('erase', 'Borrar', 'eraser', erase, { disabled: !anySelected.value, color: RED }),
    tool('paint', 'Pintar', 'paint', { color: 'var(--pro-ico-pink)' })
  ] },
  { label: 'Dibujo', buttons: [
    draw('line', 'Línea', 'line'), draw('rect', 'Rectángulo', 'rect'), draw('circle', 'Círculo', 'circle'),
    draw('arc', 'Arco', 'arc'), draw('polygon', 'Polígono', 'polygon')
  ] },
  { label: 'Edición', buttons: [
    tool('push', 'Empujar / Tirar', 'pushpull'), tool('move', 'Mover', 'move'), tool('rotate', 'Rotar', 'rotate'),
    act('duplicate', 'Duplicar', 'copy', () => (project.selectedModuleId ? project.duplicateModule(project.selectedModuleId) : project.duplicateDrawnSolid(project.selectedDrawnSolidId)),
      { disabled: !project.selectedModuleId && !project.selectedDrawnSolidId })
  ] },
  { label: 'Construcción', buttons: [
    tool('tape', 'Metro', 'tape'), tool('ruler', 'Cota', 'ruler'), tool('hole', 'Hueco', 'hole'), tool('section', 'Sección', 'section')
  ] },
  { label: 'Sólidos', buttons: OPS.map((op) => act(`solid:${op}`, OP_LABELS[op], SOLID_ICONS[op], () => getViewerApi()?.solidTool?.(op, [...solids.value]), {
    color: op === 'subtract' || op === 'trim' ? RED : op === 'split' ? GREEN : BLUE,
    disabled: solids.value.length < 2 || ((op === 'subtract' || op === 'trim' || op === 'split') && solids.value.length !== 2)
  })) },
  { label: 'Cámara', buttons: [
    tool('orbit', 'Órbita', 'orbit'), tool('pan', 'Desplazar', 'pan'), tool('zoom', 'Zoom', 'zoom'),
    act('zoomExtents', 'Encuadrar todo', 'fit', () => getViewerApi()?.zoomExtents?.()),
    act('front', 'De frente', 'front', () => getViewerApi()?.frontView?.({ animate: true }))
  ] }
])

// --- Ficha de cada herramienta (Instructor) ---
const help = ref(null)
let helpTimer = null
let longPress = null
const keyOf = (id) => shortcutLabel(settings.shortcuts, id)

// --- Personalizar: qué herramientas se ven ---
const hidden = computed(() => new Set(settings.proToolbar.hidden || []))
const shownGroups = computed(() => groups.value
  .map((g) => ({ ...g, buttons: g.buttons.filter((b) => !hidden.value.has(b.id) || b.on) }))
  .filter((g) => g.buttons.length))
const custom = ref(null)
const labels = computed(() => settings.proToolbar.labels !== false)
function openCustom(e) {
  hideHelp()
  const W = 270, H = Math.min(window.innerHeight - 16, 520)
  custom.value = { x: Math.max(8, Math.min(e.clientX + 6, window.innerWidth - W - 8)), y: Math.max(8, Math.min(e.clientY - 20, window.innerHeight - H - 8)) }
}
function toggleShown(id, show) {
  const h = new Set(settings.proToolbar.hidden || [])
  if (show) h.delete(id); else h.add(id)
  settings.setProToolbar({ hidden: [...h] })
}
function showHelp(b, el) {
  clearTimeout(helpTimer)
  const h = TOOL_HELP[b.id] || {}
  const r = el.getBoundingClientRect()
  const W = 280
  // Al costado de la barra (o debajo/arriba si está acoplada arriba/abajo), sin salirse de la pantalla.
  let x = r.right + 8, y = r.top
  if (dockShown.value === 'right') x = r.left - W - 8
  if (dockShown.value === 'top') { x = r.left; y = r.bottom + 8 }
  if (dockShown.value === 'bottom') { x = r.left; y = r.top - 8 - 170 }
  x = Math.max(6, Math.min(x, window.innerWidth - W - 6))
  y = Math.max(6, Math.min(y, window.innerHeight - 190))
  help.value = { id: b.id, label: b.label, key: keyOf(b.id), what: h.what || '', how: h.how || [], disabledWhy: h.disabledWhy, disabled: b.disabled, x, y }
}
function hideHelp() { clearTimeout(helpTimer); help.value = null }
function onEnter(b, e) {
  if (e.pointerType !== 'mouse' || drag.value) return
  clearTimeout(helpTimer)
  const el = e.currentTarget
  helpTimer = setTimeout(() => showHelp(b, el), help.value ? 0 : 450)
}
function onLeave() { clearTimeout(helpTimer); helpTimer = setTimeout(() => { help.value = null }, 120) }
// Con el dedo: mantener apretado muestra la ficha (y no activa la herramienta).
function onBtnDown(b, e) {
  if (e.pointerType === 'mouse') return
  const el = e.currentTarget
  const lp = { fired: false, t: setTimeout(() => { lp.fired = true; showHelp(b, el) }, 500) }
  longPress = lp
  const up = () => { clearTimeout(lp.t); window.removeEventListener('pointerup', up); if (lp.fired) setTimeout(() => { help.value = null }, 2500) }
  window.addEventListener('pointerup', up)
}
function onClick(b) {
  if (longPress?.fired) { longPress = null; return }
  hideHelp()
  if (!b.disabled) b.run()
}

// --- Mover / acoplar la barra ---
const bar = ref(null)
const drag = ref(null) // { x, y (px dentro del escenario), dx, dy, target: borde a acoplar | null }
const EDGE = 56
const dockShown = computed(() => (drag.value ? 'float' : settings.proToolbar.dock))
const horizontal = computed(() => dockShown.value === 'top' || dockShown.value === 'bottom')
const floatStyle = computed(() => {
  if (drag.value) return { left: `${drag.value.x}px`, top: `${drag.value.y}px` }
  if (settings.proToolbar.dock !== 'float') return null
  return { left: `${settings.proToolbar.x}px`, top: `${settings.proToolbar.y}px` }
})
function stageRect() { return bar.value?.parentElement?.getBoundingClientRect() || { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight } }
function onGripDown(e) {
  if (e.button !== 0 && e.pointerType === 'mouse') return
  e.preventDefault()
  hideHelp()
  const s = stageRect()
  const r = bar.value.getBoundingClientRect()
  drag.value = { x: r.left - s.left, y: r.top - s.top, dx: Math.min(e.clientX - r.left, 40), dy: Math.min(e.clientY - r.top, 12), target: null }
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragEnd)
  window.addEventListener('pointercancel', onDragEnd)
}
function onDragMove(e) {
  const s = stageRect()
  const px = e.clientX - s.left, py = e.clientY - s.top
  const w = bar.value?.offsetWidth || 92, h = bar.value?.offsetHeight || 300
  const target = px < EDGE ? 'left' : px > s.width - EDGE ? 'right' : py < EDGE ? 'top' : py > s.height - EDGE ? 'bottom' : null
  drag.value = {
    ...drag.value, target,
    x: Math.max(0, Math.min(px - drag.value.dx, s.width - w)),
    y: Math.max(0, Math.min(py - drag.value.dy, s.height - Math.min(h, s.height)))
  }
}
function onDragEnd() {
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
  window.removeEventListener('pointercancel', onDragEnd)
  const d = drag.value
  drag.value = null
  if (!d) return
  settings.setProToolbar(d.target ? { dock: d.target } : { dock: 'float', x: d.x, y: d.y })
}
// Teclado: flechas sobre la manija cambian el borde.
function onGripKey(e) {
  const to = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'top', ArrowDown: 'bottom' }[e.key]
  if (to) { e.preventDefault(); settings.setProToolbar({ dock: to }) }
}
onBeforeUnmount(() => { onDragEnd(); clearTimeout(helpTimer) })
</script>

<style scoped>
.pro-tools {
  --pt-btn: 38px;
  position: absolute; z-index: var(--su-z-overlay);
  display: flex; flex-direction: column; align-items: center; gap: 2px;
  padding: 3px; box-sizing: border-box;
  background: var(--pro-ribbon, var(--su-panel)); border: 0 solid var(--su-border);
  overflow-x: hidden; overflow-y: auto; scrollbar-width: thin; user-select: none; -webkit-user-select: none;
}
.pro-tools.touch { --pt-btn: 46px; }
/* Con nombres: botón un poco más alto, ícono más chico y el texto abajo */
.pro-tools.labels .pt-btn { flex-direction: column; gap: 1px; height: calc(var(--pt-btn) + 10px); width: calc(var(--pt-btn) + 12px); color: var(--su-text-dim); }
.pro-tools.labels .pt-btn:hover:not(:disabled) { color: var(--su-text); }
.pro-tools.labels .pt-btn.on { color: var(--su-accent); }
.pro-tools.labels .pt-ico { width: calc(var(--pt-btn) * .52); height: calc(var(--pt-btn) * .52); }
.pt-lbl { font-size: 9.5px; font-weight: 600; line-height: 1; white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.pt-custom-labels { margin: 0 6px; padding: 8px 4px; border-top: 1px solid var(--su-border); }
.pt-ico { width: calc(var(--pt-btn) * .63); height: calc(var(--pt-btn) * .63); }
.dock-left { left: 0; top: 0; bottom: 0; width: var(--pro-tools-w); border-right-width: 1px; }
.dock-right { right: 0; top: 0; bottom: 0; width: var(--pro-tools-w); border-left-width: 1px; }
.dock-top, .dock-bottom { left: 0; right: 0; height: var(--pro-tools-h); flex-direction: row; justify-content: flex-start; overflow-x: auto; overflow-y: hidden; }
.dock-top { top: 0; border-bottom-width: 1px; }
.dock-bottom { bottom: 0; border-top-width: 1px; }
.dock-float { width: var(--pro-tools-w); max-height: calc(100% - 16px); border-width: 1px; border-radius: 10px; box-shadow: var(--su-shadow-float); }
.pro-tools.dragging { opacity: .88; cursor: grabbing; }
.pt-group { display: flex; flex-direction: column; gap: 1px; flex: none; }
.dock-top .pt-group, .dock-bottom .pt-group { flex-direction: row; }
.pt-grip { flex: none; display: flex; align-items: center; justify-content: center; width: 100%; height: 14px; color: var(--su-text-faint);
  cursor: grab; border-radius: 4px; touch-action: none; }
.dock-top .pt-grip, .dock-bottom .pt-grip { width: 18px; height: 100%; }
.pt-grip:hover, .pt-grip:focus-visible { color: var(--su-text); background: var(--su-panel-2); outline: none; }
.pt-btn {
  width: var(--pt-btn); height: var(--pt-btn); display: flex; align-items: center; justify-content: center; padding: 0;
  background: none; border: 1px solid transparent; border-radius: 4px; color: var(--su-text); cursor: pointer; flex: none;
}
.pt-more { color: var(--su-text-dim); }
.pt-btn:hover:not(:disabled) { background: var(--su-panel-2); border-color: var(--su-border-strong); }
.pt-btn.on { background: var(--su-accent-soft); border-color: var(--su-accent); color: var(--su-accent); box-shadow: inset 0 0 0 1px var(--su-accent); }
.pt-btn:disabled { opacity: .32; cursor: default; }
.pt-btn:focus-visible { outline: 2px solid var(--su-accent); outline-offset: 1px; }
.pt-sep { width: 70%; height: 1px; background: var(--su-border); margin: 2px 0; flex: none; }
.dock-top .pt-sep, .dock-bottom .pt-sep { width: 1px; height: 70%; margin: 0 3px; }
/* Zona donde se va a acoplar mientras se arrastra */
.pt-dock-hint { position: absolute; z-index: calc(var(--su-z-overlay) - 1); background: var(--su-accent-soft); border: 2px dashed var(--su-accent); pointer-events: none; }
.pt-dock-hint.to-left { left: 0; top: 0; bottom: 0; width: var(--pro-tools-w); }
.pt-dock-hint.to-right { right: 0; top: 0; bottom: 0; width: var(--pro-tools-w); }
.pt-dock-hint.to-top { left: 0; right: 0; top: 0; height: var(--pro-tools-h); }
.pt-dock-hint.to-bottom { left: 0; right: 0; bottom: 0; height: var(--pro-tools-h); }
/* Ficha de la herramienta */
.pt-help { position: fixed; z-index: 90; width: 280px; padding: 10px 12px; box-sizing: border-box; pointer-events: none;
  background: var(--su-panel); color: var(--su-text); border: 1px solid var(--su-border-strong); border-radius: 8px; box-shadow: var(--su-shadow-float); font-size: 12.5px; line-height: 1.4; }
.pt-help-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
.pt-help-head b { font-size: 13.5px; }
.pt-help kbd { font: 600 11px/1 ui-monospace, monospace; padding: 3px 6px; border: 1px solid var(--su-border-strong); border-radius: 4px; background: var(--su-panel-2); }
.pt-help p { margin: 0 0 4px; color: var(--su-text-dim); }
.pt-help ol { margin: 4px 0 0; padding-left: 18px; }
.pt-help li { margin: 1px 0; }
.pt-help-off { color: var(--su-warn, #b45309) !important; margin-top: 6px !important; }
.pt-custom-back { position: fixed; inset: 0; z-index: 95; }
.pt-custom { position: fixed; width: 270px; max-height: min(calc(100vh - 16px), 520px); display: flex; flex-direction: column; box-sizing: border-box;
  background: var(--su-panel); color: var(--su-text); border: 1px solid var(--su-border-strong); border-radius: 6px; box-shadow: var(--su-shadow-float); font-size: 13px; }
.pt-custom-head { display: flex; align-items: center; justify-content: space-between; padding: 8px 10px 4px; }
.pt-x { background: none; border: 0; color: var(--su-text-dim); cursor: pointer; font-size: 13px; }
.pt-custom-hint { margin: 0; padding: 0 10px 6px; color: var(--su-text-dim); font-size: 12px; line-height: 1.35; }
.pt-custom-list { flex: 1; overflow-y: auto; padding: 0 6px 6px; border-top: 1px solid var(--su-border); }
.pt-custom-group { font-size: 10.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--su-text-faint); padding: 8px 4px 2px; }
.pt-custom-row { display: flex; align-items: center; gap: 8px; padding: 3px 4px; border-radius: 4px; cursor: pointer; }
.pt-custom-row:hover { background: var(--su-panel-2); }
.pt-custom-foot { display: flex; gap: 6px; padding: 8px 10px; border-top: 1px solid var(--su-border); }
.pt-custom-foot button { flex: 1; padding: 5px 8px; border: 1px solid var(--su-border-strong); border-radius: 4px; background: var(--su-panel-2); color: var(--su-text); cursor: pointer; font-size: 12px; }
.pt-custom-foot button:hover { border-color: var(--su-accent); }
</style>
