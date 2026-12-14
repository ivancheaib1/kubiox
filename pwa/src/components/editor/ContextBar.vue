<template>
  <transition name="ctxbar">
    <div v-if="visible" class="ctx-wrap">
    <div class="ctxbar">
      <button class="ctx-act ctx-controls" :class="{ on: settings.controls.open }" title="Controles para mover con flechas (de a 1 mm, 1 cm, 10 cm, 1 m o lo que quieras)"
        @click="settings.setControls({ open: !settings.controls.open })">✥ Controles</button>
      <template v-if="mod">
        <label class="ctx-dim">A<input type="number" :value="mod.parameters.width"
          @change="setParam('width', $event)" /></label>
        <label class="ctx-dim">Al<input type="number" :value="mod.parameters.height"
          @change="setParam('height', $event)" /></label>
        <label class="ctx-dim">P<input type="number" :value="mod.parameters.depth"
          @change="setParam('depth', $event)" /></label>
        <label v-if="!mod.isWall" class="ctx-dim" title="Altura desde el piso (mm)">↑<input type="number" min="0" :value="Math.round(mod.transform.y || 0)"
          @change="setY($event)" /></label>
        <button class="ctx-act" @click="project.rotateSelected('y', 90)" title="Rotar 90°">⟳</button>
        <button class="ctx-act" @click="project.duplicateModule(project.selectedModuleId)" title="Duplicar">⧉</button>
        <button class="ctx-act danger" @click="project.removeSelected()" title="Eliminar">🗑</button>
      </template>
      <template v-else-if="acc">
        <span class="ctx-name">{{ acc.icon }} {{ acc.name }}</span>
        <label class="ctx-dim">A<input type="number" :value="acc.dimensions.width" @change="setAcc('width', $event)" /></label>
        <label class="ctx-dim">Al<input type="number" :value="acc.dimensions.height" @change="setAcc('height', $event)" /></label>
        <label class="ctx-dim">P<input type="number" :value="acc.dimensions.depth" @change="setAcc('depth', $event)" /></label>
        <button class="ctx-act" @click="project.rotateAccessory(acc.id, 90)" title="Girar 90°">⟳</button>
        <button class="ctx-act danger" @click="project.removeAccessory(acc.id)" title="Eliminar">🗑</button>
      </template>
      <template v-else-if="detached">
        <span class="ctx-name">{{ detached.name }}</span>
        <button class="ctx-act danger" @click="project.removeDetachedPiece(detached.id)" title="Eliminar pieza">🗑</button>
      </template>
      <template v-else>
        <button class="ctx-act" @click="project.focusShape()" title="Curvar">⌒ Curvar</button>
        <button class="ctx-act danger" @click="project.removeSelectedPiece()" title="Eliminar pieza">🗑</button>
      </template>
    </div>
    </div>
  </transition>
</template>

<script setup>
import { computed } from 'vue'
import { useProjectStore } from '../../stores/project'
import { useSettingsStore } from '../../stores/settings'
import { paramLimits } from '../viewer/PushPullTool.js'
const project = useProjectStore()
const settings = useSettingsStore()
const visible = computed(() => !!(project.selectedModuleId || project.selectedPieceId || acc.value || detached.value))
// Pieza suelta (separada o importada): nombre, controles y eliminar.
const detached = computed(() => project.selectedDetachedPieceId
  ? project.detachedPieces.find((p) => p.id === project.selectedDetachedPieceId) || null : null)
const mod = computed(() => project.selectedPieceId ? null : project.selectedModule)
// Accesorio seleccionado (heladera, cama, sillas…): medidas, girar y eliminar.
const acc = computed(() => (!project.selectedModuleId && project.selectedAccessoryId)
  ? project.accessories.find((a) => a.id === project.selectedAccessoryId) || null : null)
function setAcc(key, e) {
  const n = Math.round(+e.target.value)
  if (Number.isFinite(n) && n > 0) project.resizeAccessory(acc.value.id, { [key]: n })
}

// Este campo no tenía ningún límite (a diferencia del de RightPanel y del
// drag del push/pull) — se podía escribir cualquier valor, incluso uno
// absurdo, que además quedaba contradiciendo lo que el resto de la app
// permite. Mismos límites que paramLimits en los otros dos puntos de edición.
// Altura desde el piso (alacenas, abatibles, estantes): sube o baja el mueble.
function setY(e) {
  const n = Math.round(+e.target.value)
  if (!Number.isFinite(n)) return
  const t = mod.value.transform
  project.moveModule(mod.value.id, t.x, Math.min(Math.max(n, 0), 4000), t.z)
}
function setParam(key, e) {
  const n = Math.round(+e.target.value)
  if (!Number.isFinite(n) || n <= 0) return
  let [min, max] = paramLimits(!!mod.value?.isWall, key)
  // Zócalos y mesadas son bajos: se permite menos alto que un mueble.
  if (key === 'height' && mod.value?.structure.plinth_frame) min = 40
  if (key === 'height' && mod.value?.structure.countertop) min = 10
  project.updateSelectedParams({ [key]: Math.min(Math.max(n, min), max) })
}
</script>

<style scoped>
.ctx-wrap {
  position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%);
  z-index: var(--su-z-overlay);
  display: flex; flex-direction: column; align-items: center; gap: 8px;
  max-width: calc(100vw - 24px);
}
.ctxbar {
  display: flex; align-items: center; gap: 6px;
  max-width: min(680px, calc(100vw - 24px)); overflow-x: auto;
  padding: 6px 8px; background: var(--su-panel);
  border: 1px solid var(--su-border); border-radius: var(--su-radius);
  box-shadow: var(--su-shadow-float);
}
.ctx-name { font-size: 12px; font-weight: 700; color: var(--su-text); padding: 0 4px; white-space: nowrap; }
.ctx-dim { display: flex; align-items: center; gap: 3px; font-size: 12px; color: var(--su-text-dim); }
.ctx-dim input { width: 56px; min-height: var(--su-tap); border: 1px solid var(--su-border);
  border-radius: var(--su-radius); background: var(--su-panel); color: var(--su-text); text-align: right; padding: 0 4px; }
.ctx-act { min-width: 44px; min-height: var(--su-tap); border: 1px solid var(--su-border);
  border-radius: var(--su-radius); background: var(--su-panel-2); color: var(--su-text); cursor: pointer; }
.ctx-act.danger { color: var(--su-danger); border-color: var(--su-danger); }
.ctxbar-enter-active, .ctxbar-leave-active { transition: opacity .15s, transform .15s; }
.ctxbar-enter-from, .ctxbar-leave-to { opacity: 0; transform: translate(-50%, 8px); }
.ctx-act.on { background: var(--su-accent-soft); border-color: var(--su-accent); color: var(--su-accent); }
.ctx-controls { padding: 0 10px; white-space: nowrap; font-size: 0.8rem; font-weight: 600; }
/* Propiedades (RightPanel/FloorPanel) siempre se muestra acoplada a la
   derecha en cuanto hay selección — que es exactamente cuándo se ve esta
   barra. En desktop se corre un poco a la izquierda para no quedar debajo. */
@media (min-width: 1025px) {
  .ctx-wrap { transform: translateX(calc(-50% - 140px)); }
}
</style>
