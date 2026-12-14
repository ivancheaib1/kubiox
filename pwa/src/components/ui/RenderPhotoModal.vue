<!-- Foto renderizada del ambiente: trazado de luz (three-gpu-pathtracer) calculado en la
     placa de video de quien la pide, sobre una copia de la escena (buildPhotoScene en
     ThreeViewer.vue) con los colores y materiales del proyecto. Se va afinando muestra a
     muestra; se puede descargar en cualquier momento. Planes Carpintería y Carpintería Pro
     (project.canUseRenderStudio). -->
<template>
  <div class="rp-overlay" @click.self="close">
    <div class="rp" role="dialog" aria-labelledby="rp-title" tabindex="-1">
      <header class="rp-head">
        <h3 id="rp-title">Foto renderizada</h3>
        <button class="rp-x" aria-label="Cerrar" @click="close">×</button>
      </header>

      <div v-if="!allowed" class="rp-locked">
        <p>La foto renderizada con luz real está en los planes <b>Carpintería</b> y <b>Carpintería Pro</b>.</p>
        <a class="rp-btn primary" :href="`${dashboardOrigin}/me/plan`">Ver planes</a>
      </div>

      <template v-else>
        <div v-if="state === 'setup'" class="rp-opts">
          <label>Tamaño
            <select v-model="sizeKey">
              <option v-for="(s, k) in SIZES" :key="k" :value="k">{{ s.label }}</option>
            </select>
          </label>
          <label>Luz
            <select v-model="lightKey">
              <option v-for="(l, k) in LIGHTS" :key="k" :value="k">{{ l.label }}</option>
            </select>
          </label>
          <label>Calidad
            <select v-model="qualityKey">
              <option v-for="(q, k) in QUALITY" :key="k" :value="k">{{ q.label }}</option>
            </select>
          </label>
          <label class="rp-chk"><input v-model="withRoom" type="checkbox" /> Con paredes y piso del ambiente</label>
          <p class="rp-note">La foto sale desde la vista actual del editor: acomodá la cámara antes. Se calcula en tu equipo (mejor en una PC o notebook); en tablets y celulares tarda más.</p>
        </div>

        <div v-show="state !== 'setup'" class="rp-stage">
          <div ref="canvasBox" class="rp-canvas"></div>
          <div class="rp-progress" role="progressbar" :aria-valuenow="pct" aria-valuemin="0" aria-valuemax="100">
            <span :style="{ width: pct + '%' }"></span>
          </div>
          <p class="rp-status">{{ status }}</p>
        </div>

        <p v-if="error" class="rp-err">{{ error }}</p>

        <div class="rp-acts">
          <button v-if="state === 'setup'" class="rp-btn" @click="close">Cancelar</button>
          <button v-if="state === 'setup'" class="rp-btn primary" @click="start">Renderizar</button>
          <template v-else>
            <button class="rp-btn" @click="reset">{{ state === 'done' ? 'Otra foto' : 'Detener' }}</button>
            <button class="rp-btn primary" :disabled="state === 'building'" @click="download">Descargar PNG</button>
          </template>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onBeforeUnmount } from 'vue'
import * as THREE from 'three'
import { useProjectStore } from '../../stores/project'
import { getViewerApi } from '../viewer/viewerApi.js'

defineProps({ dashboardOrigin: { type: String, default: '' } })
const emit = defineEmits(['close'])
const project = useProjectStore()
const allowed = computed(() => project.canUseRenderStudio)

const SIZES = {
  screen: { label: 'Como la pantalla (1600 px)', w: 1600, h: null },
  hd: { label: 'Full HD 1920 × 1080', w: 1920, h: 1080 },
  square: { label: 'Cuadrada 1600 × 1600 (redes)', w: 1600, h: 1600 },
  uhd: { label: '4K 3840 × 2160 (lento)', w: 3840, h: 2160 }
}
const LIGHTS = {
  day: { label: 'Día (luz natural)', top: '#b9d3f5', bottom: '#f3efe8', env: 1.15, sun: '#fff4e2', sunI: 2.2 },
  warm: { label: 'Cálida (atardecer)', top: '#ffd2a6', bottom: '#fff1e2', env: 1.0, sun: '#ffbf80', sunI: 2.6 },
  studio: { label: 'Estudio (fondo blanco)', top: '#ffffff', bottom: '#d8d8d8', env: 1.6, sun: null, sunI: 0, white: true }
}
const QUALITY = {
  fast: { label: 'Rápida (vista previa)', samples: 64 },
  good: { label: 'Buena', samples: 220 },
  best: { label: 'Máxima (tarda más)', samples: 600 }
}
const sizeKey = ref('screen')
const lightKey = ref('day')
const qualityKey = ref('good')
const withRoom = ref(true)
const state = ref('setup') // setup | building | rendering | done
const samples = ref(0)
const error = ref('')
const canvasBox = ref(null)
const target = computed(() => QUALITY[qualityKey.value].samples)
const pct = computed(() => (state.value === 'building' ? 3 : Math.min(100, Math.round((samples.value / target.value) * 100))))
const status = computed(() => {
  if (state.value === 'building') return 'Preparando la escena y los materiales…'
  if (state.value === 'done') return `Lista: ${target.value} muestras. Descargala o hacé otra.`
  return `Calculando la luz… ${Math.floor(samples.value)} de ${target.value} muestras (se va afinando; podés descargar cuando quieras).`
})

