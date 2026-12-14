<template>
  <Teleport to="body">
    <div ref="overlayRootEl" class="rm-overlay">
      <button class="rm-close" @click="handleClose" aria-label="Cerrar">✕</button>

      <!-- Paso 1: intro, distinto texto según si hay AR real disponible -->
      <div v-if="mode === 'intro'" class="rm-panel">
        <h2>📷 Medir ambiente</h2>
        <p v-if="checkingSupport" class="rm-muted">Revisando tu dispositivo…</p>
        <template v-else>
          <p v-if="arSupported">
            Caminá por el ambiente y marcá cada esquina del piso, en orden, tocando el botón ＋.
            Cuando termines de recorrer el contorno, cerrá la forma.
          </p>
          <template v-else>
            <p>{{ unsupportedReason }}</p>
            <a v-if="showArCoreLink" class="rm-btn-ghost rm-arcore-link"
              href="https://play.google.com/store/apps/details?id=com.google.ar.core" target="_blank" rel="noopener">
              Instalar "Google Play Services para RA"
            </a>
            <p class="rm-muted">Mientras tanto, abrimos la cámara como referencia visual para completar las medidas a mano.</p>
          </template>
          <button class="rm-btn-primary" @click="start">
            {{ arSupported ? 'Empezar a medir' : 'Abrir cámara' }}
          </button>
        </template>
        <button class="rm-btn-ghost" @click="mode = 'manual'">Ingresar medidas a mano</button>
      </div>

      <!-- Paso 2a: sesión AR real (Android/Chrome) — marcar puntos del contorno del piso -->
      <div v-else-if="mode === 'ar'" class="rm-ar">
        <canvas ref="canvasEl" class="rm-canvas"></canvas>
        <div class="rm-hint">
          <template v-if="!points.length">Apuntá al piso y tocá ＋ para marcar la primera esquina</template>
          <template v-else>{{ points.length }} punto{{ points.length === 1 ? '' : 's' }} marcado{{ points.length === 1 ? '' : 's' }}</template>
        </div>
        <div class="rm-ar-toolbar">
          <button class="rm-undo-btn" :disabled="!points.length" @click="undoPoint" aria-label="Deshacer último punto">↩</button>
          <button class="rm-mark-btn" :disabled="!lastHitPosition" @click="placePoint" aria-label="Marcar esquina">＋</button>
          <button class="rm-btn-primary" :disabled="points.length < 3" @click="closeShape">Cerrar forma</button>
        </div>
      </div>

      <!-- Paso 2b: sin AR real — cámara de fondo + formulario manual -->
      <div v-else-if="mode === 'camera'" class="rm-camera">
        <video ref="videoEl" class="rm-video" autoplay muted playsinline></video>
        <div v-if="backCameras.length > 1" class="rm-cam-switch">
          <p class="rm-cam-hint">¿Se ve borrosa o con zoom raro? Probá otra cámara:</p>
          <div class="rm-cam-btns">
            <button v-for="(cam, i) in backCameras" :key="cam.deviceId"
              :class="{ active: cam.deviceId === activeCameraId }"
              :title="`Cámara ${i + 1}`" @click="switchCamera(cam.deviceId)">
              {{ i + 1 }}
            </button>
          </div>
        </div>
        <div class="rm-form-overlay">
          <p v-if="cameraError" class="rm-error">{{ cameraError }}</p>
          <p v-if="diag.detail" class="rm-muted rm-detail">Detalle: {{ diag.detail }}</p>
          <p class="rm-muted">Mirá el ambiente y completá las medidas con una cinta métrica.</p>
          <label>Largo (mm) <input type="number" step="10" min="1" v-model.number="dims.length" /></label>
          <label>Ancho (mm) <input type="number" step="10" min="1" v-model.number="dims.width" /></label>
          <label>Alto (mm) <input type="number" step="10" min="1" v-model.number="dims.height" /></label>
          <button class="rm-btn-primary" :disabled="!valid" @click="confirm">Usar estas medidas</button>
        </div>
      </div>

      <!-- Paso 3: confirmar la forma marcada en AR (alto/espesor de pared a mano) -->
      <div v-else-if="mode === 'confirm-poly'" class="rm-panel">
        <h2>Forma detectada</h2>
        <p class="rm-muted">{{ points.length }} puntos marcados — así vamos a dibujar el piso y las paredes.</p>
        <label>Alto de paredes (mm) <input type="number" step="10" min="1" v-model.number="wallHeight" /></label>
        <label>Espesor de pared (mm) <input type="number" step="1" min="1" v-model.number="wallThickness" /></label>
        <button class="rm-btn-primary" :disabled="!wallHeight || !wallThickness" @click="confirmTraced">Usar esta forma</button>
        <button class="rm-btn-ghost" @click="reset">Medir de nuevo</button>
      </div>

      <!-- Manual puro (sin cámara, por elección o porque falló el permiso) -->
      <div v-else-if="mode === 'manual'" class="rm-panel">
        <h2>Ingresar medidas</h2>
        <p v-if="cameraError" class="rm-error">{{ cameraError }}</p>
        <label>Largo (mm) <input type="number" step="10" min="1" v-model.number="dims.length" /></label>
        <label>Ancho (mm) <input type="number" step="10" min="1" v-model.number="dims.width" /></label>
        <label>Alto (mm) <input type="number" step="10" min="1" v-model.number="dims.height" /></label>
        <button class="rm-btn-primary" :disabled="!valid" @click="confirm">Usar estas medidas</button>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import * as THREE from 'three'

