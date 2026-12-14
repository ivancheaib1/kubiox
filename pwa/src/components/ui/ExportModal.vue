<template>
  <div class="overlay" @click.self="$emit('close')">
    <div class="modal exp">
      <h3>Exportar proyecto</h3>
      <p class="muted">{{ project.current.metadata.name }} — {{ project.modules.length }} módulo(s)</p>

      <label class="client-picker">
        <span>Cliente del proyecto</span>
        <select :value="project.current.metadata.client_id || ''" @change="onClientChange">
          <option value="">Sin cliente</option>
          <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </label>
      <div v-if="auth.isLoggedIn" class="inline-actions">
        <button class="link" @click="openClientForm(null)">+ Nuevo cliente</button>
        <button v-if="selectedClient" class="link" @click="openClientForm(selectedClient)">Editar cliente</button>
        <button class="link" @click="openCompanyForm">Datos de mi empresa</button>
      </div>

      <div v-if="clientForm" class="edit-box">
        <strong>{{ clientForm.id ? 'Editar cliente' : 'Nuevo cliente' }}</strong>
        <input v-model="clientForm.name" placeholder="Nombre *" />
        <div class="grid2">
          <input v-model="clientForm.ruc" placeholder="RUC" />
          <input v-model="clientForm.phone" placeholder="Teléfono" />
          <input v-model="clientForm.email" type="email" placeholder="Email" />
          <input v-model="clientForm.city" placeholder="Ciudad" />
        </div>
        <input v-model="clientForm.address" placeholder="Dirección" />
        <textarea v-model="clientForm.notes" rows="2" placeholder="Notas internas (no salen en el PDF)" />
        <div class="row">
          <button class="save" :disabled="!clientForm.name?.trim() || busy" @click="saveClient">Guardar cliente</button>
          <button class="link" @click="clientForm = null">Cancelar</button>
        </div>
      </div>

      <div v-if="companyForm" class="edit-box">
        <strong>Datos de mi empresa</strong>
        <div class="logo-row">
          <img v-if="logoPreview" :src="logoPreview" alt="Logo" />
          <span v-else class="no-logo">Sin logo</span>
          <label class="link">
            {{ logoPreview ? 'Cambiar logo' : 'Subir logo' }}
            <input type="file" accept="image/png,image/jpeg,image/webp" hidden @change="onLogoChange" />
          </label>
        </div>
        <input v-model="companyForm.business_name" placeholder="Nombre de la empresa" />
        <div class="grid2">
          <input v-model="companyForm.ruc" placeholder="RUC" />
          <input v-model="companyForm.phone" placeholder="Teléfono" />
          <input v-model="companyForm.address" placeholder="Dirección" />
          <input v-model="companyForm.city" placeholder="Ciudad" />
        </div>
        <input v-model="companyForm.website" placeholder="Página web" />
        <div class="row">
          <button class="save" :disabled="busy" @click="saveCompany">Guardar datos</button>
          <button class="link" @click="companyForm = null">Cancelar</button>
        </div>
      </div>
      <p v-if="formMsg" class="form-msg" :class="{ err: formErr }">{{ formMsg }}</p>

      <label class="client-picker">
        <span>Observaciones (salen en el PDF y Excel)</span>
        <textarea :value="project.current.metadata.export_notes || ''" rows="2"
          placeholder="Ej. Entrega en 15 días. Color de canto a confirmar."
          @change="project.setExportNotes($event.target.value)" />
      </label>

      <h4>Exportación rápida (PDF)</h4>
      <div class="presets">
        <button class="preset" @click="exportPreset({ cover: true, cutlist: true, hardware: true, boards: true, plans: true, assembly: true })">Todo</button>
        <button class="preset" @click="exportPreset({ cutlist: true })">Lista de cortes</button>
        <button class="preset" @click="exportPreset({ boards: true })">Dibujo de tableros</button>
        <button class="preset" @click="exportPreset({ cutlist: true, boards: true })">Cortes + tableros</button>
        <button class="preset" @click="exportPreset({ labels: true })">Etiquetas</button>
        <button class="preset" @click="exportPreset({ labels: true, cutlist: true })">Etiquetas + cortes</button>
        <button class="preset" @click="exportPreset({ assembly: true })">Ensamblaje</button>
        <button class="preset" @click="exportPreset({ assembly: true, labels: true })">Ensamblaje + etiquetas</button>
        <button class="preset" @click="exportPreset({ hardware: true })">Solo materiales</button>
        <button class="preset quote" @click="exportPreset({ quote: true })">Presupuesto cliente (1 página, sin materiales)</button>
        <button class="preset" @click="exportBudget({ cover: true })">Presupuesto detallado</button>
      </div>

      <h4>O elegí qué incluir</h4>
      <div class="checks">
        <label class="chk"><input type="checkbox" v-model="sel.cover" />Portada (imagen 3D)</label>
        <label class="chk"><input type="checkbox" v-model="sel.cutlist" />Lista de cortes (con canto)</label>
        <label class="chk"><input type="checkbox" v-model="sel.hardware" />Lista de materiales (ferretería/catálogo)</label>
        <label class="chk"><input type="checkbox" v-model="sel.boards" />Dibujo de tableros de corte</label>
        <label class="chk"><input type="checkbox" v-model="sel.plans" />Planos de piezas con ranuras/agujeros</label>
        <label class="chk"><input type="checkbox" v-model="sel.assembly" />Ensamblaje (silueta del mueble con las piezas numeradas)</label>
        <label class="chk"><input type="checkbox" v-model="sel.labels" />Etiquetas de piezas (5×2,5cm)</label>
        <label class="chk"><input type="checkbox" v-model="sel.quote" />Presupuesto cliente (1 página: muebles y total, sin materiales)</label>
        <label class="chk"><input type="checkbox" v-model="sel.budget" />Presupuesto detallado (placas, cantos y ferretería)</label>
      </div>
      <button class="opt custom" :disabled="!anySelected" @click="exportPreset(sel)">
        📄 Exportar PDF con esta selección
      </button>

      <label class="chk share-toggle">
        <input type="checkbox" v-model="shareMode" />
        Compartir en vez de descargar (recomendado solo en tablets/celulares)
      </label>

      <h4>Corte, CNC y proveedor</h4>
      <button class="opt" @click="$emit('action', 'csv')"><b>🗂 CSV de corte y mecanizado</b><span>Medidas, cantos, bisagras, ranuras y placas: para el optimizador / CNC</span></button>
      <button class="opt order" @click="showOrder = true"><b>🏭 Enviar pedido a proveedor</b><span>Cortes, cantos y mecanizado (bisagras, ranuras) a Maveq u otro aliado: te cotiza y te avisa el estado</span></button>
      <h4>Modelo 3D</h4>
      <div class="files3d">
        <button class="opt" @click="$emit('action', 'export3d:step')"><b>STEP</b><span>CNC y otros CAD</span></button>
        <button class="opt" @click="$emit('action', 'export3d:3mf')"><b>3MF</b><span>Con colores</span></button>
        <button class="opt" @click="$emit('action', 'export3d:stl')"><b>STL</b><span>Impresión 3D</span></button>
      </div>
      <button class="opt" @click="sketchup"><b>🧊 SketchUp (.dae)</b><span>Modelo 3D: cada mueble un grupo y cada pieza con su nombre (SketchUp → Archivo → Importar)</span></button>
      <h4>Otros formatos</h4>
      <button class="opt" @click="excelCutList"><b>📊 Excel — Lista de cortes</b><span>Solo la lista de cortes, con tu marca y el cliente</span></button>
      <button class="opt" @click="excel"><b>📊 Excel</b><span>Materiales, corte por tablero, ferretería</span></button>
      <button class="opt" @click="json"><b>💾 JSON</b><span>Backup completo (.kubiox.json)</span></button>
      <button class="close" @click="$emit('close')">Cerrar</button>
      <SendOrderModal v-if="showOrder" @close="showOrder = false" />
    </div>
  </div>
