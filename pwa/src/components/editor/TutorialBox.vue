<!-- Acceso a los videos tutoriales del canal de YouTube. Solo PC y tablet
     (se oculta en pantallas de celular) y mientras ninguna herramienta usa
     esta esquina (croquis, hueco, sección, metro, pintar). -->
<template>
  <div v-if="visible && !cornerBusy" class="tutorial-box">
    <button class="tb-x" @click="hide" aria-label="Cerrar tutoriales" title="Cerrar (se vuelve a abrir desde el menú: Mostrar tutorial)">✕</button>
    <a :href="TUTORIALS_URL" target="_blank" rel="noopener" class="tb-link">
      <span class="tb-play" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
      </span>
      <span class="tb-text">
        <strong>Tutoriales</strong>
        <small>Aprendé a usar Kubiox en YouTube</small>
      </span>
    </a>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useProjectStore } from '../../stores/project'
import { useTutorialBox, TUTORIALS_URL } from '../../composables/useTutorialBox'

const project = useProjectStore()
const { visible, hide } = useTutorialBox()
const CORNER_TOOLS = new Set(['sketch', 'hole', 'section', 'tape', 'paint'])
const cornerBusy = computed(() => CORNER_TOOLS.has(project.tool))
</script>

<style scoped>
.tutorial-box {
  position: absolute;
  left: calc(var(--su-rail-w) + 8px);
  bottom: 12px;
  z-index: var(--su-z-overlay);
  display: flex;
  align-items: center;
  background: var(--su-panel);
  border: 1px solid var(--su-border);
  border-radius: var(--su-radius);
  box-shadow: var(--su-shadow-float);
  padding: 8px 36px 8px 10px;
}
.tb-link { display: flex; align-items: center; gap: 10px; color: var(--su-text); text-decoration: none; }
.tb-link:hover strong { color: #ff0000; }
.tb-play {
  display: flex; align-items: center; justify-content: center;
  width: 36px; height: 26px; border-radius: 7px; background: #ff0000; color: #fff; flex-shrink: 0;
}
.tb-text { display: flex; flex-direction: column; line-height: 1.2; }
.tb-text strong { font-size: 0.88rem; }
.tb-text small { font-size: 0.72rem; color: var(--su-text-dim); }
.tb-x {
  position: absolute; top: 50%; right: 6px; transform: translateY(-50%);
  width: 24px; height: 24px; border: none; border-radius: 6px;
  background: var(--su-danger); color: #fff; font-size: 0.8rem; font-weight: 700; cursor: pointer;
}
.tb-x:hover { filter: brightness(1.12); }
/* Solo PC y tablet: en celular no hay lugar en esa esquina */
@media (max-width: 767px) { .tutorial-box { display: none; } }
</style>
