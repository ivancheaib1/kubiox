<!-- Inspector del plano de referencia (C): opacidad, escala, posición y quitar.
     Hermano de FloorPanel / DrawnSolidPanel. Se muestra con
     project.selectedRefPlan && project.refPlan (ver DesignerView.vue). -->
<template>
  <div v-if="refPlan" class="rp-panel">
    <div class="rp-head">
      <span class="rp-title">Plano de referencia</span>
      <button class="rp-x" @click="project.selectRefPlan(false)" aria-label="Cerrar">✕</button>
    </div>
    <label class="rp-row">Opacidad (%)
      <input type="number" min="0" max="100" step="5"
        :value="Math.round((refPlan.opacity ?? 0.3) * 100)"
        @change="project.setRefPlanView({ opacity: Math.max(0, Math.min(1, +$event.target.value / 100)) })" />
    </label>
    <label class="rp-row">Escala (%)
      <input type="number" min="10" step="5"
        :value="Math.round((refPlan.transform?.scale ?? 1) * 100)"
        @change="project.setRefPlanTransform({ scale: Math.max(0.1, +$event.target.value / 100) })" />
    </label>
    <label class="rp-row">Posición X (mm)
      <input type="number" step="50"
        :value="Math.round(refPlan.transform?.x ?? 0)"
        @change="project.setRefPlanTransform({ x: Math.round(+$event.target.value) })" />
    </label>
    <label class="rp-row">Altura Y (mm)
      <input type="number" step="50"
        :value="Math.round(refPlan.transform?.y ?? 0)"
        @change="project.setRefPlanTransform({ y: Math.round(+$event.target.value) })" />
    </label>
    <label class="rp-row">Posición Z (mm)
      <input type="number" step="50"
        :value="Math.round(refPlan.transform?.z ?? 0)"
        @change="project.setRefPlanTransform({ z: Math.round(+$event.target.value) })" />
    </label>
    <button class="rp-del" @click="project.clearRefPlan()">Quitar plano</button>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useProjectStore } from '../../stores/project'
const project = useProjectStore()
const refPlan = computed(() => project.refPlan)
</script>

<style scoped>
.rp-panel {
  position: absolute;
  right: 12px;
  top: 64px;
  z-index: var(--su-z-overlay);
  width: 220px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  background: var(--su-panel);
  border: 1px solid var(--su-border);
  border-radius: var(--su-radius);
  box-shadow: var(--su-shadow-float);
  color: var(--su-text);
  font-size: 0.8rem;
}
.rp-head { display: flex; align-items: center; gap: 8px; }
.rp-title { flex: 1; font-weight: 600; }
.rp-x { background: none; border: none; color: var(--su-text-dim); cursor: pointer; font-size: 0.9rem; }
.rp-row { display: flex; justify-content: space-between; align-items: center; }
.rp-row input[type="number"] { width: 84px; background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); border-radius: 4px; padding: 2px 4px; }
.rp-del { background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-danger); border-radius: var(--su-radius); padding: 6px; cursor: pointer; }
</style>
