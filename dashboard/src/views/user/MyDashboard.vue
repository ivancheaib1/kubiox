<template>
  <UserLayout>
    <KPageHeader :title="`Hola${firstName ? ', ' + firstName : ''}`" :subtitle="today" icon="home">
      <button class="k-btn-ghost" @click="showNewProject = true"><KIcon name="plus" :size="16" />Nuevo proyecto</button>
      <a :href="pwaUrlAuth" target="_blank" rel="noopener" class="k-btn-primary"><KIcon name="cube" :size="16" />Abrir el editor 3D</a>
    </KPageHeader>
    <UpgradeBanner v-if="crmAccess && !crmAccess.enabled" :plans="crmAccess.upgrade_plans" />

    <div class="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <StatCard icon="cube" label="Proyectos" :value="projects.length" :hint="recentCount ? `${recentCount} esta semana` : ''" :to="{ name: 'my-projects' }" />
      <StatCard icon="client" label="Clientes" :value="clients.length" tone="info" :to="{ name: 'my-clients' }" />
      <StatCard v-if="crmSummary" icon="alert" label="Por cobrar" :value="fmtShort(crmSummary.receivable)" tone="danger" hint="Saldo de trabajos aprobados" :to="{ name: 'my-crm' }" />
      <StatCard v-if="crmSummary" icon="money" label="Cobrado este mes" :value="fmtShort(crmSummary.collected_month)" tone="ok" :to="{ name: 'my-crm' }" />
      <StatCard v-if="!crmSummary" icon="plan" label="Plan actual" :value="planName" tone="warn" :to="{ name: 'my-plan' }" />
      <StatCard v-if="!crmSummary" icon="truck" label="Pedidos" value="Ver" tone="ok" hint="Cortes y cantos enviados" :to="{ name: 'my-orders' }" />
    </div>

    <div class="mt-4 grid gap-4 lg:grid-cols-3">
      <!-- Para hoy -->
      <section v-if="crmSummary" class="k-card k-card-pad">
        <div class="mb-3 flex items-center justify-between"><h2 class="k-sec"><KIcon name="calendar" />Para hoy</h2><router-link :to="{ name: 'my-crm' }" class="k-btn-ghost k-btn-sm">CRM<KIcon name="chevronRight" :size="14" /></router-link></div>
        <ul class="k-list">
          <li v-for="f in dueFollowups" :key="f.id">
            <button class="k-check" aria-label="Marcar hecho" @click="doneFu(f)"></button>
            <span class="min-w-0 flex-1"><span class="block truncate">{{ f.title }}</span><router-link :to="{ name: 'my-client-detail', params: { id: f.client_id } }" class="k-sub hover:underline">{{ f.client_name }}</router-link></span>
            <span class="k-badge" :class="f.due_on < todayIso ? 'danger' : 'warn'">{{ f.due_on < todayIso ? 'Vencido' : 'Hoy' }}</span>
            <a v-if="f.client_phone" :href="waLink(f.client_phone)" target="_blank" rel="noopener" class="k-icon-btn ok" title="WhatsApp" aria-label="WhatsApp"><KIcon name="whatsapp" /></a>
          </li>
          <li v-if="!dueFollowups.length" class="k-sub">Nada pendiente para hoy.</li>
        </ul>
      </section>

      <!-- Embudo -->
      <section v-if="crmSummary" class="k-card k-card-pad lg:col-span-2">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 class="k-sec"><KIcon name="pipeline" />Embudo de ventas</h2><span class="k-badge accent">{{ fmtShort(crmSummary.open_amount) }} en negociación</span></div>
        <KChart type="bar" height="220px" :labels="funnel.map((s) => s.label)" :series="[{ label: 'Monto', data: funnel.map((s) => s.amount), colors: funnel.map((s) => s.color) }]" empty-text="Todavía no hay trabajos en el embudo" aria-label="Monto por etapa del embudo" />
      </section>

      <!-- Últimos proyectos -->
      <section class="k-card k-card-pad" :class="crmSummary ? 'lg:col-span-3' : 'lg:col-span-2'">
        <div class="mb-3 flex items-center justify-between"><h2 class="k-sec"><KIcon name="cube" />Últimos proyectos</h2><router-link :to="{ name: 'my-projects' }" class="k-btn-ghost k-btn-sm">Ver todos<KIcon name="chevronRight" :size="14" /></router-link></div>
        <ul class="k-list" :class="{ 'sm:grid-cols-2': crmSummary }">
          <li v-for="p in recent" :key="p.id">
            <span class="k-list-ico"><KIcon name="cube" :size="16" /></span>
            <span class="min-w-0 flex-1"><b class="block truncate">{{ p.name }}</b><span class="k-sub">{{ clientName(p.client_id) }} · {{ timeAgo(p.updated_at) }}</span></span>
            <a :href="projectUrl(p.id)" target="_blank" rel="noopener" class="k-icon-btn" title="Abrir en el editor" aria-label="Abrir en el editor"><KIcon name="external" /></a>
          </li>
          <li v-if="!projects.length" class="k-sub">Todavía no tenés proyectos. <button class="k-link" @click="showNewProject = true">Creá el primero</button>.</li>
        </ul>
      </section>

      <!-- Accesos -->
      <section v-if="!crmSummary" class="k-card k-card-pad">
        <h2 class="k-sec mb-3"><KIcon name="chevronRight" />Accesos rápidos</h2>
        <nav class="grid gap-1">
          <router-link v-for="a in QUICK" :key="a.label" :to="a.to" class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-[color:var(--k-accent-soft)]"><KIcon :name="a.icon" style="color: var(--k-accent)" />{{ a.label }}</router-link>
        </nav>
      </section>
    </div>

    <NewProjectModal v-if="showNewProject" @close="showNewProject = false" @continue="onNewProjectContinue" />
  </UserLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import UserLayout from '../../layouts/UserLayout.vue'
