<!-- Inspector del corte seleccionado (E2b). Hermano de DrawnSolidPanel. -->
<template>
  <div v-if="cut" class="cut-panel">
    <div class="cp-head">
      <input class="cp-name" :value="cut.name" @change="upd({ name: $event.target.value })" />
      <button class="cp-x" @click="project.selectCut(null)" aria-label="Cerrar">✕</button>
    </div>
    <label class="cp-row">
      <input type="checkbox" :checked="cut.depth === 'through'"
        @change="upd({ depth: $event.target.checked ? 'through' : 100 })" />
      Pasante
    </label>
    <label v-if="cut.depth !== 'through'" class="cp-row">Profundidad (mm)
      <input type="number" min="1" step="10" :value="cut.depth"
        @change="upd({ depth: Math.max(1, Math.round(+$event.target.value) || 1) })" />
    </label>
    <button class="cp-del" @click="project.removeCut(cut.id)">Borrar hueco</button>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useProjectStore } from '../../stores/project'
const project = useProjectStore()
const cut = computed(() => project.cuts.find((c) => c.id === project.selectedCutId) || null)
function upd(partial) { if (cut.value) project.updateCut(cut.value.id, partial) }
</script>

<style scoped>
.cut-panel {
  position: absolute; right: 12px; top: 64px; z-index: var(--su-z-overlay); width: 220px;
  display: flex; flex-direction: column; gap: 8px; padding: 12px;
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: var(--su-radius);
  box-shadow: var(--su-shadow-float); color: var(--su-text); font-size: 0.8rem;
}
.cp-head { display: flex; align-items: center; gap: 8px; }
.cp-name { flex: 1; background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); border-radius: 4px; padding: 3px 6px; }
.cp-x { background: none; border: none; color: var(--su-text-dim); cursor: pointer; font-size: 0.9rem; }
.cp-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.cp-row input[type="number"] { width: 84px; background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); border-radius: 4px; padding: 2px 4px; }
.cp-del { background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-danger); border-radius: var(--su-radius); padding: 6px; cursor: pointer; }
</style>
