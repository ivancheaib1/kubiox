<template>
  <AdminLayout>
    <router-link :to="{ name: 'admin-users' }" class="mb-3 inline-flex items-center gap-1 text-sm font-semibold" style="color: var(--k-dim)"><KIcon name="chevronLeft" :size="16" />Usuarios</router-link>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>

    <template v-if="bundle">
      <!-- Cabecera -->
      <section class="k-card k-card-pad mb-4 flex flex-wrap items-center gap-4">
        <span class="k-av" style="width: 64px; height: 64px; font-size: 1.3rem">{{ initials }}</span>
        <div class="min-w-0 flex-1">
          <h1 class="k-page-title truncate">{{ u.full_name || u.email }}</h1>
          <p class="truncate text-sm" style="color: var(--k-dim)">{{ [u.email, u.business_name, u.city].filter(Boolean).join(' · ') }}</p>
          <div class="mt-2 flex flex-wrap gap-1.5">
            <span class="k-badge" :class="u.role === 'admin' ? 'accent' : ''"><KIcon :name="u.role === 'admin' ? 'shield' : 'user'" :size="12" />{{ u.role === 'admin' ? 'Admin' : u.role === 'supplier' ? 'Proveedor' : 'Usuario' }}</span>
            <span class="k-badge" :class="u.status === 'active' ? 'ok' : 'danger'"><KIcon :name="u.status === 'active' ? 'check' : 'ban'" :size="12" />{{ u.status === 'active' ? 'Activo' : 'Suspendido' }}</span>
            <span class="k-badge info"><KIcon name="plan" :size="12" />{{ planName(u.plan) }}</span>
            <span v-if="u.team_owner_id" class="k-badge"><KIcon name="team" :size="12" />Miembro de equipo</span>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <a v-if="u.phone" :href="`https://wa.me/${u.phone.replace(/\D/g, '')}`" target="_blank" rel="noopener" class="k-icon-btn ok" title="WhatsApp" aria-label="WhatsApp"><KIcon name="whatsapp" /></a>
          <a :href="`mailto:${u.email}`" class="k-icon-btn" title="Enviar correo" aria-label="Enviar correo"><KIcon name="mail" /></a>
          <button class="k-btn-ghost" @click="exportJson"><KIcon name="download" :size="16" />Exportar</button>
          <button class="k-btn-primary" @click="editing = true"><KIcon name="edit" :size="16" />Editar</button>
        </div>
      </section>

      <!-- Números -->
      <div class="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard class="cursor-pointer" icon="cube" label="Proyectos" :value="bundle.projects.length" @click="tab = 'projects'" />
        <StatCard class="cursor-pointer" icon="client" label="Clientes" :value="bundle.clients.length" tone="info" @click="tab = 'clients'" />
        <StatCard class="cursor-pointer" icon="money" label="Pagado" :value="`$${paidTotal.toLocaleString('es-PY')}`" tone="ok" @click="tab = 'payments'" />
        <StatCard class="cursor-pointer" icon="calendar" label="Plan vence" :value="activeSub ? fmtDay(activeSub.ends_at) : '—'" tone="warn" :hint="activeSub ? subStatus(activeSub.status).label : 'Sin suscripción activa'" @click="tab = 'subs'" />
      </div>

      <nav class="k-tabs">
        <button v-for="t in TABS" :key="t.id" class="k-tab" :class="{ on: tab === t.id }" @click="tab = t.id">
          <KIcon :name="t.icon" :size="16" />{{ t.label }}<span v-if="t.count != null" class="k-badge">{{ t.count() }}</span>
        </button>
      </nav>

      <!-- Proyectos -->
      <div v-if="tab === 'projects'" class="k-card k-table-wrap">
        <table class="k-table k-table-cards">
          <thead><tr><th class="k-th">Proyecto</th><th class="k-th">Cliente</th><th class="k-th">Actualizado</th><th class="k-th text-right">Acciones</th></tr></thead>
          <tbody>
            <tr v-for="p in bundle.projects" :key="p.id">
              <td class="k-td k-cell-main"><span class="flex items-center gap-3"><span class="k-av"><KIcon name="cube" :size="16" /></span><b class="truncate">{{ p.name }}</b><span v-if="p.is_template" class="k-badge accent">Plantilla</span></span></td>
              <td class="k-td" data-label="Cliente" style="color: var(--k-dim)">{{ clientName(p.client_id) }}</td>
              <td class="k-td" data-label="Actualizado" style="color: var(--k-dim)">{{ fmtDate(p.updated_at) }}</td>
              <td class="k-td"><div class="k-actions"><a :href="editorUrl(p.id)" target="_blank" rel="noopener" class="k-icon-btn" title="Abrir en el editor" aria-label="Abrir en el editor"><KIcon name="external" /></a></div></td>
            </tr>
          </tbody>
        </table>
        <div v-if="!bundle.projects.length" class="k-empty"><KIcon name="cube" :size="32" />Todavía no tiene proyectos.</div>
      </div>

      <!-- Clientes -->
      <div v-else-if="tab === 'clients'" class="k-card k-table-wrap">
        <table class="k-table k-table-cards">
          <thead><tr><th class="k-th">Cliente</th><th class="k-th">Teléfono</th><th class="k-th">Ciudad</th><th class="k-th text-right">Contacto</th></tr></thead>
          <tbody>
            <tr v-for="c in bundle.clients" :key="c.id">
              <td class="k-td k-cell-main"><span class="flex min-w-0 items-center gap-3"><span class="k-av">{{ (c.name || '?')[0].toUpperCase() }}</span><span class="min-w-0"><b class="block truncate">{{ c.name }}</b><span class="k-sub truncate">{{ c.email || '—' }}</span></span></span></td>
              <td class="k-td" data-label="Teléfono">{{ c.phone || '—' }}</td>
              <td class="k-td" data-label="Ciudad" style="color: var(--k-dim)">{{ c.city || '—' }}</td>
              <td class="k-td">
                <div class="k-actions">
                  <a v-if="c.phone" :href="`https://wa.me/${c.phone.replace(/\D/g, '')}`" target="_blank" rel="noopener" class="k-icon-btn ok" title="WhatsApp" aria-label="WhatsApp"><KIcon name="whatsapp" /></a>
                  <a v-if="c.email" :href="`mailto:${c.email}`" class="k-icon-btn" title="Correo" aria-label="Correo"><KIcon name="mail" /></a>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="!bundle.clients.length" class="k-empty"><KIcon name="client" :size="32" />Sin clientes todavía.</div>
      </div>

      <!-- Pagos -->
      <div v-else-if="tab === 'payments'" class="k-card k-table-wrap">
        <table class="k-table k-table-cards">
          <thead><tr><th class="k-th">Fecha</th><th class="k-th">Monto</th><th class="k-th">Estado</th><th class="k-th text-right">Factura</th></tr></thead>
          <tbody>
            <tr v-for="p in bundle.payments" :key="p.id">
              <td class="k-td k-cell-main">{{ fmtDate(p.paid_at || p.created_at) }}</td>
              <td class="k-td font-bold" data-label="Monto">{{ p.currency }} {{ Number(p.amount).toLocaleString('es-PY') }}</td>
              <td class="k-td" data-label="Estado"><span class="k-badge" :class="payStatus(p.status).tone"><KIcon :name="payStatus(p.status).icon" :size="12" />{{ payStatus(p.status).label }}</span></td>
              <td class="k-td"><div class="k-actions"><a v-if="p.invoice_url" :href="p.invoice_url" target="_blank" rel="noopener" class="k-icon-btn" title="Ver factura" aria-label="Ver factura"><KIcon name="file" /></a><span v-else class="k-sub">—</span></div></td>
            </tr>
          </tbody>
        </table>
        <div v-if="!bundle.payments.length" class="k-empty"><KIcon name="card" :size="32" />Sin pagos registrados.</div>
      </div>

      <!-- Suscripciones -->
      <div v-else-if="tab === 'subs'" class="k-card k-table-wrap">
        <table class="k-table k-table-cards">
          <thead><tr><th class="k-th">Plan</th><th class="k-th">Precio</th><th class="k-th">Estado</th><th class="k-th">Desde</th><th class="k-th">Hasta</th></tr></thead>
          <tbody>
            <tr v-for="s in bundle.subscriptions" :key="s.id">
              <td class="k-td k-cell-main font-bold">{{ planName(s.plan) }}</td>
              <td class="k-td" data-label="Precio">{{ s.price != null ? `$${s.price} ${s.currency}` : '—' }}</td>
              <td class="k-td" data-label="Estado"><span class="k-badge" :class="subStatus(s.status).tone">{{ subStatus(s.status).label }}</span></td>
              <td class="k-td" data-label="Desde" style="color: var(--k-dim)">{{ fmtDay(s.starts_at) }}</td>
              <td class="k-td" data-label="Hasta" style="color: var(--k-dim)">{{ fmtDay(s.ends_at) }}</td>
            </tr>
          </tbody>
        </table>
        <div v-if="!bundle.subscriptions.length" class="k-empty"><KIcon name="plan" :size="32" />Sin suscripciones registradas.</div>
      </div>

      <!-- Datos -->
      <section v-else class="k-card k-card-pad">
        <dl class="k-dl">
          <div v-for="f in FIELDS" :key="f.k"><dt>{{ f.label }}</dt><dd>{{ f.fmt ? f.fmt(u[f.k]) : (u[f.k] || '—') }}</dd></div>
        </dl>
      </section>
    </template>
    <div v-else-if="!error" class="k-card k-empty"><KIcon name="user" :size="32" />Cargando…</div>

    <UserEditModal v-if="editing && bundle" :user="u" :plans="plans" @close="editing = false" @updated="onUpdated" @deleted="onDeleted" />
  </AdminLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import axios from 'axios'
