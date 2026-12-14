<!-- Antes de exportar (PDF, Excel, CSV, 3D o pedido al proveedor): ventana de alerta
     roja para controlar todas las piezas con sus medidas, el ensamblado y los fondos
     de cada mueble (ver engine/ExportCheck.js). Sigue solo con "Revisé todo". -->
<template>
  <div class="xc-overlay" @click.self="$emit('cancel')">
    <div class="xc" role="alertdialog" aria-labelledby="xc-title" aria-describedby="xc-desc">
      <header class="xc-head">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M12 3 2 21h20L12 3z M12 10v5 M12 18h.01" />
        </svg>
        <div>
          <h3 id="xc-title">Controlá todas las piezas antes de exportar</h3>
          <p id="xc-desc">Revisá las medidas, el ensamblado, los fondos y los fondos de cajón de cada mueble. Lo que salga mal en el corte no se puede deshacer.</p>
        </div>
      </header>

      <p v-if="review.warningCount" class="xc-sum bad">⚠ {{ review.warningCount }} {{ review.warningCount === 1 ? 'alerta para revisar' : 'alertas para revisar' }}</p>
      <p v-else class="xc-sum">{{ review.modules.length }} mueble(s) · {{ totalPieces }} pieza(s) de corte</p>

      <div class="xc-list">
        <p v-if="!review.modules.length" class="xc-muted">No hay muebles en el proyecto.</p>
        <details v-for="m in review.modules" :key="m.id" class="xc-mod" :open="m.warnings.length > 0 || review.modules.length === 1">
          <summary>
            <b>{{ m.name }}</b>
            <span class="xc-dims">{{ m.dims }} mm</span>
            <span class="xc-count">{{ m.pieceCount }} piezas</span>
            <span v-if="m.warnings.length" class="xc-badge">{{ m.warnings.length }}</span>
          </summary>
          <ul v-if="m.warnings.length" class="xc-warn">
            <li v-for="(w, i) in m.warnings" :key="i">{{ w }}</li>
          </ul>
          <dl class="xc-facts">
            <dt>Cuerpo</dt><dd>{{ m.body }}</dd>
            <dt>Fondo</dt>
            <dd v-if="m.back">{{ m.back.board }} · {{ m.back.thickness }}mm · {{ m.back.mount }}<em v-if="m.back.isDefault"> (por defecto)</em></dd>
            <dd v-else>Sin fondo</dd>
            <template v-if="m.drawerBottom">
              <dt>Fondo cajón</dt>
              <dd>{{ m.drawerBottom.board }} · {{ m.drawerBottom.thickness }}mm · {{ m.drawerBottom.mount }} · ×{{ m.drawerBottom.count }}<em v-if="m.drawerBottom.sameAsBody"> (misma placa del mueble)</em></dd>
            </template>
          </dl>
          <div v-if="m.tips.length" class="xc-tips">
            <b>Cómo se arma</b>
            <ul><li v-for="(t, i) in m.tips" :key="i">{{ t }}</li></ul>
          </div>
          <table class="xc-table">
            <thead><tr><th>Pieza</th><th>Medidas (mm)</th><th>Cant.</th><th>Placa</th></tr></thead>
            <tbody>
              <tr v-for="(p, i) in m.pieces" :key="i">
                <td>{{ p.name }}</td><td class="num">{{ p.w }} × {{ p.h }} × {{ p.t }}</td><td class="num">{{ p.qty }}</td><td>{{ p.material }}</td>
              </tr>
            </tbody>
          </table>
        </details>
      </div>

      <label class="xc-ok">
        <input v-model="checked" type="checkbox" />
        Revisé las piezas, sus medidas, el ensamblado y los fondos
      </label>
      <div class="xc-acts">
        <button class="xc-btn" @click="$emit('cancel')">Volver a revisar</button>
        <button class="xc-btn danger" :disabled="!checked" @click="$emit('ok')">Revisé todo, exportar</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useProjectStore } from '../../stores/project'
import { useCatalogStore } from '../../stores/catalog'
import { exportReview } from '../../engine/ExportCheck.js'
import { findInterferences } from '../../engine/Interference.js'
import { getAccessory } from '../../engine/accessories.js'

defineEmits(['ok', 'cancel'])
const project = useProjectStore()
const catalog = useCatalogStore()
const checked = ref(false)
const review = computed(() => {
  const interferences = findInterferences({
    modules: project.modules,
    accessories: project.accessories,
    detached: project.detachedPieces,
    isDecor: (a) => !!getAccessory(a.catalogId)?.decor
  })
  return exportReview(project.bomModules, Object.fromEntries(catalog.materials.map((m) => [m.code, m])), {
    interferences, excludedKeys: project.current.config?.excluded_bom_keys || []
  })
})
const totalPieces = computed(() => review.value.modules.reduce((s, m) => s + m.pieceCount, 0))
</script>

