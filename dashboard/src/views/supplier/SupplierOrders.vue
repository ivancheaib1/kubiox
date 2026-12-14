<template>
  <SupplierLayout>
    <KPageHeader title="Pedidos" :subtitle="`${orders.length} pedido${orders.length === 1 ? '' : 's'}${status ? ' · ' + statusOf(status).label : ''}`" icon="cart">
      <button class="k-btn-ghost" :disabled="!filtered.length" @click="exportCsv"><KIcon name="download" :size="16" />Exportar CSV</button>
      <router-link :to="{ name: 'supplier-order-new' }" class="k-btn-primary"><KIcon name="plus" :size="16" />Nuevo pedido</router-link>
    </KPageHeader>
    <nav class="k-tabs">
      <button class="k-tab" :class="{ on: !status }" @click="setStatus('')"><KIcon name="layers" :size="16" />Todos</button>
      <button v-for="s in ORDER_STATUSES" :key="s.id" class="k-tab" :class="{ on: status === s.id }" @click="setStatus(s.id)"><KIcon :name="s.icon" :size="16" />{{ s.label }}</button>
    </nav>
    <div class="k-toolbar">
      <label class="k-search"><KIcon name="search" :size="17" /><input v-model="search" class="k-input" placeholder="Buscar por N°, taller o proyecto" /></label>
      <span v-if="clientName" class="k-badge accent">Taller: {{ clientName }}<router-link :to="{ name: 'supplier-orders' }" class="ml-1" aria-label="Quitar filtro"><KIcon name="x" :size="12" /></router-link></span>
      <span class="ml-auto text-sm" style="color: var(--k-faint)">{{ filtered.length }} de {{ orders.length }}</span>
    </div>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>
    <OrderTable :orders="filtered" :empty-text="loaded ? 'No hay pedidos con ese filtro.' : 'Cargando…'" />
  </SupplierLayout>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SupplierLayout from '../../layouts/SupplierLayout.vue'
import OrderTable from './OrderTable.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { downloadCsv } from '../../utils/format.js'
import { useSupplierOrders } from '../../composables/useSupplierOrders'
import { ORDER_STATUSES, statusOf } from '../../utils/orders'

const route = useRoute()
const router = useRouter()
const { orders, loaded, error, load } = useSupplierOrders()
const search = ref('')
const status = computed(() => route.query.estado || '')
const clientName = computed(() => (route.query.cliente && orders.value[0]?.shop?.name) || '')
function setStatus(s) { router.replace({ query: { ...route.query, estado: s || undefined } }) }
watch(() => [route.query.estado, route.query.cliente], () => load({ status: route.query.estado || undefined, owner_id: route.query.cliente || undefined }), { immediate: true })
const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return orders.value
  return orders.value.filter((o) => String(o.number) === q || o.project_name.toLowerCase().includes(q) || (o.shop?.name || '').toLowerCase().includes(q))
})
function exportCsv() {
  downloadCsv(`pedidos-${new Date().toISOString().slice(0, 10)}.csv`, [['N°', 'Taller', 'Proyecto', 'Piezas', 'Estado', 'Moneda', 'Cotización', 'Fecha'],
    ...filtered.value.map((o) => [o.number, o.shop?.name, o.project_name, o.summary?.pieces, o.status_label, o.currency, o.quote_amount, o.created_at])])
}
</script>
