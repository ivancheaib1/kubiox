<!-- Enviar el pedido del proyecto a un proveedor aliado (Maveq S.A. u otro partner
     con pedidos habilitados): lista de cortes con cantos y mecanizado (CSV), la misma
     lista en el formato de Corte Certo con el código de placa del proveedor (la
     importa, optimiza y genera los archivos de sus seccionadoras), la lista de
     materiales y ferretería, un dibujo del proyecto y el PDF con cortes, tableros,
     planos de piezas y armado. El proveedor lo ve en su panel
     y avisa el estado; el carpintero lo sigue en kubiox.com → Mis pedidos. -->
<template>
  <div class="overlay" @click.self="$emit('close')">
    <div class="modal">
      <h3>Enviar pedido a proveedor</h3>
      <p class="muted">{{ project.current.metadata.name }} — se manda la lista de cortes con cantos y mecanizado (bisagras, ranuras, LED) y el PDF.</p>

      <p v-if="loading" class="muted">Cargando proveedores…</p>
      <p v-else-if="error" class="err">{{ error }}</p>

      <template v-if="sent">
        <div class="ok">
          <b>Pedido N° {{ sent.number }} enviado — {{ sent.partner.name }}</b><br />
          Te avisamos por correo cuando lo cotice o cambie de estado. Seguilo en kubiox.com → Mis pedidos.
        </div>
        <button class="btn primary" @click="$emit('close')">Listo</button>
      </template>

      <template v-else-if="suppliers.length">
        <label class="lab">Proveedor
          <select v-model="partnerId">
            <option v-for="s in suppliers" :key="s.id" :value="s.id">{{ s.name }}</option>
          </select>
        </label>

        <div class="summary">
          <span>🪵 <b>{{ summary.pieces }}</b> piezas</span>
          <span v-for="b in summary.boards" :key="b">▦ {{ b }}</span>
          <span v-if="summary.banding">▭ {{ summary.banding }}</span>
          <span v-if="summary.hinges">⊙ {{ summary.hinges }} cazoletas de bisagra</span>
          <span v-if="summary.grooves">≡ {{ summary.grooves }} ranuras</span>
          <span v-if="summary.hardware">🔩 {{ summary.hardware }} ítems de ferretería</span>
        </div>

        <div class="row2">
          <label class="lab">Entrega
            <select v-model="delivery">
              <option value="retiro">Retiro en el local</option>
              <option value="envio">Envío</option>
            </select>
          </label>
          <label class="lab">Teléfono de contacto
            <input v-model="phone" type="tel" placeholder="+595…" />
          </label>
        </div>
        <label v-if="delivery === 'envio'" class="lab">Dirección de entrega
          <input v-model="address" placeholder="Calle, número, ciudad" />
        </label>
        <div class="codes">
          <p class="codes-title">Código de cada placa en el proveedor <span class="muted">(Corte Certo)</span></p>
          <label v-for="b in boardsUsed" :key="b.code" class="code-row">
            <span>{{ b.name }}</span>
            <input :value="codeOf(b.code)" list="maveq-boards" placeholder="Ej: 1002" @change="setCode(b.code, $event.target.value)" />
          </label>
          <datalist id="maveq-boards">
            <option v-for="m in MAVEQ_BOARDS" :key="m.code" :value="m.code">{{ m.name }}</option>
          </datalist>
          <p v-if="corteCerto.uncoded.length" class="warn">Sin código: {{ corteCerto.uncoded.join(', ') }}. Van con el nombre; el proveedor tiene que elegir la placa.</p>
          <label class="lab">Tapacanto en Corte Certo
            <select :value="banding" @change="setBanding($event.target.value)">
              <option v-for="(label, k) in BANDING_CONVENTIONS" :key="k" :value="k">{{ label }}</option>
            </select>
          </label>
        </div>

        <label class="lab">Nota para el proveedor
          <textarea v-model="note" rows="3" placeholder="Ej: cantos 0,45 blanco; necesito para el viernes" />
        </label>
        <label class="check"><input v-model="withPdf" type="checkbox" /> Adjuntar PDF (cortes, tableros, planos de piezas y armado)</label>

        <div class="acts">
          <button class="btn" @click="downloadCsv">Ver CSV</button>
          <button class="btn" @click="download(corteCerto.bytes, 'corte certo')">CSV Corte Certo</button>
          <button class="btn" @click="download(materials.bytes, 'materiales')">Materiales</button>
          <button class="btn" @click="$emit('close')">Cancelar</button>
          <button class="btn primary" :disabled="busy || !partnerId || (delivery === 'envio' && !address.trim())" @click="send">
            {{ busy || 'Enviar pedido' }}
          </button>
        </div>
      </template>

      <template v-else-if="!loading && !error">
        <p class="muted">Todavía no hay proveedores aliados que reciban pedidos.</p>
        <button class="btn" @click="$emit('close')">Cerrar</button>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import { useProjectStore } from '../../stores/project'
