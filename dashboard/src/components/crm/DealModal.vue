<!-- Trabajo del CRM: crear o editar (etapa, precio, proyecto), con sus cobros
     y señas, seguimientos e historial de contacto. -->
<template>
  <KDrawer :open="true" :title="isNew ? 'Nuevo trabajo' : form.title || 'Trabajo'" :subtitle="isNew ? 'Se suma al embudo de ventas' : clientName" icon="crm" width="620px" @update:open="!$event && $emit('close')">
    <p v-if="error" class="k-msg error" style="margin: 0"><KIcon name="alert" />{{ error }}</p>

    <nav v-if="!isNew" class="k-tabs" style="margin: 0">
      <button v-for="t in TABS" :key="t.k" class="k-tab" :class="{ on: tab === t.k }" @click="tab = t.k">
        <KIcon :name="t.i" :size="15" />{{ t.l }}<span v-if="t.n" class="k-badge">{{ t.n() }}</span>
      </button>
    </nav>

    <!-- Datos -->
    <template v-if="tab === 'data'">
      <label class="k-field">Trabajo<input v-model="form.title" class="k-input" placeholder="Ej. Cocina completa, placard dormitorio" /></label>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label class="k-field">Cliente
          <select v-model="form.client_id" class="k-input" :disabled="!isNew"><option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option></select>
        </label>
        <label class="k-field">Etapa
          <select v-model="form.stage" class="k-input"><option v-for="s in STAGES" :key="s.key" :value="s.key">{{ s.label }}</option></select>
        </label>
        <label class="k-field">Precio del trabajo
          <span class="flex gap-2"><input v-model.number="form.amount" type="number" min="0" step="1000" class="k-input" /><select v-model="form.currency" class="k-input w-24"><option>Gs</option><option>USD</option></select></span>
        </label>
        <label class="k-field">Entrega estimada<input v-model="form.expected_date" type="date" class="k-input" /></label>
      </div>
      <label class="k-field">Proyecto del diseñador (opcional)
        <select v-model="form.project_id" class="k-input"><option :value="null">— Sin proyecto —</option><option v-for="p in clientProjects" :key="p.id" :value="p.id">{{ p.name }}</option></select>
      </label>
      <label v-if="form.stage === 'perdido'" class="k-field">¿Por qué se perdió?<input v-model="form.lost_reason" class="k-input" placeholder="Ej. eligió otro proveedor, precio, lo postergó" /></label>
      <label class="k-field">Notas<textarea v-model="form.notes" rows="3" class="k-input" /></label>
    </template>

    <!-- Cobros -->
    <template v-else-if="tab === 'pay'">
      <div class="grid grid-cols-3 gap-2 text-center">
        <div class="k-mini"><span>Precio</span><b>{{ fmtMoney(form.amount, form.currency) }}</b></div>
        <div class="k-mini"><span>Cobrado</span><b style="color: var(--k-ok)">{{ fmtMoney(paidTotal, form.currency) }}</b></div>
        <div class="k-mini"><span>Saldo</span><b :style="{ color: balance > 0 ? 'var(--k-danger)' : 'var(--k-ok)' }">{{ fmtMoney(balance, form.currency) }}</b></div>
      </div>
      <form class="grid gap-2 rounded-xl p-3" style="border: 1px dashed var(--k-line-strong)" @submit.prevent="addPayment">
        <div class="grid grid-cols-2 gap-2">
          <input v-model.number="pay.amount" type="number" min="1" step="1000" placeholder="Monto" class="k-input" required />
          <input v-model="pay.paid_on" type="date" class="k-input" />
          <select v-model="pay.method" class="k-input"><option value="efectivo">Efectivo</option><option value="transferencia">Transferencia</option><option value="tarjeta">Tarjeta</option><option value="otro">Otro</option></select>
          <label class="k-switch"><input v-model="pay.is_deposit" type="checkbox" /><span></span>Es seña</label>
        </div>
        <button class="k-btn-primary" type="submit"><KIcon name="plus" :size="16" />Registrar cobro</button>
      </form>
      <ul class="k-list">
        <li v-for="p in payments" :key="p.id">
          <span class="k-list-ico" style="color: var(--k-ok); background: var(--k-ok-soft)"><KIcon name="money" :size="16" /></span>
          <span class="min-w-0 flex-1"><b>{{ fmtMoney(p.amount, form.currency) }}</b> <span v-if="p.is_deposit" class="k-badge info">Seña</span><span class="k-sub">{{ fmtDate(p.paid_on) }}{{ p.method ? ` · ${p.method}` : '' }}</span></span>
          <button class="k-icon-btn danger" title="Borrar cobro" aria-label="Borrar cobro" @click="delPayment(p)"><KIcon name="trash" /></button>
        </li>
        <li v-if="!payments.length" class="k-sub">Todavía no se cobró nada.</li>
      </ul>
    </template>

    <!-- Seguimientos -->
    <template v-else-if="tab === 'fu'">
      <form class="flex flex-wrap gap-2" @submit.prevent="addFollowup">
        <input v-model="fu.title" placeholder="Ej. Llamar para confirmar medidas" class="k-input min-w-[200px] flex-1" required />
        <input v-model="fu.due_on" type="date" class="k-input w-auto" required />
        <button class="k-btn-primary" type="submit" aria-label="Agregar seguimiento"><KIcon name="plus" :size="16" /></button>
      </form>
      <ul class="k-list">
        <li v-for="f in followups" :key="f.id">
          <button class="k-check" :class="{ on: f.done }" :aria-label="f.done ? 'Marcar pendiente' : 'Marcar hecho'" @click="toggleFollowup(f)"><KIcon v-if="f.done" name="check" :size="14" /></button>
          <span class="min-w-0 flex-1" :style="f.done ? 'text-decoration: line-through; opacity: .5' : ''">{{ f.title }}</span>
          <span class="k-badge" :class="!f.done && f.due_on < today ? 'danger' : ''">{{ fmtDate(f.due_on) }}</span>
          <button class="k-icon-btn danger" title="Borrar" aria-label="Borrar seguimiento" @click="delFollowup(f)"><KIcon name="trash" /></button>
        </li>
        <li v-if="!followups.length" class="k-sub">Sin seguimientos.</li>
      </ul>
    </template>

    <!-- Historial -->
    <template v-else>
      <form class="flex flex-wrap gap-2" @submit.prevent="addActivity">
        <select v-model="act.kind" class="k-input w-auto"><option v-for="k in ACTIVITY_KINDS" :key="k.key" :value="k.key">{{ k.label }}</option></select>
        <input v-model="act.note" placeholder="Qué se habló / qué pasó" class="k-input min-w-[180px] flex-1" />
        <button class="k-btn-primary" type="submit" aria-label="Registrar"><KIcon name="plus" :size="16" /></button>
      </form>
      <ul class="k-list">
        <li v-for="a in activities" :key="a.id">
          <span class="k-list-ico"><KIcon :name="KIND_BY_KEY[a.kind]?.kicon || 'note'" :size="16" /></span>
          <span class="min-w-0 flex-1"><span class="block">{{ a.note || KIND_BY_KEY[a.kind]?.label }}</span><span class="k-sub">{{ KIND_BY_KEY[a.kind]?.label }} · {{ new Date(a.happened_at).toLocaleString('es-PY', { dateStyle: 'medium', timeStyle: 'short' }) }}</span></span>
          <button class="k-icon-btn danger" title="Borrar" aria-label="Borrar registro" @click="delActivity(a)"><KIcon name="trash" /></button>
        </li>
        <li v-if="!activities.length" class="k-sub">Sin registros todavía.</li>
      </ul>
    </template>

    <template #footer>
      <button v-if="!isNew" class="k-btn-danger mr-auto" @click="remove"><KIcon name="trash" :size="16" />Eliminar</button>
      <button class="k-btn-ghost" @click="$emit('close')">{{ tab === 'data' ? 'Cancelar' : 'Cerrar' }}</button>
      <button v-if="tab === 'data'" class="k-btn-primary" :disabled="saving" @click="save"><KIcon name="check" :size="16" />{{ saving ? 'Guardando…' : isNew ? 'Crear trabajo' : 'Guardar cambios' }}</button>
    </template>
  </KDrawer>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import { useAuthStore } from '../../stores/auth'
