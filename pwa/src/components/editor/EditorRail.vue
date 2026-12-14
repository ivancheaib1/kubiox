<template>
  <nav class="rail" :class="{ 'rail--drawer': drawer, open: railExpanded }">
    <button class="rail-btn" :class="{ active: project.tool === null }"
      @click="pickTool(null)" title="Seleccionar">
      <!-- ícono "arrow-pointer" de Font Awesome Free (CC BY 4.0) — fontawesome.com -->
      <svg viewBox="0 0 320 512" width="17" height="17" fill="currentColor">
        <path d="M0 55.2L0 426c0 12.2 9.9 22 22 22c6.3 0 12.4-2.7 16.6-7.5L121.2 346l58.1 116.3c7.9 15.8 27.1 22.2 42.9 14.3s22.2-27.1 14.3-42.9L179.8 320l118.1 0c12.2 0 22.1-9.9 22.1-22.1c0-6.3-2.7-12.3-7.4-16.5L38.6 37.9C34.3 34.1 28.9 32 23.2 32C10.4 32 0 42.4 0 55.2z" />
      </svg>
    </button>
    <!-- Seleccionar varios (tablet/celular; en PC también con Ctrl+clic) -->
    <button class="rail-btn" :class="{ active: project.multiSelectMode }"
      @click="pickTool(null); project.setMultiSelectMode(!project.multiSelectMode)"
      title="Seleccionar varios (en PC: Ctrl+clic)">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="3" width="11" height="11" rx="2" /><path d="M10 17v2a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2" /><path d="M6 8.5l2 2 3.5-4" />
      </svg>
    </button>
    <div class="rail-sep"></div>
    <button class="rail-btn" :class="{ active: project.tool === 'orbit' }"
      @click="pickTool('orbit')" title="Órbita">◐</button>
    <button class="rail-btn" :class="{ active: project.tool === 'pan' }"
      @click="pickTool('pan')" title="Pan">✋</button>
    <button class="rail-btn" :class="{ active: project.tool === 'zoom' }"
      @click="pickTool('zoom')" title="Zoom">🔍</button>
    <div class="rail-sep"></div>
    <button class="rail-btn" :class="{ active: project.tool === 'move' }"
      @click="pickTool('move')" title="Mover">
      <!-- ícono "up-down-left-right" de Font Awesome Free (CC BY 4.0) — fontawesome.com -->
      <svg viewBox="0 0 512 512" width="17" height="17" fill="currentColor">
        <path d="M278.6 9.4c-12.5-12.5-32.8-12.5-45.3 0l-64 64c-9.2 9.2-11.9 22.9-6.9 34.9s16.6 19.8 29.6 19.8l32 0 0 96-96 0 0-32c0-12.9-7.8-24.6-19.8-29.6s-25.7-2.2-34.9 6.9l-64 64c-12.5 12.5-12.5 32.8 0 45.3l64 64c9.2 9.2 22.9 11.9 34.9 6.9s19.8-16.6 19.8-29.6l0-32 96 0 0 96-32 0c-12.9 0-24.6 7.8-29.6 19.8s-2.2 25.7 6.9 34.9l64 64c12.5 12.5 32.8 12.5 45.3 0l64-64c9.2-9.2 11.9-22.9 6.9-34.9s-16.6-19.8-29.6-19.8l-32 0 0-96 96 0 0 32c0 12.9 7.8 24.6 19.8 29.6s25.7 2.2 34.9-6.9l64-64c12.5-12.5 12.5-32.8 0-45.3l-64-64c-9.2-9.2-22.9-11.9-34.9-6.9s-19.8 16.6-19.8 29.6l0 32-96 0 0-96 32 0c12.9 0 24.6-7.8 29.6-19.8s2.2-25.7-6.9-34.9l-64-64z" />
      </svg>
    </button>
    <button class="rail-btn" :class="{ active: project.tool === 'rotate' }"
      @click="pickTool('rotate')" title="Rotar">🧭</button>
    <button class="rail-btn" :class="{ active: project.tool === 'push' }"
      @click="pickTool('push')" title="Empujar / Estirar">
      <!-- ícono "arrow-up-from-bracket" de Font Awesome Free (CC BY 4.0) — fontawesome.com -->
      <svg viewBox="0 0 448 512" width="16" height="16" fill="currentColor">
        <path d="M246.6 9.4c-12.5-12.5-32.8-12.5-45.3 0l-128 128c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L192 109.3 192 320c0 17.7 14.3 32 32 32s32-14.3 32-32l0-210.7 73.4 73.4c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3l-128-128zM64 352c0-17.7-14.3-32-32-32s-32 14.3-32 32l0 64c0 53 43 96 96 96l256 0c53 0 96-43 96-96l0-64c0-17.7-14.3-32-32-32s-32 14.3-32 32l0 64c0 17.7-14.3 32-32 32L96 448c-17.7 0-32-14.3-32-32l0-64z" />
      </svg>
    </button>
    <button class="rail-btn" :class="{ active: project.tool === 'ruler' }"
      @click="pickTool('ruler')" title="Medir">📏</button>
    <button class="rail-btn" :class="{ active: project.tool === 'tape' }"
      @click="pickTool('tape')" title="Metro">
      <!-- ícono "tape" de Font Awesome Free (CC BY 4.0) — fontawesome.com -->
      <svg viewBox="0 0 576 512" width="19" height="19" fill="currentColor">
        <path d="M380.8 416c41.5-40.7 67.2-97.3 67.2-160C448 132.3 347.7 32 224 32S0 132.3 0 256S100.3 480 224 480l320 0c17.7 0 32-14.3 32-32s-14.3-32-32-32l-163.2 0zM224 160a96 96 0 1 1 0 192 96 96 0 1 1 0-192zm64 96a64 64 0 1 0 -128 0 64 64 0 1 0 128 0z" />
      </svg>
    </button>
    <button class="rail-btn" :class="{ active: project.tool === 'paint' }"
      @click="pickTool('paint')" title="Pintar">🎨</button>
    <button class="rail-btn" :class="{ active: project.tool === 'section' }"
      @click="pickTool('section')" title="Sección">✂</button>
    <button class="rail-btn" :class="{ active: project.tool === 'hole' }"
      @click="pickTool('hole')" title="Hueco">⬚</button>
    <button class="rail-btn" :class="{ active: project.tool === 'sketch' }"
      @click="pickTool('sketch')" title="Croquis / Lápiz">✏️</button>
    <div class="rail-sep"></div>
    <button class="rail-btn" :class="{ active: project.exploded }"
      @click="project.toggleExploded()" :title="project.exploded ? 'Armar' : 'Explotar'">💥</button>
    <button class="rail-btn" :class="{ active: project.viewMode === 'wire' }"
      @click="project.setViewMode(project.viewMode === 'wire' ? 'solid' : 'wire')"
      title="Transparente / Sólido">👁</button>
    <!-- Modo realista (toggle en vivo) oculto temporalmente: sobreexponía la
    escena y era lento (ver comentario en ThreeViewer.vue junto a
    REALISTIC_RENDER_ENABLED). Se reemplaza por un módulo de render aparte
    (cámara + materiales + captura); el botón vuelve cuando ese módulo esté. -->
    <button class="rail-btn"
      @click="project.setAllOpen(!project.frontsOpenInScope)"
      :title="project.frontsOpenInScope ? 'Cerrar puertas' : 'Abrir puertas'">🚪</button>
    <div class="rail-sep"></div>
    <button class="rail-btn" @click="project.undo()" title="Deshacer">↩</button>
    <button class="rail-btn" @click="project.redo()" title="Rehacer">↪</button>
  </nav>
