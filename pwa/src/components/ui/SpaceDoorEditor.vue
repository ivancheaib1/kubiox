<!-- Editor de la puerta de un espacio (o grupo de espacios) de un mueble. Se usa al
     seleccionar un espacio vacío y al seleccionar una puerta ya puesta. -->
<template>
  <div class="sde">
    <p v-if="compType !== 'open'" class="sde-warn">
      <template v-if="compType === 'doors' || compType === 'sliding_doors'">
        Este mueble tiene las puertas generales de siempre. Convertilas para editarlas con todas las opciones
        (tipo, vidrio, montaje a medida, separación…): quedan <b>igual que ahora</b>.
      </template>
      <template v-else>
        Este mueble tiene cajones generales. Para poner puertas por espacio hay que reemplazarlos (los cajones se quitan).
      </template>
      <button type="button" class="sde-btn" @click="project.useSpaceDoors(moduleId)">
        {{ compType === 'doors' || compType === 'sliding_doors' ? 'Convertir las puertas para editarlas' : 'Usar puertas por espacio' }}
      </button>
    </p>
    <template v-else>
      <label>Puerta
        <select :value="kindValue" @change="setKind($event.target.value)">
          <option value="none">Sin puerta</option>
          <option value="hinged">Batiente (con bisagra)</option>
          <option value="sliding-hanging">Corrediza colgante (con rueditas)</option>
          <option value="sliding-rail">Corrediza con riel inferior</option>
        </select>
      </label>

      <template v-if="cfg">
        <label>Material
          <select :value="cfg.material" @change="set({ material: $event.target.value })">
            <option value="panel">Melamina / madera del mueble</option>
            <option value="glass">Vidrio</option>
          </select>
        </label>
        <template v-if="cfg.material === 'glass'">
          <label>Grosor del vidrio
            <select :value="cfg.glassThickness" @change="set({ glassThickness: +$event.target.value })">
              <option v-for="g in GLASS_THICKNESSES" :key="g" :value="g">{{ g }} mm</option>
            </select>
          </label>
          <label>Color del vidrio
            <select :value="cfg.tint" @change="set({ tint: $event.target.value })">
              <option value="clear">Transparente</option>
              <option value="bronze">Bronce</option>
              <option value="grey">Gris</option>
            </select>
          </label>
        </template>
        <label>Montaje
          <select :value="cfg.mount" @change="set({ mount: $event.target.value })">
            <option value="inside">Interior (embutida en el hueco)</option>
            <option value="outside">Exterior (superpuesta, media placa)</option>
            <option value="custom">Exterior a medida (distancia al borde)</option>
          </select>
        </label>
        <label v-if="cfg.mount !== 'outside'">
          {{ cfg.mount === 'custom' ? 'Distancia al borde exterior del mueble (mm)' : 'Holgura al borde del hueco (mm)' }}
          <input type="number" min="0" max="50" step="0.5" :value="cfg.edgeGap"
            @change="setNum('edgeGap', $event.target.value)" />
          <span v-if="cfg.mount === 'custom'" class="sde-hint">0 = puerta al ras del borde del mueble</span>
        </label>
        <label v-if="cfg.kind === 'hinged'">Separación entre puertas (mm)
          <input type="number" min="0" max="30" step="0.5" :value="cfg.doorGap"
            @change="setNum('doorGap', $event.target.value)" />
          <span class="sde-hint">Entre hojas y contra la puerta del espacio vecino (3 mm por defecto)</span>
        </label>
        <label>Hojas
          <select :value="cfg.leaves" @change="set({ leaves: +$event.target.value })">
            <template v-if="cfg.kind === 'hinged'"><option v-for="n in 6" :key="n" :value="n">{{ n }} {{ n === 1 ? 'hoja' : 'hojas' }}</option></template>
            <template v-else><option :value="2">2 hojas</option><option :value="3">3 hojas</option></template>
          </select>
        </label>
        <label v-if="cfg.kind === 'hinged' && cfg.leaves === 1">Bisagra
          <select :value="cfg.hinge" @change="set({ hinge: $event.target.value })">
            <option value="left">Izquierda (abre hacia la derecha)</option>
            <option value="right">Derecha (abre hacia la izquierda)</option>
            <option value="top">Arriba — basculante (abre hacia arriba, con pistones)</option>
          </select>
        </label>
        <label>Tirador
          <select :value="cfg.handle" @change="set({ handle: $event.target.value })">
            <option value="auto">Automático</option>
            <option value="barra">Barra</option>
            <option value="boton">Botón</option>
            <option value="unera">Uñero</option>
            <option value="gola_vertical">Perfil vertical (gola)</option>
            <option value="perfil_placa">Perfil tirador p/ placa</option>
            <option value="perfil_versatile">Perfil tirador Versatile</option>
            <option value="none">Sin tirador</option>
          </select>
        </label>
        <label v-if="path.length">Cubre
          <select :value="Math.min(cfg.up, path.length)" @change="set({ up: +$event.target.value })">
            <option :value="0">Solo este espacio</option>
            <option v-for="n in path.length" :key="n" :value="n">
              {{ n === path.length ? 'Todo el frente del mueble' : `Este espacio y los de su nivel ${n}` }}
            </option>
          </select>
        </label>
        <button type="button" class="sde-btn sde-del" @click="project.setSpaceDoor(moduleId, path, null)">Quitar puerta</button>
      </template>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useProjectStore } from '../../stores/project'
