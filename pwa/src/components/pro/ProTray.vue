<!-- Bandeja de la derecha (Interfaz Pro), como la "Bandeja predeterminada" de
     SketchUp: secciones plegables siempre en el mismo lugar. "Información de la
     entidad" muestra el panel de lo que esté elegido (mueble, sólido, piso,
     abertura, accesorio, corte, plano de referencia) con todas sus funciones de
     Kubiox; "Ambiente", las medidas y opciones del ambiente. Se achica a una tira
     con el botón » (y se recuerda). Los paneles son los de siempre: acá solo
     cambian de lugar (ver los :deep de abajo). -->
<template>
  <aside class="pro-tray" :class="{ collapsed: !settings.proTray }" aria-label="Bandeja de propiedades">
    <header class="tr-head">
      <button class="tr-toggle" :title="settings.proTray ? 'Achicar la bandeja' : 'Abrir la bandeja'"
        :aria-label="settings.proTray ? 'Achicar la bandeja' : 'Abrir la bandeja'" :aria-expanded="settings.proTray"
        @click="settings.setProTray(!settings.proTray)">{{ settings.proTray ? '»' : '«' }}</button>
      <div v-if="settings.proTray" class="tr-tabs" role="tablist" aria-label="Bandeja">
        <button role="tab" class="tr-tab" :class="{ on: settings.proTrayTab === 'props' }" :aria-selected="settings.proTrayTab === 'props'" @click="settings.setProTrayTab('props')">Propiedades</button>
        <button role="tab" class="tr-tab" :class="{ on: settings.proTrayTab === 'nav' }" :aria-selected="settings.proTrayTab === 'nav'" @click="settings.setProTrayTab('nav')">Navegador</button>
      </div>
    </header>
    <div v-if="settings.proTray && settings.proTrayTab === 'nav'" class="tr-body tr-nav">
      <ProNavigator @action="(a) => emit('action', a)" />
    </div>
    <div v-else-if="settings.proTray" class="tr-body">
      <details class="tr-sec" open>
        <summary>Información de la entidad <small v-if="kindLabel">· {{ kindLabel }}</small></summary>
        <div class="tr-content">
          <RightPanel v-if="project.selectedModuleId" />
          <DrawnSolidPanel v-else-if="project.selectedDrawnSolidId" />
          <AccessoryPanel v-else-if="project.selectedAccessoryId" />
          <OpeningPanel v-else-if="project.selectedOpeningIndex !== null" />
          <CutPanel v-else-if="project.selectedCutId" />
          <FloorPanel v-else-if="project.selectedFloor" />
          <RefPlanPanel v-else-if="project.selectedRefPlan" />
          <p v-else class="tr-empty">Nada elegido. Tocá un mueble, una pieza, un sólido, una pared o el piso para ver y cambiar sus propiedades.</p>
        </div>
      </details>
      <details class="tr-sec" :open="!kindLabel">
        <summary>Ambiente</summary>
        <div class="tr-content"><EnvironmentPanel /></div>
      </details>
    </div>
  </aside>
</template>

<script setup>
import { computed, defineAsyncComponent } from 'vue'
import { useProjectStore } from '../../stores/project'
import { useSettingsStore } from '../../stores/settings'
import RightPanel from '../ui/RightPanel.vue'
import DrawnSolidPanel from '../ui/DrawnSolidPanel.vue'
import AccessoryPanel from '../ui/AccessoryPanel.vue'
import OpeningPanel from '../ui/OpeningPanel.vue'
import CutPanel from '../ui/CutPanel.vue'
import FloorPanel from '../ui/FloorPanel.vue'
import RefPlanPanel from '../ui/RefPlanPanel.vue'
import ProNavigator from './ProNavigator.vue'

const emit = defineEmits(['action'])
const EnvironmentPanel = defineAsyncComponent(() => import('../ui/EnvironmentPanel.vue'))

