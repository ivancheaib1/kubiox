<!-- Tabla de pedidos del proveedor (clic en una fila = detalle). En el celular cada
     fila es una tarjeta. -->
<template>
  <div class="k-card k-table-wrap">
    <table v-if="orders.length" class="k-table k-table-cards">
      <thead><tr><th class="k-th">Pedido</th><th class="k-th">Taller</th><th class="k-th text-center">Piezas</th><th class="k-th">Estado</th><th class="k-th text-right">Cotización</th><th class="k-th k-col-wide">Fecha</th><th class="k-th"></th></tr></thead>
      <tbody>
        <tr v-for="o in orders" :key="o.id" class="cursor-pointer" @click="$router.push({ name: 'supplier-order', params: { id: o.id } })">
          <td class="k-td k-cell-main"><span class="flex min-w-0 items-center gap-3"><span class="k-av" style="font-size: 0.72rem">#{{ o.number }}</span><b class="truncate">{{ o.project_name }}</b></span></td>
          <td class="k-td" data-label="Taller">{{ o.shop?.name || '—' }}</td>
          <td class="k-td text-center" data-label="Piezas">{{ o.summary?.pieces ?? '—' }}</td>
          <td class="k-td" data-label="Estado"><span class="k-badge" :class="statusOf(o.status).tone"><KIcon :name="statusOf(o.status).icon" :size="12" />{{ o.status_label }}</span></td>
          <td class="k-td whitespace-nowrap text-right font-bold" data-label="Cotización">{{ money(o.quote_amount, o.currency) }}</td>
          <td class="k-td k-col-wide whitespace-nowrap" data-label="Fecha" style="color: var(--k-dim)">{{ timeAgo(o.created_at) }}</td>
          <td class="k-td"><div class="k-actions"><router-link :to="{ name: 'supplier-order', params: { id: o.id } }" class="k-icon-btn" title="Abrir pedido" aria-label="Abrir pedido" @click.stop><KIcon name="chevronRight" /></router-link></div></td>
        </tr>
      </tbody>
    </table>
    <div v-else class="k-empty"><KIcon name="cart" :size="32" />{{ emptyText }}</div>
  </div>
</template>

<script setup>
import KIcon from '../../components/ui/KIcon.vue'
import { statusOf, money } from '../../utils/orders'
import { timeAgo } from '../../utils/format.js'
defineProps({ orders: { type: Array, required: true }, emptyText: { type: String, default: 'No hay pedidos.' } })
</script>
