<template>
  <div class="nav-cluster" :class="{ raised: contextBarVisible }">
    <NavCube v-if="project.navCubeVisible" />
    <button class="nav-btn" :class="{ active: project.tool === 'orbit' }"
      title="Órbita" @click="project.setTool('orbit')">◐</button>
    <button class="nav-btn" :class="{ active: project.tool === 'pan' }"
      title="Pan" @click="project.setTool('pan')">✋</button>
    <button class="nav-btn" title="Encuadrar todo" @click="zoomExtents">⤢</button>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useProjectStore } from '../../stores/project'
import { getViewerApi } from '../viewer/viewerApi.js'
import NavCube from './NavCube.vue'

const project = useProjectStore()
const contextBarVisible = computed(() => !!(project.selectedModuleId || project.selectedPieceId))

// getViewerApi() se resuelve en cada llamada: ThreeViewer es async y se
// registra después de montar este cluster.
function zoomExtents() { getViewerApi()?.zoomExtents?.() }
</script>

<style scoped>
.nav-cluster {
  position: absolute;
  right: calc(var(--tr, 0px) + var(--tray-w, 0px) + 12px);
  bottom: calc(var(--tb, 0px) + 12px);
  z-index: var(--su-z-overlay);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  transition: bottom 0.15s ease;
}
.nav-cluster.raised { bottom: calc(var(--tb, 0px) + 76px); }
.nav-btn {
  width: 44px;
  height: 44px;
  min-height: var(--su-tap);
  background: var(--su-panel);
  border: 1px solid var(--su-border);
  border-radius: var(--su-radius);
  box-shadow: var(--su-shadow-float);
  color: var(--su-text);
  font-size: 16px;
  cursor: pointer;
}
.nav-btn:hover { background: var(--su-accent-soft); color: var(--su-accent); }
.nav-btn.active { background: var(--su-accent-soft); border-color: var(--su-accent); color: var(--su-accent); }
</style>
