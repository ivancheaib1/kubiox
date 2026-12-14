<!-- Aviso "Subir de nivel" para planes sin CRM (Mi Resumen, Mis Clientes y CRM). -->
<template>
  <div class="k-card k-upgrade mb-4 flex flex-wrap items-center gap-4 p-5">
    <span class="k-upgrade-ico"><KIcon name="sparkles" :size="22" /></span>
    <div class="min-w-[220px] flex-1">
      <p class="font-extrabold">Subí de nivel {{ planNames ? `a ${planNames}` : '' }}</p>
      <p class="mt-1 text-sm" style="color: var(--k-dim)">
        {{ compact ? 'Sumá el CRM: embudo de ventas, seguimientos, historial de contacto y cobros/señas.'
          : 'Con el CRM ordenás tus ventas: embudo por etapas (presupuestado, aprobado, en producción...), recordatorios de seguimiento, historial de llamadas y WhatsApp, y control de señas y saldos por trabajo.' }}
      </p>
    </div>
    <router-link :to="{ name: 'my-plan' }" class="k-btn-primary"><KIcon name="plan" :size="16" />Ver planes</router-link>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import KIcon from '../ui/KIcon.vue'
const props = defineProps({ plans: { type: Array, default: () => [] }, compact: Boolean })
const planNames = computed(() => props.plans.map((p) => p.name).join(' o '))
</script>

<style scoped>
.k-upgrade { background: linear-gradient(120deg, var(--k-accent-soft), var(--k-surface) 60%); border-color: color-mix(in srgb, var(--k-accent) 25%, transparent); }
.k-upgrade-ico { flex: none; width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center; color: #fff; background: var(--k-accent); }
</style>