</template>

<script setup>
import { useProjectStore } from '../../stores/project'
const project = useProjectStore()
const props = defineProps({ drawer: Boolean, railExpanded: Boolean })
const emit = defineEmits(['upsell'])

// En modo cajón (< 768px) elegir una herramienta cierra el rail (spec A3:
// "se cierra al tocar afuera o elegir una herramienta"). Los botones de
// acción/toggle (explotar, transparente, puertas, deshacer/rehacer) NO lo cierran.
function pickTool(t) {
  project.setTool(t)
  if (props.drawer) project.toggleRail(false)
}

function onToggleRealistic() {
  if (!project.canUseRealisticRender) {
    if (project.realisticRender) {
      project.setRealisticRender(false)
      return
    }
    emit('upsell', 'Modo realista disponible en los planes Carpintero o superior')
    return
  }
  project.setRealisticRender(!project.realisticRender)
}
</script>

<style scoped>
.rail {
  display: flex; flex-direction: column; align-items: center; gap: 4px;
  width: var(--su-rail-w); padding: 6px 0;
  background: var(--su-panel); border-right: 1px solid var(--su-border);
  overflow-y: auto; overflow-x: hidden;
}
.rail-btn {
  width: 44px; height: 44px; min-height: var(--su-tap);
  display: flex; align-items: center; justify-content: center;
  font-size: 18px; cursor: pointer;
  background: var(--su-panel-2); border: 1px solid var(--su-border);
  border-radius: var(--su-radius); color: var(--su-text);
}
.rail-btn.active { background: var(--su-accent-soft); border-color: var(--su-accent); color: var(--su-accent); }
.rail-btn:disabled { opacity: .4; cursor: default; }
.rail-btn.disabled { opacity: .45; }
.rail-sep { width: 60%; height: 1px; background: var(--su-border); margin: 4px 0; }
/* En pantallas angostas (celular, o tablet en vertical) el rail sale como
   cajón deslizable desde la izquierda — ver isPhone en DesignerView.vue */
.rail--drawer {
  position: absolute; left: 0; top: 0; bottom: 0; z-index: var(--su-z-tray);
  transform: translateX(-100%); transition: transform .18s ease;
  box-shadow: var(--su-shadow-float);
}
.rail--drawer.open { transform: translateX(0); }
</style>
