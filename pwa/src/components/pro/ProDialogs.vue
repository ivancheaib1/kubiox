<!-- Interfaz Pro: ventanas flotantes de Parámetros del proyecto, Chequeo de
     interferencias y Exportar modelo 3D (STEP / 3MF / STL). `dialog` = 'params' |
     'interf' | 'export3d:<formato>'. -->
<template>
  <div v-if="dialog" class="pd" :style="{ right: project.selectedModuleId ? '300px' : '14px' }" role="dialog" :aria-label="title">
    <div class="pd-head">
      <span>{{ title }}</span>
      <button class="pd-x" aria-label="Cerrar" @click="close">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>

    <!-- Parámetros -->
    <div v-if="dialog === 'params'" class="pd-body">
      <div class="pd-grid pd-th"><span>NOMBRE</span><span>VALOR / FÓRMULA</span><span>=</span><span>USO</span><span></span></div>
      <div v-for="(q, i) in params" :key="i" class="pd-grid">
        <input class="pd-in mono" :value="q.name" :aria-label="`Nombre del parámetro ${i + 1}`" :title="q.note || ''" @change="rename(i, $event)" />
        <input class="pd-in mono" :value="q.expr" :aria-label="`Valor de ${q.name}`" @change="setExpr(i, $event)" />
        <span class="pd-val" :class="{ err: resolved.errors[q.name] }" :title="resolved.errors[q.name] || ''">{{ resolved.errors[q.name] ? '⚠' : resolved.values[q.name] }}</span>
        <span class="pd-use">{{ usage[q.name] || 0 }}</span>
        <button class="pd-del" :aria-label="`Borrar ${q.name}`" @click="project.removeParameter(i)">×</button>
      </div>
      <p v-for="(e, n) in resolved.errors" :key="n" class="pd-err">{{ n }}: {{ e }}</p>
      <button class="pd-link" @click="project.addParameter()">+ Agregar parámetro</button>
      <p class="pd-note">Fórmulas con + − × ÷ y paréntesis, usando otros parámetros (ej. <span class="mono">alto_bajo + 730</span>).
        Al cambiar uno se rehacen los muebles vinculados.</p>

      <div class="pd-sec">
        <b>Vincular muebles</b>
        <button class="pd-btn" @click="autoBind">Vincular todos según su tipo</button>
        <small>Bajos y cajoneras: alto_bajo y prof_bajo · alacenas: alto_alacena, prof_alacena y altura_alacena · todos: espesor.</small>
      </div>
      <div v-if="mod" class="pd-sec">
        <b>{{ mod.name }}</b>
        <label v-for="(label, f) in BINDABLE" :key="f" class="pd-bind">
          <span>{{ label }}</span>
          <select :value="mod.param_bindings?.[f] || ''" @change="bind(f, $event.target.value)">
            <option value="">— sin vincular ({{ currentValue(f) }})</option>
            <option v-for="q in params" :key="q.name" :value="q.name">{{ q.name }} = {{ resolved.values[q.name] ?? '⚠' }}</option>
            <option v-if="mod.param_bindings?.[f] && !paramNames.has(mod.param_bindings[f])" :value="mod.param_bindings[f]">{{ mod.param_bindings[f] }}</option>
          </select>
        </label>
      </div>
      <p v-else class="pd-note">Elegí un mueble para vincular sus medidas a mano.</p>
      <p v-if="msg" class="pd-ok">{{ msg }}</p>
    </div>

    <!-- Interferencias -->
    <div v-else-if="dialog === 'interf'" class="pd-body">
      <label class="pd-check"><input v-model="withAccessories" type="checkbox" @change="runCheck" /> Incluir accesorios y piezas sueltas</label>
      <p v-if="!hits.length" class="pd-ok">Sin interferencias: nada se mete en otra cosa.</p>
      <div v-for="(h, i) in hits" :key="i" class="pd-hit">
        <span class="pd-dot" aria-hidden="true"></span>
        <span class="pd-hit-txt"><b>{{ h.a.name }}</b> con <b>{{ h.b.name }}</b>
          <small>Se meten {{ h.depth }} mm (en planta {{ h.plan }} mm, en altura {{ h.height }} mm)</small></span>
        <button class="pd-btn sm" @click="goTo(h)">Ir</button>
      </div>
      <div class="pd-foot"><button class="pd-btn" @click="runCheck">Volver a revisar</button></div>
    </div>

    <!-- Exportar 3D -->
    <div v-else-if="exportFmt" class="pd-body">
      <button v-for="f in FORMATS" :key="f.id" class="pd-radio" :class="{ on: fmt === f.id }" @click="fmt = f.id">
        <span class="mono pd-ext">{{ f.ext }}</span>
        <span>{{ f.name }}<small>{{ f.desc }}</small></span>
      </button>
      <p class="pd-note">Medidas en milímetros, Z hacia arriba. Sale lo que se ve en el 3D (lo oculto en el navegador no sale).</p>
      <p v-if="msg" class="pd-ok">{{ msg }}</p>
      <div class="pd-foot"><button class="pd-btn primary" :disabled="busy" @click="doExport">{{ busy ? 'Exportando…' : `Exportar ${FORMATS.find((f) => f.id === fmt).ext}` }}</button></div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useProjectStore } from '../../stores/project'
