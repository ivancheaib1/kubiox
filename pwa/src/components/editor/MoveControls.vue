<!-- Controles para mover (botón "Controles"): panel flotante que se arrastra a
     cualquier lugar de la pantalla y queda ahí (se guarda en este dispositivo).
     Mueve lo seleccionado —mueble (aunque se haya tocado una de sus piezas),
     pieza suelta, accesorio o grupo— con flechas según hacia dónde mira la
     cámara, de a 1 mm, 1 cm, 10 cm, 1 m o el paso que se escriba; mantener
     apretado repite. También muestra la posición exacta para escribirla. -->
<template>
  <div v-if="settings.controls.open" ref="panel" class="mc" :style="posStyle" @contextmenu.prevent>
    <div class="mc-head" title="Arrastrá para mover el panel" @pointerdown="startDrag">
      <span class="mc-grip" aria-hidden="true">⠿</span>
      <span class="mc-title">Controles</span>
      <span class="mc-target">{{ target ? target.label : 'Nada seleccionado' }}</span>
      <button class="mc-close" title="Cerrar controles" @pointerdown.stop @click="settings.setControls({ open: false })">✕</button>
    </div>

    <div class="mc-body" :class="{ off: !target }">
      <div class="mc-grid">
        <span></span>
        <button v-bind="hold(0, -1, 0)" title="Hacia el fondo">▲</button>
        <span></span>
        <button v-bind="hold(-1, 0, 0)" title="Izquierda">◀</button>
        <span class="mc-dot">✥</span>
        <button v-bind="hold(1, 0, 0)" title="Derecha">▶</button>
        <span></span>
        <button v-bind="hold(0, 1, 0)" title="Hacia vos">▼</button>
        <span></span>
      </div>
      <div class="mc-side">
        <button v-bind="hold(0, 0, 1)" title="Subir">⤒ Subir</button>
        <button v-bind="hold(0, 0, -1)" title="Bajar">⤓ Bajar</button>
      </div>
    </div>

    <div class="mc-steps">
      <button v-for="st in STEPS" :key="st.mm" :class="{ on: settings.controls.step === st.mm }"
        @click="settings.setControls({ step: st.mm })">{{ st.label }}</button>
      <label class="mc-custom" title="Paso a medida (mm)">
        <input type="number" min="0.1" step="any" inputmode="decimal" :value="settings.controls.step"
          @change="setStep($event)" /> mm
      </label>
    </div>

    <div v-if="pos" class="mc-pos">
      <label>X<input type="number" step="any" :value="pos.x" @change="setPos('x', $event)" /></label>
      <label title="Altura desde el piso">↑<input type="number" step="any" :value="pos.y" @change="setPos('y', $event)" /></label>
      <label>Z<input type="number" step="any" :value="pos.z" @change="setPos('z', $event)" /></label>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, onBeforeUnmount, onMounted } from 'vue'
import { useProjectStore } from '../../stores/project'
import { useSettingsStore } from '../../stores/settings'
import { getViewerApi } from '../viewer/viewerApi.js'

const project = useProjectStore()
const settings = useSettingsStore()
const STEPS = [{ mm: 1, label: '1 mm' }, { mm: 10, label: '1 cm' }, { mm: 100, label: '10 cm' }, { mm: 1000, label: '1 m' }]
const r1 = (v) => Math.round(v * 10) / 10

// Lo que se mueve: grupo > accesorio > pieza suelta > mueble (también con una pieza suya elegida).
const target = computed(() => {
  if (project.groupCount > 1) return { kind: 'group', label: `${project.groupCount} elementos` }
  if (project.selectedAccessoryId && !project.selectedModuleId) {
    const a = project.accessories.find((x) => x.id === project.selectedAccessoryId)
    if (a) return { kind: 'accessory', el: a, label: a.name }
  }
  if (project.selectedDetachedPieceId) {
    const p = project.detachedPieces.find((x) => x.id === project.selectedDetachedPieceId)
    if (p) return { kind: 'detached', el: p, label: p.name }
  }
  const m = project.selectedModule
  if (m) return { kind: 'module', el: m, label: m.name }
  return null
})
const pos = computed(() => {
  const t = target.value?.el?.transform
  return t ? { x: r1(t.x), y: r1(t.y || 0), z: r1(t.z) } : null
})

