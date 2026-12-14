<!-- Tabla de precios de "Materiales y precios": una fila por ítem con su precio
     de la cuenta. Vacío = usa el precio del catálogo (se muestra de guía). -->
<template>
  <div class="pt">
    <div v-for="r in rows" :key="r.key" class="pt-row">
      <div class="pt-name">
        <span class="pt-label">{{ r.label }}</span>
        <span v-if="r.detail" class="pt-detail">{{ r.detail }}</span>
      </div>
      <label class="pt-price">
        <span class="pt-cur">{{ currency }}</span>
        <b v-if="readonly" class="pt-ro">{{ Number(r.value || 0).toLocaleString('es-PY') }}</b>
        <input v-else type="number" min="0" inputmode="decimal" :value="r.value ?? ''"
          :placeholder="r.fallback ? String(r.fallback) : 'Sin precio'"
          @input="$emit('set', r.key, $event.target.value)" @change="$emit('set', r.key, $event.target.value, true)" />
        <span v-if="unit" class="pt-unit">/{{ unit }}</span>
      </label>
    </div>
    <p v-if="!rows.length" class="pt-empty">No hay ítems.</p>
  </div>
</template>

<script setup>
defineProps({ rows: { type: Array, required: true }, currency: { type: String, default: 'Gs' }, unit: { type: String, default: '' }, readonly: { type: Boolean, default: false } })
defineEmits(['set'])
</script>

<style scoped>
.pt { display: flex; flex-direction: column; border: 1px solid var(--su-border); border-radius: var(--su-radius); overflow: hidden; }
.pt-row { display: flex; align-items: center; gap: 12px; padding: 8px 12px; border-bottom: 1px solid var(--su-border); }
.pt-row:last-child { border-bottom: none; }
.pt-row:nth-child(even) { background: var(--su-panel-2); }
.pt-name { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.pt-label { font-size: 0.9rem; font-weight: 600; }
.pt-detail { font-size: 0.74rem; color: var(--su-text-dim); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pt-price { display: flex; align-items: center; gap: 6px; flex-shrink: 0; font-size: 0.8rem; color: var(--su-text-dim); }
.pt-price input { width: 120px; padding: 7px 9px; border: 1px solid var(--su-border); border-radius: 8px; background: var(--su-panel); color: var(--su-text); font-size: 0.92rem; text-align: right; }
.pt-unit { min-width: 44px; }
.pt-ro { min-width: 120px; text-align: right; font-size: 0.92rem; color: var(--su-text); font-variant-numeric: tabular-nums; }
.pt-empty { padding: 12px; font-size: 0.85rem; color: var(--su-text-dim); }
@media (max-width: 560px) {
  .pt-price input { width: 96px; }
  .pt-unit { min-width: 0; }
}
</style>
