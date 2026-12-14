<!-- Importar 3D: modelos de SketchUp, 3D Warehouse u otros programas (.skp, .dae,
     .obj, .glb, .stl). Las placas pasan a ser piezas con medidas (lista de cortes y
     presupuesto); el resto puede entrar como decoración. Ver importers/modelImport.js. -->
<template>
  <div class="overlay" @click.self="$emit('close')">
    <div class="modal">
      <h3>Importar 3D</h3>
      <p class="muted">Muebles y piezas de <b>SketchUp</b>, modelos de <b>3D Warehouse</b> u otros programas.
        Formatos: <b>.skp</b> (SketchUp 4 a 2026), <b>.dae</b> (Collada), <b>.obj</b>, <b>.glb / .gltf</b>, <b>.stl</b>.</p>

      <label class="file">
        <input type="file" accept=".dae,.obj,.glb,.gltf,.stl,.skp" @change="onFile" />
      </label>

      <p v-if="busy" class="muted">{{ busy }}</p>
      <p v-if="error" class="err">{{ error }}</p>

      <template v-if="raw">
        <label v-if="!unitsKnown" class="lab">Unidades del archivo
          <select v-model="unit" @change="analyze">
            <option v-for="(label, u) in UNIT_LABELS" :key="u" :value="u">{{ label }}</option>
          </select>
        </label>
        <p class="size">Tamaño: <b>{{ size.w }} × {{ size.h }} × {{ size.d }} mm</b> (ancho × alto × prof.)
          <span v-if="!unitsKnown" class="muted"> — si no coincide con el modelo, cambiá las unidades.</span></p>

        <div class="found">
          <span>🪵 <b>{{ boards.length }}</b> placa(s) para cortar</span>
          <span>📦 <b>{{ othersCount }}</b> objeto(s) que no son placas</span>
        </div>

        <div class="modes">
          <label v-if="boards.length" class="mode"><input v-model="mode" type="radio" value="pieces" />
            <span><b>Piezas para cortar</b><small>Las placas entran a la lista de cortes, plano de corte y presupuesto.</small></span></label>
          <label v-if="boards.length && othersCount" class="mode"><input v-model="mode" type="radio" value="both" />
            <span><b>Piezas + resto como decoración</b><small>Placas para cortar; tiradores, patas y figuras se ven en el 3D.</small></span></label>
          <label class="mode"><input v-model="mode" type="radio" value="deco" />
            <span><b>Todo como decoración</b><small>El modelo tal cual (anafe, pileta, silla…), sin despiece.</small></span></label>
        </div>

        <template v-if="mode !== 'deco' && boards.length">
          <label class="lab">Placa de las piezas
            <select v-model="materialMode">
              <option value="auto">Según el espesor (automático)</option>
              <option v-for="m in boardsCatalog" :key="m.code" :value="m.code">{{ m.name }}</option>
            </select>
          </label>
          <div class="list">
            <div v-for="(b, i) in boards.slice(0, 60)" :key="i" class="item">
              <span class="nm">{{ b.name }}</span>
              <span class="dm">{{ b.dims[0] }} × {{ b.dims[1] }} × {{ b.dims[2] }}</span>
              <span class="mt">{{ matName(materialFor(b.dims[2])) }}</span>
            </div>
            <p v-if="boards.length > 60" class="muted">… y {{ boards.length - 60 }} más.</p>
          </div>
        </template>
      </template>

      <div class="acts">
        <button class="btn" @click="$emit('close')">Cancelar</button>
        <button class="btn primary" :disabled="!canImport" @click="doImport">Importar</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, shallowRef, computed } from 'vue'
import * as THREE from 'three'
import { useProjectStore } from '../../stores/project'
import { useCatalogStore } from '../../stores/catalog'
import {
  parseModelFile, normalizeObject, extractBoards, buildOthersObject, toGLB, compactForExport,
  guessUnit, rawMaxDim, nearestBoard, extOf, UNIT_TO_M, UNIT_LABELS
} from '../../importers/modelImport.js'
import { uploadModel } from '../../importers/modelStore.js'

const emit = defineEmits(['close'])
// Más pesado que esto (ya optimizado) se sube con caras planas, sin normales.
const FLAT_OVER = 40 * 1024 * 1024
const project = useProjectStore()
const catalog = useCatalogStore()

const fileName = ref('')
const busy = ref('')
const error = ref('')
const raw = shallowRef(null)
const unitsKnown = ref(true)
const unit = ref('mm')
const size = ref({ w: 0, h: 0, d: 0 })
const boards = shallowRef([])
const others = shallowRef([])
const normRoot = shallowRef(null)
const mode = ref('pieces')
const materialMode = ref('auto')

const othersCount = computed(() => others.value.length)
const boardsCatalog = computed(() => catalog.materials.filter((m) => !['vidrio', 'espejo'].includes(m.type)))
const canImport = computed(() => raw.value && !busy.value && (mode.value === 'deco' || boards.value.length))
const matName = (code) => catalog.materials.find((m) => m.code === code)?.name || code
const materialFor = (t) => materialMode.value === 'auto'
  ? nearestBoard(catalog.materials, t, project.current.config.default_material_id)
  : materialMode.value