function moveTo(x, y, z) {
  const t = target.value
  if (!t) return
  if (t.kind === 'accessory') project.moveAccessory(t.el.id, x, y, z)
  else if (t.kind === 'detached') project.moveDetachedPiece(t.el.id, x, y, z)
  else if (t.kind === 'module') project.moveModule(t.el.id, x, y, z)
}
function moveBy(dx, dy, dz) {
  const t = target.value
  if (!t) return
  if (t.kind === 'group') { project.moveGroupBy(project.groupSnapshot(), dx, dy, dz); return }
  const p = t.el.transform
  moveTo(p.x + dx, (p.y || 0) + dy, p.z + dz)
}

// Ejes de la pantalla pasados al eje del mundo más cercano: "derecha" y "hacia el
// fondo" son siempre lo que se ve, y el movimiento queda recto (en X o en Z).
function screenAxes() {
  const d = getViewerApi()?.cameraDir?.value || [0, 0.5, 1]
  let fx = -d[0], fz = -d[2]
  if (Math.abs(fx) >= Math.abs(fz)) { fx = Math.sign(fx) || 1; fz = 0 } else { fz = Math.sign(fz) || 1; fx = 0 }
  return { fwd: [fx, fz], right: [-fz, fx] }
}
function nudge(rx, fz, up) {
  const { fwd, right } = screenAxes()
  const s = settings.controls.step
  // fz: -1 = hacia el fondo (lejos), +1 = hacia la cámara
  moveBy((rx * right[0] - fz * fwd[0]) * s, up * s, (rx * right[1] - fz * fwd[1]) * s)
}
// Mantener apretado repite (primero espera, después cada 90 ms). Al soltar queda
// un paso en el historial (Ctrl+Z deshace todo el recorrido de una vez).
let holdTimer = null
let moved = false
function stopHold() {
  clearTimeout(holdTimer); clearInterval(holdTimer); holdTimer = null
  if (moved) { moved = false; project.snapshot() }
}
function hold(rx, fz, up) {
  return {
    disabled: !target.value,
    onPointerdown: (e) => {
      e.preventDefault()
      stopHold()
      nudge(rx, fz, up)
      moved = true
      holdTimer = setTimeout(() => { holdTimer = setInterval(() => nudge(rx, fz, up), 90) }, 350)
    },
    onPointerup: stopHold, onPointerleave: stopHold, onPointercancel: stopHold
  }
}

function setStep(e) {
  const v = +e.target.value
  if (Number.isFinite(v) && v > 0) settings.setControls({ step: v })
  else e.target.value = settings.controls.step
}
function setPos(axis, e) {
  const v = +e.target.value
  const p = pos.value
  if (!p || !Number.isFinite(v)) return
  const n = { ...p, [axis]: v }
  moveTo(n.x, n.y, n.z)
  project.snapshot()
}

