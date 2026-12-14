<template>
  <div class="env-panel">
    <button v-if="!env" class="create" @click="project.createEnvironment()">
      🏠 Crear ambiente (piso + paredes)
    </button>
    <template v-else>
      <details class="dd" open v-remember-open="'env-room'">
        <summary>Ambiente</summary>
        <div class="row">
          <label v-for="f in dimFields" :key="f.key">
            {{ f.label }}
            <input type="number" step="50" min="1000" max="20000"
              :value="env.dimensions[f.key]"
              @change="project.updateEnvironment({ dimensions: { [f.key]: +$event.target.value } })" />
          </label>
          <label v-for="w in wallDefs" :key="w.k" class="chk">
            <input type="checkbox" :checked="env.walls[w.k]"
              :disabled="project.modules.some((m) => m.boundaryWall === w.k)"
              @change="project.updateEnvironment({ walls: { [w.k]: $event.target.checked } })" />
            {{ w.label }}
          </label>
          <label class="chk">
            Color pared
            <input type="color" :value="env.colors?.wall || '#f0f1f2'" :disabled="env.walls_migrated"
              @input="project.updateEnvironment({ colors: { wall: $event.target.value } })" />
          </label>
          <label class="chk">
            Color suelo
            <input type="color" :value="env.colors?.floor || '#e7e8ea'"
              @input="project.updateEnvironment({ colors: { floor: $event.target.value } })" />
          </label>
          <button class="add" @click="project.selectFloor()">Piso: texturas y colores…</button>
          <button v-if="!env.walls_migrated" class="add" @click="project.convertWallsToModules()">
            Convertir paredes a módulos
          </button>
          <p v-else class="cut-info">
            Paredes independientes — agregá o quitá desde Biblioteca → Estructura, o seleccionalas y usá Supr.
          </p>
          <button class="remove" @click="project.removeEnvironment()">Quitar ambiente</button>
        </div>
      </details>

      <details class="dd" v-remember-open="'env-add-opening'">
        <summary>Agregar abertura</summary>
        <div class="row add-row">
          <label>Tipo
            <select v-model="form.type">
              <option value="window">Ventana</option>
              <option value="door">Puerta</option>
            </select>
          </label>
          <label>Pared
            <select v-model="form.wallTarget">
              <option v-for="w in wallOptions" :key="w.value" :value="w.value">{{ w.label }}</option>
            </select>
          </label>
          <label>Posición (mm)<input type="number" v-model.number="form.x" step="50" min="0" /></label>
          <label>Ancho<input type="number" v-model.number="form.width" step="50" min="100" /></label>
          <label>Alto<input type="number" v-model.number="form.height" step="50" min="100" /></label>
          <label v-if="form.type === 'window'">Altura antepecho<input type="number" v-model.number="form.sill" step="50" min="0" /></label>
          <button class="add" @click="addOpening">+ Agregar</button>
        </div>
      </details>

      <details class="dd" open v-remember-open="'env-openings'">
        <summary>Aberturas ({{ env.openings.length }})</summary>
        <div class="openings" v-if="env.openings.length">
          <div v-for="(o, i) in env.openings" :key="i" class="opening-row"
            :class="{ selected: i === project.selectedOpeningIndex }"
            @click="project.selectOpening(i)">
            <span>{{ o.type === 'window' ? '🪟' : '🚪' }}</span>
            <label class="mini">Tipo
              <select :value="o.type" @change.stop="project.updateOpening(i, { type: $event.target.value, sill: $event.target.value === 'door' ? 0 : o.sill })">
                <option value="window">Ventana</option>
                <option value="door">Puerta</option>
              </select>
            </label>
            <label class="mini">Ancho
              <input type="number" step="50" min="100" :value="o.width"
                @change.stop="project.updateOpening(i, { width: +$event.target.value })" />
            </label>
            <label class="mini">Alto
              <input type="number" step="50" min="100" :value="o.height"
                @change.stop="project.updateOpening(i, { height: +$event.target.value })" />
            </label>
            <label class="mini">Pos.
              <input type="number" step="50" min="0" :value="o.x"
                @change.stop="project.updateOpening(i, { x: +$event.target.value })" />
            </label>
            <label class="mini" v-if="o.type === 'window'">Antepecho
              <input type="number" step="50" min="0" :value="o.sill"
                @change.stop="project.updateOpening(i, { sill: +$event.target.value })" />
            </label>
            <label class="mini">Pared
              <select :value="o.wallModuleId || o.wall" @change.stop="onChangeWall(i, $event.target.value)">
                <option v-for="w in wallOptions" :key="w.value" :value="w.value">{{ w.label }}</option>
              </select>
            </label>
            <button class="del" @click.stop="project.removeOpening(i)">×</button>
          </div>
        </div>
        <p v-else class="hint">Todavía no agregaste ventanas ni puertas.</p>
        <p v-if="env.openings.length" class="hint">
          Tip: en el visor 3D, seleccioná una ventana/puerta con un clic y arrastrala para moverla, o activá "Extruir (P)" y arrastrá desde un borde para cambiar su tamaño.
        </p>
      </details>

      <details class="dd" v-remember-open="'env-roof'">
        <summary>Techo</summary>
        <label class="chk">
          <input type="checkbox" :checked="project.roofView.show"
            @change="project.setRoofView({ show: $event.target.checked })" />
          Mostrar techo en el visor 3D
        </label>
        <p class="hint">
          Se oculta solo al mirar desde muy arriba, para poder ver el interior. Este switch es aparte
          de crear el cielorraso o el techo inclinado de abajo — sin él tildado, no se ve ninguno de los dos.
        </p>
        <label class="chk">
          <input type="checkbox" :checked="!!env.ceiling?.enabled"
            @change="project.updateCeiling({ enabled: $event.target.checked })" />
          Cielorraso plano
        </label>
        <div v-if="env.ceiling?.enabled" class="mini">
          <label>Alto extra (mm)
            <input type="number" step="50" :value="env.ceiling.offsetMm || 0"
              @change="project.updateCeiling({ offsetMm: +$event.target.value })" /></label>
          <label>Opacidad (%)
            <input type="number" min="0" max="100" step="5" :value="env.ceiling.opacity ?? 100"
              @change="project.updateCeiling({ opacity: +$event.target.value })" /></label>
          <label>Color
            <input type="color" :value="env.ceiling.color || '#e8e8e8'"
              @input="project.updateCeiling({ color: $event.target.value })" /></label>
        </div>

        <label>Techo inclinado
          <select :value="env.roof?.type || ''" @change="onRoofType($event.target.value)">
            <option value="">Ninguno</option>
            <option value="shed">1 agua</option>
            <option value="gable">2 aguas</option>
            <option value="hip">4 aguas</option>
          </select>
        </label>
        <div v-if="env.roof" class="mini">
          <label>Cumbrera por
            <select :value="env.roof.ridgeAxis" @change="project.setRoof({ ...env.roof, ridgeAxis: $event.target.value })">
              <option value="length">Largo</option>
              <option value="width">Ancho</option>
            </select></label>
          <label>Altura de cumbrera (mm)
            <input type="number" step="100" min="0" :value="env.roof.ridgeRiseMm"
              @change="project.setRoof({ ...env.roof, ridgeRiseMm: +$event.target.value })" /></label>
          <label>Alero (mm)
            <input type="number" step="50" min="0" :value="env.roof.overhangMm"
              @change="project.setRoof({ ...env.roof, overhangMm: +$event.target.value })" /></label>
          <label>Espesor (mm)
            <input type="number" step="10" min="10" :value="env.roof.thicknessMm"
              @change="project.setRoof({ ...env.roof, thicknessMm: +$event.target.value })" /></label>
          <label>Color
            <input type="color" :value="env.roof.color || '#c8c8c8'"
              @input="project.setRoof({ ...env.roof, color: $event.target.value })" /></label>
        </div>
        <p v-if="env.roof && env.floor_polygon && !isRectangle(env.floor_polygon)" class="hint">
          El techo inclinado usa el rectángulo del ambiente (el contorno no es rectangular).
        </p>
      </details>
    </template>

    <button class="measure" @click="openMeasure">
      📷 Medir ambiente con cámara
    </button>
    <p v-if="measureUpsell" class="upsell-msg">{{ measureUpsell }}</p>
    <RoomMeasureAR v-if="showMeasure" @close="showMeasure = false" @measured="onMeasured" @traced="onTraced" />
  </div>