let renderer = null
let tracer = null
let photo = null
let raf = 0

const waitTextures = (list) => Promise.all(list.map((t) => new Promise((res) => {
  const img = t.image
  if (img && (img.complete === undefined || img.complete) && (img.width || img.naturalWidth)) return res()
  const start = Date.now()
  const poll = () => { const i = t.image; if ((i && (i.complete === undefined || i.complete) && (i.width || i.naturalWidth)) || Date.now() - start > 8000) res(); else setTimeout(poll, 100) }
  poll()
})))

async function start() {
  error.value = ''
  const api = getViewerApi()
  if (!api?.buildPhotoScene) { error.value = 'El visor 3D no está listo.'; return }
  state.value = 'building'
  samples.value = 0
  try {
    const { WebGLPathTracer, GradientEquirectTexture } = await import('three-gpu-pathtracer')
    const L = LIGHTS[lightKey.value]
    photo = api.buildPhotoScene({ room: withRoom.value && !L.white })
    const { scene, camera } = photo
    await waitTextures(photo.textures)

    // Tamaño: el de la pantalla conserva el encuadre del editor.
    const S = SIZES[sizeKey.value]
    const w = S.w
    const h = S.h || Math.round(S.w / (camera.aspect || 1.6))
    camera.aspect = w / h
    camera.updateProjectionMatrix()

    // Cielo/entorno y sol.
    const env = new GradientEquirectTexture(256)
    env.topColor.set(L.top)
    env.bottomColor.set(L.bottom)
    env.update()
    scene.environment = env
    scene.environmentIntensity = L.env
    scene.background = L.white ? new THREE.Color(0xf7f7f5) : env
    if (L.sun) {
      const sun = new THREE.DirectionalLight(L.sun, L.sunI)
      sun.position.set(-4, 7, 5)
      scene.add(sun, sun.target)
    }
    // Sin ambiente: un piso claro para que el mueble apoye y tenga sombra.
    if (!photo.hasRoom) {
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: L.white ? 0xf2f2f0 : 0xe6e2dc, roughness: 0.9 }))
      floor.rotation.x = -Math.PI / 2
      floor.position.y = -0.0005
      scene.add(floor)
    }

    renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
    renderer.setPixelRatio(1)
    renderer.setSize(w, h, false)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1
    renderer.outputColorSpace = THREE.SRGBColorSpace
    canvasBox.value.replaceChildren(renderer.domElement)

    tracer = new WebGLPathTracer(renderer)
    tracer.bounces = 6
    tracer.transmissiveBounces = 6
    tracer.filterGlossyFactor = 0.5
    tracer.rasterizeScene = false
    tracer.renderDelay = 0
    tracer.fadeDuration = 0
    tracer.minSamples = 0
    // Por bloques: cada cuadro calcula una parte de la imagen, así la página sigue
    // respondiendo (cerrar, detener) aunque la placa de video sea modesta.
    const blocks = Math.max(2, Math.ceil((w * h) / (520 * 520)))
    const side = Math.ceil(Math.sqrt(blocks))
    tracer.tiles.set(side, side)
    // Ceder entre cuadros para que la página no se congele.
    await new Promise((r) => setTimeout(r, 30))
    tracer.setScene(scene, camera)
    state.value = 'rendering'
    loop()
  } catch (e) {
    console.error('[foto render]', e)
    error.value = 'No se pudo renderizar en este equipo (la placa de video no lo soporta o se quedó sin memoria). Probá un tamaño más chico.'
    cleanup()
    state.value = 'setup'
  }
}