import AdminLayout from '../../layouts/AdminLayout.vue'
import UserEditModal from '../../components/UserEditModal.vue'
import StatCard from '../../components/StatCard.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { useAuthStore } from '../../stores/auth'
import { pwaOrigin } from '../../utils/pwaUrl'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const bundle = ref(null)
const plans = ref([])
const error = ref('')
const editing = ref(false)
const tab = ref('projects')

const u = computed(() => bundle.value?.user || {})
const initials = computed(() => (u.value.full_name || u.value.email || '?').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase())
const paidTotal = computed(() => (bundle.value?.payments || []).filter((p) => p.status === 'paid').reduce((t, p) => t + Number(p.amount || 0), 0))
const activeSub = computed(() => (bundle.value?.subscriptions || []).find((s) => s.status === 'active' || s.status === 'trialing'))

const TABS = [
  { id: 'projects', label: 'Proyectos', icon: 'cube', count: () => bundle.value.projects.length },
  { id: 'clients', label: 'Clientes', icon: 'client', count: () => bundle.value.clients.length },
  { id: 'payments', label: 'Pagos', icon: 'card', count: () => bundle.value.payments.length },
  { id: 'subs', label: 'Suscripciones', icon: 'plan', count: () => bundle.value.subscriptions.length },
  { id: 'data', label: 'Datos', icon: 'info' }
]
const fmtDate = (d) => (d ? new Date(d).toLocaleString('es-PY', { dateStyle: 'short', timeStyle: 'short' }) : '—')
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString('es-PY') : '—')
const FIELDS = [
  { k: 'email', label: 'Email' }, { k: 'phone', label: 'Teléfono' }, { k: 'business_name', label: 'Empresa' },
  { k: 'ruc', label: 'RUC' }, { k: 'city', label: 'Ciudad' }, { k: 'country', label: 'País', fmt: (v) => ({ PY: 'Paraguay', AR: 'Argentina', BR: 'Brasil', UY: 'Uruguay', BO: 'Bolivia', CL: 'Chile' })[v] || v || '—' }, { k: 'address', label: 'Dirección' }, { k: 'website', label: 'Web' },
  { k: 'created_at', label: 'Registrado', fmt: fmtDate }, { k: 'updated_at', label: 'Actualizado', fmt: fmtDate },
  { k: 'team_owner_id', label: 'Cuenta de equipo', fmt: (v) => (v ? 'Miembro del equipo de otra cuenta' : 'Es propietario') },
  { k: 'id', label: 'ID' }
]
const PAY = { paid: ['Cobrado', 'ok', 'check'], pending: ['Pendiente', 'warn', 'clock'], rejected: ['Rechazado', 'danger', 'ban'], canceled: ['Reemplazado', '', 'refresh'], failed: ['Fallido', 'danger', 'alert'] }
const payStatus = (s) => { const v = PAY[s] || [s, '', 'dot']; return { label: v[0], tone: v[1], icon: v[2] } }
const SUB = { active: ['Activa', 'ok'], trialing: ['En prueba', 'info'], canceled: ['Cancelada', ''], expired: ['Vencida', 'danger'], past_due: ['Atrasada', 'warn'] }
const subStatus = (s) => { const v = SUB[s] || [s, '']; return { label: v[0], tone: v[1] } }
const planName = (code) => (!code ? 'Sin plan' : plans.value.find((p) => p.code === code)?.name || code)
const clientName = (id) => (id ? bundle.value.clients.find((c) => c.id === id)?.name || '—' : '—')
const editorUrl = (projectId) => `${pwaOrigin()}/?project=${projectId}`

async function load() {
  const [b, p] = await Promise.all([
    axios.get(`/api/v1/admin/users/${route.params.id}/export`, { headers: auth.authHeader }),
    axios.get('/api/v1/subscriptions/plans')
  ])
  bundle.value = b.data
  plans.value = p.data
}

function exportJson() {
  const safe = (u.value.email || u.value.id).replace(/[^a-z0-9]+/gi, '_')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(bundle.value, null, 2)], { type: 'application/json' }))
  a.download = `usuario-${safe}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

function onUpdated(updated) {
  bundle.value.user = { ...bundle.value.user, ...updated }
  editing.value = false
}
const onDeleted = () => router.push({ name: 'admin-users' })

onMounted(async () => {
  try {
    await load()
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo cargar el usuario'
  }
})
</script>

<style scoped>
.k-dl { display: grid; gap: 14px 28px; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); margin: 0; }
.k-dl dt { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--k-faint); }
.k-dl dd { margin: 2px 0 0; font-weight: 600; overflow-wrap: anywhere; }
</style>
