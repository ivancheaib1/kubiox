<!-- Clientes del proveedor: los talleres que le mandaron pedidos (solo esos). -->
<template>
  <SupplierLayout>
    <KPageHeader title="Clientes" subtitle="Los talleres que te mandaron pedidos, con tus notas y seguimientos" icon="client">
      <button class="k-btn-ghost" :disabled="!filtered.length" @click="exportCsv"><KIcon name="download" :size="16" />Exportar CSV</button>
    </KPageHeader>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>
    <div class="k-toolbar">
      <label class="k-search"><KIcon name="search" :size="17" /><input v-model="q" class="k-input" placeholder="Buscar taller, correo, ciudad o RUC" /></label>
      <select v-model="fTag" class="k-input w-auto" aria-label="Etiqueta"><option value="">Todas las etiquetas</option><option v-for="t in TAGS" :key="t.id" :value="t.id">{{ t.label }}</option></select>
      <label class="k-switch"><input v-model="onlyDue" type="checkbox" /><span></span>Para contactar</label>
      <span class="ml-auto text-sm" style="color: var(--k-faint)">{{ filtered.length }} de {{ clients.length }}</span>
    </div>
    <div class="k-card k-table-wrap">
      <table v-if="filtered.length" class="k-table k-table-cards">
        <thead><tr><th class="k-th">Taller</th><th class="k-th">Seguimiento</th><th class="k-th text-center">Pedidos</th><th class="k-th text-right">Cotizado</th><th class="k-th k-col-wide">Último</th><th class="k-th text-right">Acciones</th></tr></thead>
        <tbody>
          <tr v-for="c in filtered" :key="c.id">
            <td class="k-td k-cell-main cursor-pointer" @click="openCrm(c)"><span class="flex min-w-0 items-center gap-3"><span class="k-av">{{ initials(c.name) }}</span><span class="min-w-0"><b class="block truncate">{{ c.name }}</b><span class="k-sub truncate">{{ [c.email, c.ruc ? `RUC ${c.ruc}` : ''].filter(Boolean).join(' · ') }}</span></span></span></td>
            <td class="k-td" data-label="Seguimiento">
              <span class="flex flex-wrap gap-1">
                <span v-if="crmOf(c).tag" class="k-badge" :class="tagOf(crmOf(c).tag).tone">{{ tagOf(crmOf(c).tag).label }}</span>
                <span v-if="crmOf(c).next_contact" class="k-badge" :class="crmOf(c).next_contact < today ? 'danger' : crmOf(c).next_contact === today ? 'warn' : ''"><KIcon name="calendar" :size="12" />{{ crmOf(c).next_contact === today ? 'Hoy' : fmtDay(crmOf(c).next_contact) }}</span>
                <span v-if="!crmOf(c).tag && !crmOf(c).next_contact" class="k-sub">{{ c.city || '—' }}</span>
              </span>
            </td>
            <td class="k-td text-center" data-label="Pedidos"><span class="k-badge accent">{{ c.orders }}</span></td>
            <td class="k-td whitespace-nowrap text-right font-bold" data-label="Cotizado">{{ money(c.quoted_total) }}</td>
            <td class="k-td k-col-wide whitespace-nowrap" data-label="Último" style="color: var(--k-dim)">{{ timeAgo(c.last_order) }}</td>
            <td class="k-td">
              <div class="k-actions">
                <a v-if="c.phone" :href="waLink(c.phone)" target="_blank" rel="noopener" class="k-icon-btn ok" title="WhatsApp" aria-label="WhatsApp"><KIcon name="whatsapp" /></a>
                <a v-if="c.email" :href="`mailto:${c.email}`" class="k-icon-btn" title="Correo" aria-label="Correo"><KIcon name="mail" /></a>
                <router-link :to="{ name: 'supplier-orders', query: { cliente: c.id } }" class="k-icon-btn" title="Ver sus pedidos" aria-label="Ver sus pedidos"><KIcon name="cart" /></router-link>
                <button class="k-icon-btn" :class="{ ok: crmOf(c).notes }" title="Ficha, notas y seguimiento" aria-label="Ficha y notas" @click="openCrm(c)"><KIcon name="note" /></button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="k-empty"><KIcon name="client" :size="32" />{{ !loaded ? 'Cargando…' : clients.length ? 'Ningún taller coincide.' : 'Todavía no hay clientes: aparecen cuando un taller te manda su primer pedido.' }}</div>
    </div>
    <KDrawer v-model:open="drawer" :title="current?.name || ''" :subtitle="current ? [current.city, current.ruc ? `RUC ${current.ruc}` : ''].filter(Boolean).join(' · ') || current.email : ''" icon="client" width="560px">
      <template v-if="current">
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="k-mini"><span>Pedidos</span><b>{{ current.orders }}</b></div>
          <div class="k-mini"><span>Cotizado</span><b>{{ money(current.quoted_total) }}</b></div>
          <div class="k-mini"><span>Último</span><b>{{ timeAgo(current.last_order) }}</b></div>
        </div>
        <div class="flex flex-wrap gap-2">
          <a v-if="current.phone" :href="waLink(current.phone, `Hola ${current.name}`)" target="_blank" rel="noopener" class="k-btn-ghost k-btn-sm"><KIcon name="whatsapp" :size="14" />WhatsApp</a>
          <a v-if="current.email" :href="`mailto:${current.email}`" class="k-btn-ghost k-btn-sm"><KIcon name="mail" :size="14" />Correo</a>
          <router-link :to="{ name: 'supplier-orders', query: { cliente: current.id } }" class="k-btn-ghost k-btn-sm"><KIcon name="cart" :size="14" />Todos sus pedidos</router-link>
        </div>
        <div>
          <p class="k-label">Etiqueta</p>
          <div class="flex flex-wrap gap-2">
            <label v-for="t in [{ id: '', label: 'Sin etiqueta' }, ...TAGS]" :key="t.id" class="k-chip" :class="{ on: crmForm.tag === t.id }"><input v-model="crmForm.tag" type="radio" :value="t.id" />{{ t.label }}</label>
          </div>
        </div>
        <label class="k-field">Próximo contacto<input v-model="crmForm.next_contact" type="date" class="k-input w-auto" /></label>
        <label class="k-field">Notas internas (solo las ves vos)<textarea v-model="crmForm.notes" rows="5" class="k-input" placeholder="Ej: prefiere retirar los viernes; paga por transferencia; pedir confirmación de cantos"></textarea></label>
        <div>
          <p class="k-label">Últimos pedidos</p>
          <ul class="k-list">
            <li v-for="o in clientOrders" :key="o.id">
              <span class="k-av" style="width: 30px; height: 30px; font-size: 0.7rem">#{{ o.number }}</span>
              <router-link :to="{ name: 'supplier-order', params: { id: o.id } }" class="min-w-0 flex-1 hover:underline"><b class="block truncate">{{ o.project_name }}</b><span class="k-sub">{{ timeAgo(o.created_at) }} · {{ money(o.quote_amount, o.currency) }}</span></router-link>
              <span class="k-badge" :class="statusOf(o.status).tone">{{ o.status_label }}</span>
            </li>
            <li v-if="!clientOrders.length" class="k-sub">{{ loadingOrders ? 'Cargando…' : 'Sin pedidos.' }}</li>
          </ul>
        </div>
      </template>
      <template #footer>
        <button class="k-btn-ghost" @click="drawer = false">Cancelar</button>
        <button class="k-btn-primary" :disabled="savingCrm" @click="saveCrm"><KIcon name="check" :size="16" />{{ savingCrm ? 'Guardando…' : 'Guardar' }}</button>
      </template>
    </KDrawer>
  </SupplierLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import axios from 'axios'