import KDrawer from '../ui/KDrawer.vue'
import KIcon from '../ui/KIcon.vue'
import { confirmDialog } from '../ui/confirm.js'
import { STAGES, ACTIVITY_KINDS, KIND_BY_KEY, fmtMoney, fmtDate, todayISO } from '../../utils/crm'

const props = defineProps({
  deal: { type: Object, default: null }, // null = nuevo
  clients: { type: Array, default: () => [] },
  projects: { type: Array, default: () => [] },
  presetClientId: { type: String, default: null },
  presetStage: { type: String, default: 'contacto' }
})
const emit = defineEmits(['close', 'saved', 'deleted'])
const auth = useAuthStore()
const H = () => ({ headers: auth.authHeader })
const today = todayISO()

const isNew = computed(() => !props.deal?.id)
const tab = ref('data')
const TABS = [
  { k: 'data', l: 'Datos', i: 'edit' },
  { k: 'pay', l: 'Cobros', i: 'money', n: () => payments.value.length },
  { k: 'fu', l: 'Seguimientos', i: 'calendar', n: () => followups.value.filter((f) => !f.done).length },
  { k: 'act', l: 'Historial', i: 'history', n: () => activities.value.length }
]
const clientName = computed(() => props.clients.find((c) => c.id === (props.deal?.client_id || props.presetClientId))?.name || props.deal?.client_name || '')
const form = ref({
  title: props.deal?.title || '',
  client_id: props.deal?.client_id || props.presetClientId || props.clients[0]?.id || null,
  stage: props.deal?.stage || props.presetStage,
  amount: Number(props.deal?.amount || 0),
  currency: props.deal?.currency || 'Gs',
  expected_date: props.deal?.expected_date || null,
  project_id: props.deal?.project_id || null,
  lost_reason: props.deal?.lost_reason || '',
  notes: props.deal?.notes || ''
})
const clientProjects = computed(() => {
  const own = props.projects.filter((p) => p.client_id === form.value.client_id)
  return own.length ? own : props.projects
})
const error = ref('')
const saving = ref(false)
const payments = ref([])
const followups = ref([])
const activities = ref([])
const pay = ref({ amount: null, paid_on: today, method: 'efectivo', is_deposit: false })
const fu = ref({ title: '', due_on: today })
const act = ref({ kind: 'llamada', note: '' })
const paidTotal = computed(() => payments.value.reduce((s, p) => s + Number(p.amount), 0))
const balance = computed(() => Math.max(0, Number(form.value.amount || 0) - paidTotal.value))
const errMsg = (e, fallback) => { const d = e.response?.data?.detail; return (Array.isArray(d) ? d[0]?.msg : d?.message || d) || fallback }

