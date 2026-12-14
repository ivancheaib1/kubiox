<!-- Acceso rápido al CRM desde el diseñador (planes con CRM): el cliente del
     proyecto abierto, su trabajo en el embudo (etapa, precio, cobros/saldo),
     seguimientos y una nota rápida al historial. Para todo lo demás, el CRM
     completo está en el panel web. -->
<template>
  <div class="cq-backdrop" @click.self="$emit('close')">
    <div class="cq-modal" role="dialog" aria-label="CRM del proyecto">
      <header class="cq-head">
        <strong>CRM del proyecto</strong>
        <button class="cq-x" @click="$emit('close')" aria-label="Cerrar">✕</button>
      </header>
      <div class="cq-body">
        <p v-if="error" class="cq-err">{{ error }}</p>
        <p v-if="loading" class="cq-dim">Cargando…</p>

        <template v-else-if="!clientId">
          <p>Este proyecto todavía no tiene cliente.</p>
          <p class="cq-dim">Asignale uno en <b>Exportar → Cliente</b> y volvé a abrir el CRM.</p>
        </template>
        <template v-else-if="!remoteId">
          <p>Guardá el proyecto en la nube (☁ Guardar en nube) para vincularlo con un trabajo del CRM.</p>
        </template>

        <template v-else-if="client">
          <div class="cq-client">
            <div>
              <p class="cq-name">{{ client.name }}</p>
              <p class="cq-dim">{{ [client.phone, client.city].filter(Boolean).join(' · ') }}</p>
            </div>
            <div class="cq-links">
              <a v-if="client.phone" :href="waLink(client.phone)" target="_blank" rel="noopener" class="cq-btn">💬 WhatsApp</a>
              <a :href="`${dashboardOrigin}/me/clients/${client.id}`" target="_blank" rel="noopener" class="cq-btn">Ficha completa ↗</a>
            </div>
          </div>

          <!-- Sin trabajo vinculado: crearlo con el precio del presupuesto -->
          <div v-if="!deal" class="cq-sec">
            <p class="cq-label">Trabajo en el embudo</p>
            <p class="cq-dim">Este proyecto todavía no está en el CRM.</p>
            <label class="cq-field">Nombre del trabajo<input v-model="newDeal.title" /></label>
            <label class="cq-field">Precio ({{ currency }})<input v-model.number="newDeal.amount" type="number" min="0" step="1000" /></label>
            <label class="cq-field">Etapa
              <select v-model="newDeal.stage"><option v-for="s in STAGES" :key="s.key" :value="s.key">{{ s.label }}</option></select>
            </label>
            <button class="cq-primary" @click="createDeal">Agregar al CRM</button>
          </div>

          <template v-else>
            <div class="cq-sec">
              <p class="cq-label">Trabajo: {{ deal.title }}</p>
              <label class="cq-field">Etapa
                <select :value="deal.stage" @change="updateDeal({ stage: $event.target.value })">
                  <option v-for="s in STAGES" :key="s.key" :value="s.key">{{ s.label }}</option>
                </select>
              </label>
              <label class="cq-field">Precio ({{ deal.currency }})
                <input type="number" min="0" step="1000" :value="Number(deal.amount)" @change="updateDeal({ amount: +$event.target.value || 0 })" />
              </label>
              <button v-if="budgetTotal && Math.round(budgetTotal) !== Math.round(Number(deal.amount))" class="cq-link"
                @click="updateDeal({ amount: Math.round(budgetTotal) })">Usar el total del presupuesto ({{ fmt(budgetTotal) }})</button>
              <div class="cq-money">
                <span>Cobrado <b>{{ fmt(deal.paid) }}</b></span>
                <span>Saldo <b :class="Number(deal.balance) > 0 ? 'cq-red' : 'cq-green'">{{ fmt(deal.balance) }}</b></span>
              </div>
              <form class="cq-row" @submit.prevent="addPayment">
                <input v-model.number="pay.amount" type="number" min="1" step="1000" placeholder="Monto cobrado" required />
                <label class="cq-chk"><input v-model="pay.is_deposit" type="checkbox" /> Seña</label>
                <button class="cq-btn" type="submit">+ Cobro</button>
              </form>
            </div>

            <div class="cq-sec">
              <p class="cq-label">Seguimientos</p>
              <ul class="cq-list">
                <li v-for="f in followups" :key="f.id">
                  <input type="checkbox" :checked="f.done" @change="toggleFu(f)" />
                  <span :class="{ done: f.done }">{{ f.title }}</span>
                  <span :class="!f.done && f.due_on < today ? 'cq-red' : 'cq-dim'">{{ fmtDate(f.due_on) }}</span>
                </li>
                <li v-if="!followups.length" class="cq-dim">Sin seguimientos.</li>
              </ul>
              <form class="cq-row" @submit.prevent="addFu">
                <input v-model="fu.title" placeholder="Ej. Llamar para confirmar" required />
                <input v-model="fu.due_on" type="date" required />
                <button class="cq-btn" type="submit">+</button>
              </form>
            </div>

            <div class="cq-sec">
              <p class="cq-label">Nota al historial</p>
              <form class="cq-row" @submit.prevent="addNote">
                <select v-model="note.kind">
                  <option value="nota">📝 Nota</option><option value="llamada">📞 Llamada</option>
                  <option value="whatsapp">💬 WhatsApp</option><option value="visita">📐 Visita</option>
                </select>
                <input v-model="note.note" placeholder="Qué se habló / qué pasó" required />
                <button class="cq-btn" type="submit">Guardar</button>
              </form>
              <p v-if="noteOk" class="cq-ok">✓ Guardado en el historial</p>
            </div>
          </template>
        </template>
      </div>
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
import { computeBudgetRows, budgetTotals } from '../../engine/Budget.js'