import { getViewerApi } from '../viewer/viewerApi.js'
import { BINDABLE, NAME_RE, resolveParameters, parameterUsage } from '../../engine/Parameters.js'
import { findInterferences } from '../../engine/Interference.js'
import { getAccessory } from '../../engine/accessories.js'

const props = defineProps({ dialog: { type: String, default: null } })
const emit = defineEmits(['close'])
const project = useProjectStore()
const msg = ref('')
const busy = ref(false)

const exportFmt = computed(() => (props.dialog?.startsWith('export3d') ? props.dialog.split(':')[1] || 'step' : null))
const fmt = ref('step')
watch(exportFmt, (f) => { if (f) fmt.value = f }, { immediate: true })
const title = computed(() => props.dialog === 'params' ? 'fx  PARÁMETROS DEL PROYECTO'
  : props.dialog === 'interf' ? 'CHEQUEO DE INTERFERENCIAS' : 'EXPORTAR MODELO 3D')

// --- Parámetros ---
const params = computed(() => project.current.parameters || [])
const paramNames = computed(() => new Set(params.value.map((q) => q.name)))
const resolved = computed(() => resolveParameters(params.value))
const usage = computed(() => parameterUsage(params.value, project.modules))
const mod = computed(() => project.selectedModule)
watch(() => props.dialog, (d) => {
  msg.value = ''
  if (d === 'params') project.ensureParameters()
  if (d === 'interf') runCheck()
  else project.setClashIds([])
}, { immediate: true })
function say(t) { msg.value = t; setTimeout(() => { if (msg.value === t) msg.value = '' }, 5000) }
function rename(i, e) {
  const name = e.target.value.trim()
  if (!NAME_RE.test(name) || params.value.some((q, k) => k !== i && q.name === name)) {
    e.target.value = params.value[i].name
    say('Nombre inválido o repetido: letras, números y _ (sin espacios).')
    return
  }
  project.updateParameter(i, { name })
}
function setExpr(i, e) {
  const n = project.updateParameter(i, { expr: e.target.value.trim() })
  if (n) say(`Se rehicieron ${n} mueble${n === 1 ? '' : 's'}.`)
}
function autoBind() {
  const n = project.autoBindParameters()
  say(n ? `Listo: ${n} mueble${n === 1 ? '' : 's'} vinculados.` : 'No había muebles nuevos para vincular.')
}
function bind(field, expr) {
  project.bindParameter([mod.value.id], field, expr)
}
function currentValue(f) {
  const m = mod.value
  return f === 'y' ? Math.round(m.transform.y || 0) : m.parameters[f]
}

// --- Interferencias ---
const hits = ref([])
const withAccessories = ref(true)
function runCheck() {
  hits.value = findInterferences({
    modules: project.modules,
    accessories: withAccessories.value ? project.accessories : [],
    detached: withAccessories.value ? project.detachedPieces : [],
    isDecor: (a) => !!getAccessory(a.catalogId)?.decor
  })
  project.setClashIds(hits.value.flatMap((h) => [h.a.id, h.b.id]))
}
function goTo(h) {
  if (h.a.kind === 'modules') project.selectModule(h.a.id)
  else if (h.a.kind === 'accessories') project.selectAccessory(h.a.id)
  else project.selectDetachedPiece(h.a.id)
}

