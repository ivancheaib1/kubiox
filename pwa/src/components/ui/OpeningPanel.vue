<!-- Propiedades de la abertura seleccionada (puerta de paso / ventana embutida en
     una pared): tipo, medidas, posición, pared, hojas, bisagra, colores.
     Hermano de FloorPanel / AccessoryPanel. -->
<template>
  <aside class="panel" v-if="o">
    <div class="head">
      <h3>{{ isWin ? '🪟' : '🚪' }} {{ o.name || (isWin ? 'Ventana' : 'Puerta') }}</h3>
      <button class="close" @click="project.selectOpening(null)" aria-label="Cerrar">✕</button>
    </div>

    <details class="dd" open v-remember-open="'op-type'">
      <summary>Tipo</summary>
      <label>
        Es una
        <select :value="o.type" @change="setType($event.target.value)">
          <option value="door">Puerta</option>
          <option value="window">Ventana</option>
        </select>
      </label>
      <label>
        Modelo
        <select :value="style" @change="set({ style: $event.target.value })">
          <option v-for="s in OPENING_STYLES[o.type]" :key="s.v" :value="s.v">{{ s.label }}</option>
        </select>
      </label>
      <label v-if="(!isWin && style === 'hinged') || (isWin && style === 'casement')">
        Hojas
        <select :value="o.leaves || (isWin ? 2 : 1)" @change="set({ leaves: +$event.target.value })">
          <option :value="1">1 hoja</option>
          <option :value="2">2 hojas</option>
        </select>
      </label>
      <label v-if="oneLeaf">
        {{ style === 'sliding' ? 'Se corre hacia' : 'Bisagras a la' }}
        <select :value="o.hinge || 'left'" @change="set({ hinge: $event.target.value })">
          <option value="left">Izquierda</option>
          <option value="right">Derecha</option>
        </select>
      </label>
      <label v-if="!isWin && style === 'hinged'">
        Abre hacia
        <select :value="o.swing || 'in'" @change="set({ swing: $event.target.value })">
          <option value="in">Adentro</option>
          <option value="out">Afuera</option>
        </select>
      </label>
    </details>

    <button v-if="style !== 'fixed'" type="button" class="open-btn" :class="{ on: o.open }" @click="set({ open: !o.open })">
      {{ o.open ? 'Cerrar' : 'Abrir' }} {{ isWin ? 'ventana' : 'puerta' }}
    </button>

    <details class="dd" open v-remember-open="'op-size'">
      <summary>Medidas y lugar (mm)</summary>
      <div class="presets">
        <button v-for="p in presets" :key="p.join('x')" type="button" :class="{ on: o.width === p[0] && o.height === p[1] }"
          @click="setSize(p[0], p[1])">{{ p[0] / 10 }}×{{ p[1] / 10 }}</button>
      </div>
      <div class="grid2">
        <label>Ancho<input type="number" step="10" min="200" :value="o.width" @change="setSize(+$event.target.value, o.height)" /></label>
        <label>Alto<input type="number" step="10" min="200" :value="o.height" @change="setSize(o.width, +$event.target.value)" /></label>
        <label>Desde el borde<input type="number" step="10" min="0" :value="o.x" @change="set({ x: clampX(+$event.target.value) })" /></label>
        <label v-if="isWin">Altura del piso<input type="number" step="10" min="0" :value="o.sill || 0"
          @change="set({ sill: Math.max(0, Math.min(+$event.target.value || 0, ext.height - o.height)) })" /></label>
      </div>
      <label>
        Pared
        <select :value="o.wallModuleId || o.wall" @change="changeWall($event.target.value)">
          <option v-for="w in wallOptions" :key="w.value" :value="w.value">{{ w.label }}</option>
        </select>
      </label>
      <button type="button" class="ghost" @click="set({ x: clampX((ext.length - o.width) / 2) })">Centrar en la pared</button>
      <p class="tip">En el 3D: arrastrala para moverla por la pared; con Extruir (P) estirá un borde para cambiar la medida.</p>
    </details>

    <details class="dd" open v-remember-open="'op-look'">
      <summary>Colores</summary>
      <label v-if="!isWin" class="color-row">Hoja
        <input type="color" :value="o.color || '#a47148'" @input="set({ color: $event.target.value })" />
      </label>
      <label class="color-row">Marco
        <input type="color" :value="o.frame_color || (isWin ? '#f5f5f4' : '#f1ece4')" @input="set({ frame_color: $event.target.value })" />
      </label>
    </details>

    <button class="danger" @click="project.removeOpening(project.selectedOpeningIndex)">🗑 Eliminar {{ isWin ? 'ventana' : 'puerta' }}</button>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { useProjectStore } from '../../stores/project'
import { OPENING_STYLES } from '../../engine/openingsCatalog.js'
import { wallRefExtent } from '../../engine/WallOpenings.js'