</template>

<script setup>
import { computed, reactive, ref, onMounted } from 'vue'
import axios from 'axios'
import { generateBOM } from '../../engine/BOM.js'
import { optimizeCutting } from '../../engine/CutOptimizer.js'
import { computeBudgetRows } from '../../engine/Budget.js'
import { getViewerApi } from '../viewer/viewerApi.js'
import { useProjectStore } from '../../stores/project'
import { useCatalogStore } from '../../stores/catalog'
import { useAuthStore } from '../../stores/auth'
import { buildExportProfile } from '../../exporters/exportProfile.js'
import { resizeLogoForUpload } from '../../exporters/logoResize.js'
import SendOrderModal from './SendOrderModal.vue'

defineEmits(['close', 'action'])
const project = useProjectStore()
const catalog = useCatalogStore()
const auth = useAuthStore()

const sel = reactive({ cover: false, cutlist: false, hardware: false, boards: false, plans: false, assembly: false, labels: false, budget: false, quote: false })
const anySelected = computed(() => Object.values(sel).some(Boolean))

// Lista de clientes del usuario, para el selector — si falla (sin conexión,
// sin plan activo, etc.) el modal sigue funcionando igual, solo sin opciones
// para elegir (queda "Sin cliente").
const clients = ref([])
const authHeaders = () => ({ headers: { Authorization: `Bearer ${auth.accessToken}` } })
async function loadClients() {
  if (!auth.isLoggedIn) return
  try {
    const { data } = await axios.get('/api/v1/clients/', authHeaders())
    clients.value = data
  } catch {
    clients.value = []
  }
}
onMounted(loadClients)