import SupplierLayout from '../../layouts/SupplierLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { norm, initials, timeAgo, downloadCsv } from '../../utils/format.js'
import { waLink } from '../../utils/crm'
import { useAuthStore } from '../../stores/auth'
import { money, dateText, statusOf } from '../../utils/orders'
import KDrawer from '../../components/ui/KDrawer.vue'

const auth = useAuthStore()
const clients = ref([])
const loaded = ref(false)
const error = ref('')
const route = useRoute()
const q = ref(String(route.query.q || ''))
const TAGS = [{ id: 'frecuente', label: 'Frecuente', tone: 'ok' }, { id: 'nuevo', label: 'Nuevo', tone: 'info' }, { id: 'potencial', label: 'Potencial', tone: 'accent' }, { id: 'moroso', label: 'Pago atrasado', tone: 'danger' }, { id: 'inactivo', label: 'Inactivo', tone: '' }]
const tagOf = (id) => TAGS.find((t) => t.id === id) || { label: id, tone: '' }
const crm = ref({})
const crmOf = (c) => crm.value[c.id] || {}
const fTag = ref('')
const onlyDue = ref(false)
const d0 = new Date()
const today = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}`
const fmtDay = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('es-PY', { day: 'numeric', month: 'short' })
const filtered = computed(() => {
  const t = norm(q.value)
  return clients.value.filter((c) => (!t || norm([c.name, c.email, c.city, c.ruc, c.phone, crmOf(c).notes].join(' ')).includes(t)) &&
    (!fTag.value || crmOf(c).tag === fTag.value) && (!onlyDue.value || (crmOf(c).next_contact && crmOf(c).next_contact <= today)))
})
const drawer = ref(false)
const current = ref(null)
const crmForm = ref({ notes: '', tag: '', next_contact: '' })
const savingCrm = ref(false)
const clientOrders = ref([])
const loadingOrders = ref(false)
async function openCrm(c) {
  current.value = c
  const x = crmOf(c)
  crmForm.value = { notes: x.notes || '', tag: x.tag || '', next_contact: x.next_contact || '' }
  drawer.value = true
  clientOrders.value = []
  loadingOrders.value = true
  try {
    clientOrders.value = (await axios.get('/api/v1/supplier/orders', { headers: auth.authHeader, params: { owner_id: c.id } })).data.slice(0, 8)
  } catch { /* sin pedidos */ } finally { loadingOrders.value = false }
}
async function saveCrm() {
  savingCrm.value = true
  try {
    const { data } = await axios.put(`/api/v1/supplier/clients/${current.value.id}/crm`, { ...crmForm.value, next_contact: crmForm.value.next_contact || null }, { headers: auth.authHeader })
    crm.value = { ...crm.value, [current.value.id]: data }
    drawer.value = false
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo guardar.'
  } finally {
    savingCrm.value = false
  }
}
function exportCsv() {
  downloadCsv(`clientes-${new Date().toISOString().slice(0, 10)}.csv`, [['Taller', 'Correo', 'Teléfono', 'Ciudad', 'RUC', 'Pedidos', 'Cotizado', 'Último pedido', 'Etiqueta', 'Próximo contacto', 'Notas'],
    ...filtered.value.map((c) => [c.name, c.email, c.phone, c.city, c.ruc, c.orders, c.quoted_total, c.last_order, tagOf(crmOf(c).tag || '').label || '', crmOf(c).next_contact || '', crmOf(c).notes || ''])])
}
onMounted(async () => {
  try {
    const [c, m] = await Promise.all([
      axios.get('/api/v1/supplier/clients', { headers: auth.authHeader }),
      axios.get('/api/v1/supplier/crm', { headers: auth.authHeader }).catch(() => ({ data: {} }))
    ])
    clients.value = c.data
    crm.value = m.data || {}
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudieron cargar los clientes.'
  } finally {
    loaded.value = true
  }
})
</script>

<style scoped>
.k-mini { padding: 10px 6px; border-radius: 12px; background: #faf8f6; }
.k-mini span { display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--k-faint); }
.k-mini b { display: block; margin-top: 2px; font-size: 0.9rem; }
</style>