import { normalizeDoor, pathKey, GLASS_THICKNESSES } from '../../engine/SpaceDoors.js'

const props = defineProps({
  moduleId: { type: String, required: true },
  path: { type: Array, required: true },
  compType: { type: String, default: 'open' },
})
const project = useProjectStore()

const raw = computed(() => project.modules.find((m) => m.id === props.moduleId)?.structure.space_doors?.[pathKey(props.path)])
const cfg = computed(() => (raw.value && raw.value.kind !== 'none' ? normalizeDoor(raw.value) : null))
const kindValue = computed(() => (!cfg.value ? 'none' : cfg.value.kind === 'hinged' ? 'hinged' : cfg.value.hanging ? 'sliding-hanging' : 'sliding-rail'))

// Campos numéricos: un valor vacío o inválido se ignora (queda el anterior).
function setNum(key, value) {
  if (value === '' || !Number.isFinite(+value)) return
  set({ [key]: +value })
}
function set(partial) { project.setSpaceDoor(props.moduleId, props.path, partial) }
function setKind(v) {
  if (v === 'none') return project.setSpaceDoor(props.moduleId, props.path, null)
  if (v === 'hinged') return set({ kind: 'hinged', leaves: cfg.value?.kind === 'hinged' ? cfg.value.leaves : 1 })
  return set({ kind: 'sliding', hanging: v === 'sliding-hanging', leaves: cfg.value?.kind === 'sliding' ? cfg.value.leaves : 2 })
}
</script>

<style scoped>
.sde { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; }
.sde label { display: flex; flex-direction: column; gap: 3px; font-size: 0.78rem; color: var(--su-text-dim); }
.sde input[type="number"] { padding: 4px 6px; background: var(--su-panel-2); border: 1px solid var(--su-border); border-radius: 4px; color: var(--su-text); font-size: 0.82rem; }
.sde-hint { font-size: 0.7rem; color: var(--su-text-dim); }
.sde select { padding: 4px 6px; background: var(--su-panel-2); border: 1px solid var(--su-border); border-radius: 4px; color: var(--su-text); font-size: 0.82rem; }
.sde-warn { margin: 0; font-size: 0.76rem; color: var(--su-text-dim); line-height: 1.35; }
.sde-btn { margin-top: 6px; padding: 5px 10px; background: var(--su-panel-2); border: 1px solid var(--su-border); border-radius: 6px; color: var(--su-text); cursor: pointer; font-size: 0.8rem; }
.sde-del { color: var(--su-danger); align-self: flex-start; }
</style>
