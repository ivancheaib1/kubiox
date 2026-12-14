<!-- Encabezado de página: ícono + título (+ subtítulo) a la izquierda y acciones
     (slot) a la derecha. En el celular las acciones bajan a otra línea. -->
<template>
  <header class="k-ph">
    <div class="k-ph-main">
      <span v-if="icon" class="k-ph-ico"><KIcon :name="icon" :size="22" /></span>
      <div class="min-w-0">
        <h1 class="k-page-title truncate">{{ title }}</h1>
        <p v-if="subtitle || $slots.subtitle" class="k-ph-sub"><slot name="subtitle">{{ subtitle }}</slot></p>
      </div>
    </div>
    <div v-if="$slots.default" class="k-ph-actions"><slot /></div>
  </header>
</template>

<script setup>
import KIcon from './KIcon.vue'
defineProps({ title: { type: String, required: true }, subtitle: String, icon: String })
</script>

<style scoped>
.k-ph { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 16px; margin-bottom: 20px; }
.k-ph-main { display: flex; align-items: center; gap: 14px; min-width: 0; }
.k-ph-ico {
  flex: none; width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center;
  color: var(--k-accent); background: var(--k-accent-soft); border: 1px solid color-mix(in srgb, var(--k-accent) 20%, transparent);
}
.k-ph-sub { margin: 2px 0 0; font-size: 0.88rem; color: var(--k-dim); }
.k-ph-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
</style>