// --- Arrastrar el panel (queda donde se suelta, dentro de la pantalla) ---
const panel = ref(null)
const live = ref(null) // posición mientras se arrastra
const MARGIN = 6
function clampPos(x, y) {
  const el = panel.value
  const w = el?.offsetWidth || 260, h = el?.offsetHeight || 200
  return {
    x: Math.max(MARGIN, Math.min(x, window.innerWidth - w - MARGIN)),
    y: Math.max(MARGIN, Math.min(y, window.innerHeight - h - MARGIN))
  }
}
const posStyle = computed(() => {
  const p = live.value || (settings.controls.x != null ? { x: settings.controls.x, y: settings.controls.y } : null)
  return p ? { left: `${p.x}px`, top: `${p.y}px` } : { left: '72px', bottom: '96px' }
})
let drag = null
function startDrag(e) {
  const r = panel.value.getBoundingClientRect()
  drag = { dx: e.clientX - r.left, dy: e.clientY - r.top }
  e.currentTarget.setPointerCapture?.(e.pointerId)
  window.addEventListener('pointermove', onDrag)
  window.addEventListener('pointerup', endDrag, { once: true })
  e.preventDefault()
}
function onDrag(e) {
  if (drag) live.value = clampPos(e.clientX - drag.dx, e.clientY - drag.dy)
}
function endDrag() {
  window.removeEventListener('pointermove', onDrag)
  if (live.value) settings.setControls(live.value)
  live.value = null
  drag = null
}
// Si la pantalla cambia (girar la tablet), el panel vuelve a entrar.
function onResize() {
  if (settings.controls.x == null) return
  const p = clampPos(settings.controls.x, settings.controls.y)
  if (p.x !== settings.controls.x || p.y !== settings.controls.y) settings.setControls(p)
}
onMounted(() => window.addEventListener('resize', onResize))
onBeforeUnmount(() => {
  stopHold()
  window.removeEventListener('resize', onResize)
  window.removeEventListener('pointermove', onDrag)
})
</script>

<style scoped>
.mc {
  position: fixed; z-index: 46; /* encima del panel de propiedades y la bandeja, debajo de los modales */
  display: flex; flex-direction: column; gap: 8px; padding: 0 8px 8px; width: 252px;
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 14px;
  box-shadow: var(--su-shadow-float); color: var(--su-text);
  touch-action: none; user-select: none; -webkit-user-select: none;
}
.mc-head {
  display: flex; align-items: center; gap: 6px; margin: 0 -8px; padding: 6px 8px;
  border-bottom: 1px solid var(--su-border); cursor: grab; touch-action: none;
}
.mc-head:active { cursor: grabbing; }
.mc-grip { color: var(--su-text-faint); font-size: 1rem; }
.mc-title { font-size: 0.8rem; font-weight: 700; }
.mc-target { flex: 1; min-width: 0; font-size: 0.72rem; color: var(--su-text-dim); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mc-close { border: none; background: none; color: var(--su-text-dim); font-size: 0.9rem; cursor: pointer; padding: 4px 6px; }
.mc-body { display: flex; align-items: center; gap: 8px; }
.mc-body.off { opacity: 0.45; }
.mc-grid { display: grid; grid-template-columns: repeat(3, 44px); grid-template-rows: repeat(3, 44px); gap: 4px; }
.mc button {
  border: 1px solid var(--su-border); border-radius: 10px; background: var(--su-panel-2); color: var(--su-text);
  font-size: 1rem; cursor: pointer; touch-action: none;
}
.mc button:disabled { cursor: default; }
.mc-grid button:active:not(:disabled), .mc-side button:active:not(:disabled) { background: var(--su-accent-soft); border-color: var(--su-accent); }
.mc-dot { display: flex; align-items: center; justify-content: center; color: var(--su-text-faint); }
.mc-side { display: flex; flex-direction: column; gap: 6px; flex: 1; }
.mc-side button { height: 44px; font-size: 0.8rem; font-weight: 600; }
.mc-steps { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.mc-steps button { height: 30px; padding: 0 7px; font-size: 0.72rem; }
.mc-steps button.on { background: var(--su-accent); border-color: var(--su-accent); color: #fff; }
.mc-custom { display: flex; align-items: center; gap: 3px; font-size: 0.72rem; color: var(--su-text-dim); }
.mc-custom input { width: 58px; height: 30px; }
.mc-pos { display: flex; gap: 4px; }
.mc-pos label { flex: 1; display: flex; align-items: center; gap: 3px; font-size: 0.72rem; color: var(--su-text-dim); }
.mc-pos input { width: 100%; min-width: 0; height: 30px; }
.mc input {
  border: 1px solid var(--su-border); border-radius: 8px; background: var(--su-panel); color: var(--su-text);
  text-align: right; padding: 0 4px; font-size: 0.78rem; user-select: text; -webkit-user-select: text;
}
</style>