// Cargar/editar cliente y datos de la empresa sin salir del editor (mismos
// endpoints que "Mis Clientes" y "Mi Perfil" del dashboard).
const clientForm = ref(null)
const companyForm = ref(null)
const logoPreview = ref(null)
const busy = ref(false)
const formMsg = ref('')
const formErr = ref(false)
function note(msg, err = false) {
  formMsg.value = msg
  formErr.value = err
}
function openClientForm(c) {
  companyForm.value = null
  note('')
  clientForm.value = {
    id: c?.id || null, name: c?.name || '', email: c?.email || '', phone: c?.phone || '',
    address: c?.address || '', city: c?.city || '', ruc: c?.ruc || '', notes: c?.notes || ''
  }
}
async function saveClient() {
  busy.value = true
  const { id, ...body } = clientForm.value
  try {
    const { data } = id
      ? await axios.put(`/api/v1/clients/${id}`, body, authHeaders())
      : await axios.post('/api/v1/clients/', body, authHeaders())
    await loadClients()
    project.setClientId(data.id)
    clientForm.value = null
    note('Cliente guardado ✓')
  } catch (e) {
    note(e.response?.data?.detail || 'No se pudo guardar el cliente', true)
  } finally {
    busy.value = false
  }
}
async function openCompanyForm() {
  clientForm.value = null
  note('')
  const u = auth.user || {}
  companyForm.value = {
    business_name: u.business_name || '', phone: u.phone || '', address: u.address || '',
    city: u.city || '', ruc: u.ruc || '', website: u.website || ''
  }
  const profile = await buildExportProfile(auth.user, auth.accessToken)
  logoPreview.value = profile.logoDataUrl
}
async function saveCompany() {
  busy.value = true
  try {
    await axios.put('/api/v1/users/me', companyForm.value, authHeaders())
    await auth.fetchMe()
    companyForm.value = null
    note('Datos de la empresa guardados ✓')
  } catch (e) {
    note(e.response?.data?.detail || 'No se pudieron guardar los datos', true)
  } finally {
    busy.value = false
  }
}
async function onLogoChange(e) {
  const file = e.target.files?.[0]
  if (!file) return
  const resized = await resizeLogoForUpload(file)
  const body = new FormData()
  body.append('file', resized || file, resized ? 'logo.png' : file.name)
  try {
    await axios.post('/api/v1/users/me/logo', body, authHeaders())
    await auth.fetchMe()
    logoPreview.value = (await buildExportProfile(auth.user, auth.accessToken)).logoDataUrl
    note('Logo actualizado ✓')
  } catch (err) {
    note(err.response?.data?.detail || 'Error al subir el logo', true)
  }
}
// Se guarda de una al elegirlo (no solo en memoria): "fijo por proyecto"
// significa que sobrevive a un reload y a la próxima vez que exportes, no
// solo a esta sesión del modal. Si el guardado falla (sin conexión, sin
// plan activo) el cliente igual queda elegido para esta sesión — no bloquea
// el picker, solo no persiste hasta que se pueda guardar de nuevo.
async function onClientChange(e) {
  project.setClientId(e.target.value || null)
  if (auth.isLoggedIn) {
    try {
      await project.saveToCloud()
    } catch {
      // sin conexión o sin plan activo — el cliente queda igual elegido en memoria
    }
  }
}
// El cliente completo (no solo el id) para pasarle sus datos al PDF —
// null si no hay ninguno asignado o si la lista todavía no cargó.
const selectedClient = computed(() => clients.value.find((c) => c.id === project.current.metadata.client_id) || null)
// Descarga directa por defecto (doc.save()) para poder revisar el PDF antes de
// compartirlo — ver nota en exporters/PDFExporter.js. El checkbox es opt-in
// para tablets/celulares donde a veces doc.save() no dispara descarga real.
const shareMode = ref(false)
const showOrder = ref(false)

