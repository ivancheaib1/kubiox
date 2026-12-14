<!-- Proyectos de los pedidos recibidos (un proyecto puede tener varios pedidos). -->
<template>
  <SupplierLayout>
    <KPageHeader title="Proyectos" :subtitle="`${projects.length} proyecto${projects.length === 1 ? '' : 's'} de los pedidos recibidos`" icon="cube" />
    <div class="k-toolbar">
      <label class="k-search"><KIcon name="search" :size="17" /><input v-model="search" class="k-input" placeholder="Buscar proyecto o taller" /></label>
    </div>
    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <article v-for="p in projects" :key="p.key" class="k-card k-card-pad">
        <div class="flex items-start gap-3">
          <span class="k-list-ico" style="width: 40px; height: 40px"><KIcon name="cube" :size="18" /></span>
          <div class="min-w-0 flex-1"><p class="truncate font-extrabold">{{ p.name }}</p><p class="k-sub truncate">{{ p.shop }} · último {{ timeAgo(p.last) }}</p></div>
        </div>
        <div class="mt-3 flex items-center justify-between text-sm"><span style="color: var(--k-dim)">{{ p.orders.length }} pedido{{ p.orders.length === 1 ? '' : 's' }}</span><b>{{ money(p.quoted, p.currency) }}</b></div>
        <div class="mt-3 flex flex-wrap gap-1.5">
          <router-link v-for="o in p.orders" :key="o.id" :to="{ name: 'supplier-order', params: { id: o.id } }" class="k-badge" :class="statusOf(o.status).tone" :title="o.status_label"><KIcon :name="statusOf(o.status).icon" :size="12" />N° {{ o.number }}</router-link>
        </div>
      </article>
    </div>
    <div v-if="loaded && !projects.length" class="k-card k-empty"><KIcon name="cube" :size="32" />Todavía no hay proyectos.</div>
  </SupplierLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import SupplierLayout from '../../layouts/SupplierLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { timeAgo } from '../../utils/format.js'
import { useSupplierOrders } from '../../composables/useSupplierOrders'
import { statusOf, money, dateText } from '../../utils/orders'

const { orders, loaded, load } = useSupplierOrders()
const search = ref('')
const projects = computed(() => {
  const map = new Map()
  for (const o of orders.value) {
    const key = `${o.shop?.id}|${o.project_id || o.project_name}`
    const p = map.get(key) || { key, name: o.project_name, shop: o.shop?.name || '', orders: [], last: o.created_at, quoted: 0, currency: o.currency }
    p.orders.push(o)
    if (o.created_at > p.last) p.last = o.created_at
    if (o.status !== 'cancelado') p.quoted += o.quote_amount || 0
    map.set(key, p)
  }
  const q = search.value.trim().toLowerCase()
  return [...map.values()].filter((p) => !q || p.name.toLowerCase().includes(q) || p.shop.toLowerCase().includes(q))
    .sort((a, b) => (a.last < b.last ? 1 : -1))
})
onMounted(() => load())
</script>
