<!-- CRM (planes con crm_enabled): resumen, embudo de ventas por etapas (arrastrar
     entre columnas), seguimientos (vencidos/hoy/próximos) y cobros pendientes.
     Sin CRM en el plan: aviso para subir de nivel. -->
<template>
  <UserLayout>
    <KPageHeader title="CRM" subtitle="Tus ventas, seguimientos y cobros en un solo lugar" icon="crm">
      <button v-if="access?.enabled" class="k-btn-ghost" @click="load"><KIcon name="refresh" :size="16" />Actualizar</button>
      <button v-if="access?.enabled" class="k-btn-primary" :disabled="!clients.length" @click="openNew()"><KIcon name="plus" :size="16" />Nuevo trabajo</button>
    </KPageHeader>

    <template v-if="access && !access.enabled">
      <UpgradeBanner :plans="access.upgrade_plans" />
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div v-for="f in FEATURES" :key="f.t" class="k-card k-card-pad">
          <span class="k-list-ico" style="width: 42px; height: 42px"><KIcon :name="f.i" :size="20" /></span>
          <p class="mt-3 font-extrabold">{{ f.t }}</p><p class="mt-1 text-sm" style="color: var(--k-dim)">{{ f.d }}</p>
        </div>
      </div>
    </template>

    <template v-else-if="access?.enabled">
      <p v-if="msg" class="k-msg error"><KIcon name="alert" />{{ msg }}</p>
      <p v-if="!clients.length" class="k-msg"><KIcon name="info" />Primero cargá un cliente en&nbsp;<router-link :to="{ name: 'my-clients', query: { nuevo: '1' } }" class="k-link">Clientes</router-link>&nbsp;para registrar trabajos.</p>

      <div v-if="summary" class="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-5">
        <StatCard icon="pipeline" label="En negociación" :value="fmtShort(summary.open_amount)" hint="Guaraníes" @click="tab = 'pipeline'" class="cursor-pointer" />
        <StatCard icon="alert" label="Por cobrar" :value="fmtShort(summary.receivable)" tone="danger" hint="Saldo de trabajos aprobados" @click="tab = 'payments'" class="cursor-pointer" />
        <StatCard icon="money" label="Cobrado este mes" :value="fmtShort(summary.collected_month)" tone="ok" />
        <StatCard icon="calendar" label="Seguimientos" :value="`${summary.followups_overdue} · ${summary.followups_today}`" :tone="summary.followups_overdue ? 'danger' : 'info'" hint="vencidos · hoy" @click="tab = 'followups'" class="cursor-pointer" />
        <StatCard icon="chart" label="Ganados" :value="summary.win_rate == null ? '—' : summary.win_rate + '%'" tone="warn" hint="De los trabajos cerrados" />
      </div>

      <nav class="k-tabs">
        <button v-for="t in TABS" :key="t.k" class="k-tab" :class="{ on: tab === t.k }" @click="tab = t.k">
          <KIcon :name="t.i" :size="16" />{{ t.l }}
          <span v-if="t.k === 'followups' && summary?.followups_overdue" class="k-badge danger">{{ summary.followups_overdue }}</span>
        </button>
      </nav>

      <!-- Embudo -->
      <template v-if="tab === 'pipeline'">
        <div class="k-toolbar">
          <label class="k-search"><KIcon name="search" :size="17" /><input v-model="q" class="k-input" placeholder="Buscar trabajo o cliente" /></label>
          <label class="k-switch"><input v-model="showLost" type="checkbox" /><span></span>Mostrar perdidos</label>
        </div>
        <div class="k-board">
          <div v-for="s in visibleStages" :key="s.key" class="k-col" :class="{ over: dragOver === s.key }" :style="{ '--c': s.color }"
            @dragover.prevent="dragOver = s.key" @dragleave="dragOver = null" @drop.prevent="onDrop(s.key, null)">
            <header class="k-col-head">
              <span class="flex min-w-0 items-center gap-2"><span class="k-col-dot"></span><b class="truncate">{{ s.label }}</b></span>
              <span class="k-badge">{{ byStage[s.key].length }}</span>
            </header>
            <p class="k-col-total">{{ fmtShort(stageTotal(s.key)) }} Gs</p>
            <div class="flex min-h-[60px] flex-1 flex-col gap-2">
              <article v-for="d in byStage[s.key]" :key="d.id" draggable="true" class="k-deal" :class="{ dragging: dragId === d.id }"
                @dragstart="dragId = d.id" @dragend="dragId = null; dragOver = null"
                @drop.prevent.stop="onDrop(s.key, d.id)" @click="openDeal(d)">
                <p class="font-bold leading-tight">{{ d.title }}</p>
                <p class="k-sub mt-0.5 flex items-center gap-1"><KIcon name="client" :size="12" />{{ d.client_name }}</p>
                <div class="mt-2 flex items-center justify-between gap-2">
                  <b class="text-sm">{{ fmtMoney(d.amount, d.currency) }}</b>
                  <span v-if="d.next_followup" class="k-badge" :class="d.next_followup < today ? 'danger' : d.next_followup === today ? 'warn' : ''"><KIcon name="clock" :size="11" />{{ d.next_followup === today ? 'Hoy' : fmtDate(d.next_followup) }}</span>
                </div>
                <div v-if="Number(d.amount) > 0 && Number(d.paid) > 0" class="k-deal-bar" :title="`Cobrado ${fmtMoney(d.paid, d.currency)}`"><span :style="{ width: Math.min(100, (d.paid / d.amount) * 100) + '%' }"></span></div>
                <select class="k-input k-input-sm mt-2 w-full md:hidden" :value="d.stage" aria-label="Mover a etapa" @click.stop @change="moveTo(d, $event.target.value)">
                  <option v-for="o in STAGES" :key="o.key" :value="o.key">{{ o.label }}</option>
                </select>
              </article>
              <button v-if="clients.length" class="k-col-add" @click="openNew(s.key)"><KIcon name="plus" :size="14" />Agregar</button>
            </div>
          </div>
        </div>
      </template>

      <!-- Seguimientos -->
      <div v-else-if="tab === 'followups'" class="grid gap-4">
        <form class="k-card k-card-pad flex flex-wrap items-end gap-3" @submit.prevent="addFollowup">
          <label class="k-field">Cliente
            <select v-model="newFu.client_id" class="k-input w-52" required><option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option></select>
          </label>
          <label class="k-field min-w-[200px] flex-1">Qué hay que hacer<input v-model="newFu.title" class="k-input" placeholder="Ej. Llamar para pasar presupuesto" required /></label>
          <label class="k-field">Fecha<input v-model="newFu.due_on" type="date" class="k-input" required /></label>
          <button class="k-btn-primary" type="submit"><KIcon name="plus" :size="16" />Agregar</button>
        </form>
        <div class="grid gap-4 lg:grid-cols-3">
          <section v-for="g in followupGroups" :key="g.key" class="k-card k-card-pad">
            <h3 class="k-sec mb-3" :style="g.key === 'overdue' && g.items.length ? 'color: var(--k-danger)' : ''"><KIcon :name="g.icon" />{{ g.label }} <span class="k-badge" :class="g.key === 'overdue' && g.items.length ? 'danger' : ''">{{ g.items.length }}</span></h3>
            <ul class="k-list">
              <li v-for="f in g.items" :key="f.id">
                <button class="k-check" :class="{ on: f.done }" aria-label="Marcar hecho" @click="toggleFu(f)"><KIcon v-if="f.done" name="check" :size="14" /></button>
                <span class="min-w-0 flex-1">
                  <span class="block">{{ f.title }}</span>
                  <router-link :to="{ name: 'my-client-detail', params: { id: f.client_id } }" class="k-sub hover:underline">{{ f.client_name }} · {{ fmtDate(f.due_on) }}</router-link>
                </span>
                <a v-if="f.client_phone" :href="waLink(f.client_phone)" target="_blank" rel="noopener" class="k-icon-btn ok" title="WhatsApp" aria-label="WhatsApp"><KIcon name="whatsapp" /></a>
                <button class="k-icon-btn danger" title="Borrar" aria-label="Borrar seguimiento" @click="delFu(f)"><KIcon name="trash" /></button>
              </li>
              <li v-if="!g.items.length" class="k-sub">{{ g.key === 'overdue' ? '¡Nada vencido!' : 'Nada por acá.' }}</li>
            </ul>
          </section>
        </div>
      </div>

      <!-- Cobros -->
      <div v-else-if="tab === 'payments'" class="k-card k-table-wrap">
        <table class="k-table k-table-cards">
          <thead><tr><th class="k-th">Trabajo</th><th class="k-th">Etapa</th><th class="k-th text-right">Precio</th><th class="k-th text-right">Cobrado</th><th class="k-th text-right">Saldo</th><th class="k-th text-right">Acciones</th></tr></thead>
          <tbody>
            <tr v-for="d in receivables" :key="d.id">
              <td class="k-td k-cell-main"><span class="min-w-0"><b class="block truncate">{{ d.title }}</b><span class="k-sub">{{ d.client_name }}</span></span></td>
              <td class="k-td" data-label="Etapa"><span class="k-badge" :style="{ background: STAGE_BY_KEY[d.stage]?.color + '1f', color: STAGE_BY_KEY[d.stage]?.color }">{{ STAGE_BY_KEY[d.stage]?.label }}</span></td>
              <td class="k-td text-right" data-label="Precio">{{ fmtMoney(d.amount, d.currency) }}</td>
              <td class="k-td text-right" data-label="Cobrado" style="color: var(--k-ok)">{{ fmtMoney(d.paid, d.currency) }}</td>
              <td class="k-td text-right font-bold" data-label="Saldo" :style="{ color: Number(d.balance) > 0 ? 'var(--k-danger)' : 'var(--k-ok)' }">{{ fmtMoney(d.balance, d.currency) }}</td>
              <td class="k-td"><div class="k-actions"><button class="k-icon-btn ok" title="Registrar cobro" aria-label="Registrar cobro" @click="openDeal(d)"><KIcon name="money" /></button></div></td>
            </tr>
          </tbody>
        </table>
        <div v-if="!receivables.length" class="k-empty"><KIcon name="money" :size="32" />No hay trabajos aprobados todavía.</div>
      </div>
    </template>

    <DealModal v-if="modal" :deal="modal.deal" :clients="clients" :projects="projects" :preset-stage="modal.stage"
      @close="modal = null" @saved="onSaved" @deleted="onSaved" />
  </UserLayout>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import axios from 'axios'