const project = useProjectStore()
const settings = useSettingsStore()
const kindLabel = computed(() => project.selectedModuleId ? (project.selectedPieceId ? 'Pieza' : 'Mueble')
  : project.selectedDrawnSolidId ? 'Sólido' : project.selectedAccessoryId ? 'Accesorio'
    : project.selectedOpeningIndex !== null ? 'Abertura' : project.selectedCutId ? 'Hueco'
      : project.selectedFloor ? 'Piso' : project.selectedRefPlan ? 'Plano de referencia' : '')
</script>

<style scoped>
.pro-tray {
  position: absolute; right: var(--tr, 0px); top: var(--tt, 0px); bottom: var(--tb, 0px); z-index: var(--su-z-tray);
  width: var(--tray-w); display: flex; flex-direction: column; box-sizing: border-box;
  background: var(--su-panel); border-left: 1px solid var(--su-border); color: var(--su-text);
}
.tr-head { display: flex; align-items: flex-end; gap: 6px; padding: 4px 6px 4px; border-bottom: 1px solid var(--su-border); background: var(--pro-tabs, var(--su-panel-2)); }
.collapsed .tr-head { flex-direction: column; border-bottom: 0; }
.tr-toggle { width: 26px; height: 26px; flex: none; border: 1px solid var(--su-border); border-radius: 5px; background: none; color: var(--su-text); cursor: pointer; font-size: 14px; line-height: 1; }
.tr-toggle:hover { background: var(--su-panel-2); border-color: var(--su-border-strong); }
.tr-tabs { display: flex; gap: 1px; align-self: stretch; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.tr-tab { background: none; border: 1px solid transparent; border-bottom: 0; border-radius: 4px 4px 0 0; color: var(--su-text-dim); font-size: 12.5px; padding: 5px 10px; cursor: pointer; white-space: nowrap; }
.tr-tab:hover { color: var(--su-text); }
.tr-tab.on { background: var(--su-panel); border-color: var(--su-border); color: var(--su-text); margin-bottom: -5px; padding-bottom: 10px; }
.tr-nav { display: flex; flex-direction: column; overflow: hidden; }
.tr-nav :deep(.pro-nav) { width: auto !important; height: 100% !important; position: static !important; border: 0 !important; box-shadow: none !important; background: transparent !important; }
.tr-body { flex: 1; overflow-y: auto; overflow-x: hidden; }
.tr-sec { border-bottom: 1px solid var(--su-border); }
.tr-sec > summary { cursor: pointer; padding: 8px 10px; font-size: 12px; font-weight: 700; list-style: none; display: flex; align-items: center; gap: 6px; user-select: none; }
.tr-sec > summary::before { content: '▸'; font-size: 10px; color: var(--su-text-dim); transition: transform .12s; }
.tr-sec[open] > summary::before { transform: rotate(90deg); }
.tr-sec > summary small { font-weight: 500; color: var(--su-text-dim); }
.tr-sec > summary::-webkit-details-marker { display: none; }
.tr-content { padding: 0 6px 8px; }
.tr-empty { margin: 4px 6px 8px; font-size: 12.5px; color: var(--su-text-dim); line-height: 1.4; }
/* Los paneles de siempre, acomodados dentro de la bandeja (eran flotantes). */
.tr-content :deep(.panel),
.tr-content :deep(.ds-panel),
.tr-content :deep(.ac-panel),
.tr-content :deep(.cut-panel),
.tr-content :deep(.rp-panel) {
  position: static !important; inset: auto !important; transform: none !important;
  width: auto !important; max-height: none !important; box-shadow: none !important;
  border: 0 !important; border-radius: 0 !important; padding: 4px 4px 8px !important; margin: 0 !important; z-index: auto !important;
  background: transparent !important; overflow: visible !important;
}
.tr-content :deep(.panel-toggle), .tr-content :deep(.panel-backdrop) { display: none !important; }
</style>