import { useCatalogStore } from '../../stores/catalog'
import { useAuthStore } from '../../stores/auth'
import { generateBOM } from '../../engine/BOM.js'
import { optimizeCutting } from '../../engine/CutOptimizer.js'
import { buildMachiningCsv } from '../../exporters/machiningCsv.js'
import { buildExportProfile } from '../../exporters/exportProfile.js'
import { getViewerApi } from '../viewer/viewerApi.js'
import { MAVEQ_BOARDS, BANDING_CONVENTIONS, buildCorteCertoCsv, buildMaterialsCsv, supplierCodeOf } from '../../exporters/maveqExport.js'

defineEmits(['close'])
const project = useProjectStore()
const catalog = useCatalogStore()
const auth = useAuthStore()
const headers = () => ({ Authorization: `Bearer ${auth.accessToken}` })

const loading = ref(true)
const error = ref('')
const suppliers = ref([])
const partnerId = ref('')
const delivery = ref('retiro')
const address = ref('')
const phone = ref(auth.user?.phone || '')
const note = ref('')
const withPdf = ref(true)
const busy = ref('')
const sent = ref(null)

const materialsByCode = computed(() => Object.fromEntries(catalog.materials.map((m) => [m.code, m])))
const excludedKeys = computed(() => project.current.config.excluded_bom_keys || [])
const data = computed(() => {
  const grainMaterials = Object.fromEntries(catalog.materials.filter((m) => m.has_grain).map((m) => [m.code, true]))
  const bom = generateBOM(project.bomModules, materialsByCode.value, project.current.extras, { excludedKeys: excludedKeys.value })
    .filter((r) => !excludedKeys.value.includes(r.key))
  return { bom, cut: optimizeCutting(bom, { grainMaterials, boardsByMaterial: catalog.boardSizes() }) }
})
const csv = computed(() => buildMachiningCsv({ modules: project.bomModules, bom: data.value.bom, materialsByCode: materialsByCode.value, excludedKeys: excludedKeys.value }))

// Formato Corte Certo (MAVEQ): códigos de placa y tapacanto guardados en la cuenta.
const supplierCodes = computed(() => catalog.defaults.supplier_codes || {})
const banding = computed(() => catalog.defaults.corte_certo_banding || 'TB_largo')
const clientName = computed(() => project.current.metadata.name || '')
const corteCerto = computed(() => buildCorteCertoCsv({ modules: project.bomModules, materialsByCode: materialsByCode.value, excludedKeys: excludedKeys.value,
  supplierCodes: supplierCodes.value, banding: banding.value, client: clientName.value }))
const materials = computed(() => buildMaterialsCsv({ bom: data.value.bom, cut: data.value.cut, materialsByCode: materialsByCode.value, supplierCodes: supplierCodes.value }))
const boardsUsed = computed(() => [...new Set(data.value.bom.filter((r) => r.category === 'Corte').map((r) => r.material))]
  .map((code) => ({ code, name: materialsByCode.value[code]?.name || code })))
const codeOf = (code) => supplierCodeOf(code, supplierCodes.value)
function setCode(code, value) {
  catalog.saveDefaults({ supplier_codes: { ...supplierCodes.value, [code]: value.trim() } })
}
function setBanding(v) {
  catalog.saveDefaults({ corte_certo_banding: v })
}

