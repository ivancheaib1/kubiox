<!-- Wizard 2D para importar un plano y calcar el contorno del ambiente
     (sub-proyecto C). Parte 1: importar archivo (imagen o PDF), rasterizar,
     mostrar en <canvas> con pan/zoom. Parte 2 (Task 6): máquina de pasos
     calibrar -> alto/espesor -> calcar -> confirmar -> aplicar. -->
<template>
  <div class="ip-backdrop" @click.self="$emit('close')">
    <div class="ip-modal">
      <header class="ip-head">
        <strong>Importar plano</strong>
        <button class="ip-x" @click="$emit('close')" aria-label="Cerrar">✕</button>
      </header>

      <div v-if="!state.img" class="ip-drop">
        <p>Elegí una imagen del plano (JPG/PNG) o un PDF de una página.</p>
        <input type="file" accept="image/*,application/pdf" @change="onFile" />
        <p v-if="state.error" class="ip-error">{{ state.error }}</p>
        <p v-if="state.loading" class="ip-loading">Procesando…</p>
      </div>

      <div v-else class="ip-stage">
        <canvas ref="canvasEl" class="ip-canvas"
          @pointerdown="onPanStart" @pointermove="onPanMove" @pointerup="onPanEnd"
          @pointercancel="onPanEnd" @wheel.prevent="onWheel"></canvas>

        <div class="ip-toolbar">
          <button class="ip-btn" @click="fit">Encuadrar</button>

          <template v-if="state.step === 'view'">
            <button class="ip-btn" @click="state.step = 'calibrate'; state.calPts = []">Calibrar escala</button>
          </template>

          <template v-else-if="state.step === 'calibrate'">
            <span class="ip-hint">Tocá 2 puntos sobre una medida conocida del plano.</span>
            <label>Largo real (mm) <input type="number" v-model.number="state.calMm" min="1" style="width:90px" /></label>
            <button class="ip-btn" :disabled="state.calPts.length !== 2 || !(state.calMm > 0)" @click="confirmCalibration">Fijar escala</button>
          </template>

          <template v-else-if="state.step === 'form'">
            <label>Alto (mm) <input type="number" v-model.number="state.height" min="1" style="width:90px" /></label>
            <label>Espesor (mm) <input type="number" v-model.number="state.thickness" min="1" style="width:80px" /></label>
            <button class="ip-btn" @click="state.step = 'trace'; state.polyPts = []">Calcar contorno</button>
          </template>

          <template v-else-if="state.step === 'trace'">
            <span class="ip-hint">Tocá esquina por esquina. Cerrá tocando la primera esquina.</span>
            <button class="ip-btn" :disabled="!state.polyPts.length" @click="state.polyPts.pop(); draw()">↶ Punto</button>
            <button class="ip-btn" @click="state.polyPts = []; draw()">Reiniciar</button>
            <button class="ip-btn" :disabled="state.polyPts.length < 3" @click="state.step = 'confirm'; draw()">Cerrar contorno</button>
          </template>

          <template v-else-if="state.step === 'confirm'">
            <span class="ip-hint" v-if="affected.length">Reemplaza las paredes actuales del ambiente. {{ affected.length }} módulo(s) quedarán sueltos.</span>
            <span class="ip-hint" v-else>Se crearán {{ state.polyPts.length }} paredes.</span>
            <button class="ip-btn" @click="state.step = 'trace'; draw()">Volver a calcar</button>
            <button class="ip-btn ip-primary" :disabled="!calib" @click="apply">Aplicar</button>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useProjectStore } from '../../stores/project'
import { pixelToWorld } from '../../engine/planImport.js'
import { saveRefPlan } from '../../db/refPlan.js'

const emit = defineEmits(['close'])
const project = useProjectStore()

const MAX_SIDE = 2500

const canvasEl = ref(null)
const state = reactive({
  img: null,        // HTMLImageElement reescalado
  dataURL: null,    // JPEG del raster final
  imgW: 0, imgH: 0,
  pan: { x: 0, y: 0 },
  zoom: 1,
  loading: false,
  error: '',
  step: 'view',              // 'view' | 'calibrate' | 'form' | 'trace' | 'confirm'
  calPts: [],                // [{x,y}] en coords de imagen — línea de calibración (2 puntos)
  calMm: 3000,               // largo real tipeado
  height: 2600, thickness: 100,
  polyPts: []                // [{x,y}] coords de imagen — esquinas del contorno
})

let panning = null

async function onFile(e) {
  const file = e.target.files?.[0]
  if (!file) return
  state.error = ''
  state.loading = true
  try {
    const dataURL = file.type === 'application/pdf'
      ? await rasterizePdf(file)
      : await rasterizeImage(file)
    const img = new Image()
    img.src = dataURL
    await img.decode()
    state.img = img
    state.dataURL = dataURL
    state.imgW = img.naturalWidth
    state.imgH = img.naturalHeight
    await nextTick()
    resizeCanvas()
    fit()
  } catch (err) {
    state.error = String(err?.message || err) || 'No se pudo abrir el archivo.'
  } finally {
    state.loading = false
  }
}

