<!-- Barra de opciones del croquis (E1). Overlay flotante, visible solo con la
     herramienta 'sketch' activa. Selector de lápiz + grilla. -->
<template>
  <div v-if="project.tool === 'sketch'" class="sketch-bar">
    <div class="sb-pencils">
      <button :class="{ on: project.sketchMode === 'line' }" @click="project.setSketchMode('line')" title="Línea (L)">╱</button>
      <button :class="{ on: project.sketchMode === 'rect' }" @click="project.setSketchMode('rect')" title="Rectángulo (R)">▭</button>
      <button :class="{ on: project.sketchMode === 'circle' }" @click="project.setSketchMode('circle')" title="Círculo">◯</button>
      <button :class="{ on: project.sketchMode === 'polygon' }" @click="project.setSketchMode('polygon')" title="Polígono">⬠</button>
      <button :class="{ on: project.sketchMode === 'arc' }" @click="project.setSketchMode('arc')" title="Arco">◜</button>
    </div>
    <label class="sb-grid">
      <input type="checkbox" :checked="project.sketchGrid.on"
        @change="project.setSketchGrid({ on: $event.target.checked })" />
      Grilla
    </label>
    <label class="sb-step">
      Paso
      <input type="number" min="1" step="10" :value="project.sketchGrid.mm"
        @change="project.setSketchGrid({ mm: Math.max(1, +$event.target.value) })" />
      mm
    </label>
    <label class="sb-step">
      Segmentos
      <input type="number" min="3" max="96" step="1" :value="project.sketchShape.circleSegments"
        @change="project.setSketchShape({ circleSegments: +$event.target.value })" />
    </label>
    <label class="sb-step">
      Lados
      <input type="number" min="3" max="24" step="1" :value="project.sketchShape.polygonSides"
        @change="project.setSketchShape({ polygonSides: +$event.target.value })" />
    </label>
  </div>
</template>

<script setup>
import { useProjectStore } from '../../stores/project'
const project = useProjectStore()
</script>

<style scoped>
.sketch-bar {
  position: absolute;
  left: calc(var(--su-rail-w) + 8px);
  bottom: 12px;
  z-index: var(--su-z-overlay);
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  background: var(--su-panel);
  border: 1px solid var(--su-border);
  border-radius: var(--su-radius);
  box-shadow: var(--su-shadow-float);
  color: var(--su-text);
  font-size: 0.8rem;
  flex-wrap: wrap;
}
.sb-pencils { display: flex; gap: 4px; }
.sb-pencils button {
  width: 28px; height: 28px; font-size: 1rem;
  background: var(--su-panel-2); border: 1px solid var(--su-border);
  border-radius: var(--su-radius); color: var(--su-text); cursor: pointer;
}
.sb-pencils button.on { background: var(--su-accent-soft); border-color: var(--su-accent); color: var(--su-accent); }
.sb-grid { display: flex; align-items: center; gap: 4px; }
.sb-step { display: flex; align-items: center; gap: 4px; }
.sb-step input { width: 52px; background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); border-radius: 4px; padding: 2px 4px; }
</style>