// Resumen que se manda con el pedido y se muestra acá antes de enviar.
const summary = computed(() => {
  const { bom, cut } = data.value
  const pieces = bom.filter((r) => r.category === 'Corte').reduce((t, r) => t + r.qty, 0)
  const byMat = new Map()
  for (const b of cut.boards) byMat.set(b.material, (byMat.get(b.material) || 0) + 1)
  const boards = [...byMat].map(([code, n]) => `${materialsByCode.value[code]?.name || code} × ${n}`)
  const cantos = bom.filter((r) => r.category === 'Canto')
  const banding = cantos.length ? cantos.map((r) => `${r.name} ${Math.round(r.qty * 10) / 10} ${r.unit === 'metro' ? 'm' : r.unit}`).join(', ') : ''
  const mach = csv.value.rows.flatMap((r) => r.machining.map((m) => ({ type: m.type, qty: r.qty })))
  const count = (t) => mach.filter((m) => m.type === t).reduce((s, m) => s + m.qty, 0)
  return {
    pieces, boards, banding,
    hinges: count('hinge_cup'),
    grooves: count('groove') + count('led_groove'),
    hardware: bom.filter((r) => r.category === 'Ferretería').length
  }
})

onMounted(async () => {
  if (!auth.isLoggedIn) { error.value = 'Iniciá sesión para enviar pedidos.'; loading.value = false; return }
  try {
    const { data: list } = await axios.get('/api/v1/orders/suppliers', { headers: headers() })
    suppliers.value = list
    partnerId.value = list[0]?.id || ''
  } catch (e) {
    error.value = e.response?.data?.detail || (navigator.onLine ? 'No se pudieron cargar los proveedores.' : 'Necesitás conexión a internet para enviar el pedido.')
  } finally {
    loading.value = false
  }
})

