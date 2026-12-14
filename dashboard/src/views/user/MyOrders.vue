<!-- Mis pedidos: lo que el taller les mandó a los proveedores aliados (Maveq S.A. u
     otros) desde el editor (Exportar → Enviar pedido a proveedor), con su estado,
     la cotización y la nota del proveedor. Se puede cancelar mientras no empezó. -->
<template>
  <UserLayout>
    <KPageHeader title="Pedidos" subtitle="Cortes, cantos y mecanizado enviados a proveedores aliados" icon="truck">
      <button class="k-btn-ghost" @click="load"><KIcon name="refresh" :size="16" />Actualizar</button>
    </KPageHeader>
    <p class="k-msg"><KIcon name="info" />Los pedidos se envían desde el editor: <b>&nbsp;Exportar → Enviar pedido a proveedor</b>. Te avisamos por correo cuando cambian de estado.</p>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>

    <nav class="k-tabs">
      <button v-for="t in TABS" :key="t.k" class="k-tab" :class="{ on: tab === t.k }" @click="tab = t.k">
        <KIcon :name="t.i" :size="16" />{{ t.l }}<span class="k-badge">{{ count(t.k) }}</span>
      </button>
    </nav>
    <div class="k-toolbar">
      <label class="k-search"><KIcon name="search" :size="17" /><input v-model="q" class="k-input" placeholder="Buscar por proyecto, N° o proveedor" /></label>
    </div>

    <div class="grid gap-4 xl:grid-cols-2">
      <article v-for="o in filtered" :key="o.id" class="k-card k-card-pad">
        <header class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="k-sub font-bold uppercase tracking-wide">N° {{ o.number }} · {{ o.partner.name }}</p>
            <p class="truncate text-lg font-extrabold">{{ o.project_name }}</p>
            <p class="k-sub flex items-center gap-1"><KIcon :name="o.delivery === 'envio' ? 'truck' : 'building'" :size="13" />{{ o.delivery === 'envio' ? `Envío a ${o.delivery_address}` : 'Retiro en el local' }} · {{ timeAgo(o.created_at) }}</p>
          </div>
          <span class="k-badge" :class="statusOf(o.status).tone"><KIcon :name="statusOf(o.status).icon" :size="12" />{{ o.status_label }}</span>
        </header>

        <ol v-if="o.status !== 'cancelado'" class="k-steps" :aria-label="`Estado: ${o.status_label}`">
          <li v-for="(s, i) in FLOW" :key="s" :class="{ done: i <= stepOf(o), now: i === stepOf(o) }" :title="statusOf(s).label"><span></span></li>
        </ol>

        <dl class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div class="k-mini"><dt>Piezas</dt><dd>{{ o.summary.pieces ?? '—' }}</dd></div>
          <div class="k-mini"><dt>Placas</dt><dd class="truncate" :title="o.summary.boards_text">{{ o.summary.boards_text || '—' }}</dd></div>
          <div class="k-mini"><dt>Bisagras</dt><dd>{{ o.summary.hinges || '—' }}</dd></div>
          <div class="k-mini"><dt>Cotización</dt><dd>{{ money(o.quote_amount, o.currency) }}</dd></div>
        </dl>

        <p v-if="o.supplier_note" class="k-note mt-3"><KIcon name="note" :size="16" /><span><b>{{ o.partner.name }}:</b> {{ o.supplier_note }}</span></p>

        <footer class="mt-3 flex flex-wrap items-center gap-1 border-t pt-3" style="border-color: var(--k-line)">
          <button v-if="o.has_csv" class="k-btn-ghost k-btn-sm" @click="file(o, 'csv')"><KIcon name="download" :size="14" />CSV de corte</button>
          <button v-if="o.has_pdf" class="k-btn-ghost k-btn-sm" @click="file(o, 'pdf')"><KIcon name="file" :size="14" />PDF</button>
          <span class="flex-1"></span>
          <button v-if="CANCELABLE.includes(o.status)" class="k-icon-btn danger" title="Cancelar pedido" aria-label="Cancelar pedido" @click="cancel(o)"><KIcon name="ban" /></button>
        </footer>
      </article>
    </div>
    <div v-if="loaded && !filtered.length" class="k-card k-empty"><KIcon name="truck" :size="32" />{{ orders.length ? 'No hay pedidos en esta vista.' : 'Todavía no mandaste pedidos.' }}</div>
  </UserLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import UserLayout from '../../layouts/UserLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'
import { statusOf, money, downloadOrderFile } from '../../utils/orders'
import { norm, timeAgo } from '../../utils/format.js'

const auth = useAuthStore()
const orders = ref([])
const loaded = ref(false)
const error = ref('')
const tab = ref('active')
const q = ref('')
const FLOW = ['enviado', 'recibido', 'cotizado', 'en_produccion', 'listo', 'entregado']
const CANCELABLE = ['enviado', 'recibido', 'cotizado']
const TABS = [
  { k: 'active', l: 'En curso', i: 'clock' },
  { k: 'done', l: 'Entregados', i: 'check' },
  { k: 'canceled', l: 'Cancelados', i: 'ban' },
  { k: 'all', l: 'Todos', i: 'layers' }
]
const inTab = (o, k) => k === 'all' || (k === 'done' ? o.status === 'entregado' : k === 'canceled' ? o.status === 'cancelado' : !['entregado', 'cancelado'].includes(o.status))
const count = (k) => orders.value.filter((o) => inTab(o, k)).length
const stepOf = (o) => FLOW.indexOf(o.status)
const filtered = computed(() => {
  const t = norm(q.value)
  return orders.value.filter((o) => inTab(o, tab.value) && (!t || norm(`${o.number} ${o.project_name} ${o.partner?.name}`).includes(t)))
})

async function load() {
  error.value = ''
  try {
    orders.value = (await axios.get('/api/v1/orders', { headers: auth.authHeader })).data
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudieron cargar los pedidos.'
  } finally {
    loaded.value = true
  }
}
const file = (o, kind) => downloadOrderFile(`/api/v1/orders/${o.id}/files/${kind}`, `pedido-${o.number}.${kind}`, auth.authHeader)
async function cancel(o) {
  if (!(await confirmDialog(`${o.partner.name} deja de procesar el pedido N° ${o.number}.`, { title: '¿Cancelar el pedido?', danger: true, okLabel: 'Cancelar pedido' }))) return
  try {
    Object.assign(o, (await axios.post(`/api/v1/orders/${o.id}/cancel`, null, { headers: auth.authHeader })).data)
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo cancelar.'
  }
}
onMounted(load)
</script>

<style scoped>
.k-steps { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; margin: 14px 0 0; padding: 0; list-style: none; }
.k-steps li span { display: block; height: 6px; border-radius: 6px; background: #eee9e4; transition: background 0.3s; }
.k-steps li.done span { background: var(--k-accent); }
.k-steps li.now span { box-shadow: 0 0 0 3px color-mix(in srgb, var(--k-accent) 22%, transparent); }
.k-mini { padding: 8px 10px; border-radius: 10px; background: #faf8f6; min-width: 0; }
.k-mini dt { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--k-faint); }
.k-mini dd { margin: 2px 0 0; font-weight: 800; font-size: 0.9rem; }
.k-note { display: flex; gap: 8px; padding: 10px 12px; border-radius: 12px; font-size: 0.88rem; background: var(--k-accent-soft); color: var(--k-accent-ink); }
.k-note .k-icon { flex: none; margin-top: 2px; }
</style>