// --- Exportar 3D ---
const FORMATS = [
  { id: 'step', ext: 'STEP', name: 'STEP (.step)', desc: 'Para CNC y otros CAD (Fusion, SolidWorks, FreeCAD, Onshape).' },
  { id: '3mf', ext: '3MF', name: '3MF (.3mf)', desc: 'Una pieza por objeto, con su color. Impresión 3D.' },
  { id: 'stl', ext: 'STL', name: 'STL (.stl)', desc: 'Solo la forma, todo junto. Impresión 3D y mallas.' }
]
async function doExport() {
  const api = getViewerApi()
  if (!api?.exportGroups) return
  busy.value = true
  try {
    const [{ groupsFromViewer }, M] = await Promise.all([import('../../exporters/ColladaExporter.js'), import('../../exporters/model3d.js')])
    const name = project.current.metadata.name || 'proyecto'
    const parts = M.collectParts(groupsFromViewer(api.exportGroups(), project))
    if (!parts.length) { say('No hay nada para exportar.'); return }
    const data = fmt.value === 'step' ? new TextEncoder().encode(M.buildSTEP(parts, { title: name }))
      : fmt.value === '3mf' ? M.build3MF(parts, { title: name }) : M.buildSTL(parts)
    const ext = fmt.value === 'step' ? 'step' : fmt.value
    const mime = { step: 'model/step', '3mf': 'model/3mf', stl: 'model/stl' }[fmt.value]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([data], { type: mime }))
    a.download = `${name.replace(/[^\w\- ]+/g, '').trim() || 'proyecto'}.${ext}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    say(`Listo: ${parts.length} piezas en ${ext.toUpperCase()}.`)
  } finally {
    busy.value = false
  }
}

function close() {
  project.setClashIds([])
  emit('close')
}
</script>

<style scoped>
.pd { position: absolute; top: 12px; z-index: calc(var(--su-z-tray) + 1); width: 380px; max-width: calc(100% - 28px); max-height: calc(100% - 24px);
  display: flex; flex-direction: column; background: var(--su-panel); border: 1px solid var(--su-border-strong); border-radius: 8px; box-shadow: var(--su-shadow-float); color: var(--su-text); }
.pd-head { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; border-bottom: 1px solid var(--su-border); font-size: 11px; font-weight: 700; letter-spacing: .08em; }
.pd-x { display: flex; align-items: center; justify-content: center; width: 28px; height: 28px; background: none; border: 1px solid transparent; border-radius: 5px; color: var(--su-text-dim); cursor: pointer; }
.pd-x:hover { background: var(--su-panel-2); color: var(--su-text); }
.pd-body { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 6px; overflow-y: auto; }
.pd-grid { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.4fr) 52px 28px 22px; gap: 5px; align-items: center; }
.pd-th { font-size: 10px; font-weight: 700; letter-spacing: .06em; color: var(--su-text-faint); }
.pd-in { width: 100%; box-sizing: border-box; height: 28px; background: var(--su-bg); border: 1px solid var(--su-border-strong); border-radius: 4px; color: var(--su-text); font-size: 12px; padding: 0 7px; }
.mono { font-family: ui-monospace, 'JetBrains Mono', monospace; }
.pd-val { font-family: ui-monospace, monospace; font-size: 12px; text-align: right; color: var(--su-text-dim); }
.pd-val.err { color: var(--su-danger); text-align: center; }
.pd-use { font-size: 11px; color: var(--su-text-faint); text-align: center; }
.pd-del { background: none; border: 0; color: var(--su-text-faint); font-size: 16px; cursor: pointer; }
.pd-del:hover { color: var(--su-danger); }
.pd-err { margin: 0; font-size: 11px; color: var(--su-danger); }
.pd-link { align-self: flex-start; background: none; border: 0; color: var(--su-accent); font-size: 12px; cursor: pointer; padding: 4px 0; }
.pd-note { margin: 0; font-size: 11.5px; line-height: 1.45; color: var(--su-text-dim); }
.pd-ok { margin: 0; font-size: 12px; color: var(--su-ok); }
.pd-sec { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; padding-top: 8px; border-top: 1px solid var(--su-border); font-size: 12px; }
.pd-sec small { color: var(--su-text-faint); font-size: 11px; line-height: 1.4; }
.pd-bind { display: grid; grid-template-columns: 120px minmax(0, 1fr); gap: 6px; align-items: center; font-size: 12px; color: var(--su-text-dim); }
.pd-bind select { height: 28px; background: var(--su-bg); border: 1px solid var(--su-border-strong); border-radius: 4px; color: var(--su-text); font-size: 12px; }
.pd-btn { align-self: flex-start; background: var(--su-panel-2); border: 1px solid var(--su-border-strong); border-radius: 5px; color: var(--su-text); font-size: 12px; padding: 7px 12px; cursor: pointer; }
.pd-btn:hover { border-color: var(--su-accent); }
.pd-btn.sm { padding: 5px 9px; font-size: 11px; }
.pd-btn.primary { background: var(--su-accent); border-color: var(--su-accent); color: var(--pro-on-accent, #fff); font-weight: 700; }
.pd-btn:disabled { opacity: .5; cursor: default; }
.pd-foot { display: flex; justify-content: flex-end; margin-top: 4px; }
.pd-check { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.pd-hit { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 1px solid #7a3a3a; background: rgba(217, 55, 47, .14); border-radius: 6px; }
.pd-dot { width: 8px; height: 8px; border-radius: 50%; background: #ff6b6b; flex: none; }
.pd-hit-txt { flex: 1; min-width: 0; font-size: 12px; line-height: 1.35; }
.pd-hit-txt small { display: block; color: var(--su-text-dim); font-size: 11px; }
.pd-radio { display: flex; align-items: flex-start; gap: 10px; padding: 9px 10px; border: 1px solid var(--su-border); border-radius: 6px; background: none; color: var(--su-text); text-align: left; cursor: pointer; font-size: 12px; }
.pd-radio small { display: block; color: var(--su-text-dim); font-size: 11px; }
.pd-radio.on { border-color: var(--su-accent); background: var(--su-accent-soft); }
.pd-ext { min-width: 42px; font-weight: 700; }
</style>