const emit = defineEmits(['close', 'measured', 'traced'])

const mode = ref('intro') // intro | ar | camera | confirm-poly | manual
const checkingSupport = ref(true)
const arSupported = ref(false)
const cameraError = ref('')
const overlayRootEl = ref(null)
const canvasEl = ref(null)
const videoEl = ref(null)
const points = ref([])
const lastHitPosition = ref(null)

// Diagnóstico de por qué no hay AR real, para mostrar un motivo útil (no solo
// "tu navegador no soporta esto") y para poder pedirle al usuario el detalle
// exacto si nos reporta que en su Android no funciona.
const diag = reactive({ isAndroid: false, isChrome: false, secure: true, hasXR: false, detail: '' })

const unsupportedReason = computed(() => {
  if (!diag.secure) return 'Esta página no se abrió con conexión segura (https) — la medición con cámara la necesita.'
  if (!diag.isAndroid) return 'La medición automática con cámara solo está disponible en Android.'
  if (!diag.hasXR || !diag.isChrome) return 'Abrí esta página en Chrome para Android para medir con la cámara.'
  return 'Tu Android no tiene Realidad Aumentada disponible todavía.'
})
const showArCoreLink = computed(() => diag.isAndroid && diag.isChrome && diag.hasXR && !arSupported.value)

// Defaults del formulario manual/cámara (rectángulo simple, sin AR real) —
// iguales a project.createEnvironment().
const dims = reactive({ length: 4000, width: 3000, height: 2600 })
const valid = computed(() => dims.length > 0 && dims.width > 0 && dims.height > 0)

// Alto/espesor de pared para la forma calcada con AR — mismos defaults que
// Importar plano (ImportPlanModal.vue), que arma paredes con el mismo método.
const wallHeight = ref(2600)
const wallThickness = ref(100)

let renderer = null
let scene = null
let camera = null
let reticle = null
let markersGroup = null
let xrSession = null
let hitTestSource = null
let hitTestSourceRequested = false
let cameraStream = null

// Cámaras traseras disponibles (modo sin RA) y cuál está activa, para poder
// mostrar un selector manual si la elegida automáticamente no sirve.
const backCameras = ref([]) // [{ deviceId, label }]
const activeCameraId = ref('')

function reset() {
  points.value = []
  mode.value = 'intro'
}

function confirm() {
  emit('measured', { length: dims.length, width: dims.width, height: dims.height })
}

async function start() {
  if (arSupported.value) {
    mode.value = 'ar'
    await nextTick()
    startAR()
  } else {
    startCameraFallback()
  }
}

// --- Cámara de fondo (sin AR real) --------------------------------------
// Muchos Android tienen varias cámaras traseras (principal, ultra angular,
// macro, tele) y 'facingMode: environment' puede darte cualquiera de ellas.
// Android numera las cámaras con la Camera2 API y la trasera principal (la
// de mayor resolución, ej. 50MP) es casi siempre el índice 0 — la probamos
// primero como mejor apuesta, pero además dejamos elegir a mano (el label no
// siempre es confiable en todos los fabricantes) si esa apuesta sale mal.
async function listBackCameras() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices()
    return devices.filter((d) => d.kind === 'videoinput' && /back|rear|trasera/i.test(d.label))
  } catch {
    return []
  }
}

function guessMainCamera(cams) {
  return cams.find((d) => /(^|\D)0(\D|$)/.test(d.label)) || cams[0] || null
}