// Imagen -> canvas reescalado (lado largo <= MAX_SIDE) -> JPEG 0.85.
async function rasterizeImage(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return downscaleToDataURL(img, img.naturalWidth, img.naturalHeight)
  } finally {
    URL.revokeObjectURL(url)
  }
}

// PDF pág 1 -> canvas (lado largo <= MAX_SIDE) -> JPEG 0.85. pdfjs-dist
// se carga acá con import() dinámico: fuera del bundle principal.
async function rasterizePdf(file) {
  const pdfjs = await import('pdfjs-dist')
  // worker local, bundleado por Vite (no CDN)
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const buf = await file.arrayBuffer()
  const pdf = await pdfjs.getDocument({ data: buf }).promise
  try {
    const page = await pdf.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const scale = Math.min(MAX_SIDE / base.width, MAX_SIDE / base.height, 4)
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
    return canvas.toDataURL('image/jpeg', 0.85)
  } finally {
    // liberar el worker de pdf.js (si no, queda caliente tras cerrar el modal)
    pdf.destroy?.()
  }
}

function downscaleToDataURL(source, w, h) {
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.85)
}

// --- canvas + pan/zoom ---
function resizeCanvas() {
  const el = canvasEl.value
  if (!el) return
  const r = el.getBoundingClientRect()
  el.width = Math.round(r.width)
  el.height = Math.round(r.height)
  draw()
}

function draw() {
  const el = canvasEl.value
  if (!el || !state.img) return
  const ctx = el.getContext('2d')
  ctx.clearRect(0, 0, el.width, el.height)
  ctx.save()
  ctx.translate(state.pan.x, state.pan.y)
  ctx.scale(state.zoom, state.zoom)
  ctx.drawImage(state.img, 0, 0)
  ctx.restore()

  // overlays de calibración / calcado, en espacio de pantalla
  // helper: imagen -> pantalla
  const toS = (p) => ({ x: p.x * state.zoom + state.pan.x, y: p.y * state.zoom + state.pan.y })
  ctx.lineWidth = 2
  if (state.step === 'calibrate' && state.calPts.length) {
    ctx.strokeStyle = '#2b7fc4'
    ctx.beginPath()
    state.calPts.forEach((p, i) => { const s = toS(p); i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y) })
    if (state.calPts.length === 2) ctx.stroke()
    state.calPts.forEach((p) => { const s = toS(p); ctx.fillStyle = '#2b7fc4'; ctx.beginPath(); ctx.arc(s.x, s.y, 4, 0, 7); ctx.fill() })
  }
  if ((state.step === 'trace' || state.step === 'confirm') && state.polyPts.length) {
    ctx.strokeStyle = '#c026a3'
    ctx.fillStyle = 'rgba(192,38,163,0.12)'
    ctx.beginPath()
    state.polyPts.forEach((p, i) => { const s = toS(p); i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y) })
    if (state.step === 'confirm') ctx.closePath()
    ctx.stroke()
    if (state.step === 'confirm') ctx.fill()
    state.polyPts.forEach((p) => { const s = toS(p); ctx.fillStyle = '#c026a3'; ctx.beginPath(); ctx.arc(s.x, s.y, 4, 0, 7); ctx.fill() })
  }
}

function fit() {
  const el = canvasEl.value
  if (!el || !state.img) return
  const z = Math.min(el.width / state.imgW, el.height / state.imgH) * 0.95
  state.zoom = z
  state.pan.x = (el.width - state.imgW * z) / 2
  state.pan.y = (el.height - state.imgH * z) / 2
  draw()
}

// Coords de pantalla del evento -> coords de imagen (px del raster).
function screenToImage(evt) {
  const r = canvasEl.value.getBoundingClientRect()
  return {
    x: (evt.clientX - r.left - state.pan.x) / state.zoom,
    y: (evt.clientY - r.top - state.pan.y) / state.zoom
  }
}

function onPanStart(e) {
  panning = {
    x: e.clientX - state.pan.x, y: e.clientY - state.pan.y,
    startX: e.clientX, startY: e.clientY, moved: false
  }
  canvasEl.value.setPointerCapture(e.pointerId)
}
function onPanMove(e) {
  if (!panning) return
  if (!panning.moved && Math.hypot(e.clientX - panning.startX, e.clientY - panning.startY) > 4) {
    panning.moved = true
  }
  state.pan.x = e.clientX - panning.x
  state.pan.y = e.clientY - panning.y
  draw()
}
function onPanEnd(e) {
  const was = panning
  panning = null
  try { canvasEl.value.releasePointerCapture(e.pointerId) } catch { /* noop */ }
  if (was && !was.moved) onTap(e)
}
function onWheel(e) {
  const before = screenToImage(e)
  const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1
  state.zoom = Math.max(0.05, Math.min(state.zoom * factor, 20))
  // mantener el punto bajo el cursor
  const r = canvasEl.value.getBoundingClientRect()
  state.pan.x = e.clientX - r.left - before.x * state.zoom
  state.pan.y = e.clientY - r.top - before.y * state.zoom
  draw()
}