async function onFile(e) {
  const file = e.target.files?.[0]
  if (!file) return
  error.value = ''
  fileName.value = file.name
  raw.value = null
  busy.value = extOf(file.name) === 'skp' ? 'Abriendo el .skp…' : 'Leyendo el modelo…'
  try {
    const { object, unitsKnown: known } = await parseModelFile(file)
    raw.value = object
    unitsKnown.value = known
    unit.value = known ? 'm' : guessUnit(rawMaxDim(object))
    analyze()
  } catch (err) {
    error.value = `No se pudo leer el archivo: ${err.message || err}`
  } finally {
    busy.value = ''
  }
}

// Escala, apoya en el piso y separa placas / resto (se rehace al cambiar unidades).
function analyze() {
  if (!raw.value) return
  const { root, sizeMm } = normalizeObject(raw.value.clone(true), unitsKnown.value ? 1 : UNIT_TO_M[unit.value])
  normRoot.value = root
  size.value = sizeMm
  const res = extractBoards(root)
  boards.value = res.boards
  others.value = res.others
  mode.value = !res.boards.length ? 'deco' : res.others.length ? 'both' : 'pieces'
}

async function addDeco(object3d, origin, name) {
  const box = new THREE.Box3().setFromObject(object3d)
  const min = box.min.clone()
  const { root, sizeMm } = normalizeObject(object3d, 1)
  let glb = await toGLB(await compactForExport(root))
  if (glb.byteLength > FLAT_OVER) glb = await toGLB(await compactForExport(root, { flat: true }))
  const assetId = await uploadModel(glb)
  project.addModelAccessory({
    assetId, name, sizeMm,
    position: { x: origin.x + min.x * 1000, y: min.y * 1000, z: origin.z + min.z * 1000 }
  })
}

async function doImport() {
  error.value = ''
  const origin = project.importOrigin()
  const name = fileName.value.replace(/\.[^.]+$/, '')
  try {
    if (mode.value !== 'deco') {
      busy.value = 'Creando las piezas…'
      project.addImportedPieces(boards.value, { origin, materialFor })
    }
    if (mode.value === 'both' && others.value.length) {
      busy.value = 'Subiendo la decoración…'
      await addDeco(buildOthersObject(others.value), origin, `${name} (detalles)`)
    }
    if (mode.value === 'deco') {
      busy.value = 'Subiendo el modelo…'
      await addDeco(normRoot.value, origin, name)
    }
    project.snapshot?.()
    emit('close')
  } catch (err) {
    const msg = err.response?.data?.detail || err.message || String(err)
    error.value = mode.value === 'both'
      ? `Las piezas se importaron, pero la decoración no se pudo subir: ${msg}`
      : `No se pudo importar: ${msg}`
  } finally {
    busy.value = ''
  }
}
</script>

<style scoped>
.overlay { position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; background: rgba(0, 0, 0, .35); padding: 12px; }
.modal {
  width: min(560px, 96vw); max-height: 90vh; overflow-y: auto;
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: var(--su-radius);
  box-shadow: var(--su-shadow-float); color: var(--su-text); padding: 20px;
  display: flex; flex-direction: column; gap: 12px;
}
h3 { font-size: 1.1rem; }
.muted { color: var(--su-text-dim); font-size: 0.82rem; }
.err { color: var(--su-danger); font-size: 0.85rem; }
.file { display: flex; align-items: center; gap: 10px; padding: 12px; border: 1.5px dashed var(--su-border-strong); border-radius: var(--su-radius); cursor: pointer; }
.file input { max-width: 100%; }
.note { padding: 10px 12px; border-radius: var(--su-radius); background: var(--su-panel-2); border: 1px solid var(--su-border); font-size: 0.84rem; line-height: 1.45; }
.lab { display: flex; flex-direction: column; gap: 4px; font-size: 0.82rem; color: var(--su-text-dim); }
.lab select { height: 38px; }
.size { font-size: 0.86rem; }
.found { display: flex; gap: 16px; flex-wrap: wrap; font-size: 0.88rem; }
.modes { display: flex; flex-direction: column; gap: 6px; }
.mode { display: flex; gap: 10px; align-items: flex-start; padding: 10px; border: 1px solid var(--su-border); border-radius: var(--su-radius); cursor: pointer; }
.mode:has(input:checked) { border-color: var(--su-accent); background: var(--su-accent-soft); }
.mode span { display: flex; flex-direction: column; gap: 2px; font-size: 0.88rem; }
.mode small { color: var(--su-text-dim); font-size: 0.76rem; }
.list { max-height: 220px; overflow-y: auto; border: 1px solid var(--su-border); border-radius: var(--su-radius); }
.item { display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; padding: 6px 10px; border-bottom: 1px solid var(--su-border); font-size: 0.8rem; }
.item:last-child { border-bottom: none; }
.nm { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dm { color: var(--su-text-dim); text-align: right; }
.mt { grid-column: 1 / -1; color: var(--su-text-dim); font-size: 0.74rem; }
.acts { display: flex; justify-content: flex-end; gap: 8px; }
.btn { min-height: 40px; padding: 8px 14px; border: 1px solid var(--su-border-strong); border-radius: 8px; background: var(--su-panel); color: var(--su-text); cursor: pointer; font-weight: 600; }
.btn.primary { background: var(--su-accent); border-color: var(--su-accent); color: #fff; }
.btn:disabled { opacity: 0.45; cursor: default; }
</style>
