<!-- Ficha del cliente: datos y contacto rápido (llamar/WhatsApp/email), sus
     proyectos y, con CRM, sus trabajos, historial de contacto y seguimientos. -->
<template>
  <UserLayout>
    <router-link :to="{ name: 'my-clients' }" class="mb-3 inline-flex items-center gap-1 text-sm font-semibold" style="color: var(--k-dim)"><KIcon name="chevronLeft" :size="16" />Clientes</router-link>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>

    <template v-if="client">
      <section class="k-card k-card-pad mb-4 flex flex-wrap items-center gap-4">
        <span class="k-av" style="width: 60px; height: 60px; font-size: 1.2rem">{{ initials(client.name) }}</span>
        <div class="min-w-0 flex-1">
          <h1 class="k-page-title truncate">{{ client.name }}</h1>
          <p class="text-sm" style="color: var(--k-dim)">
            {{ [client.phone, client.email, [client.address, client.city].filter(Boolean).join(', ')].filter(Boolean).join(' · ') || 'Sin datos de contacto' }}<span v-if="client.ruc"> · RUC {{ client.ruc }}</span>
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <a v-if="client.phone" :href="waLink(client.phone, `Hola ${client.name}`)" target="_blank" rel="noopener" class="k-icon-btn ok" title="WhatsApp" aria-label="WhatsApp"><KIcon name="whatsapp" /></a>
          <a v-if="client.phone" :href="telLink(client.phone)" class="k-icon-btn" title="Llamar" aria-label="Llamar"><KIcon name="phone" /></a>
          <a v-if="client.email" :href="`mailto:${client.email}`" class="k-icon-btn" title="Correo" aria-label="Correo"><KIcon name="mail" /></a>
          <button class="k-icon-btn danger" title="Eliminar cliente" aria-label="Eliminar cliente" @click="removeClient"><KIcon name="trash" /></button>
          <button class="k-btn-ghost" @click="editOpen = true"><KIcon name="edit" :size="16" />Editar</button>
          <a :href="pwaLink(null)" target="_blank" rel="noopener" class="k-btn-primary"><KIcon name="plus" :size="16" />Nuevo proyecto</a>
        </div>
      </section>
      <p v-if="client.notes" class="k-msg" style="white-space: pre-line"><KIcon name="note" />{{ client.notes }}</p>

      <div v-if="access?.enabled" class="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard icon="cube" label="Proyectos" :value="clientProjects.length" />
        <StatCard icon="crm" label="Trabajos" :value="deals.length" tone="info" />
        <StatCard icon="money" label="Cobrado" :value="fmtMoney(totals.paid)" tone="ok" />
        <StatCard icon="alert" label="Saldo" :value="fmtMoney(totals.balance)" :tone="totals.balance > 0 ? 'danger' : 'ok'" />
      </div>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section class="k-card k-card-pad">
          <div class="mb-3 flex items-center justify-between"><h2 class="k-sec"><KIcon name="cube" />Proyectos</h2><a :href="pwaLink(null)" target="_blank" rel="noopener" class="k-btn-ghost k-btn-sm"><KIcon name="plus" :size="14" />Nuevo</a></div>
          <ul class="k-list">
            <li v-for="p in clientProjects" :key="p.id">
              <span class="k-list-ico"><KIcon name="cube" :size="16" /></span>
              <span class="min-w-0 flex-1"><b class="block truncate">{{ p.name }}</b><span class="k-sub">Actualizado {{ timeAgo(p.updated_at) }}</span></span>
              <a :href="pwaLink(p.id)" target="_blank" rel="noopener" class="k-icon-btn" title="Abrir en el editor" aria-label="Abrir en el editor"><KIcon name="external" /></a>
            </li>
            <li v-if="!clientProjects.length" class="k-sub">Sin proyectos todavía.</li>
          </ul>
        </section>

        <template v-if="access?.enabled">
          <section class="k-card k-card-pad">
            <div class="mb-3 flex items-center justify-between"><h2 class="k-sec"><KIcon name="crm" />Trabajos</h2><button class="k-btn-ghost k-btn-sm" @click="modal = { deal: null }"><KIcon name="plus" :size="14" />Nuevo</button></div>
            <ul class="k-list">
              <li v-for="d in deals" :key="d.id" class="cursor-pointer" @click="modal = { deal: d }">
                <span class="k-list-dot" :style="{ background: STAGE_BY_KEY[d.stage]?.color }"></span>
                <span class="min-w-0 flex-1">
                  <b class="block truncate">{{ d.title }}</b>
                  <span class="k-sub">{{ STAGE_BY_KEY[d.stage]?.label }} · {{ fmtMoney(d.amount, d.currency) }} · <b :style="{ color: Number(d.balance) > 0 ? 'var(--k-danger)' : 'var(--k-ok)' }">saldo {{ fmtMoney(d.balance, d.currency) }}</b></span>
                </span>
                <span class="k-icon-btn" aria-hidden="true"><KIcon name="edit" /></span>
              </li>
              <li v-if="!deals.length" class="k-sub">Sin trabajos. Creá uno para seguirlo en el embudo.</li>
            </ul>
          </section>

          <section class="k-card k-card-pad">
            <h2 class="k-sec mb-3"><KIcon name="calendar" />Seguimientos</h2>
            <form class="mb-3 flex flex-wrap gap-2" @submit.prevent="addFu">
              <input v-model="fu.title" class="k-input min-w-[180px] flex-1" placeholder="Ej. Llamar para medir" required />
              <input v-model="fu.due_on" type="date" class="k-input w-auto" required />
              <button class="k-btn-primary" type="submit" aria-label="Agregar seguimiento"><KIcon name="plus" :size="16" /></button>
            </form>
            <ul class="k-list">
              <li v-for="f in followups" :key="f.id">
                <button class="k-check" :class="{ on: f.done }" :aria-label="f.done ? 'Marcar pendiente' : 'Marcar hecho'" @click="toggleFu(f)"><KIcon v-if="f.done" name="check" :size="14" /></button>
                <span class="min-w-0 flex-1" :style="f.done ? 'text-decoration: line-through; opacity: .5' : ''">{{ f.title }}</span>
                <span class="k-badge" :class="f.done ? '' : f.due_on < today ? 'danger' : f.due_on === today ? 'warn' : ''">{{ f.due_on === today ? 'Hoy' : fmtDate(f.due_on) }}</span>
                <button class="k-icon-btn danger" title="Borrar" aria-label="Borrar seguimiento" @click="delFu(f)"><KIcon name="trash" /></button>
              </li>
              <li v-if="!followups.length" class="k-sub">Sin seguimientos.</li>
            </ul>
          </section>

          <section class="k-card k-card-pad">
            <h2 class="k-sec mb-3"><KIcon name="history" />Historial de contacto</h2>
            <form class="mb-3 flex flex-wrap gap-2" @submit.prevent="addAct">
              <select v-model="act.kind" class="k-input w-auto"><option v-for="k in ACTIVITY_KINDS" :key="k.key" :value="k.key">{{ k.label }}</option></select>
              <input v-model="act.note" class="k-input min-w-[160px] flex-1" placeholder="Qué se habló / qué pasó" />
              <button class="k-btn-primary" type="submit" aria-label="Registrar"><KIcon name="plus" :size="16" /></button>
            </form>
            <ul class="k-list">
              <li v-for="a in activities" :key="a.id">
                <span class="k-list-ico"><KIcon :name="KIND_BY_KEY[a.kind]?.kicon || 'note'" :size="16" /></span>
                <span class="min-w-0 flex-1"><span class="block">{{ a.note || KIND_BY_KEY[a.kind]?.label }}</span><span class="k-sub">{{ KIND_BY_KEY[a.kind]?.label }} · {{ new Date(a.happened_at).toLocaleString('es-PY', { dateStyle: 'medium', timeStyle: 'short' }) }}</span></span>
                <button class="k-icon-btn danger" title="Borrar" aria-label="Borrar registro" @click="delAct(a)"><KIcon name="trash" /></button>
              </li>
              <li v-if="!activities.length" class="k-sub">Sin registros todavía.</li>
            </ul>
          </section>
        </template>
        <div v-else-if="access" class="lg:col-span-1">
          <UpgradeBanner :plans="access.upgrade_plans" compact />
        </div>
      </div>
    </template>
    <div v-else-if="!error" class="k-card k-empty"><KIcon name="client" :size="32" />Cargando…</div>

    <ClientDrawer v-model:open="editOpen" :client="client" @saved="(c) => (client = c)" />
    <DealModal v-if="modal" :deal="modal.deal" :clients="[client]" :projects="projects" :preset-client-id="client?.id"
      @close="modal = null" @saved="onSaved" @deleted="onSaved" />
  </UserLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import { useRoute, useRouter } from 'vue-router'