defineEmits(['close'])
const props = defineProps({ dashboardOrigin: { type: String, default: '' } })
const project = useProjectStore()
const catalog = useCatalogStore()
const auth = useAuthStore()
const H = () => ({ headers: { Authorization: `Bearer ${auth.accessToken}` } })

const STAGES = [
  { key: 'contacto', label: 'Contacto' }, { key: 'presupuesto', label: 'Presupuesto enviado' },
  { key: 'negociacion', label: 'Negociación' }, { key: 'aprobado', label: 'Aprobado / Seña' },
  { key: 'produccion', label: 'En producción' }, { key: 'instalado', label: 'Instalado' },
  { key: 'cobrado', label: 'Cobrado' }, { key: 'perdido', label: 'Perdido' }
]
const dashboardOrigin = props.dashboardOrigin
const pad = (n) => String(n).padStart(2, '0')
const d0 = new Date()
const today = `${d0.getFullYear()}-${pad(d0.getMonth() + 1)}-${pad(d0.getDate())}`
const clientId = computed(() => project.current.metadata.client_id || null)
const remoteId = computed(() => project.current.metadata.remote_id || null)
const currency = computed(() => project.current.config.pricing?.currency || 'Gs')

const loading = ref(true)
const error = ref('')
const client = ref(null)
const deal = ref(null)
const followups = ref([])
const newDeal = ref({ title: project.current.metadata.name || 'Trabajo', amount: 0, stage: 'presupuesto' })
const pay = ref({ amount: null, is_deposit: false })
const fu = ref({ title: '', due_on: today })
const note = ref({ kind: 'nota', note: '' })
const noteOk = ref(false)

const fmt = (n) => `${Math.round(Number(n) || 0).toLocaleString('es-PY')} ${deal.value?.currency || currency.value}`
const fmtDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('es-PY', { day: 'numeric', month: 'short' })
function waLink(phone) {
  let digits = String(phone || '').replace(/\D/g, '')
  if (digits.startsWith('0')) digits = '595' + digits.slice(1)
  return digits ? `https://wa.me/${digits}` : ''
}

// Total del presupuesto del proyecto (mismo cálculo que Presupuesto / Exportar).
const budgetTotal = computed(() => {
  try {
    const materialsByCode = Object.fromEntries(catalog.materials.map((m) => [m.code, m]))
    const grainMaterials = Object.fromEntries(catalog.materials.filter((m) => m.has_grain).map((m) => [m.code, true]))
    const excluded = project.current.config.excluded_bom_keys || []
    const bom = generateBOM(project.bomModules, materialsByCode, project.current.extras, { excludedKeys: excluded }).filter((r) => !excluded.includes(r.key))
    const cut = optimizeCutting(bom, { grainMaterials, boardsByMaterial: catalog.boardSizes() })
    const rows = computeBudgetRows({ bom, boards: cut.boards, pricing: project.current.config.pricing || {}, catalogMaterials: catalog.materials, catalogCantos: catalog.cantos, catalogHardware: catalog.hardware, account: catalog.defaults })
    return budgetTotals(rows).saleTotal
  } catch {
    return 0
  }
})

const errMsg = (e, f) => e.response?.data?.detail || f

async function load() {
  error.value = ''
  if (!clientId.value || !remoteId.value) { loading.value = false; return }
  try {
    const [c, d] = await Promise.all([
      axios.get(`/api/v1/clients/${clientId.value}`, H()),
      axios.get('/api/v1/crm/deals', { ...H(), params: { project_id: remoteId.value } })
    ])
    client.value = c.data
    deal.value = d.data[0] || null
    if (deal.value) {
      followups.value = (await axios.get('/api/v1/crm/followups', { ...H(), params: { deal_id: deal.value.id, status: 'all' } })).data
    } else {
      newDeal.value.amount = Math.round(budgetTotal.value || 0)
    }
  } catch (e) {
    error.value = errMsg(e, 'No se pudo cargar el CRM')
  } finally {
    loading.value = false
  }
}

