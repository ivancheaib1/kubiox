<!-- Reportes del proveedor: pedidos y montos por mes, estados, mejores clientes,
     placas (m²) y herrajes más pedidos, con exportación a CSV. Los gráficos cargan
     Chart.js recién al verse (KChart). -->
<template>
  <SupplierLayout>
    <KPageHeader title="Reportes" subtitle="Pedidos, montos, clientes y materiales" icon="chart">
      <select v-model.number="months" class="k-input w-auto" aria-label="Período" @change="load">
        <option :value="3">Últimos 3 meses</option><option :value="6">Últimos 6 meses</option>
        <option :value="12">Últimos 12 meses</option><option :value="24">Últimos 24 meses</option>
      </select>
      <button class="k-btn-ghost" :disabled="!r" @click="exportCsv"><KIcon name="download" :size="16" />Exportar CSV</button>
    </KPageHeader>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>
    <div v-if="!r && !error" class="k-card k-empty"><KIcon name="chart" :size="32" />Cargando…</div>

    <template v-if="r">
      <div class="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard icon="cart" label="Pedidos" :value="r.totals.orders" :hint="r.totals.canceled ? `${r.totals.canceled} cancelados aparte` : 'Sin cancelados'" />
        <StatCard icon="money" label="Cotizado" :value="money(r.totals.amount)" tone="ok" />
        <StatCard icon="price" label="Ticket promedio" :value="money(r.totals.avg_ticket)" tone="info" />
        <StatCard icon="layers" label="Piezas cortadas" :value="r.totals.pieces.toLocaleString('es-PY')" tone="warn" :hint="`${r.totals.shops} cliente${r.totals.shops === 1 ? '' : 's'}`" />
      </div>

      <div class="grid gap-4 lg:grid-cols-3">
        <section class="k-card k-card-pad lg:col-span-2">
          <div class="k-chart-head"><h2 class="k-sec"><KIcon name="money" />Cotizado y entregado por mes</h2></div>
          <KChart type="bar" money :labels="labels" :series="[{ label: 'Cotizado', data: r.quoted, color: '#0d9488' }, { label: 'Entregado', data: r.delivered, color: '#15803d' }]" empty-text="Todavía no hay pedidos cotizados" aria-label="Montos por mes" />
        </section>
        <section class="k-card k-card-pad">
          <div class="k-chart-head"><h2 class="k-sec"><KIcon name="pipeline" />Pedidos por estado</h2></div>
          <KChart type="doughnut" :labels="statusRows.map((s) => s.label)" :series="[{ label: 'Pedidos', data: statusRows.map((s) => s.count), colors: statusRows.map((s) => s.color) }]" empty-text="Sin pedidos" aria-label="Pedidos por estado" />
        </section>
        <section class="k-card k-card-pad lg:col-span-3">
          <div class="k-chart-head"><h2 class="k-sec"><KIcon name="cart" />Pedidos por mes</h2><span class="k-badge accent">{{ r.orders.reduce((a, b) => a + b, 0) }} en el período</span></div>
          <KChart type="line" height="200px" :labels="labels" :series="[{ label: 'Pedidos', data: r.orders }]" empty-text="Todavía no llegaron pedidos" aria-label="Pedidos por mes" />
        </section>

        <section class="k-card k-card-pad">
          <h2 class="k-sec mb-3"><KIcon name="client" />Mejores clientes</h2>
          <ol class="k-rank">
            <li v-for="(s, i) in r.top_shops" :key="s.name"><span class="k-rank-n">{{ i + 1 }}</span><span class="min-w-0 flex-1"><b class="block truncate">{{ s.name }}</b><span class="k-sub">{{ s.orders }} pedido{{ s.orders === 1 ? '' : 's' }}{{ s.manual ? ' · mostrador' : '' }}</span></span><b class="whitespace-nowrap">{{ money(s.amount) }}</b></li>
            <li v-if="!r.top_shops.length" class="k-sub">Sin datos en el período.</li>
          </ol>
        </section>
        <section class="k-card k-card-pad">
          <h2 class="k-sec mb-3"><KIcon name="layers" />Placas más cortadas</h2>
          <ol class="k-rank">
            <li v-for="(b, i) in r.top_boards" :key="b.name"><span class="k-rank-n">{{ i + 1 }}</span><span class="min-w-0 flex-1"><b class="block truncate">{{ b.name }}</b><span class="k-sub">{{ b.code ? `Cód. ${b.code} · ` : '' }}{{ b.pieces }} piezas</span><span class="k-bar"><span :style="{ width: pct(b.m2, r.top_boards[0].m2) }"></span></span></span><b class="whitespace-nowrap">{{ b.m2.toLocaleString('es-PY') }} m²</b></li>
            <li v-if="!r.top_boards.length" class="k-sub">Sin piezas en el período.</li>
          </ol>
        </section>
        <section class="k-card k-card-pad">
          <h2 class="k-sec mb-3"><KIcon name="settings" />Herrajes más pedidos</h2>
          <ol class="k-rank">
            <li v-for="(h, i) in r.top_hardware" :key="h.name"><span class="k-rank-n">{{ i + 1 }}</span><span class="min-w-0 flex-1"><b class="block truncate">{{ h.name }}</b><span class="k-sub">{{ h.code ? `Cód. ${h.code}` : '' }}</span><span class="k-bar"><span :style="{ width: pct(h.qty, r.top_hardware[0].qty) }"></span></span></span><b class="whitespace-nowrap">{{ h.qty.toLocaleString('es-PY') }} {{ h.unit }}</b></li>
            <li v-if="!r.top_hardware.length" class="k-sub">Sin herrajes en el período.</li>
          </ol>
        </section>
      </div>
    </template>
  </SupplierLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import SupplierLayout from '../../layouts/SupplierLayout.vue'