</template>

<script setup>
import { ref, computed, defineAsyncComponent } from 'vue'
import { useProjectStore } from '../../stores/project'
import { wallRefExtent } from '../../engine/WallOpenings.js'
import { isRectangle } from '../../engine/roofGeometry.js'

// Carga bajo demanda: trae three.js entero (pesado), igual que los
// exportadores de PDF/Excel — no debe engordar el bundle principal para
// alguien que nunca abre "Medir con cámara".
const RoomMeasureAR = defineAsyncComponent(() => import('../ar/RoomMeasureAR.vue'))

const project = useProjectStore()
const env = computed(() => project.current.environments?.[0])
const showMeasure = ref(false)
const measureUpsell = ref('')

function openMeasure() {
  if (!project.canUseArMeasure) {
    measureUpsell.value = 'Medición con cámara disponible en los planes Carpintero o superior'
    setTimeout(() => { measureUpsell.value = '' }, 4000)
    return
  }
  showMeasure.value = true
}

function onMeasured(dimensions) {
  project.applyMeasuredDimensions(dimensions)
  showMeasure.value = false
}

function onTraced({ pointsMm, heightMm, thicknessMm }) {
  project.applyTracedEnvironment(pointsMm, heightMm, thicknessMm)
  showMeasure.value = false
}

