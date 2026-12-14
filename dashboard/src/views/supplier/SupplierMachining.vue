<!-- Cola de mecanización: pedidos recibidos/cotizados/en producción con lo que hay
     que cortar y mecanizar (cazoletas, ranuras) y sus archivos para la máquina. -->
<template>
  <SupplierLayout>
    <KPageHeader title="Mecanización" subtitle="Cola de corte y mecanizado, con los archivos para la máquina" icon="machine">
      <button class="k-btn-ghost" @click="load()"><KIcon name="refresh" :size="16" />Actualizar</button>
    </KPageHeader>
    <p class="k-msg"><KIcon name="info" />Descargá el CSV para el optimizador / CNC y el PDF con los planos de cada pieza (cazoletas, ranuras y LED con sus medidas).</p>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>
    <div class="k-toolbar">
      <label class="k-field" style="flex-direction: row; align-items: center; gap: 8px"><KIcon name="machine" :size="18" style="color: var(--k-accent)" />Exportar para
        <select v-model="exportProfile" class="k-input w-auto" aria-label="Máquina o programa"><option v-for="p in exportProfiles" :key="p.id" :value="p.id">{{ p.name }}</option></select>
      </label>
      <router-link :to="{ name: 'supplier-machines' }" class="k-btn-ghost k-btn-sm"><KIcon name="settings" :size="14" />Perfiles</router-link>
    </div>
    <div class="k-board">
      <section v-for="col in COLUMNS" :key="col.id" class="k-col" :style="{ '--c': col.color }">
        <header class="k-col-head"><span class="flex items-center gap-2"><span class="k-col-dot"></span><b>{{ col.label }}</b></span><span class="k-badge">{{ byStatus(col.ids).length }}</span></header>
        <article v-for="o in byStatus(col.ids)" :key="o.id" class="k-job">
          <div class="flex items-start justify-between gap-2">
            <router-link :to="{ name: 'supplier-order', params: { id: o.id } }" class="min-w-0 font-bold hover:underline">N° {{ o.number }} · {{ o.project_name }}</router-link>
            <span class="k-badge" :class="statusOf(o.status).tone">{{ o.status_label }}</span>
          </div>
          <p class="k-sub">{{ o.shop?.name }} · {{ timeAgo(o.created_at) }}</p>
          <div class="mt-2 flex flex-wrap gap-1.5">
            <span class="k-badge"><KIcon name="layers" :size="12" />{{ o.summary.pieces ?? '—' }} piezas</span>
            <span v-if="o.summary.hinges" class="k-badge info">{{ o.summary.hinges }} cazoletas</span>
            <span v-if="o.summary.grooves" class="k-badge info">{{ o.summary.grooves }} ranuras</span>
          </div>
          <p v-if="o.summary.boards_text" class="k-sub mt-1 truncate" :title="o.summary.boards_text">{{ o.summary.boards_text }}</p>
          <div class="mt-3 flex flex-wrap items-center gap-1">
            <button class="k-icon-btn ok" :title="`Exportar para ${profileName}`" aria-label="Exportar para la máquina" @click="exportFor(o)"><KIcon name="machine" /></button>
            <button v-if="o.has_csv" class="k-icon-btn" title="CSV de corte y mecanizado de la app" aria-label="Descargar CSV" @click="file(o, 'csv')"><KIcon name="download" /></button>
            <button v-if="o.has_pdf" class="k-icon-btn" title="PDF con planos" aria-label="Descargar PDF" @click="file(o, 'pdf')"><KIcon name="file" /></button>
            <span class="flex-1"></span>
            <button v-if="col.next" class="k-btn-primary k-btn-sm" :disabled="busyId === o.id" @click="advance(o, col.next)"><KIcon name="chevronRight" :size="14" />{{ col.nextLabel }}</button>
          </div>
        </article>
        <p v-if="loaded && !byStatus(col.ids).length" class="k-sub px-1">Nada por acá.</p>
      </section>
    </div>
  </SupplierLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import SupplierLayout from '../../layouts/SupplierLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { timeAgo } from '../../utils/format.js'
import { useExportProfiles } from '../../composables/useExportProfiles'
import { useAuthStore } from '../../stores/auth'
import { useSupplierOrders } from '../../composables/useSupplierOrders'
import { statusOf, dateText, downloadOrderFile } from '../../utils/orders'

const COLUMNS = [
  { id: 'nuevos', label: 'Por empezar', color: '#2563eb', ids: ['enviado', 'recibido', 'cotizado'], next: 'en_produccion', nextLabel: 'Pasar a producción' },
  { id: 'prod', label: 'En producción', color: '#7c3aed', ids: ['en_produccion'], next: 'listo', nextLabel: 'Marcar listo' },
  { id: 'listos', label: 'Listos', color: '#0d9488', ids: ['listo'], next: 'entregado', nextLabel: 'Entregado' }
]
const auth = useAuthStore()
const { orders, loaded, error, load, update } = useSupplierOrders()
const byStatus = (ids) => orders.value.filter((o) => ids.includes(o.status))
const file = (o, kind) => downloadOrderFile(`/api/v1/supplier/orders/${o.id}/files/${kind}`, `pedido-${o.number}.${kind}`, auth.authHeader)
const busyId = ref(null)
const { profiles: exportProfiles, selected: exportProfile, download: downloadExport } = useExportProfiles()
const profileName = computed(() => exportProfiles.value.find((p) => p.id === exportProfile.value)?.name || 'la máquina')
const exportFor = (o) => downloadExport(o, exportProfile.value).catch((e) => { error.value = e.response?.data?.detail || 'No se pudo exportar.' })
async function advance(o, status) {
  busyId.value = o.id
  try { await update(o, { status }) } catch (e) { error.value = e.response?.data?.detail || 'No se pudo actualizar.' } finally { busyId.value = null }
}
onMounted(() => load())
</script>

<style scoped>
.k-board { display: grid; gap: 12px; grid-template-columns: repeat(3, minmax(260px, 1fr)); overflow-x: auto; padding-bottom: 8px; }
.k-col { display: flex; flex-direction: column; gap: 10px; padding: 10px; border-radius: var(--k-radius); background: #efece8; border-top: 3px solid var(--c); }
.k-col-head { display: flex; align-items: center; justify-content: space-between; padding: 2px 4px; font-size: 0.88rem; }
.k-col-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--c); }
.k-job { padding: 12px; border-radius: 12px; background: var(--k-surface); border: 1px solid var(--k-line); font-size: 0.88rem; transition: transform 0.15s, box-shadow 0.15s; }
.k-job:hover { transform: translateY(-1px); box-shadow: 0 8px 18px -10px rgba(26, 26, 26, 0.3); }
@media (max-width: 860px) { .k-board { grid-template-columns: 1fr; } }
</style>
