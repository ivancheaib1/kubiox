<template>
  <SupplierLayout>
    <KPageHeader title="Resumen" subtitle="Pedidos de los talleres, de un vistazo" icon="dashboard">
      <router-link :to="{ name: 'supplier-order-new' }" class="k-btn-primary"><KIcon name="plus" :size="16" />Nuevo pedido</router-link>
    </KPageHeader>
    <div v-if="stats" class="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <StatCard icon="cart" label="Pedidos abiertos" :value="stats.open_orders" :to="{ name: 'supplier-orders' }" />
      <StatCard icon="calendar" label="Este mes" :value="stats.orders_this_month" tone="info" />
      <StatCard icon="client" label="Talleres clientes" :value="stats.shops" tone="warn" :to="{ name: 'supplier-clients' }" />
      <StatCard icon="money" label="Entregado" :value="money(stats.delivered_amount)" tone="ok" hint="Suma cotizada" />
    </div>

    <div v-if="stats" class="mb-4 grid gap-4 lg:grid-cols-3">
      <section class="k-card k-card-pad lg:col-span-2">
        <h2 class="k-sec mb-3"><KIcon name="pipeline" />Pedidos por estado</h2>
        <KChart type="bar" height="220px" :labels="ORDER_STATUSES.map((s) => s.label)" :series="[{ label: 'Pedidos', data: ORDER_STATUSES.map((s) => stats.by_status[s.id]?.count || 0), colors: ORDER_STATUSES.map((s) => COLORS[s.id]) }]" empty-text="Todavía no llegaron pedidos" aria-label="Pedidos por estado" />
      </section>
      <section class="k-card k-card-pad">
        <h2 class="k-sec mb-3"><KIcon name="filter" />Ir a…</h2>
        <nav class="grid gap-1">
          <router-link v-for="s in ORDER_STATUSES" :key="s.id" :to="{ name: 'supplier-orders', query: { estado: s.id } }" class="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-[color:var(--k-accent-soft)]">
            <span class="k-list-dot" style="margin: 0" :style="{ background: COLORS[s.id] }"></span>{{ s.label }}<span class="k-badge ml-auto">{{ stats.by_status[s.id]?.count || 0 }}</span>
          </router-link>
        </nav>
      </section>
    </div>

    <div class="mb-3 flex items-center justify-between"><h2 class="k-sec"><KIcon name="clock" />Últimos pedidos</h2><router-link :to="{ name: 'supplier-orders' }" class="k-btn-ghost k-btn-sm">Ver todos<KIcon name="chevronRight" :size="14" /></router-link></div>
    <OrderTable :orders="orders.slice(0, 8)" :empty-text="loaded ? 'Todavía no llegaron pedidos.' : 'Cargando…'" />
  </SupplierLayout>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import axios from 'axios'
import SupplierLayout from '../../layouts/SupplierLayout.vue'
import StatCard from '../../components/StatCard.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import KChart from '../../components/ui/KChart.vue'
import OrderTable from './OrderTable.vue'
import { useAuthStore } from '../../stores/auth'
import { useSupplierOrders } from '../../composables/useSupplierOrders'
import { ORDER_STATUSES, money } from '../../utils/orders'

const COLORS = { enviado: '#64748b', recibido: '#2563eb', cotizado: '#eab308', en_produccion: '#7c3aed', listo: '#0d9488', entregado: '#15803d', cancelado: '#dc2626' }
const auth = useAuthStore()
const stats = ref(null)
const { orders, loaded, load } = useSupplierOrders()
onMounted(async () => {
  load()
  try { stats.value = (await axios.get('/api/v1/supplier/stats', { headers: auth.authHeader })).data } catch { /* sin datos */ }
})
</script>
