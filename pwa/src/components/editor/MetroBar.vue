<!-- Barra de opciones del Metro (B4). Overlay flotante, visible solo con la
     herramienta 'tape' activa. Pista de uso + botón para borrar todas las guías
     + lista con borrado individual (hover = resalta la guía en 3D). -->
<template>
  <div v-if="project.tool === 'tape'" class="metro-bar">
    <span class="mb-hint">Clic en un punto, mové y clic para fijar (o arrastrá) · Sobre una guía: crea otra paralela · Esc cancela · Ctrl: solo medir</span>
    <button class="mb-clear" :disabled="!project.guides.length" @click="project.clearGuides()">
      Borrar guías ({{ project.guides.length }})
    </button>
    <div v-if="project.guides.length" class="mb-list">
      <div v-for="(g, i) in project.guides" :key="g.id" class="mb-row"
        :class="{ sel: g.id === project.selectedGuideId }"
        @mouseenter="project.selectGuide(g.id)" @mouseleave="project.selectGuide(null)">
        <span>Guía {{ i + 1 }} · {{ g.type === 'line' ? 'línea' : 'punto' }}</span>
        <button class="mb-x" title="Eliminar" @click="project.removeGuide(g.id)">🗑</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useProjectStore } from '../../stores/project'
const project = useProjectStore()
</script>

<style scoped>
.metro-bar {
  position: absolute;
  left: calc(var(--su-rail-w) + 8px);
  bottom: 52px;
  z-index: var(--su-z-overlay);
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
  padding: 8px 12px;
  background: var(--su-panel);
  border: 1px solid var(--su-border);
  border-radius: var(--su-radius);
  box-shadow: var(--su-shadow-float);
  color: var(--su-text);
  font-size: 0.8rem;
}
.mb-clear {
  padding: 4px 10px;
  background: var(--su-panel-2);
  border: 1px solid var(--su-border);
  border-radius: var(--su-radius);
  color: var(--su-text);
  font-size: 0.8rem;
  cursor: pointer;
}
.mb-clear:disabled { opacity: 0.5; cursor: default; }
.mb-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 180px;
  overflow-y: auto;
  min-width: 180px;
}
.mb-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 2px 6px;
  border-radius: 4px;
}
.mb-row.sel { background: var(--su-accent-soft); }
.mb-row:hover { background: var(--su-panel-2); }
.mb-x {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 0.85rem;
  padding: 0 2px;
}
</style>