const materialsByCode = computed(() => Object.fromEntries(catalog.materials.map((m) => [m.code, m])))
const excludedKeys = computed(() => project.current.config.excluded_bom_keys || [])
const data = computed(() => {
  const grainMaterials = Object.fromEntries(catalog.materials.filter((m) => m.has_grain).map((m) => [m.code, true]))
  const excluded = excludedKeys.value
  // Lo marcado "No pedir" nunca sale en el PDF/Excel exportado.
  // Piezas separadas (Separar pieza): módulo sintético de solo lectura, ver BOMPanel.vue.
  const modulesForBOM = project.bomModules
  const bom = generateBOM(modulesForBOM, materialsByCode.value, project.current.extras, { excludedKeys: excluded }).filter((r) => !excluded.includes(r.key))
  return { bom, cut: optimizeCutting(bom, { grainMaterials, boardsByMaterial: catalog.boardSizes() }) }
})

// Los exportadores (jspdf/xlsx, pesados) se cargan bajo demanda para no engordar el bundle inicial.
// Las filas de presupuesto se calculan siempre (es barato) para que tanto los
// presets como la selección manual puedan tildar "Presupuesto" sin que quede vacío.
async function exportPreset(sections) {
  const pricing = project.current.config.pricing || {}
  const budgetRows = computeBudgetRows({
    bom: data.value.bom,
    boards: data.value.cut.boards,
    pricing,
    catalogMaterials: catalog.materials,
    catalogCantos: catalog.cantos,
    catalogHardware: catalog.hardware,
    account: catalog.defaults
  })
  const profile = await buildExportProfile(auth.user, auth.accessToken)
  const { exportProjectPDF } = await import('../../exporters/PDFExporter.js')
  exportProjectPDF({
    projectName: project.current.metadata.name,
    image: getViewerApi()?.capture() || null,
    bom: data.value.bom,
    cut: data.value.cut,
    modules: project.modules,
    sections,
    budgetRows,
    currency: pricing.currency || 'Gs',
    shareMode: shareMode.value,
    profile,
    client: selectedClient.value,
    notes: project.current.metadata.export_notes || '',
    materialsByCode: materialsByCode.value,
    excludedKeys: excludedKeys.value,
    // Piezas que no son mueble (sueltas y dibujadas con el lápiz) para el presupuesto de una página
    extraPieces: project.bomModules.filter((m) => m.id === 'piezas-sueltas' || m.id === 'piezas-dibujadas').flatMap((m) => m.pieces)
  })
}

function exportBudget(extraSections = {}) {
  return exportPreset({ ...extraSections, budget: true })
}