// Abre una cámara puntual (o la trasera por defecto si no se pasa id) y
// reemplaza el stream anterior. No toca `mode` ni `cameraError` — eso lo
// deciden quienes la llaman, según si es la apertura inicial o un cambio.
async function openCamera(deviceId) {
  const constraints = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'environment' }
  const stream = await navigator.mediaDevices.getUserMedia({ video: constraints })
  cameraStream?.getTracks().forEach((t) => t.stop())
  cameraStream = stream
  activeCameraId.value = stream.getVideoTracks()[0]?.getSettings?.().deviceId || deviceId || ''
  await nextTick()
  if (videoEl.value) videoEl.value.srcObject = cameraStream
}

async function startCameraFallback() {
  mode.value = 'camera'
  try {
    await openCamera(null)
  } catch {
    cameraError.value = 'No se pudo acceder a la cámara — completá las medidas a mano.'
    mode.value = 'manual'
    return
  }
  // Ya con una cámara andando: si hay más de una trasera, probamos cambiar a
  // la que parece la principal. Si ESE cambio puntual falla, no tiramos todo
  // a manual — nos quedamos con la que ya funciona (el selector sigue ahí).
  backCameras.value = await listBackCameras()
  if (backCameras.value.length > 1) {
    const guess = guessMainCamera(backCameras.value)
    if (guess && guess.deviceId !== activeCameraId.value) {
      try {
        await openCamera(guess.deviceId)
      } catch { /* se queda con la que ya está andando */ }
    }
  }
}

// Cambio manual de cámara (botón "¿Se ve borrosa?"): si falla, se queda con
// la que ya estaba andando en vez de dejar el video en blanco.
async function switchCamera(deviceId) {
  try {
    await openCamera(deviceId)
  } catch {
    cameraError.value = 'No se pudo cambiar de cámara — se mantiene la anterior.'
  }
}

function stopCameraFallback() {
  cameraStream?.getTracks().forEach((t) => t.stop())
  cameraStream = null
  backCameras.value = []
  activeCameraId.value = ''
}

// --- AR real (WebXR hit-test) -------------------------------------------
// Patrón canónico de three.js (webxr_ar_hittest): el hit-test source se pide
// una sola vez contra el espacio "viewer", y cada frame se consulta contra
// el reference space que ya está usando el propio renderer.xr.

async function startAR() {
  try {
    const canvas = canvasEl.value
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
    renderer.setPixelRatio(window.devicePixelRatio)
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.xr.enabled = true

    scene = new THREE.Scene()
    camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 20)

    const reticleGeo = new THREE.RingGeometry(0.05, 0.07, 32).rotateX(-Math.PI / 2)
    reticle = new THREE.Mesh(reticleGeo, new THREE.MeshBasicMaterial({ color: 0xf15b28 }))
    reticle.matrixAutoUpdate = false
    reticle.visible = false
    scene.add(reticle)

    markersGroup = new THREE.Group()
    scene.add(markersGroup)

    const session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      // 'local-floor' hay que pedirlo como feature para poder usarlo después
      // (a diferencia de 'local'/'viewer', que son gratis) — lo probamos porque
      // algunos Android con RA solo soportan ESE tipo de espacio de referencia,
      // no el 'local' que three.js pide por defecto (ver connectXRSession).
      optionalFeatures: ['dom-overlay', 'local-floor'],
      domOverlay: overlayRootEl.value ? { root: overlayRootEl.value } : undefined
    })
    xrSession = session
    hitTestSourceRequested = false
    hitTestSource = null
    session.addEventListener('end', onSessionEnd)
    // Los puntos se marcan solo con el botón ＋ del overlay (no con un tap
    // en cualquier parte de la pantalla), para que caminar/apuntar la
    // cámara mientras se busca la esquina no marque puntos sin querer.

    await connectXRSession(session)
    renderer.setAnimationLoop(onXRFrame)
  } catch (e) {
    console.warn('[RoomMeasureAR] requestSession falló', e)
    diag.detail = `${e?.name || 'Error'}: ${e?.message || e}`
    cameraError.value = 'No se pudo iniciar la Realidad Aumentada — usá la cámara como referencia y completá a mano.'
    endARSession()
    startCameraFallback()
  }
}

// three.js pide por defecto el reference space 'local' al conectar la sesión
// (renderer.xr.setSession). La spec dice que todo dispositivo con RA debería
// soportarlo, pero algunos Android/Chrome con ARCore solo soportan
// 'local-floor' en la práctica y tiran NotSupportedError con 'local' — se
// prueban varios tipos en orden hasta que uno funcione.
async function connectXRSession(session) {
  const types = ['local-floor', 'local', 'viewer']
  let lastErr
  for (const type of types) {
    try {
      renderer.xr.setReferenceSpaceType(type)
      await renderer.xr.setSession(session)
      return
    } catch (e) {
      lastErr = e
    }
  }
  throw lastErr
}

