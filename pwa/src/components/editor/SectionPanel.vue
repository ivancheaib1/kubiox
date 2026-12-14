<!-- Control del plano de sección (B3). Overlay flotante, visible solo cuando
     hay una sección plantada. Slider de posición, invertir lado, quitar. -->
<template>
  <div v-if="project.section" class="section-panel">
    <div class="sp-row">
      <span class="sp-label">Sección · eje {{ project.section.axis.toUpperCase() }}</span>
      <button class="sp-x" @click="project.clearSection()" aria-label="Quitar sección">✕</button>
    </div>
    <label class="sp-slider">
      Posición
      <input type="range" min="-2000" max="3000" step="5"
        :value="project.section.offset"
        @input="project.updateSection({ offset: Number($event.target.value) })" />
    </label>
    <button class="sp-flip" @click="project.updateSection({ flipped: !project.section.flipped })">
      Invertir lado
    </button>
  </div>
</template>

<script setup>
import { useProjectStore } from '../../stores/project'
const project = useProjectStore()
</script>

<style scoped>
.section-panel {
  position: absolute;
  left: calc(var(--su-rail-w) + 8px);
  bottom: 12px;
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
}
.sp-row { display: flex; align-items: center; justify-content: space-between; }
.sp-label {
  font-size: 0.72rem; font-weight: 800; text-transform: uppercase;
  letter-spacing: 0.05em; color: var(--su-text-dim);
}
.sp-x {
  width: 28px; height: 28px; border: 1px solid var(--su-border);
  border-radius: 6px; background: var(--su-panel-2); color: var(--su-text);
  cursor: pointer;
}
.sp-x:hover { border-color: var(--su-danger); color: var(--su-danger); }
.sp-slider { display: flex; flex-direction: column; gap: 4px; font-size: 0.8rem; color: var(--su-text); }
.sp-slider input { width: 100%; }
.sp-flip {
  min-height: var(--su-tap); border: 1px solid var(--su-border);
  border-radius: var(--su-radius); background: var(--su-panel-2);
  color: var(--su-text); font-size: 0.8rem; cursor: pointer;
}
.sp-flip:hover { border-color: var(--su-accent); color: var(--su-accent); }
</style>