const excel = async () => {
  const { exportProjectExcel } = await import('../../exporters/ExcelExporter.js')
  const profile = await buildExportProfile(auth.user, auth.accessToken)
  exportProjectExcel({
    projectName: project.current.metadata.name,
    bom: data.value.bom,
    cut: data.value.cut,
    profile,
    client: selectedClient.value,
    notes: project.current.metadata.export_notes || ''
  })
}
const excelCutList = async () => {
  const { exportCutListExcel } = await import('../../exporters/ExcelExporter.js')
  const profile = await buildExportProfile(auth.user, auth.accessToken)
  exportCutListExcel({
    projectName: project.current.metadata.name,
    bom: data.value.bom,
    profile,
    client: selectedClient.value,
    notes: project.current.metadata.export_notes || ''
  })
}
// Modelo 3D para SketchUp: se exporta lo que se ve en el visor (con puertas y
// cajones como estén; cerralos antes si los querés cerrados).
const sketchup = async () => {
  const api = getViewerApi()
  if (!api?.exportGroups) return
  const { buildCollada, groupsFromViewer } = await import('../../exporters/ColladaExporter.js')
  const name = project.current.metadata.name || 'proyecto'
  const xml = buildCollada(groupsFromViewer(api.exportGroups(), project), { title: name })
  const url = URL.createObjectURL(new Blob([xml], { type: 'model/vnd.collada+xml' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${name.replace(/\s+/g, '_')}.dae`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
const json = async () => {
  const { exportProjectJSON } = await import('../../exporters/JSONExporter.js')
  exportProjectJSON(project.serialize())
}
</script>

<style scoped>
.overlay {
  position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center;
  background: rgba(0, 0, 0, .35);
}
.modal {
  width: min(440px, 92vw); max-height: 88vh; overflow-y: auto;
  background: var(--su-panel); border: 1px solid var(--su-border);
  border-radius: var(--su-radius); box-shadow: var(--su-shadow); color: var(--su-text);
  padding: 20px; display: flex; flex-direction: column; gap: 10px;
}
h3 { color: var(--su-text); }
h4 { color: var(--su-text-dim); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.03em; margin: 8px 0 0; }
.muted { color: var(--su-text-dim); font-size: 0.8rem; margin-bottom: 6px; }
.presets { display: flex; flex-wrap: wrap; gap: 6px; }
.preset {
  padding: 7px 12px; min-height: 36px; cursor: pointer; font-size: 0.78rem;
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 8px; color: var(--su-text);
}
.preset:hover { border-color: var(--su-accent); color: var(--su-accent); }
.preset.quote { border-color: var(--su-accent); background: var(--su-accent-soft); color: var(--su-accent); font-weight: 600; }
.client-picker { display: flex; flex-direction: column; gap: 4px; font-size: 0.78rem; color: var(--su-text-dim); }
.client-picker select {
  padding: 8px 10px; min-height: var(--su-tap); font-size: 0.85rem; color: var(--su-text);
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 8px;
}
.checks { display: flex; flex-direction: column; gap: 6px; background: var(--su-panel-2); border: 1px solid var(--su-border); border-radius: 10px; padding: 10px 12px; }
.chk { display: flex; align-items: center; gap: 8px; font-size: 0.82rem; color: var(--su-text); }
.share-toggle { color: var(--su-text-dim); font-size: 0.76rem; }
.opt {
  display: flex; flex-direction: column; align-items: flex-start; gap: 3px;
  width: 100%; box-sizing: border-box; height: auto; white-space: normal; overflow-wrap: anywhere;
  padding: 12px 14px; min-height: 52px; text-align: left; cursor: pointer;
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 10px; color: var(--su-text); font-size: 0.9rem;
}
/* La ventana es una columna con scroll: sin esto achica las cajas y el texto se sale. */
.exp > * { flex-shrink: 0; }
.opt b { font-weight: 600; }
.opt span { display: block; max-width: 100%; color: var(--su-text-dim); font-size: 0.72rem; line-height: 1.35; white-space: normal; }
.opt:hover { border-color: var(--su-accent); background: var(--su-accent-soft); }
.opt.custom { align-items: center; }
.opt:disabled { opacity: 0.45; cursor: not-allowed; }
.client-picker textarea, .edit-box input, .edit-box textarea {
  padding: 7px 9px; font-size: 0.82rem; color: var(--su-text); font-family: inherit;
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 8px; width: 100%; box-sizing: border-box;
}
.inline-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: -4px; }
.link { background: none; border: none; padding: 0; cursor: pointer; color: var(--su-accent); font-size: 0.78rem; }
.edit-box { display: flex; flex-direction: column; gap: 6px; background: var(--su-panel-2); border: 1px solid var(--su-border); border-radius: 10px; padding: 10px 12px; font-size: 0.82rem; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.row { display: flex; align-items: center; gap: 12px; }
.save { padding: 7px 12px; min-height: 34px; cursor: pointer; border-radius: 8px; border: 1px solid var(--su-accent); background: var(--su-accent); color: #fff; font-size: 0.8rem; }
.save:disabled { opacity: 0.5; cursor: not-allowed; }
.logo-row { display: flex; align-items: center; gap: 10px; }
.logo-row img { width: 40px; height: 40px; object-fit: contain; border: 1px solid var(--su-border); border-radius: 6px; background: #fff; }
.no-logo { font-size: 0.7rem; color: var(--su-text-dim); }
.form-msg { font-size: 0.78rem; color: var(--su-accent); margin: 0; }
.form-msg.err { color: #dc2626; }
.close {
  margin-top: 6px; padding: 10px; min-height: var(--su-tap); cursor: pointer;
  background: transparent; border: 1px solid var(--su-border); border-radius: 10px; color: var(--su-text-dim);
}
.opt.order { border-color: var(--su-accent); background: var(--su-accent-soft); font-weight: 600; }
</style>