const dimFields = [
  { key: 'length', label: 'Largo (mm)' },
  { key: 'width', label: 'Ancho (mm)' },
  { key: 'height', label: 'Alto (mm)' }
]
const wallDefs = [
  { k: 'back', label: 'Pared fondo' },
  { k: 'left', label: 'Pared izq.' },
  { k: 'right', label: 'Pared der.' }
]
const wallName = (w) => ({ back: 'fondo', left: 'izquierda', right: 'derecha' })[w]

const wallOptions = computed(() => [
  { value: 'back', label: 'Fondo' },
  { value: 'left', label: 'Izq.' },
  { value: 'right', label: 'Der.' },
  ...project.modules.filter((m) => m.isWall).map((m, i) => ({ value: m.id, label: `${m.name} ${i + 1}` }))
])

const form = ref({ type: 'window', wallTarget: 'back', x: 500, width: 1200, height: 1100, sill: 900 })

function addOpening() {
  const { wallTarget, ...rest } = form.value
  const validTarget = wallOptions.value.some((w) => w.value === wallTarget) ? wallTarget : 'back'
  const isMod = project.modules.some((m) => m.id === validTarget && m.isWall)
  const o = { ...rest, wall: isMod ? null : validTarget, wallModuleId: isMod ? validTarget : null }
  if (o.type === 'door') {
    o.sill = 0
    if (o.height < 1800) o.height = 2000
  }
  project.addOpening(o)
}

// Al reasignar a una pared más corta, la abertura puede quedar colgando fuera
// de su ancho — se re-acota x al ancho real de la pared destino.
function onChangeWall(i, value) {
  const isMod = project.modules.some((m) => m.id === value && m.isWall)
  const opening = env.value.openings[i]
  const nextLen = wallRefExtent(value, env.value, project.modules).length
  project.updateOpening(i, {
    wallModuleId: isMod ? value : null,
    wall: isMod ? null : value,
    x: Math.max(0, Math.min(opening.x, nextLen - opening.width))
  })
}

function onRoofType(type) {
  if (!type) { project.setRoof(null); return }
  const cur = env.value.roof
  project.setRoof({
    type,
    ridgeAxis: cur?.ridgeAxis || 'length',
    ridgeRiseMm: cur?.ridgeRiseMm ?? 1500,
    overhangMm: cur?.overhangMm ?? 300,
    thicknessMm: cur?.thicknessMm ?? 120,
    color: cur?.color || '#c8c8c8'
  })
}
</script>

<style scoped>
.env-panel { height: 100%; overflow-y: auto; background: var(--su-panel); padding: 10px 14px; display: flex; flex-direction: column; gap: 10px; }
.create {
  align-self: flex-start; padding: 12px 18px; min-height: 48px; cursor: pointer;
  background: var(--su-accent); border: 1px solid var(--su-accent); border-radius: 10px; color: #fff;
}
.create:hover { opacity: 0.9; }
.measure {
  align-self: flex-start; padding: 10px 16px; min-height: 44px; cursor: pointer;
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 10px; color: var(--su-text);
}
.measure:hover { border-color: var(--su-accent); }
.dd {
  border: 1px solid var(--su-border); border-radius: 8px; padding: 8px;
  display: flex; flex-direction: column; gap: 8px;
}
.dd summary { cursor: pointer; font-size: 0.8rem; color: var(--su-text); font-weight: 600; }
.row { display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap; }
label { display: flex; flex-direction: column; gap: 3px; font-size: 0.72rem; color: var(--su-text-dim); }
input, select {
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px;
  color: var(--su-text); padding: 7px; font-size: 0.85rem; width: 110px; min-height: 38px;
}
input:focus, select:focus { border-color: var(--su-accent); outline: none; }
.chk { flex-direction: row; align-items: center; gap: 6px; min-height: var(--su-tap); }
.chk input { width: 15px; min-height: auto; }
.add, .remove {
  padding: 8px 14px; min-height: 38px; border-radius: 8px; cursor: pointer; font-size: 0.78rem;
  background: var(--su-panel); border: 1px solid var(--su-border); color: var(--su-text);
}
.add:hover { border-color: var(--su-accent); }
.remove { color: var(--su-danger); border-color: var(--su-danger); }
.openings { display: flex; flex-direction: column; gap: 6px; }
.opening-row {
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 0.72rem; color: var(--su-text);
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px; padding: 5px 10px; cursor: pointer;
}
.opening-row.selected { border-color: var(--su-accent); background: var(--su-accent-soft); }
.mini { flex-direction: row; align-items: center; gap: 4px; }
.mini input, .mini select { width: 70px; min-height: 32px; padding: 4px 6px; }
.del { background: none; border: none; color: var(--su-danger); cursor: pointer; font-size: 1rem; margin-left: auto; }
.chk input[type='color'] { width: 40px; min-height: 30px; padding: 2px; }
.hint { font-size: 0.68rem; color: var(--su-text-dim); }
.upsell-msg { font-size: 0.72rem; color: var(--su-danger); }
.cut-info { color: var(--su-text-faint); font-size: 0.7rem; }

@media (max-width: 1024px) {
  input, select { min-height: var(--su-tap); }
}
</style>