function onTap(e) {
  const p = screenToImage(e)
  if (state.step === 'calibrate') {
    if (state.calPts.length >= 2) state.calPts = []
    state.calPts.push(p)
  } else if (state.step === 'trace') {
    // cerrar si toca cerca del primer punto y ya hay >= 3
    if (state.polyPts.length >= 3) {
      const first = state.polyPts[0]
      const d = Math.hypot((first.x - p.x) * state.zoom, (first.y - p.y) * state.zoom)
      if (d < 12) { state.step = 'confirm'; draw(); return }
    }
    state.polyPts.push(p)
  }
  draw()
}

const calib = computed(() => {
  if (state.calPts.length !== 2 || !(state.calMm > 0)) return null
  const [a, b] = state.calPts
  const pxDist = Math.hypot(b.x - a.x, b.y - a.y)
  return {
    imgW: state.imgW, imgH: state.imgH,
    pxPerMm: pxDist / state.calMm,
    originPx: state.polyPts[0] ? [state.polyPts[0].x, state.polyPts[0].y] : [0, 0],
    rotDeg: 0
  }
})

const affected = computed(() => {
  const env = project.current.environments?.[0]
  if (!env) return []
  return project.modules.filter((m) => m.boundaryWall && !m.isWall)
})

function confirmCalibration() {
  state.step = 'form'
  draw()
}

async function apply() {
  // originPx = primera esquina calcada
  const c = { ...calib.value, originPx: [state.polyPts[0].x, state.polyPts[0].y] }
  const pointsMm = state.polyPts.map((p) => pixelToWorld(p.x, p.y, c))
  project.applyTracedEnvironment(pointsMm, state.height, state.thickness)
  await saveRefPlan('current', state.dataURL)
  project.setRefPlanView({ visible: true, opacity: 0.3, calib: c })
  emit('close')
}

function onResize() { resizeCanvas() }
onMounted(() => window.addEventListener('resize', onResize))
onBeforeUnmount(() => window.removeEventListener('resize', onResize))
</script>

<style scoped>
.ip-backdrop {
  position: fixed; inset: 0; z-index: var(--su-z-modal, 100);
  background: rgba(0, 0, 0, 0.55); display: flex; align-items: center; justify-content: center;
}
.ip-modal {
  width: min(96vw, 1100px); height: min(94vh, 820px);
  display: flex; flex-direction: column;
  background: var(--su-panel); border: 1px solid var(--su-border);
  border-radius: var(--su-radius); box-shadow: var(--su-shadow-float); overflow: hidden;
}
.ip-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 10px 14px; border-bottom: 1px solid var(--su-border);
}
.ip-x {
  width: 32px; height: 32px; border: 1px solid var(--su-border); border-radius: 6px;
  background: var(--su-panel-2); color: var(--su-text); cursor: pointer;
}
.ip-x:hover { border-color: var(--su-danger); color: var(--su-danger); }
.ip-drop {
  flex: 1; display: flex; flex-direction: column; gap: 12px;
  align-items: center; justify-content: center; padding: 24px; color: var(--su-text);
}
.ip-error { color: var(--su-danger); }
.ip-loading { color: var(--su-text-dim); }
.ip-stage { flex: 1; display: flex; flex-direction: column; min-height: 0; }
.ip-canvas { flex: 1; width: 100%; min-height: 0; background: var(--su-panel-2); touch-action: none; cursor: grab; }
.ip-canvas:active { cursor: grabbing; }
.ip-toolbar {
  display: flex; align-items: center; gap: 10px; padding: 8px 14px; flex-wrap: wrap;
  border-top: 1px solid var(--su-border);
}
.ip-toolbar label {
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 0.8rem; color: var(--su-text);
}
.ip-btn {
  min-height: 36px; padding: 0 12px; border: 1px solid var(--su-border);
  border-radius: var(--su-radius); background: var(--su-panel-2); color: var(--su-text); cursor: pointer;
}
.ip-btn:hover { border-color: var(--su-accent); color: var(--su-accent); }
.ip-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.ip-btn.ip-primary {
  border-color: var(--su-accent); background: var(--su-accent-soft); color: var(--su-accent);
}
.ip-hint { font-size: 0.8rem; color: var(--su-text-dim); }
</style>
