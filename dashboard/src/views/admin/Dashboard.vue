<template>
  <AdminLayout>
    <KPageHeader title="Resumen" subtitle="La plataforma de un vistazo" icon="dashboard">
      <router-link :to="{ name: 'admin-users', query: { nuevo: '1' } }" class="k-btn-primary"><KIcon name="plus" :size="16" />Nuevo usuario</router-link>
    </KPageHeader>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>

    <div v-if="stats" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
      <StatCard icon="users" label="Usuarios" :value="stats.total_users" :to="{ name: 'admin-users' }" />
      <StatCard icon="money" label="MRR (USD)" :value="`$${stats.mrr_usd}`" tone="ok" :to="{ name: 'admin-payments' }" />
      <StatCard icon="user" label="Nuevos este mes" :value="stats.new_users_this_month" tone="info" />
      <StatCard icon="chart" label="Conversión" :value="`${stats.conversion_rate}%`" tone="warn" />
      <StatCard icon="cube" label="Proyectos" :value="stats.total_projects ?? '—'" />
    </div>

    <!-- Gráficos (Chart.js se carga aparte, solo al verlos) -->
    <div v-if="series" class="mt-6 grid gap-4 lg:grid-cols-3">
      <section class="k-card k-card-pad lg:col-span-2">
        <div class="k-chart-head"><h2><KIcon name="users" />Altas de usuarios</h2><span class="k-badge accent">{{ sum(series.signups) }} en 12 meses</span></div>
        <KChart type="line" :labels="monthLabels" :series="[{ label: 'Altas', data: series.signups }]" aria-label="Altas de usuarios por mes" />
      </section>
      <section class="k-card k-card-pad">
        <div class="k-chart-head"><h2><KIcon name="plan" />Usuarios por plan</h2></div>
        <KChart type="doughnut" :labels="planRows.map((r) => r.plan)" :series="[{ label: 'Usuarios', data: planRows.map((r) => r.count) }]" aria-label="Usuarios por plan" />
      </section>
      <section class="k-card k-card-pad lg:col-span-2">
        <div class="k-chart-head"><h2><KIcon name="money" />Ingresos cobrados (USD)</h2><span class="k-badge ok">${{ sum(series.revenue_usd).toLocaleString('es-PY') }} en 12 meses</span></div>
        <KChart type="bar" money :labels="monthLabels" :series="[{ label: 'Cobrado', data: series.revenue_usd, color: '#15803d' }]" empty-text="Todavía no hay pagos cobrados" aria-label="Ingresos cobrados por mes" />
      </section>
      <section class="k-card k-card-pad">
        <div class="k-chart-head"><h2><KIcon name="card" />Pagos por estado</h2></div>
        <KChart type="doughnut" :labels="paymentRows.map((r) => r.label)" :series="[{ label: 'Pagos', data: paymentRows.map((r) => r.count), colors: paymentRows.map((r) => r.color) }]" empty-text="Todavía no hay pagos" aria-label="Pagos por estado" />
      </section>
      <section class="k-card k-card-pad lg:col-span-3">
        <div class="k-chart-head"><h2><KIcon name="cube" />Proyectos creados</h2><span class="k-badge info">{{ sum(series.projects) }} en 12 meses</span></div>
        <KChart type="line" height="200px" :labels="monthLabels" :series="[{ label: 'Proyectos', data: series.projects, color: '#2563eb' }]" aria-label="Proyectos creados por mes" />
      </section>
    </div>

    <section v-if="stats" class="k-card k-card-pad mt-4">
      <h2 class="mb-3 flex items-center gap-2 font-bold"><KIcon name="chevronRight" class="text-[color:var(--k-accent)]" />Accesos rápidos</h2>
      <nav class="grid gap-1 sm:grid-cols-2 lg:grid-cols-5">
        <router-link v-for="a in QUICK" :key="a.label" :to="a.to" class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-[color:var(--k-accent-soft)]">
          <KIcon :name="a.icon" class="text-[color:var(--k-accent)]" />{{ a.label }}
        </router-link>
      </nav>
    </section>
  </AdminLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import AdminLayout from '../../layouts/AdminLayout.vue'
import StatCard from '../../components/StatCard.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import KChart from '../../components/ui/KChart.vue'
import { useAuthStore } from '../../stores/auth'

const stats = ref(null)
const series = ref(null)
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const monthLabels = computed(() => (series.value?.months || []).map((k) => `${MONTHS[Number(k.slice(5)) - 1]} ${k.slice(2, 4)}`))
const sum = (a) => (a || []).reduce((t, v) => t + Number(v || 0), 0)
const PAY = { paid: ['Cobrados', '#15803d'], pending: ['Pendientes', '#eab308'], rejected: ['Rechazados', '#dc2626'], failed: ['Fallidos', '#dc2626'], refunded: ['Devueltos', '#64748b'] }
const paymentRows = computed(() => Object.entries(series.value?.payments_by_status || {}).map(([k, count]) => ({ label: PAY[k]?.[0] || k, color: PAY[k]?.[1] || '#64748b', count })))
const error = ref('')
const auth = useAuthStore()
const QUICK = [
  { label: 'Aprobar pagos pendientes', icon: 'card', to: { name: 'admin-payments' } },
  { label: 'Invitar a alguien', icon: 'invite', to: { name: 'admin-invitations', query: { nuevo: '1' } } },
  { label: 'Planes y precios', icon: 'plan', to: { name: 'admin-plans' } },
  { label: 'Partners', icon: 'building', to: { name: 'admin-partners' } },
  { label: 'Configurar la IA', icon: 'sparkles', to: { name: 'admin-ai' } }
]
const planRows = computed(() => {
  const by = stats.value?.users_by_plan || {}
  const total = Object.values(by).reduce((a, b) => a + Number(b || 0), 0) || 1
  return Object.entries(by).map(([plan, count]) => ({ plan: plan || 'Sin plan', count, pct: Math.round((Number(count) / total) * 100) }))
    .sort((a, b) => b.count - a.count)
})

onMounted(async () => {
  try {
    const [st, se] = await Promise.all([
      axios.get('/api/v1/admin/stats', { headers: auth.authHeader }),
      axios.get('/api/v1/admin/stats/series', { headers: auth.authHeader }).catch(() => ({ data: null }))
    ])
    stats.value = st.data
    series.value = se.data
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudieron cargar las métricas (¿sos admin?)'
  }
})
</script>

<style scoped>
.k-chart-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 14px; }
.k-chart-head h2 { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 1rem; font-weight: 800; }
.k-chart-head h2 :deep(.k-icon) { color: var(--k-accent); }
</style>
