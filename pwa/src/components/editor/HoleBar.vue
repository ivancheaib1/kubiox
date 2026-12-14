<!-- Barra de opciones de la herramienta Hueco (E2b). Overlay flotante, visible
     solo con tool === 'hole'. Selector de lápiz + Pasante/profundidad + lista de
     cortes (hover = resalta en 3D). -->
<template>
  <div v-if="project.tool === 'hole'" class="hole-bar">
    <div class="hb-pencils">
      <button :class="{ on: project.sketchMode === 'line' }" @click="project.setSketchMode('line')" title="Línea">╱</button>
      <button :class="{ on: project.sketchMode === 'rect' }" @click="project.setSketchMode('rect')" title="Rectángulo">▭</button>
      <button :class="{ on: project.sketchMode === 'circle' }" @click="project.setSketchMode('circle')" title="Círculo">◯</button>
      <button :class="{ on: project.sketchMode === 'polygon' }" @click="project.setSketchMode('polygon')" title="Polígono">⬠</button>
      <button :class="{ on: project.sketchMode === 'arc' }" @click="project.setSketchMode('arc')" title="Arco">◜</button>
    </div>
    <label class="hb-through">
      <input type="checkbox" :checked="project.holeThrough" @change="project.setHoleOpts({ through: $event.target.checked })" />
      Pasante
    </label>
    <label v-if="!project.holeThrough" class="hb-step">
      Prof.
      <input type="number" min="1" step="10" :value="project.holeDepth"
        @change="project.setHoleOpts({ depth: +$event.target.value })" /> mm
    </label>
    <label v-if="project.sketchMode === 'circle'" class="hb-step">
      Segmentos
      <input type="number" min="3" max="96" :value="project.sketchShape.circleSegments"
        @change="project.setSketchShape({ circleSegments: +$event.target.value })" />
    </label>
    <label v-if="project.sketchMode === 'polygon'" class="hb-step">
      Lados
      <input type="number" min="3" max="24" :value="project.sketchShape.polygonSides"
        @change="project.setSketchShape({ polygonSides: +$event.target.value })" />
    </label>
    <div v-if="project.cuts.length" class="hb-list">
      <!-- Selección por CLICK, no por hover: con @mouseleave el inspector
           (CutPanel) se desmontaba apenas el puntero salía de la fila camino al
           propio inspector, y quedaba inalcanzable con la herramienta activa. -->
      <div v-for="(c, i) in project.cuts" :key="c.id" class="hb-row"
        :class="{ sel: c.id === project.selectedCutId }"
        @click="project.selectCut(c.id)">
        <span>Hueco {{ i + 1 }} · {{ c.depth === 'through' ? 'pasante' : c.depth + ' mm' }}</span>
        <button class="hb-x" title="Eliminar" @click.stop="project.removeCut(c.id)">🗑</button>
      </div>
      <button class="hb-clear" @click="project.clearCuts()">Borrar todos</button>
    </div>
  </div>
</template>

<script setup>
import { useProjectStore } from '../../stores/project'
const project = useProjectStore()
</script>

<style scoped>
.hole-bar {
  position: absolute; left: calc(var(--su-rail-w) + 8px); bottom: 52px;
  z-index: var(--su-z-overlay); display: flex; flex-direction: column; align-items: stretch;
  gap: 8px; padding: 8px 12px; background: var(--su-panel); border: 1px solid var(--su-border);
  border-radius: var(--su-radius); box-shadow: var(--su-shadow-float); color: var(--su-text); font-size: 0.8rem;
}
.hb-pencils { display: flex; gap: 4px; }
.hb-pencils button {
  width: 28px; height: 28px; font-size: 1rem; background: var(--su-panel-2);
  border: 1px solid var(--su-border); border-radius: var(--su-radius); color: var(--su-text); cursor: pointer;
}
.hb-pencils button.on { background: var(--su-accent-soft); border-color: var(--su-accent); color: var(--su-accent); }
.hb-through, .hb-step { display: flex; align-items: center; gap: 4px; }
.hb-step input { width: 56px; background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); border-radius: 4px; padding: 2px 4px; }
.hb-list { display: flex; flex-direction: column; gap: 2px; max-height: 180px; overflow-y: auto; min-width: 180px; }
.hb-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 2px 6px; border-radius: 4px; cursor: pointer; }
.hb-row.sel { background: var(--su-accent-soft); }
.hb-row:hover { background: var(--su-panel-2); }
.hb-x { background: none; border: none; cursor: pointer; font-size: 0.85rem; padding: 0 2px; }
.hb-clear { background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-danger); border-radius: var(--su-radius); padding: 4px; cursor: pointer; font-size: 0.75rem; }
</style>