import StatCard from '../../components/StatCard.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import KChart from '../../components/ui/KChart.vue'
import { useAuthStore } from '../../stores/auth'
import { ORDER_STATUSES, money } from '../../utils/orders'
import { downloadCsv } from '../../utils/format.js'

const COLORS = { enviado: '#64748b', recibido: '#2563eb', cotizado: '#eab308', en_produccion: '#7c3aed', listo: '#0d9488', entregado: '#15803d', cancelado: '#dc2626' }
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const auth = useAuthStore()
const r = ref(null)
const months = ref(12)
const error = ref('')
const labels = computed(() => (r.value?.months || []).map((k) => `${MONTHS[Number(k.slice(5)) - 1]} ${k.slice(2, 4)}`))
const statusRows = computed(() => ORDER_STATUSES.filter((s) => r.value?.by_status?.[s.id]).map((s) => ({ label: s.label, count: r.value.by_status[s.id], color: COLORS[s.id] })))
const pct = (v, max) => `${Math.max(4, Math.round((Number(v) / (Number(max) || 1)) * 100))}%`

async function load() {
  error.value = ''
  try {
    r.value = (await axios.get('/api/v1/supplier/reports', { headers: auth.authHeader, params: { months: months.value } })).data
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudieron cargar los reportes.'
  }
}

function exportCsv() {
  const x = r.value
  const rows = [['Mes', 'Pedidos', 'Cotizado', 'Entregado'], ...x.months.map((m, i) => [m, x.orders[i], x.quoted[i], x.delivered[i]]), [],
    ['Mejores clientes', 'Pedidos', 'Monto'], ...x.top_shops.map((s) => [s.name, s.orders, Math.round(s.amount)]), [],
    ['Placas', 'Código', 'Piezas', 'm²'], ...x.top_boards.map((b) => [b.name, b.code, b.pieces, b.m2]), [],
    ['Herrajes', 'Código', 'Cantidad', 'Unidad'], ...x.top_hardware.map((h) => [h.name, h.code, h.qty, h.unit])]
  downloadCsv(`reporte-${months.value}m-${new Date().toISOString().slice(0, 10)}.csv`, rows)
}

onMounted(load)
</script>

<style scoped>
.k-chart-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 14px; }
.k-rank { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; font-size: 0.88rem; }
.k-rank > li { display: flex; align-items: center; gap: 10px; }
.k-rank-n { flex: none; width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; font-size: 0.75rem; font-weight: 800; color: var(--k-accent-ink); background: var(--k-accent-soft); }
.k-bar { display: block; height: 5px; margin-top: 4px; border-radius: 5px; background: #eee9e4; overflow: hidden; }
.k-bar span { display: block; height: 100%; border-radius: 5px; background: var(--k-accent); }
</style>