import UserLayout from '../../layouts/UserLayout.vue'
import UpgradeBanner from '../../components/crm/UpgradeBanner.vue'
import DealModal from '../../components/crm/DealModal.vue'
import StatCard from '../../components/StatCard.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { norm } from '../../utils/format.js'
import { useAuthStore } from '../../stores/auth'
import { STAGES, STAGE_BY_KEY, fmtMoney, fmtDate, todayISO, waLink, fetchCrmAccess } from '../../utils/crm'

const auth = useAuthStore()
const H = () => ({ headers: auth.authHeader })
const today = todayISO()
const TABS = [{ k: 'pipeline', l: 'Embudo de ventas', i: 'pipeline' }, { k: 'followups', l: 'Seguimientos', i: 'calendar' }, { k: 'payments', l: 'Cobros', i: 'money' }]
const FEATURES = [
  { i: 'pipeline', t: 'Embudo de ventas', d: 'Cada trabajo por etapa: presupuestado, aprobado, en producción, instalado, cobrado.' },
  { i: 'calendar', t: 'Seguimientos', d: 'Recordatorios con fecha: llamar, medir, mandar el presupuesto.' },
  { i: 'whatsapp', t: 'Historial de contacto', d: 'Llamadas, WhatsApp y visitas de cada cliente, con fecha.' },
  { i: 'money', t: 'Cobros y señas', d: 'Seña, pagos y saldo pendiente de cada trabajo.' }
]