const fileBase = () => (project.current.metadata.name || 'proyecto').replace(/[^\w\- ]+/g, '').trim() || 'proyecto'
function download(bytes, label) {
  const blob = new Blob([bytes], { type: 'text/csv;charset=iso-8859-1' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${fileBase()} - ${label}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
// Dibujo chico del proyecto (JPEG de 900 px) para que el proveedor vea qué se arma.
async function thumbnail() {
  const src = getViewerApi()?.capture()
  if (!src) return null
  const img = await new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = src })
  if (!img) return null
  const k = Math.min(1, 900 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k)
  c.height = Math.round(img.height * k)
  const g = c.getContext('2d')
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, c.width, c.height)
  g.drawImage(img, 0, 0, c.width, c.height)
  return new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.82))
}
function downloadCsv() {
  const blob = new Blob([csv.value.text], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${fileBase()} - corte y mecanizado.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

async function buildPdf() {
  const { buildProjectPDF } = await import('../../exporters/PDFExporter.js')
  const profile = await buildExportProfile(auth.user, auth.accessToken)
  const doc = buildProjectPDF({
    projectName: project.current.metadata.name,
    image: getViewerApi()?.capture() || null,
    bom: data.value.bom, cut: data.value.cut, modules: project.modules,
    sections: { cover: true, cutlist: true, hardware: true, boards: true, plans: true, assembly: true },
    profile, notes: note.value, materialsByCode: materialsByCode.value, excludedKeys: excludedKeys.value
  })
  return doc ? doc.output('blob') : null
}

async function send() {
  error.value = ''
  try {
    busy.value = 'Guardando el proyecto…'
    try { await project.saveToCloud() } catch { /* sin conexión al guardar: igual se intenta mandar */ }
    busy.value = 'Armando el PDF…'
    const pdf = withPdf.value ? await buildPdf() : null
    busy.value = 'Enviando…'
    const s = summary.value
    const image = await thumbnail()
    const cc = corteCerto.value
    const form = new FormData()
    form.append('meta', JSON.stringify({
      partner_id: partnerId.value,
      project_id: project.current.metadata.remote_id || null,
      project_name: project.current.metadata.name,
      note: note.value, delivery: delivery.value, delivery_address: address.value, contact_phone: phone.value,
      currency: project.current.config.pricing?.currency || 'Gs',
      summary: {
        ...s, boards_text: s.boards.join(', '),
        cut: { trim: data.value.cut.boards[0]?.trim ?? 5, kerf: data.value.cut.boards[0]?.kerf ?? 4.2 },
        materials_list: materials.value.list,
        pieces_list: cc.rows.slice(0, 800).map((r) => ({ qty: r.qty, largo: r.largo, ancho: r.ancho, espesor: r.espesor, material: r.material, material_name: r.material_name, banding: r.banding.trim(), canto_m: r.canto_m, canto_esp: r.canto_esp, canto_tone: r.canto_tone, piece: r.piece, module: r.module })),
        uncoded: cc.uncoded
      }
    }))
    form.append('csv', new Blob([csv.value.text], { type: 'text/csv' }), 'corte.csv')
    if (pdf) form.append('pdf', pdf, 'pedido.pdf')
    form.append('corte_certo', new Blob([cc.bytes], { type: 'text/csv' }), 'corte-certo.csv')
    form.append('materiales', new Blob([materials.value.bytes], { type: 'text/csv' }), 'materiales.csv')
    if (image) form.append('imagen', image, 'proyecto.jpg')
    const { data: order } = await axios.post('/api/v1/orders', form, { headers: headers() })
    sent.value = order
  } catch (e) {
    error.value = e.response?.data?.detail || (navigator.onLine ? 'No se pudo enviar el pedido.' : 'Sin conexión: conectate y volvé a intentar.')
  } finally {
    busy.value = ''
  }
}
</script>

<style scoped>
.overlay { position: fixed; inset: 0; z-index: 61; display: flex; align-items: center; justify-content: center; background: rgba(0, 0, 0, .35); padding: 12px; }
.modal {
  width: min(560px, 96vw); max-height: 92vh; overflow-y: auto;
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: var(--su-radius);
  box-shadow: var(--su-shadow-float); color: var(--su-text); padding: 20px;
  display: flex; flex-direction: column; gap: 12px;
}
h3 { font-size: 1.1rem; }
.muted { color: var(--su-text-dim); font-size: 0.82rem; }
.err { color: var(--su-danger); font-size: 0.85rem; }
.ok { padding: 12px; border-radius: var(--su-radius); background: var(--su-accent-soft); font-size: 0.88rem; line-height: 1.5; }
.lab { display: flex; flex-direction: column; gap: 4px; font-size: 0.82rem; color: var(--su-text-dim); flex: 1; min-width: 0; }
.lab select, .lab input { height: 38px; }
.lab textarea, .lab input, .lab select { border: 1px solid var(--su-border); border-radius: 8px; background: var(--su-panel); color: var(--su-text); padding: 6px 8px; font-size: 0.88rem; }
.row2 { display: flex; gap: 10px; flex-wrap: wrap; }
.codes { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-radius: var(--su-radius); border: 1px solid var(--su-border); }
.codes-title { font-size: 0.85rem; font-weight: 700; margin: 0; }
.code-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 0.82rem; }
.code-row input { width: 110px; height: 32px; border: 1px solid var(--su-border); border-radius: 8px; background: var(--su-panel); color: var(--su-text); padding: 4px 8px; }
.warn { margin: 0; font-size: 0.78rem; color: var(--su-danger); }
.summary { display: flex; flex-wrap: wrap; gap: 6px 14px; padding: 10px 12px; border-radius: var(--su-radius); background: var(--su-panel-2); border: 1px solid var(--su-border); font-size: 0.82rem; }
.check { display: flex; align-items: center; gap: 8px; font-size: 0.84rem; }
.acts { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.btn { padding: 9px 14px; border: 1px solid var(--su-border); border-radius: 8px; background: var(--su-panel-2); color: var(--su-text); cursor: pointer; font-size: 0.86rem; }
.btn.primary { background: var(--su-accent); border-color: var(--su-accent); color: #fff; font-weight: 700; }
.btn:disabled { opacity: 0.55; cursor: default; }
</style>
