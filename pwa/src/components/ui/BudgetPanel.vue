<template>
  <div class="budget-panel">
    <div class="head">
      <label class="cur">
        Moneda
        <select :value="pricing.currency" :disabled="!!catalog.priceLock" @change="project.updatePricing({ currency: $event.target.value })">
          <option v-for="c in ['Gs', 'USD', 'ARS', 'BRL', 'EUR']" :key="c" :value="c">{{ c }}</option>
        </select>
      </label>
      <label class="cur">
        Margen
        <select :value="margin.mode" @change="project.updatePricing({ margin: { mode: $event.target.value } })">
          <option value="percent">% sobre costo</option>
          <option value="factor">Factor (×)</option>
        </select>
      </label>
      <label class="cur" v-if="margin.mode === 'percent'">
        %
        <input type="number" min="0" step="5" :value="margin.percent"
          @change="project.updatePricing({ margin: { percent: +$event.target.value } })" />
      </label>
      <label class="cur" v-else>
        ×
        <input type="number" min="1" step="0.1" :value="margin.factor"
          @change="project.updatePricing({ margin: { factor: +$event.target.value } })" />
      </label>
      <span class="hint">Venta unit.: automática (costo × margen) o escribí tu precio manual · se guarda solo</span>
      <button class="save-btn" @click="project.requestSave()">💾 Guardar</button>
      <button v-if="projectPriceCount > 0 && !catalog.priceLock" class="reset-btn" title="Copia los costos cargados en este proyecto, la moneda, el margen y el canteado a Materiales y precios: los usan todos los proyectos"
        @click="saveAsAccount">⇪ Guardar {{ projectPriceCount }} precio(s) para todos los proyectos</button>
      <button v-if="overriddenCount > 0" class="reset-btn" @click="confirmReset">
        ↺ Quitar {{ overriddenCount }} precio(s) manual(es)
      </button>
    </div>

    <div class="summary-row">
      <span>Costo total: <strong>{{ fmt(costTotal) }} {{ pricing.currency }}</strong></span>
      <span class="final">Precio final: <strong>{{ fmt(saleTotal) }} {{ pricing.currency }}</strong></span>
      <span v-if="totalM2 > 0">{{ totalM2 }} m² de placa · {{ fmt(saleTotal / totalM2) }} {{ pricing.currency }}/m²</span>
      <span v-if="overriddenCount > 0" class="warn">
        ⚠ {{ overriddenCount }} ítem(s) con precio de venta manual (no usan el margen general — por eso el total puede no ser "costo × margen")
      </span>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>Concepto</th><th>Cant.</th><th>Costo unit.</th><th>Subt. costo</th><th>Venta unit.</th><th>Subt. venta</th></tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.key" :class="{ manual: r.saleOverride !== null }">
            <td>{{ r.label }}</td>
            <td class="muted">{{ r.qtyLabel }}</td>
            <td v-if="catalog.priceLock" :title="`Precio de ${catalog.priceLock.name}`">{{ fmt(r.cost) }}</td>
            <td v-else><input type="number" min="0" :value="r.cost" @change="r.setCost(+$event.target.value)" /></td>
            <td class="muted">{{ fmt(r.cost * r.qty) }}</td>
            <td>
              <input type="number" min="0" :placeholder="fmt(r.autoSale)" :value="r.saleOverride ?? ''"
                @change="setSale(r.key, $event.target.value)" />
              <span v-if="r.saleOverride !== null" class="manual-tag" title="Precio manual: no usa el margen general">manual</span>
            </td>
            <td class="sub">{{ fmt(r.sale * r.qty) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="!rows.length" class="empty">Agregá módulos para calcular el presupuesto.</p>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { generateBOM } from '../../engine/BOM.js'
import { optimizeCutting, DEFAULT_BOARD } from '../../engine/CutOptimizer.js'
import { computeBudgetRows, budgetTotals } from '../../engine/Budget.js'
import { useProjectStore } from '../../stores/project'
import { useCatalogStore } from '../../stores/catalog'

const project = useProjectStore()
const catalog = useCatalogStore()

const pricing = computed(() => project.current.config.pricing || { currency: 'Gs', boards: {}, canto: {}, edging_per_m: 0 })
const margin = computed(() => pricing.value.margin || { mode: 'factor', factor: 2.5, percent: 100 })

const data = computed(() => {
  project.rev
  const materialsByCode = Object.fromEntries(catalog.materials.map((m) => [m.code, m]))
  const grainMaterials = Object.fromEntries(catalog.materials.filter((m) => m.has_grain).map((m) => [m.code, true]))
  const excluded = project.current.config.excluded_bom_keys || []
  // Los ítems marcados "No pedir" en la pestaña Ferretería/Corte no entran al
  // presupuesto: ni se cuentan placas por ellos, ni suman a los totales.
  // Piezas separadas (Separar pieza): módulo sintético de solo lectura, ver BOMPanel.vue.
  const modulesForBOM = project.bomModules
  const bom = generateBOM(modulesForBOM, materialsByCode, project.current.extras, { excludedKeys: excluded }).filter((r) => !excluded.includes(r.key))
  return { bom, cut: optimizeCutting(bom, { grainMaterials, boardsByMaterial: catalog.boardSizes() }) }
})

function setSale(key, value) {
  project.updatePricing({ sale: { [key]: value === '' ? null : +value } })
}

// Precios de costo puestos en este proyecto (placas, cantos, ferretería, canteado).
const projectPriceCount = computed(() => {
  const p = pricing.value
  return ['boards', 'canto', 'hardware'].reduce((n, k) => n + Object.keys(p[k] || {}).length, 0) + (p.edging_per_m ? 1 : 0) + Object.keys(p.edging || {}).length
})
async function saveAsAccount() {
  const p = pricing.value
  await catalog.saveDefaults({
    currency: p.currency,
    margin: { ...margin.value },
    ...(p.edging_per_m ? { edging_per_m: p.edging_per_m } : {}),
    prices: { boards: { ...(p.boards || {}) }, canto: { ...(p.canto || {}) }, hardware: { ...(p.hardware || {}) } }
  })
  alert('Listo: estos precios quedan en Materiales y precios y se usan en todos tus proyectos.')
}
function confirmReset() {
  if (confirm(`¿Quitar los ${overriddenCount.value} precio(s) manual(es)? Todos los ítems van a volver a usar el margen general.`)) {
    project.resetManualPrices()
  }
}

// setCost por prefijo de key: mismo mapeo que engine/Budget.js usa para
// nombrar cada fila (board:/canto:/hw:/edging), acá solo se conecta al store.
function setCostFor(key) {
  if (key.startsWith('board:')) return (v) => project.updatePricing({ boards: { [key.slice(6)]: v } })
  if (key.startsWith('canto:')) return (v) => project.updatePricing({ canto: { [key.slice(6)]: v } })
  if (key.startsWith('hw:')) return (v) => project.updatePricing({ hardware: { [key.slice(3)]: v } })
  if (key === 'edging') return (v) => project.updatePricing({ edging: { 0.45: v } })
  if (key.startsWith('edging:')) return (v) => project.updatePricing({ edging: { [key.slice(7)]: v } })
  return () => {}
}

const rows = computed(() => {
  const base = computeBudgetRows({
    bom: data.value.bom,
    boards: data.value.cut.boards,
    pricing: { ...pricing.value, margin: margin.value },
    catalogMaterials: catalog.materials,
    catalogCantos: catalog.cantos,
    catalogHardware: catalog.hardware,
    account: catalog.defaults
  })
  return base.map((r) => ({ ...r, setCost: setCostFor(r.key) }))
})

const costTotal = computed(() => budgetTotals(rows.value).costTotal)
const saleTotal = computed(() => budgetTotals(rows.value).saleTotal)
const overriddenCount = computed(() => rows.value.filter((r) => r.saleOverride !== null).length)
const totalM2 = computed(() => {
  const area = data.value.cut.boards.reduce((s, b) => s + (b.width / 1000) * (b.height / 1000), 0)
  return Math.round(area * 100) / 100
})

const fmt = (n) => Math.round(n || 0).toLocaleString('es-PY')
const board = DEFAULT_BOARD
</script>

<style scoped>
.save-btn { height: 30px; padding: 0 12px; border-radius: 8px; border: none; cursor: pointer; background: var(--su-accent); color: #fff; font-weight: 700; font-size: 0.78rem; }
.budget-panel { height: 100%; overflow-y: auto; background: var(--su-panel); color: var(--su-text); padding: 10px 14px; }
.table-wrap { overflow-x: auto; }
.head { display: flex; align-items: center; gap: 16px; margin-bottom: 8px; flex-wrap: wrap; }
.cur { display: flex; align-items: center; gap: 8px; font-size: 0.75rem; color: var(--su-text-dim); }
.cur select, .cur input { background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px; color: var(--su-text); padding: 6px; min-height: var(--su-tap); }
.cur select:focus, .cur input:focus { border-color: var(--su-accent); outline: none; }
.cur input { width: 80px; }
.hint { color: var(--su-text-dim); font-size: 0.68rem; }
.reset-btn {
  margin-left: auto; padding: 6px 12px; background: var(--su-danger); border: 1px solid var(--su-danger);
  border-radius: 6px; color: #fff; font-size: 0.72rem; cursor: pointer;
}
.reset-btn:hover { opacity: 0.9; }
.summary-row { display: flex; gap: 24px; flex-wrap: wrap; margin-bottom: 10px; color: var(--su-text-dim); font-size: 0.85rem; align-items: center; }
.summary-row strong { color: var(--su-text); }
.summary-row .final strong { color: var(--su-ok); font-size: 1rem; }
.summary-row .warn { color: var(--su-danger); font-size: 0.72rem; }
table { width: 100%; border-collapse: collapse; font-size: 0.75rem; }
th {
  text-align: left; padding: 6px 8px; color: var(--su-text-dim);
  background: var(--su-panel-2); text-transform: uppercase; font-size: 0.72rem;
}
td { padding: 5px 8px; color: var(--su-text); border-top: 1px solid var(--su-border); }
td input { width: 100px; background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px; color: var(--su-text); padding: 6px; font-size: 0.78rem; min-height: var(--su-tap); }
td input:focus { border-color: var(--su-accent); outline: none; }
tr.manual td { background: var(--su-accent-soft); }
tr.manual td:nth-child(3) { border-left: 2px solid var(--su-accent); }
.manual-tag {
  display: inline-block; margin-left: 6px; background: var(--su-accent-soft); color: var(--su-accent);
  font-size: 0.6rem; padding: 1px 5px; border-radius: 4px; vertical-align: middle;
}
.muted { color: var(--su-text-dim); }
.sub { color: var(--su-ok); white-space: nowrap; }
.empty { color: var(--su-text-dim); font-size: 0.8rem; padding: 8px 0; }
</style>