async function loadExtras() {
  if (isNew.value) return
  const id = props.deal.id
  const [p, f, a] = await Promise.all([
    axios.get(`/api/v1/crm/deals/${id}/payments`, H()),
    axios.get('/api/v1/crm/followups', { ...H(), params: { deal_id: id, status: 'all' } }),
    axios.get('/api/v1/crm/activities', { ...H(), params: { deal_id: id } })
  ])
  payments.value = p.data
  followups.value = f.data
  activities.value = a.data
}

async function save() {
  error.value = ''
  if (!form.value.title.trim()) { error.value = 'Ponele un nombre al trabajo'; return }
  if (!form.value.client_id) { error.value = 'Elegí un cliente'; return }
  saving.value = true
  try {
    const body = { ...form.value, amount: Number(form.value.amount) || 0, expected_date: form.value.expected_date || null }
    const { data } = isNew.value
      ? await axios.post('/api/v1/crm/deals', body, H())
      : await axios.put(`/api/v1/crm/deals/${props.deal.id}`, body, H())
    emit('saved', data)
  } catch (e) {
    error.value = errMsg(e, 'No se pudo guardar')
  } finally {
    saving.value = false
  }
}
async function remove() {
  if (!(await confirmDialog('Se borra el trabajo con sus cobros, seguimientos e historial.', { title: '¿Eliminar el trabajo?', danger: true }))) return
  await axios.delete(`/api/v1/crm/deals/${props.deal.id}`, H())
  emit('deleted', props.deal.id)
}
async function addPayment() {
  try {
    await axios.post(`/api/v1/crm/deals/${props.deal.id}/payments`, pay.value, H())
    pay.value = { amount: null, paid_on: today, method: pay.value.method, is_deposit: false }
    await loadExtras()
  } catch (e) { error.value = errMsg(e, 'No se pudo registrar el cobro') }
}
async function delPayment(p) {
  if (!(await confirmDialog(`Se borra el cobro de ${fmtMoney(p.amount, form.value.currency)}.`, { title: '¿Borrar el cobro?', danger: true, okLabel: 'Borrar' }))) return
  await axios.delete(`/api/v1/crm/payments/${p.id}`, H())
  await loadExtras()
}
async function addFollowup() {
  try {
    await axios.post('/api/v1/crm/followups', { ...fu.value, client_id: form.value.client_id, deal_id: props.deal.id }, H())
    fu.value = { title: '', due_on: today }
    await loadExtras()
  } catch (e) { error.value = errMsg(e, 'No se pudo agregar') }
}
async function toggleFollowup(f) {
  await axios.put(`/api/v1/crm/followups/${f.id}`, { done: !f.done }, H())
  await loadExtras()
}
async function delFollowup(f) {
  await axios.delete(`/api/v1/crm/followups/${f.id}`, H())
  await loadExtras()
}
async function addActivity() {
  try {
    await axios.post('/api/v1/crm/activities', { ...act.value, client_id: form.value.client_id, deal_id: props.deal.id }, H())
    act.value = { kind: act.value.kind, note: '' }
    await loadExtras()
  } catch (e) { error.value = errMsg(e, 'No se pudo registrar') }
}
async function delActivity(a) {
  await axios.delete(`/api/v1/crm/activities/${a.id}`, H())
  await loadExtras()
}

onMounted(loadExtras)
</script>

<style scoped>
.k-mini { padding: 10px 6px; border-radius: 12px; background: #faf8f6; }
.k-mini span { display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--k-faint); }
.k-mini b { display: block; margin-top: 2px; font-size: 0.92rem; }
</style>