import StatCard from '../../components/StatCard.vue'
import NewProjectModal from '../../components/NewProjectModal.vue'
import UpgradeBanner from '../../components/crm/UpgradeBanner.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import KChart from '../../components/ui/KChart.vue'
import { useAuthStore } from '../../stores/auth'
import { fetchCrmAccess, STAGES, waLink, todayISO } from '../../utils/crm'
import { timeAgo } from '../../utils/format.js'
import { pwaOrigin } from '../../utils/pwaUrl'

const PWA_URL = pwaOrigin()
const auth = useAuthStore()
const projects = ref([])
const clients = ref([])
const plans = ref([])
const followups = ref([])
const showNewProject = ref(false)
const crmAccess = ref(null)
const crmSummary = ref(null)
const todayIso = todayISO()
const today = new Date().toLocaleDateString('es-PY', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase())
const firstName = computed(() => (auth.user?.full_name || '').split(' ')[0])
const QUICK = [
  { label: 'Nuevo cliente', icon: 'client', to: { name: 'my-clients', query: { nuevo: '1' } } },
  { label: 'Materiales y precios', icon: 'layers', to: { name: 'my-prices' } },
  { label: 'Pedidos a proveedores', icon: 'truck', to: { name: 'my-orders' } },
  { label: 'Mi equipo', icon: 'team', to: { name: 'my-team' } },
  { label: 'Perfil y logo', icon: 'user', to: { name: 'my-profile' } }
]

const planName = computed(() => plans.value.find((p) => p.code === auth.user?.plan)?.name || (auth.user?.plan ? auth.user.plan : 'Sin plan'))
const clientMap = computed(() => Object.fromEntries(clients.value.map((c) => [c.id, c.name])))
const clientName = (id) => (id ? clientMap.value[id] || 'Cliente' : 'Sin cliente')
const recent = computed(() => [...projects.value].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).slice(0, 6))
const recentCount = computed(() => projects.value.filter((p) => Date.now() - new Date(p.updated_at) < 7 * 86400000).length)
const dueFollowups = computed(() => followups.value.filter((f) => !f.done && f.due_on <= todayIso).slice(0, 6))
const funnel = computed(() => STAGES.filter((s) => s.key !== 'perdido').map((s) => ({ ...s, amount: Number(crmSummary.value?.by_stage?.[s.key]?.amount || 0) })))
const fmtShort = (n) => { n = Number(n) || 0; return n >= 1e6 ? `${(n / 1e6).toLocaleString('es-PY', { maximumFractionDigits: 1 })} M` : Math.round(n).toLocaleString('es-PY') }

const authFragment = () => `access=${encodeURIComponent(auth.accessToken || '')}&refresh=${encodeURIComponent(auth.refreshToken || '')}`
const pwaUrlAuth = computed(() => `${PWA_URL}/#${authFragment()}`)
const projectUrl = (id) => `${PWA_URL}/?project=${id}#${authFragment()}`
function onNewProjectContinue(clientId) {
  showNewProject.value = false
  window.open(`${PWA_URL}/?new=1${clientId ? `&client=${clientId}` : ''}#${authFragment()}`, '_blank')
}
async function doneFu(f) {
  f.done = true
  try { await axios.put(`/api/v1/crm/followups/${f.id}`, { done: true }, { headers: auth.authHeader }) } catch { f.done = false }
}

fetchCrmAccess(auth.authHeader).then(async (a) => {
  crmAccess.value = a
  if (!a.enabled) return
  try {
    const [s, f] = await Promise.all([
      axios.get('/api/v1/crm/summary', { headers: auth.authHeader }),
      axios.get('/api/v1/crm/followups', { headers: auth.authHeader, params: { status: 'open' } })
    ])
    crmSummary.value = s.data
    followups.value = f.data
  } catch { /* sin resumen de CRM */ }
})

onMounted(async () => {
  const h = { headers: auth.authHeader }
  const [p, c, pl] = await Promise.all([
    axios.get('/api/v1/projects/', h),
    axios.get('/api/v1/clients/', h),
    axios.get('/api/v1/subscriptions/plans').catch(() => ({ data: [] }))
  ])
  projects.value = p.data
  clients.value = c.data
  plans.value = pl.data
})
</script>
