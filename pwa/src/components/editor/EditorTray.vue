<!-- Accesos a Biblioteca/Materiales(BOM)/Corte/Ambiente/Presupuesto: 5 iconos
     chicos en el borde derecho (donde antes vivía el botón único ▤ que abría
     un popup grande con todo junto). Cada icono abre/cierra su propia ventana
     flotante independiente (FloatingPanel.vue) — se pueden tener varias
     abiertas a la vez, cada una movida y redimensionada por separado, sin
     tapar el visor 3D ni superponerse entre sí por defecto (posiciones
     iniciales escalonadas). Ninguno de los paneles internos (BottomLibrary,
     BOMPanel, CutListPanel, EnvironmentPanel, BudgetPanel) se modifica. -->
<template>
  <div v-if="!hideIcons" class="tray-icons">
    <button v-for="s in SECTIONS" :key="s.key" class="tray-icon"
      :class="{ active: project.openPanels[s.key] }"
      @click="project.togglePanel(s.key)" :title="s.label">{{ s.icon }}</button>
  </div>

  <FloatingPanel v-if="project.openPanels.library" title="📚 Biblioteca"
    :initial-x="40 + (hideIcons ? 270 : 0)" :initial-y="60" :initial-w="560" :initial-h="700" @close="project.closePanel('library')">
    <BottomLibrary />
  </FloatingPanel>
  <FloatingPanel v-if="project.openPanels.bom" title="📦 Materiales (BOM)"
    :initial-x="70 + (hideIcons ? 270 : 0)" :initial-y="110" :initial-w="640" @close="project.closePanel('bom')">
    <BOMPanel />
  </FloatingPanel>
  <FloatingPanel v-if="project.openPanels.cut" title="✂️ Corte"
    :initial-x="100 + (hideIcons ? 270 : 0)" :initial-y="140" :initial-w="640" @close="project.closePanel('cut')">
    <CutListPanel />
  </FloatingPanel>
  <FloatingPanel v-if="project.openPanels.env" title="🏠 Ambiente"
    :initial-x="130 + (hideIcons ? 270 : 0)" :initial-y="170" @close="project.closePanel('env')">
    <EnvironmentPanel />
  </FloatingPanel>
  <FloatingPanel v-if="project.openPanels.budget" title="💰 Presupuesto"
    :initial-x="160 + (hideIcons ? 270 : 0)" :initial-y="200" :initial-w="640" @close="project.closePanel('budget')">
    <BudgetPanel />
  </FloatingPanel>
</template>

<script setup>
import { useProjectStore } from '../../stores/project'
import FloatingPanel from './FloatingPanel.vue'
import BottomLibrary from '../ui/BottomLibrary.vue'
import BOMPanel from '../ui/BOMPanel.vue'
import CutListPanel from '../ui/CutListPanel.vue'
import EnvironmentPanel from '../ui/EnvironmentPanel.vue'
import BudgetPanel from '../ui/BudgetPanel.vue'

const project = useProjectStore()
// Interfaz Pro: los paneles se abren desde la cinta, sin los íconos del borde.
defineProps({ hideIcons: Boolean })

const SECTIONS = [
  { key: 'library', icon: '📚', label: 'Biblioteca' },
  { key: 'bom', icon: '📦', label: 'Materiales (BOM)' },
  { key: 'cut', icon: '✂️', label: 'Corte' },
  { key: 'env', icon: '🏠', label: 'Ambiente' },
  { key: 'budget', icon: '💰', label: 'Presupuesto' }
]
</script>

<style scoped>
.tray-icons {
  position: absolute; right: 0; top: 50%; transform: translateY(-50%);
  z-index: var(--su-z-overlay);
  display: flex; flex-direction: column; gap: 4px;
}
.tray-icon {
  width: 32px; height: 40px; min-height: var(--su-tap);
  background: var(--su-panel); border: 1px solid var(--su-border); border-right: none;
  border-radius: var(--su-radius) 0 0 var(--su-radius);
  box-shadow: var(--su-shadow-float); color: var(--su-text); cursor: pointer; font-size: 1rem;
}
.tray-icon.active { background: var(--su-accent-soft); color: var(--su-accent); border-color: var(--su-accent); }
</style>
