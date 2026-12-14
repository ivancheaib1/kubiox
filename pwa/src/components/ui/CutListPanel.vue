<template>
  <div class="cut-panel">
    <div class="cut-header">
      <span>{{ cut.totalBoards }} tablero(s) {{ board.width }}×{{ board.height }}mm · Desperdicio total: {{ cut.totalWastePct }}%</span>
      <span class="muted">Refilado {{ TRIM }} mm por borde · sierra {{ KERF }} mm</span>
      <span v-if="cut.oversize.length" class="warn">⚠ {{ cut.oversize.length }} pieza(s) más grandes que el tablero</span>
    </div>
    <div class="boards">
      <div v-for="b in cut.boards" :key="b.id" class="board">
        <div class="board-title">Tablero {{ b.id }} — {{ b.material }} · desperdicio {{ b.wastePct }}%</div>
        <svg :viewBox="`0 0 ${b.width} ${b.height}`" preserveAspectRatio="xMidYMid meet">
          <rect x="0" y="0" :width="b.width" :height="b.height" fill="var(--su-panel-2)" stroke="var(--su-border-strong)" stroke-width="4" />
          <!-- Refilado: lo que la seccionadora limpia de cada borde antes de cortar -->
          <path v-if="b.trim" :d="`M0 0H${b.width}V${b.height}H0Z M${b.trim} ${b.trim}V${b.height - b.trim}H${b.width - b.trim}V${b.trim}Z`"
            fill="#ef4444" fill-opacity="0.35" fill-rule="evenodd" />
          <g v-for="(p, i) in b.pieces" :key="i">
            <rect :x="p.x" :y="p.y" :width="p.w" :height="p.h"
              :fill="colorFor(p.material)" stroke="#0f172a" stroke-width="3" />
            <text :x="p.x + p.w / 2" :y="p.y + p.h / 2" text-anchor="middle" dominant-baseline="middle"
              :font-size="fontSize(p)" fill="#0f172a" font-weight="600">
              {{ p.code }} {{ p.rotated ? '→' : '↑' }}
            </text>
            <text :x="p.x + p.w / 2" :y="p.y + p.h / 2 + fontSize(p) * 1.1" text-anchor="middle"
              :font-size="fontSize(p) * 0.75" fill="#475569">{{ p.w }}×{{ p.h }}</text>
          </g>
        </svg>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { generateBOM } from '../../engine/BOM.js'
import { optimizeCutting, DEFAULT_BOARD, TRIM, KERF } from '../../engine/CutOptimizer.js'
import { useProjectStore } from '../../stores/project'
import { useCatalogStore } from '../../stores/catalog'

const project = useProjectStore()
const catalog = useCatalogStore()
const board = DEFAULT_BOARD

const grainMaterials = computed(() =>
  Object.fromEntries(catalog.materials.filter((m) => m.has_grain).map((m) => [m.code, true]))
)
const cut = computed(() => {
  project.rev
  const excluded = project.current.config.excluded_bom_keys || []
  // Piezas separadas (Separar pieza): módulo sintético de solo lectura, ver BOMPanel.vue.
  const modulesForBOM = project.bomModules
  const bom = generateBOM(modulesForBOM, Object.fromEntries(catalog.materials.map((m) => [m.code, m])), undefined, { excludedKeys: excluded })
    .filter((r) => !excluded.includes(r.key))
  return optimizeCutting(bom, { grainMaterials: grainMaterials.value, boardsByMaterial: catalog.boardSizes() })
})

const colorFor = (code) => catalog.materialColors[code] || '#e2e8f0'
const fontSize = (p) => Math.min(Math.max(Math.min(p.w, p.h) / 4, 30), 60)
</script>

<style scoped>
.cut-panel { height: 100%; overflow-y: auto; background: var(--su-panel); color: var(--su-text); padding: 10px 14px; }
.cut-header {
  display: flex; gap: 16px; align-items: center; flex-wrap: wrap;
  color: var(--su-text-dim); font-size: 0.78rem; margin-bottom: 8px;
}
.warn { color: var(--su-danger); }
.muted { color: var(--su-text-dim); }
.boards { display: flex; gap: 14px; flex-wrap: wrap; }
.board { flex: 1 1 340px; max-width: 480px; }
.board-title { color: var(--su-text-dim); font-size: 0.72rem; margin-bottom: 4px; }
svg { width: 100%; background: var(--su-panel-2); border-radius: 6px; }
</style>