async function createDeal() {
  try {
    await axios.post('/api/v1/crm/deals', { ...newDeal.value, client_id: clientId.value, project_id: remoteId.value, currency: currency.value }, H())
    await load()
  } catch (e) { error.value = errMsg(e, 'No se pudo crear el trabajo') }
}
async function updateDeal(partial) {
  try {
    deal.value = (await axios.put(`/api/v1/crm/deals/${deal.value.id}`, partial, H())).data
  } catch (e) { error.value = errMsg(e, 'No se pudo guardar') }
}
async function addPayment() {
  try {
    await axios.post(`/api/v1/crm/deals/${deal.value.id}/payments`, pay.value, H())
    pay.value = { amount: null, is_deposit: false }
    await load()
  } catch (e) { error.value = errMsg(e, 'No se pudo registrar el cobro') }
}
async function addFu() {
  await axios.post('/api/v1/crm/followups', { ...fu.value, client_id: clientId.value, deal_id: deal.value.id }, H())
  fu.value = { title: '', due_on: today }
  await load()
}
async function toggleFu(f) {
  await axios.put(`/api/v1/crm/followups/${f.id}`, { done: !f.done }, H())
  await load()
}
async function addNote() {
  await axios.post('/api/v1/crm/activities', { ...note.value, client_id: clientId.value, deal_id: deal.value.id }, H())
  note.value = { kind: note.value.kind, note: '' }
  noteOk.value = true
  setTimeout(() => { noteOk.value = false }, 2000)
}

onMounted(load)
</script>

<style scoped>
.cq-backdrop { position: fixed; inset: 0; z-index: var(--su-z-modal, 50); background: rgba(0, 0, 0, 0.45); display: flex; align-items: center; justify-content: center; padding: 16px; }
.cq-modal { width: min(96vw, 480px); max-height: min(92vh, 760px); display: flex; flex-direction: column; background: var(--su-panel); border-radius: 14px; box-shadow: var(--su-shadow-float); overflow: hidden; color: var(--su-text); }
.cq-head { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; border-bottom: 1px solid var(--su-border); }
.cq-x { width: 34px; height: 34px; border: none; border-radius: 8px; background: var(--su-danger); color: #fff; font-weight: 700; cursor: pointer; }
.cq-body { overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 12px; font-size: 0.85rem; }
.cq-client { display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.cq-name { font-weight: 700; font-size: 1rem; }
.cq-links { display: flex; gap: 6px; flex-wrap: wrap; align-items: flex-start; }
.cq-sec { border-top: 1px solid var(--su-border); padding-top: 10px; display: flex; flex-direction: column; gap: 8px; }
.cq-label { font-size: 0.7rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: var(--su-text-dim); }
.cq-field { display: flex; flex-direction: column; gap: 3px; font-size: 0.75rem; color: var(--su-text-dim); }
.cq-field input, .cq-field select, .cq-row input, .cq-row select { min-height: 34px; padding: 4px 8px; border: 1px solid var(--su-border); border-radius: 8px; background: var(--su-panel); color: var(--su-text); }
.cq-row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.cq-row input:not([type='checkbox']) { flex: 1; min-width: 110px; }
.cq-chk { display: flex; align-items: center; gap: 4px; font-size: 0.75rem; }
.cq-money { display: flex; gap: 16px; }
.cq-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.cq-list li { display: flex; align-items: center; gap: 6px; }
.cq-list li span:nth-child(2) { flex: 1; }
.cq-list .done { text-decoration: line-through; color: var(--su-text-faint); }
.cq-btn { min-height: 32px; padding: 0 12px; border: none; border-radius: 999px; background: rgba(118, 118, 128, 0.12); color: var(--su-text); font-weight: 600; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; font-size: 0.78rem; }
.cq-primary { min-height: 36px; border: none; border-radius: 999px; background: #007aff; color: #fff; font-weight: 600; cursor: pointer; }
.cq-link { align-self: flex-start; border: none; background: none; color: #007aff; cursor: pointer; padding: 0; font-size: 0.75rem; }
.cq-dim { color: var(--su-text-dim); }
.cq-red { color: #d70015; font-weight: 600; }
.cq-green { color: #248a3d; }
.cq-ok { color: #248a3d; font-size: 0.75rem; }
.cq-err { color: var(--su-danger); }
</style>