import UserLayout from '../../layouts/UserLayout.vue'
import UpgradeBanner from '../../components/crm/UpgradeBanner.vue'
import DealModal from '../../components/crm/DealModal.vue'
import ClientDrawer from '../../components/ClientDrawer.vue'
import StatCard from '../../components/StatCard.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { initials, timeAgo } from '../../utils/format.js'
import { useAuthStore } from '../../stores/auth'
import { pwaOrigin } from '../../utils/pwaUrl'
import { STAGE_BY_KEY, ACTIVITY_KINDS, KIND_BY_KEY, fmtMoney, fmtDate, todayISO, waLink, telLink, fetchCrmAccess } from '../../utils/crm'

const route = useRoute()
const router = useRouter()
const editOpen = ref(false)
const auth = useAuthStore()
const H = () => ({ headers: auth.authHeader })
const today = todayISO()
const id = route.params.id

const client = ref(null)
const access = ref(null)
const projects = ref([])
const deals = ref([])
const followups = ref([])
const activities = ref([])
const error = ref('')
const modal = ref(null)
const fu = ref({ title: '', due_on: today })
const act = ref({ kind: 'llamada', note: '' })
const clientProjects = computed(() => projects.value.filter((p) => p.client_id === id))
const totals = computed(() => deals.value.filter((d) => d.stage !== 'perdido').reduce((t, d) => ({ paid: t.paid + Number(d.paid || 0), balance: t.balance + Number(d.balance || 0) }), { paid: 0, balance: 0 }))