function onXRFrame(_timestamp, frame) {
  if (!frame) {
    renderer.render(scene, camera)
    return
  }
  const referenceSpace = renderer.xr.getReferenceSpace()
  const session = renderer.xr.getSession()

  if (!hitTestSourceRequested) {
    hitTestSourceRequested = true
    session.requestReferenceSpace('viewer').then((viewerSpace) => {
      session.requestHitTestSource({ space: viewerSpace }).then((source) => {
        hitTestSource = source
      })
    })
  }

  if (hitTestSource) {
    const results = frame.getHitTestResults(hitTestSource)
    if (results.length) {
      const pose = results[0].getPose(referenceSpace)
      reticle.visible = true
      reticle.matrix.fromArray(pose.transform.matrix)
      lastHitPosition.value = pose.transform.position
    } else {
      reticle.visible = false
      lastHitPosition.value = null
    }
  }

  renderer.render(scene, camera)
}

// Marca una esquina en la posición actual del reticle (piso detectado bajo
// la cámara). Se llama desde el botón ＋ del overlay.
function placePoint() {
  if (!lastHitPosition.value) return
  const p = { x: lastHitPosition.value.x, y: lastHitPosition.value.y, z: lastHitPosition.value.z }
  points.value.push(p)

  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 16), new THREE.MeshBasicMaterial({ color: 0x2dd4bf }))
  marker.position.set(p.x, p.y, p.z)
  markersGroup.add(marker)
  if (points.value.length > 1) {
    const prev = points.value[points.value.length - 2]
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(prev.x, prev.y, prev.z),
      new THREE.Vector3(p.x, p.y, p.z)
    ])
    markersGroup.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xffffff })))
  }
}

// Saca el último punto marcado y su marcador/línea de la escena (cada punto
// agrega 1 esfera, y desde el 2do punto también 1 línea al anterior).
function undoPoint() {
  if (!points.value.length) return
  const removeCount = points.value.length === 1 ? 1 : 2
  points.value.pop()
  for (let i = 0; i < removeCount; i++) {
    const child = markersGroup.children[markersGroup.children.length - 1]
    if (child) {
      markersGroup.remove(child)
      child.geometry?.dispose()
      child.material?.dispose()
    }
  }
}

function closeShape() {
  if (points.value.length < 3) return
  endARSession()
  mode.value = 'confirm-poly'
}

// Piso detectado (AR, metros) -> contorno en mm, mismo formato que usa
// Importar plano (project.applyTracedEnvironment arma piso + una pared por arista).
function confirmTraced() {
  const pointsMm = points.value.map((p) => [Math.round(p.x * 1000), Math.round(p.z * 1000)])
  emit('traced', { pointsMm, heightMm: wallHeight.value, thicknessMm: wallThickness.value })
}

function onSessionEnd() {
  // Si el usuario salió de la sesión con el control nativo de "salir AR" del
  // sistema antes de cerrar la forma, volvemos al intro en vez de quedar colgados.
  if (mode.value === 'ar') {
    points.value = []
    mode.value = 'intro'
  }
  hitTestSource = null
  hitTestSourceRequested = false
}

function endARSession() {
  try { renderer?.setAnimationLoop(null) } catch { /* noop */ }
  try { xrSession?.removeEventListener('end', onSessionEnd) } catch { /* noop */ }
  try { xrSession?.end() } catch { /* la sesión puede ya estar terminando */ }
  xrSession = null
  hitTestSource = null
  hitTestSourceRequested = false
}

function handleClose() {
  endARSession()
  stopCameraFallback()
  emit('close')
}

onMounted(async () => {
  const ua = navigator.userAgent || ''
  diag.isAndroid = /Android/i.test(ua)
  diag.isChrome = /Chrome\/\d+/i.test(ua) && !/SamsungBrowser|OPR|Edg|Firefox|Instagram|FBAN|FBAV/i.test(ua)
  diag.secure = window.isSecureContext
  diag.hasXR = !!navigator.xr

  try {
    arSupported.value = (await navigator.xr?.isSessionSupported?.('immersive-ar')) || false
  } catch (e) {
    arSupported.value = false
    diag.detail = `${e?.name || 'Error'}: ${e?.message || e}`
    console.warn('[RoomMeasureAR] isSessionSupported falló', e)
  } finally {
    checkingSupport.value = false
    if (!arSupported.value) {
      console.warn('[RoomMeasureAR] AR no soportada', { ...diag })
    }
  }
})

onBeforeUnmount(() => {
  endARSession()
  stopCameraFallback()
  try {
    renderer?.dispose()
  } catch { /* noop */ }
})
</script>