const route = useRoute()
const router = useRouter()
const q = ref('')
const access = ref(null)
const tab = ref('pipeline')
const deals = ref([])
const clients = ref([])
const projects = ref([])
const followups = ref([])
const summary = ref(null)
const msg = ref('')
const modal = ref(null)
const dragId = ref(null)
const dragOver = ref(null)
const showLost = ref(false)
const newFu = ref({ client_id: null, title: '', due_on: today })

const visibleStages = computed(() => STAGES.filter((s) => s.key !== 'perdido' || showLost.value))
const byStage = computed(() => {
  const out = Object.fromEntries(STAGES.map((s) => [s.key, []]))
  const t = norm(q.value)
  for (const d of [...deals.value].sort((a, b) => a.position - b.position)) {
    if (!t || norm(`${d.title} ${d.client_name}`).includes(t)) out[d.stage]?.push(d)
  }
  return out
})
const stageTotal = (k) => byStage.value[k].reduce((s, d) => s + Number(d.amount), 0)
const fmtShort = (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('es-PY', { maximumFractionDigits: 1 })} M` : Math.round(n).toLocaleString('es-PY'))
const receivables = computed(() => deals.value
  .filter((d) => ['aprobado', 'produccion', 'instalado', 'cobrado'].includes(d.stage))
  .sort((a, b) => Number(b.balance) - Number(a.balance)))
const followupGroups = computed(() => {
  const open = followups.value.filter((f) => !f.done)
  return [
    { key: 'overdue', icon: 'alert', label: 'Vencidos', items: open.filter((f) => f.due_on < today) },
    { key: 'today', icon: 'clock', label: 'Hoy', items: open.filter((f) => f.due_on === today) },
    { key: 'next', icon: 'calendar', label: 'Próximos', items: open.filter((f) => f.due_on > today) }
  ]
})

async function load() {
  const [d, c, p, f, s] = await Promise.all([
    axios.get('/api/v1/crm/deals', H()),
    axios.get('/api/v1/clients/', H()),
    axios.get('/api/v1/projects/', H()),
    axios.get('/api/v1/crm/followups', { ...H(), params: { status: 'open' } }),
    axios.get('/api/v1/crm/summary', H())
  ])
  deals.value = d.data
  clients.value = c.data
  projects.value = p.data
  followups.value = f.data
  summary.value = s.data
  if (!newFu.value.client_id) newFu.value.client_id = clients.value[0]?.id || null
}

function openNew(stage = 'contacto') { modal.value = { deal: null, stage } }
function openDeal(d) { modal.value = { deal: d, stage: d.stage } }
async function onSaved() { modal.value = null; await load() }

// Arrastrar: soltar en una columna (al final) o sobre una tarjeta (antes de ella).
async function onDrop(stage, beforeId) {
  const id = dragId.value
  dragOver.value = null
  dragId.value = null
  if (!id || id === beforeId) return
  const ids = byStage.value[stage].map((d) => d.id).filter((x) => x !== id)
  const at = beforeId ? ids.indexOf(beforeId) : -1
  ids.splice(at < 0 ? ids.length : at, 0, id)
  await reorder(stage, ids, id)
}
async function moveTo(d, stage) {
  const ids = [...byStage.value[stage].map((x) => x.id), d.id]
  await reorder(stage, ids, d.id)
}
async function reorder(stage, ids, movedId) {
  const moved = deals.value.find((x) => x.id === movedId)
  if (moved) moved.stage = stage // respuesta inmediata en pantalla
  ids.forEach((x, i) => { const dd = deals.value.find((y) => y.id === x); if (dd) dd.position = i + 1 })
  try {
    await axios.post('/api/v1/crm/deals/reorder', { stage, ids }, H())
  } catch (e) {
    msg.value = e.response?.data?.detail || 'No se pudo mover'
  }
  await load()
}

async function addFollowup() {
  await axios.post('/api/v1/crm/followups', newFu.value, H())
  newFu.value = { ...newFu.value, title: '', due_on: today }
  await load()
}
async function toggleFu(f) { await axios.put(`/api/v1/crm/followups/${f.id}`, { done: !f.done }, H()); await load() }
async function delFu(f) { await axios.delete(`/api/v1/crm/followups/${f.id}`, H()); await load() }

onMounted(async () => {
  access.value = await fetchCrmAccess(auth.authHeader)
  if (access.value.enabled) {
    await load()
    // Acceso rápido "Nuevo trabajo (CRM)".
    if (route.query.nuevo && clients.value.length) openNew()
  }
  if (route.query.nuevo) router.replace({ query: { ...route.query, nuevo: undefined } })
})
</script>

<style scoped>
.k-board { display: flex; gap: 12px; overflow-x: auto; padding-bottom: 12px; scroll-snap-type: x proximity; }
.k-col { display: flex; flex-direction: column; flex: 0 0 272px; padding: 10px; border-radius: var(--k-radius); background: #efece8; border-top: 3px solid var(--c); scroll-snap-align: start; transition: background 0.15s, box-shadow 0.15s; }
.k-col.over { background: color-mix(in srgb, var(--c) 12%, #efece8); box-shadow: inset 0 0 0 2px var(--c); }
.k-col-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 2px 4px; font-size: 0.88rem; }
.k-col-dot { flex: none; width: 10px; height: 10px; border-radius: 50%; background: var(--c); }
.k-col-total { margin: 2px 4px 10px; font-size: 0.75rem; font-weight: 700; color: var(--k-faint); }
.k-deal { cursor: grab; padding: 12px; border-radius: 12px; background: var(--k-surface); border: 1px solid var(--k-line); box-shadow: 0 1px 2px rgba(26, 26, 26, 0.05); font-size: 0.88rem; transition: transform 0.15s, box-shadow 0.15s, border-color 0.15s; }
.k-deal:hover { transform: translateY(-1px); border-color: color-mix(in srgb, var(--c) 45%, transparent); box-shadow: 0 8px 18px -10px rgba(26, 26, 26, 0.3); }
.k-deal.dragging { opacity: 0.45; }
.k-deal-bar { margin-top: 8px; height: 4px; border-radius: 4px; background: #eee9e4; overflow: hidden; }
.k-deal-bar span { display: block; height: 100%; background: var(--k-ok); }
.k-col-add { display: flex; align-items: center; justify-content: center; gap: 6px; padding: 8px; border-radius: 10px; border: 1px dashed var(--k-line-strong); font-size: 0.8rem; font-weight: 700; color: var(--k-dim); }
.k-col-add:hover { border-color: var(--c); color: var(--k-text); background: var(--k-surface); }
</style>