async function removeClient() {
  const n = clientProjects.value.length
  if (!(await confirmDialog(n ? `«${client.value.name}» tiene ${n} proyecto${n === 1 ? '' : 's'}; quedan sin cliente.` : `Se borra «${client.value.name}».`, { title: '¿Eliminar el cliente?', danger: true }))) return
  try {
    await axios.delete(`/api/v1/clients/${id}`, H())
    router.push({ name: 'my-clients' })
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo eliminar el cliente'
  }
}

function pwaLink(projectId) {
  const fragment = `access=${encodeURIComponent(auth.accessToken || '')}&refresh=${encodeURIComponent(auth.refreshToken || '')}`
  const query = projectId ? `?project=${projectId}` : `?new=1&client=${id}`
  return `${pwaOrigin()}/${query}#${fragment}`
}

async function loadCrm() {
  if (!access.value?.enabled) return
  const [d, f, a] = await Promise.all([
    axios.get('/api/v1/crm/deals', { ...H(), params: { client_id: id } }),
    axios.get('/api/v1/crm/followups', { ...H(), params: { client_id: id, status: 'all' } }),
    axios.get('/api/v1/crm/activities', { ...H(), params: { client_id: id } })
  ])
  deals.value = d.data
  followups.value = f.data
  activities.value = a.data
}
async function onSaved() { modal.value = null; await loadCrm() }
async function addFu() { await axios.post('/api/v1/crm/followups', { ...fu.value, client_id: id }, H()); fu.value = { title: '', due_on: today }; await loadCrm() }
async function toggleFu(f) { await axios.put(`/api/v1/crm/followups/${f.id}`, { done: !f.done }, H()); await loadCrm() }
async function delFu(f) { await axios.delete(`/api/v1/crm/followups/${f.id}`, H()); await loadCrm() }
async function addAct() { await axios.post('/api/v1/crm/activities', { ...act.value, client_id: id }, H()); act.value = { kind: act.value.kind, note: '' }; await loadCrm() }
async function delAct(a) { await axios.delete(`/api/v1/crm/activities/${a.id}`, H()); await loadCrm() }

onMounted(async () => {
  try {
    const [c, p, acc] = await Promise.all([
      axios.get(`/api/v1/clients/${id}`, H()),
      axios.get('/api/v1/projects/', H()),
      fetchCrmAccess(auth.authHeader)
    ])
    client.value = c.data
    projects.value = p.data
    access.value = acc
    await loadCrm()
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo cargar el cliente'
  }
})
</script>

