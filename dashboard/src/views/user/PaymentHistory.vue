<template>
  <UserLayout>
    <KPageHeader title="Historial de pagos" :subtitle="`${payments.length} pago${payments.length === 1 ? '' : 's'} · ${fmtTotal} cobrados`" icon="history">
      <button class="k-btn-ghost" :disabled="!payments.length" @click="exportCsv"><KIcon name="download" :size="16" />Exportar CSV</button>
      <router-link :to="{ name: 'my-plan' }" class="k-btn-primary"><KIcon name="plan" :size="16" />Mi plan</router-link>
    </KPageHeader>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>
    <div class="k-card k-table-wrap">
      <table class="k-table k-table-cards">
        <thead><tr><th class="k-th">Fecha</th><th class="k-th">Monto</th><th class="k-th">Estado</th><th class="k-th text-right">Factura</th></tr></thead>
        <tbody>
          <tr v-for="p in payments" :key="p.id">
            <td class="k-td k-cell-main"><span class="flex items-center gap-3"><span class="k-list-ico"><KIcon name="card" :size="16" /></span>{{ fmtDate(p.paid_at || p.created_at) }}</span></td>
            <td class="k-td font-bold" data-label="Monto">{{ p.currency }} {{ Number(p.amount).toLocaleString('es-PY') }}</td>
            <td class="k-td" data-label="Estado"><span class="k-badge" :class="st(p.status).tone"><KIcon :name="st(p.status).icon" :size="12" />{{ st(p.status).label }}</span></td>
            <td class="k-td"><div class="k-actions"><a v-if="p.invoice_url" :href="p.invoice_url" target="_blank" rel="noopener" class="k-icon-btn" title="Ver factura" aria-label="Ver factura"><KIcon name="file" /></a><span v-else class="k-sub">—</span></div></td>
          </tr>
        </tbody>
      </table>
      <div v-if="!payments.length" class="k-empty"><KIcon name="card" :size="32" />{{ loading ? 'Cargando…' : 'Sin pagos registrados.' }}</div>
    </div>
  </UserLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import UserLayout from '../../layouts/UserLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { useAuthStore } from '../../stores/auth'
import { fmtDate, downloadCsv } from '../../utils/format.js'

const auth = useAuthStore()
const payments = ref([])
const loading = ref(true)
const error = ref('')
const STATUS = { paid: ['Pagado', 'ok', 'check'], pending: ['Pendiente', 'warn', 'clock'], rejected: ['Rechazado', 'danger', 'ban'], canceled: ['Reemplazado', '', 'refresh'], failed: ['Fallido', 'danger', 'alert'], refunded: ['Devuelto', '', 'refresh'] }
const st = (s) => { const v = STATUS[s] || [s, '', 'dot']; return { label: v[0], tone: v[1], icon: v[2] } }
const fmtTotal = computed(() => {
  const by = {}
  for (const p of payments.value) if (p.status === 'paid') by[p.currency] = (by[p.currency] || 0) + Number(p.amount || 0)
  return Object.entries(by).map(([c, n]) => `${c} ${n.toLocaleString('es-PY')}`).join(' + ') || '0'
})
function exportCsv() {
  downloadCsv(`mis-pagos-${new Date().toISOString().slice(0, 10)}.csv`, [['Fecha', 'Moneda', 'Monto', 'Estado', 'Factura'], ...payments.value.map((p) => [p.paid_at || p.created_at, p.currency, p.amount, st(p.status).label, p.invoice_url])])
}
onMounted(async () => {
  try {
    payments.value = (await axios.get('/api/v1/payments/', { headers: auth.authHeader })).data
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudieron cargar los pagos'
  } finally {
    loading.value = false
  }
})
</script>