<style scoped>
.rm-overlay {
  position: fixed; inset: 0; z-index: 9999;
  background: #0b0b0c; color: #fff;
  display: flex; align-items: center; justify-content: center;
  font-size: 0.95rem;
}
.rm-close {
  position: absolute; top: 14px; right: 14px; z-index: 2;
  width: 40px; height: 40px; border-radius: 999px; border: none;
  background: rgba(255, 255, 255, 0.15); color: #fff; font-size: 1.1rem; cursor: pointer;
}
.rm-panel {
  width: min(420px, 92vw); display: flex; flex-direction: column; gap: 12px;
  background: #17181b; border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 14px; padding: 22px;
}
.rm-panel h2 { margin: 0; font-size: 1.2rem; }
.rm-muted { color: rgba(255, 255, 255, 0.6); font-size: 0.85rem; }
.rm-error { color: #fb7f45; font-size: 0.85rem; }
.rm-detail { font-size: 0.7rem; word-break: break-word; }
.rm-panel label { display: flex; flex-direction: column; gap: 4px; font-size: 0.8rem; color: rgba(255, 255, 255, 0.7); }
.rm-panel input {
  background: #0b0b0c; border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 8px;
  color: #fff; padding: 10px; font-size: 1rem; min-height: 44px;
}
.rm-btn-primary {
  padding: 12px 18px; min-height: 48px; border-radius: 10px; border: 1px solid #f15b28;
  background: #f15b28; color: #fff; font-weight: 600; cursor: pointer;
}
.rm-btn-primary:disabled { opacity: 0.4; cursor: not-allowed; }
.rm-btn-ghost {
  padding: 10px 16px; min-height: 44px; border-radius: 10px; border: 1px solid rgba(255, 255, 255, 0.2);
  background: transparent; color: #fff; cursor: pointer;
}
.rm-arcore-link { text-align: center; text-decoration: none; display: block; box-sizing: border-box; }
.rm-ar { position: absolute; inset: 0; }
.rm-canvas { width: 100%; height: 100%; display: block; }
.rm-hint {
  position: absolute; top: 20px; left: 50%; transform: translateX(-50%);
  background: rgba(0, 0, 0, 0.6); padding: 10px 18px; border-radius: 999px; font-size: 0.9rem;
}
.rm-ar-toolbar {
  position: absolute; bottom: 28px; left: 50%; transform: translateX(-50%);
  display: flex; align-items: center; gap: 16px;
}
.rm-mark-btn {
  width: 72px; height: 72px; border-radius: 999px; border: 3px solid #fff;
  background: #f15b28; color: #fff; font-size: 1.8rem; font-weight: 700; cursor: pointer;
  display: flex; align-items: center; justify-content: center; line-height: 1;
}
.rm-mark-btn:disabled { opacity: 0.35; cursor: not-allowed; }
.rm-undo-btn {
  width: 48px; height: 48px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.3);
  background: rgba(0, 0, 0, 0.5); color: #fff; font-size: 1.2rem; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
}
.rm-undo-btn:disabled { opacity: 0.3; cursor: not-allowed; }
.rm-camera { position: absolute; inset: 0; display: flex; align-items: flex-end; justify-content: center; }
.rm-video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.rm-cam-switch {
  position: absolute; top: 14px; left: 50%; transform: translateX(-50%); z-index: 1;
  display: flex; flex-direction: column; align-items: center; gap: 6px;
}
.rm-cam-hint {
  background: rgba(0, 0, 0, 0.6); padding: 6px 14px; border-radius: 999px;
  font-size: 0.75rem; color: rgba(255, 255, 255, 0.85); text-align: center;
}
.rm-cam-btns { display: flex; gap: 8px; }
.rm-cam-btns button {
  width: 40px; height: 40px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.4);
  background: rgba(0, 0, 0, 0.55); color: #fff; font-size: 0.9rem; font-weight: 600; cursor: pointer;
}
.rm-cam-btns button.active { background: #f15b28; border-color: #f15b28; }
.rm-form-overlay {
  position: relative; z-index: 1; width: min(420px, 92vw); margin-bottom: 24px;
  display: flex; flex-direction: column; gap: 10px;
  background: rgba(11, 11, 12, 0.85); border-radius: 14px; padding: 18px;
  backdrop-filter: blur(4px);
}
.rm-form-overlay label { display: flex; flex-direction: column; gap: 4px; font-size: 0.8rem; color: rgba(255, 255, 255, 0.7); }
.rm-form-overlay input {
  background: #0b0b0c; border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 8px;
  color: #fff; padding: 10px; font-size: 1rem; min-height: 44px;
}
</style>