const project = useProjectStore()
const env = computed(() => project.current.environments?.[0])
const o = computed(() => env.value?.openings?.[project.selectedOpeningIndex] || null)
const isWin = computed(() => o.value?.type === 'window')
const style = computed(() => o.value?.style || (isWin.value ? 'sliding' : 'hinged'))
const oneLeaf = computed(() => (!isWin.value && (style.value === 'sliding' || (o.value.leaves || 1) === 1)) ||
  (isWin.value && style.value === 'casement' && o.value.leaves === 1))
const ext = computed(() => wallRefExtent(o.value.wallModuleId || o.value.wall, env.value, project.modules))
const presets = computed(() => isWin.value
  ? [[600, 1100], [1000, 1000], [1200, 1100], [1500, 1100], [600, 400]]
  : [[700, 2100], [800, 2100], [900, 2100], [1200, 2100]])

const WALL_LABEL = { back: 'Fondo', left: 'Izquierda', right: 'Derecha' }
const wallOptions = computed(() => {
  const walls = project.modules.filter((m) => m.isWall)
  const fixed = ['back', 'left', 'right'].filter((k) => env.value?.walls?.[k] && !walls.some((m) => m.boundaryWall === k))
  return [
    ...fixed.map((k) => ({ value: k, label: WALL_LABEL[k] })),
    ...walls.map((m, i) => ({ value: m.id, label: WALL_LABEL[m.boundaryWall] || `${m.name} ${i + 1}` }))
  ]
})

const set = (partial) => project.updateOpening(project.selectedOpeningIndex, partial)
const clampX = (x) => Math.round(Math.max(0, Math.min(Number.isFinite(x) ? x : 0, ext.value.length - o.value.width)))
function setSize(w, h) {
  const width = Math.round(Math.max(200, Math.min(w || o.value.width, ext.value.length)))
  const height = Math.round(Math.max(200, Math.min(h || o.value.height, ext.value.height)))
  const sill = isWin.value ? Math.max(0, Math.min(o.value.sill || 0, ext.value.height - height)) : 0
  set({ width, height, sill, x: Math.round(Math.max(0, Math.min(o.value.x, ext.value.length - width))) })
}
function setType(type) {
  if (type === o.value.type) return
  set(type === 'door'
    ? { type, style: 'hinged', leaves: 1, sill: 0, height: Math.max(o.value.height, 2000), handle: 'picaporte' }
    : { type, style: 'sliding', leaves: 2, sill: 900, height: Math.min(o.value.height, 1100) })
}
function changeWall(value) {
  const isMod = project.modules.some((m) => m.id === value && m.isWall)
  const len = wallRefExtent(value, env.value, project.modules).length
  set({ wallModuleId: isMod ? value : null, wall: isMod ? null : value, x: Math.max(0, Math.min(o.value.x, len - o.value.width)) })
}
</script>

<style scoped>
.panel {
  position: absolute; top: 64px; right: 12px; z-index: 44; width: 280px; max-height: calc(100% - 80px); overflow-y: auto;
  padding: 12px; border-radius: 14px; background: var(--su-panel); border: 1px solid var(--su-border); color: var(--su-text);
  display: flex; flex-direction: column; gap: 10px; box-shadow: var(--su-shadow-float);
}
.head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
h3 { flex: 1; min-width: 0; font-size: 0.95rem; color: var(--su-text); }
.close { background: none; border: none; color: var(--su-text-dim); font-size: 1rem; cursor: pointer; }
.dd { border: 1px solid var(--su-border); border-radius: 8px; padding: 8px; display: flex; flex-direction: column; gap: 8px; }
.dd summary { cursor: pointer; font-size: 0.8rem; color: var(--su-text); font-weight: 600; }
label { display: flex; flex-direction: column; gap: 3px; font-size: 0.75rem; color: var(--su-text-dim); }
input, select {
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px;
  color: var(--su-text); padding: 6px; font-size: 0.85rem; min-height: 36px; min-width: 0;
}
input[type='color'] { width: 48px; padding: 2px; min-height: 34px; }
.color-row { flex-direction: row; align-items: center; justify-content: space-between; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.presets { display: flex; flex-wrap: wrap; gap: 4px; }
.presets button, .ghost, .danger {
  min-height: 30px; padding: 0 8px; border-radius: 6px; cursor: pointer; font-size: 0.74rem; font-weight: 600;
  background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text);
}
.presets button.on { background: var(--su-accent-soft); border-color: var(--su-accent); color: var(--su-accent); }
.danger { color: var(--su-danger); min-height: 36px; }
.open-btn {
  min-height: 38px; border-radius: 8px; cursor: pointer; font-weight: 700; font-size: 0.8rem;
  background: var(--su-accent-soft); border: 1px solid var(--su-accent); color: var(--su-accent);
}
.open-btn.on { background: var(--su-accent); color: #fff; }
.tip { margin: 0; font-size: 0.7rem; color: var(--su-text-faint); }
</style>