<style>
/* Rojo de alerta suave (no chillón): tonos apagados, fondo rosado claro / oscuro. */
.xc-overlay { --xc-red: #b4423f; --xc-ink: #8f2f2c; --xc-soft: #fbeceb; --xc-line: #e8b4b1; }
:root[data-theme="dark"] .xc-overlay { --xc-red: #d77a75; --xc-ink: #f0b5b1; --xc-soft: rgba(215, 122, 117, .13); --xc-line: rgba(215, 122, 117, .4); }
</style>

<style scoped>
.xc-overlay { position: fixed; inset: 0; z-index: 90; display: flex; align-items: center; justify-content: center; padding: 12px; background: rgba(0, 0, 0, .5); }
.xc { width: min(760px, 96vw); max-height: 92vh; display: flex; flex-direction: column; gap: 10px; padding: 16px;
  background: var(--su-panel); color: var(--su-text); border: 1px solid var(--xc-line); border-top: 4px solid var(--xc-red); border-radius: 12px; box-shadow: var(--su-shadow-float); }
.xc-head { display: flex; gap: 12px; align-items: flex-start; padding: 12px; border-radius: 8px; background: var(--xc-soft); color: var(--xc-ink); }
.xc-head svg { color: var(--xc-red); }
.xc-head svg { flex: none; }
.xc-head h3 { margin: 0 0 4px; font-size: 1.05rem; }
.xc-head p { margin: 0; font-size: 13px; line-height: 1.4; color: var(--su-text); }
.xc-sum { margin: 0; font-size: 13px; font-weight: 600; color: var(--su-text-dim); }
.xc-sum.bad { color: var(--xc-red); }
.xc-muted { color: var(--su-text-dim); font-size: 13px; }
.xc-list { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
.xc-mod { border: 1px solid var(--xc-line); border-radius: 8px; background: var(--su-panel-2); }
.xc-mod summary { display: flex; align-items: center; gap: 10px; padding: 9px 10px; cursor: pointer; font-size: 13px; }
.xc-dims { color: var(--xc-red); font-weight: 700; font-variant-numeric: tabular-nums; }
.xc-count { margin-left: auto; color: var(--su-text-dim); font-size: 12px; }
.xc-badge { min-width: 20px; padding: 1px 6px; border-radius: 10px; background: var(--xc-red); color: #fff; font-size: 11px; font-weight: 700; text-align: center; }
.xc-warn { margin: 0 10px 8px; padding: 8px 10px 8px 26px; border-radius: 6px; background: var(--xc-soft); color: var(--xc-ink); font-size: 12.5px; font-weight: 600; }
.xc-facts { display: grid; grid-template-columns: auto 1fr; gap: 3px 10px; margin: 0 10px 8px; font-size: 12.5px; }
.xc-facts dt { color: var(--su-text-dim); }
.xc-facts dd { margin: 0; }
.xc-facts em { color: var(--su-text-dim); font-style: normal; }
.xc-tips { margin: 0 10px 8px; padding: 8px 10px; border-radius: 6px; background: var(--su-accent-soft, rgba(59, 130, 246, .1)); font-size: 12.5px; line-height: 1.45; }
.xc-tips ul { margin: 4px 0 0; padding-left: 18px; }
.xc-table { width: calc(100% - 20px); margin: 0 10px 10px; border-collapse: collapse; font-size: 12px; }
.xc-table th { position: sticky; top: 0; padding: 5px 6px; background: var(--xc-soft); color: var(--xc-ink); border-bottom: 1px solid var(--xc-line); text-align: left; font-weight: 600; }
.xc-table td { padding: 4px 6px; border-bottom: 1px solid var(--su-border); }
.xc-table td.num { color: var(--xc-red); font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
.xc-ok { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; }
.xc-ok input { width: 18px; height: 18px; accent-color: var(--xc-red); }
.xc-acts { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.xc-btn { padding: 9px 14px; border: 1px solid var(--su-border-strong); border-radius: 6px; background: var(--su-panel-2); color: var(--su-text); font-size: 13px; cursor: pointer; }
.xc-btn.danger { background: var(--xc-red); border-color: var(--xc-red); color: #fff; font-weight: 700; }
.xc-btn:disabled { opacity: .45; cursor: default; }
@media (max-width: 600px) {
  .xc-table th:nth-child(4), .xc-table td:nth-child(4) { display: none; }
}
</style>
