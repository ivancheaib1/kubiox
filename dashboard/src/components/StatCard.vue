<!-- Indicador del resumen: ícono, etiqueta y valor. Con `to` es un enlace a su sección. -->
<template>
  <component :is="to ? 'router-link' : 'div'" :to="to || undefined" class="k-card k-stat" :class="{ link: !!to }">
    <span v-if="icon" class="k-stat-ico" :class="tone"><KIcon :name="icon" :size="20" /></span>
    <span class="min-w-0">
      <span class="k-stat-label">{{ label }}</span>
      <span class="k-stat-value">{{ value }}</span>
      <span v-if="hint" class="k-stat-hint">{{ hint }}</span>
    </span>
  </component>
</template>

<script setup>
import KIcon from './ui/KIcon.vue'
defineProps({ label: String, value: [String, Number], icon: String, hint: String, to: [Object, String], tone: { type: String, default: '' } })
</script>

<style scoped>
.k-stat { display: flex; align-items: center; gap: 14px; padding: 18px; transition: transform 0.2s, border-color 0.2s; }
.k-stat.link:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--k-accent) 35%, transparent); }
.k-stat-ico { flex: none; width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center; color: var(--k-accent); background: var(--k-accent-soft); }
.k-stat-ico.ok { color: var(--k-ok); background: var(--k-ok-soft); }
.k-stat-ico.warn { color: var(--k-warn); background: var(--k-warn-soft); }
.k-stat-ico.danger { color: var(--k-danger); background: var(--k-danger-soft); }
.k-stat-ico.info { color: var(--k-info); background: var(--k-info-soft); }
.k-stat-label { display: block; font-size: 0.72rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--k-faint); }
.k-stat-value { display: block; margin-top: 2px; font-size: 1.65rem; font-weight: 900; letter-spacing: -0.03em; line-height: 1.1; color: var(--k-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.k-stat-hint { display: block; margin-top: 2px; font-size: 0.78rem; color: var(--k-dim); }
/* Celular: dos por fila, ícono arriba y más compacto. */
@media (max-width: 520px) {
  .k-stat { flex-direction: column; align-items: flex-start; gap: 10px; padding: 14px; }
  .k-stat-ico { width: 36px; height: 36px; border-radius: 11px; }
  .k-stat-value { font-size: 1.3rem; }
  .k-stat-label { font-size: 0.66rem; }
  .k-stat-hint { font-size: 0.72rem; }
}
</style>