function loop() {
  if (!tracer || state.value !== 'rendering') return
  try {
    tracer.renderSample()
  } catch (e) {
    console.error('[foto render]', e)
    error.value = 'Se interrumpió el cálculo (la placa de video se quedó sin memoria). Probá un tamaño más chico.'
    state.value = 'done'
    return
  }
  samples.value = tracer.samples
  if (tracer.samples >= target.value) { state.value = 'done'; return }
  // Un respiro entre bloques para que los clics no esperen a la placa de video.
  raf = setTimeout(() => requestAnimationFrame(loop), 0)
}

function download() {
  if (!renderer) return
  const a = document.createElement('a')
  a.href = renderer.domElement.toDataURL('image/png')
  a.download = `${(project.current.metadata.name || 'kubiox').replace(/[^\w\- ]+/g, '').trim() || 'kubiox'} - render.png`
  a.click()
}

// Libera la placa de video. Nunca debe impedir cerrar: cada paso por separado.
function cleanup() {
  clearTimeout(raf)
  const t = tracer, ph = photo, r = renderer
  tracer = null
  photo = null
  renderer = null
  const safe = (fn) => { try { fn() } catch (e) { console.warn('[foto render] al liberar', e) } }
  safe(() => t?.dispose())
  safe(() => ph?.scene.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m?.dispose()) }))
  safe(() => ph?.scene.environment?.dispose?.())
  safe(() => r?.dispose())
  safe(() => r?.forceContextLoss?.())
}
function reset() {
  state.value = 'setup'
  cleanup()
  canvasBox.value?.replaceChildren()
}
function close() {
  state.value = 'setup'
  emit('close')
}
// Al cerrarse (por la X, Esc, afuera o el editor) libera todo.
onBeforeUnmount(cleanup)
const onKey = (e) => { if (e.key === 'Escape') close() }
window.addEventListener('keydown', onKey)
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<style scoped>
.rp-overlay { position: fixed; inset: 0; z-index: 85; display: flex; align-items: center; justify-content: center; padding: 12px; background: rgba(0, 0, 0, .5); }
.rp { width: min(980px, 96vw); max-height: 94vh; overflow: auto; display: flex; flex-direction: column; gap: 12px; padding: 16px;
  background: var(--su-panel); color: var(--su-text); border: 1px solid var(--su-border-strong); border-radius: 12px; box-shadow: var(--su-shadow-float); }
.rp-head { display: flex; align-items: center; justify-content: space-between; }
.rp-head h3 { margin: 0; font-size: 1.05rem; }
.rp-x { width: 32px; height: 32px; border: 0; border-radius: 6px; background: none; color: var(--su-text-dim); font-size: 22px; cursor: pointer; }
.rp-x:hover { background: var(--su-panel-2); }
.rp-locked { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; font-size: 14px; }
.rp-locked p { margin: 0; }
.rp-opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px 14px; }
.rp-opts label { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--su-text-dim); }
.rp-opts select { height: 34px; padding: 0 8px; border: 1px solid var(--su-border-strong); border-radius: 6px; background: var(--su-bg); color: var(--su-text); font-size: 13px; }
.rp-opts .rp-chk { flex-direction: row; align-items: center; gap: 8px; color: var(--su-text); font-size: 13px; }
.rp-note { grid-column: 1 / -1; margin: 0; font-size: 12.5px; color: var(--su-text-dim); line-height: 1.45; }
.rp-stage { display: flex; flex-direction: column; gap: 8px; }
.rp-canvas { display: flex; justify-content: center; min-height: 120px; background: var(--su-panel-2); border-radius: 8px; overflow: hidden; }
.rp-canvas :deep(canvas) { display: block; max-width: 100%; max-height: 62vh; width: auto !important; height: auto !important; object-fit: contain; }
.rp-progress { height: 6px; border-radius: 3px; background: var(--su-panel-2); overflow: hidden; }
.rp-progress span { display: block; height: 100%; background: var(--su-accent); transition: width .2s; }
.rp-status { margin: 0; font-size: 12.5px; color: var(--su-text-dim); }
.rp-err { margin: 0; color: var(--su-danger); font-size: 13px; }
.rp-acts { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.rp-btn { padding: 9px 14px; border: 1px solid var(--su-border-strong); border-radius: 6px; background: var(--su-panel-2); color: var(--su-text); font-size: 13px; cursor: pointer; text-decoration: none; }
.rp-btn.primary { background: var(--su-accent); border-color: var(--su-accent); color: var(--pro-on-accent, #fff); font-weight: 700; }
.rp-btn:disabled { opacity: .5; cursor: default; }
</style>
