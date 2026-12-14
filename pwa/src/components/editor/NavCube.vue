<template>
  <div class="nav-cube">
    <svg class="cube-svg" viewBox="-36 -36 72 72" role="group" aria-label="Cubo de vista">
      <g v-for="f in shownFaces" :key="f.face" class="cube-face" @click="go(f.face)">
        <polygon :points="f.pts" class="face-bg" />
        <polygon :points="f.pts" class="face-shade" :style="{ fillOpacity: f.dark }" />
        <text :x="f.center[0]" :y="f.center[1]" class="face-label">{{ label(f.face) }}</text>
      </g>
    </svg>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { cubeTargetFromFace, projectCube } from '../../engine/navCube.js'
import { getViewerApi } from '../viewer/viewerApi.js'

const faces = ['front', 'back', 'left', 'right', 'top', 'bottom']
// F frente, T trasera, I izquierda, D derecha, S superior, B base
const label = (f) => ({ front: 'F', back: 'T', left: 'I', right: 'D', top: 'S', bottom: 'B' }[f])

// Vector unitario cámara→target, sincronizado con el visor en cada frame.
// getViewerApi() no es reactivo y ThreeViewer es un componente async que se
// registra DESPUÉS de montar este cubo: un loop de rAF evita ese problema de
// timing y mantiene la orientación del cubo "en vivo" (también durante las
// animaciones de cámara, porque gsap llama controls.update()).
const dir = ref([1, 1, 1])
let rafId = null
function sync() {
  const d = getViewerApi()?.cameraDir?.value
  if (d && (d[0] !== dir.value[0] || d[1] !== dir.value[1] || d[2] !== dir.value[2])) {
    dir.value = [d[0], d[1], d[2]]
  }
  rafId = requestAnimationFrame(sync)
}
onMounted(() => { rafId = requestAnimationFrame(sync) })
onBeforeUnmount(() => { if (rafId) cancelAnimationFrame(rafId) })

const shownFaces = computed(() =>
  projectCube(dir.value, 19).map((f) => ({
    ...f,
    pts: f.points.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' '),
    dark: +(0.16 * (1 - f.shade)).toFixed(3) // las caras más oblicuas, más oscuras
  }))
)

function go(f) {
  const api = getViewerApi()
  if (!api) return
  const pose = cubeTargetFromFace(f, api.getCameraDistance?.() ?? 4, api.getTarget?.() ?? [0, 0, 0])
  if (pose) api.animateCameraTo(pose)
}
</script>

<style scoped>
.nav-cube { width: 72px; height: 72px; }
.cube-svg { width: 100%; height: 100%; display: block; overflow: visible; }
.cube-face { cursor: pointer; }
.face-bg { fill: var(--su-panel); stroke: var(--su-text-dim); stroke-width: 1.4; stroke-linejoin: round; }
.face-shade { fill: #000; pointer-events: none; }
.face-label {
  fill: var(--su-text); font-size: 10px; font-weight: 700;
  text-anchor: middle; dominant-baseline: central; pointer-events: none;
  font-family: inherit;
}
.cube-face:hover .face-bg { fill: var(--su-accent-soft); }
.cube-face:hover .face-label { fill: var(--su-accent); }
/* En < 768px el cubo se achica para no comerse el visor en teléfono */
@media (max-width: 767px) {
  .nav-cube { width: 60px; height: 60px; }
}
</style>
