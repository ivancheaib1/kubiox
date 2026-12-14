<!-- Inspector del sólido dibujado seleccionado (E1). Hermano de RightPanel.
     Permite cambiar todas sus propiedades: medidas (ancho, profundidad, altura),
     curvatura de las esquinas, giro, posición, color, opacidad, duplicar y borrar.
     También se mueve con las flechas del visor, se empuja con la herramienta
     Empujar y se pinta con Pintar. -->
<template>
  <div v-if="sol" class="ds-panel">
    <div class="ds-head">
      <input class="ds-name" :value="sol.name" @change="upd({ name: $event.target.value })" />
      <button class="ds-lock" :class="{ on: sol.locked }" @click="project.toggleLock('solids', sol.id)"
        :title="sol.locked ? 'Bloqueada: tocá para desbloquear' : 'Bloquear (no se mueve ni cambia de forma)'">{{ sol.locked ? '🔒' : '🔓' }}</button>
      <button class="ds-x" @click="project.selectDrawnSolid(null)" aria-label="Cerrar">✕</button>
    </div>

    <div class="ds-sec">Medidas</div>
    <p v-if="sol.mesh" class="ds-tip">Forma libre (resultado de una herramienta de sólidos): {{ meshSize }}</p>
    <template v-else>
    <label v-for="d in dims" :key="d.key" class="ds-row">{{ d.label }} (mm)
      <input type="number" min="1" step="10" :value="Math.round(d.value)"
        @change="setDim(d, +$event.target.value)" />
    </label>
    <label class="ds-row">Curvatura de esquinas (mm)
      <input type="number" min="0" :max="maxRadius" step="5" :value="Math.round(sol.cornerRadius || 0)"
        @change="upd({ cornerRadius: Math.min(maxRadius, Math.max(0, +$event.target.value || 0)) })" />
    </label>
    </template>

    <div class="ds-sec">Ubicación</div>
    <label class="ds-row">Rotación (°)
      <input type="number" step="15" :value="Math.round(sol.rotationDeg || 0)"
        @change="upd({ rotationDeg: +$event.target.value || 0 })" />
    </label>
    <div class="ds-pos">
      <span class="ds-lbl">Posición (mm)</span>
      <div class="ds-xyz">
        <label>X <input type="number" step="10" :value="Math.round(sol.plane.origin[0])" @change="setOrigin(0, $event.target.value)" /></label>
        <label>Y <input type="number" step="10" :value="Math.round(sol.plane.origin[1])" @change="setOrigin(1, $event.target.value)" /></label>
        <label>Z <input type="number" step="10" :value="Math.round(sol.plane.origin[2])" @change="setOrigin(2, $event.target.value)" /></label>
      </div>
    </div>

    <template v-if="!sol.mesh">
    <div class="ds-sec">Pieza para exportar</div>
    <label class="ds-chk">
      <input type="checkbox" :checked="!!piece.enabled" @change="togglePiece($event.target.checked)" />
      Usar como pieza (sale en la lista de cortes, etiquetas y presupuesto)
    </label>
    <template v-if="piece.enabled">
      <label class="ds-col">Nombre de la pieza
        <input class="ds-text" :value="piece.name || sol.name" placeholder="Ej. Repisa flotante"
          @change="setPiece({ name: $event.target.value.trim() || null })" />
      </label>
      <label class="ds-col">Placa
        <select class="ds-text" :value="piece.material_id" @change="setPiece({ material_id: $event.target.value })">
          <option v-for="m in boards" :key="m.code" :value="m.code">{{ m.name }}</option>
        </select>
      </label>
      <button v-if="boardThickness && Math.round(sol.height) !== boardThickness" class="ds-btn ds-fit" @click="upd({ height: boardThickness })">
        Ajustar el espesor (empuje) a {{ boardThickness }} mm
      </button>
      <label class="ds-row">Cantidad
        <input type="number" min="1" max="999" step="1" :value="piece.qty || 1"
          @change="setPiece({ qty: Math.max(1, Math.round(+$event.target.value || 1)) })" />
      </label>
      <span class="ds-lbl">Tapacanto</span>
      <div class="ds-sides">
        <label v-for="sd in SIDES" :key="sd.k"><input type="checkbox" :checked="(piece.sides || []).includes(sd.k)" @change="toggleSide(sd.k)" />{{ sd.label }}</label>
      </div>
      <select v-if="(piece.sides || []).length" class="ds-text" :value="piece.banding?.canto_id || ''" @change="setCanto($event.target.value)">
        <option v-for="c in catalog.cantoChoices" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>
      <p class="ds-cut">Corte: <b>{{ cutText }}</b></p>
      <p v-if="!rect" class="ds-tip">El contorno no es un rectángulo: en la lista sale la medida del rectángulo que lo envuelve, marcada "contorno especial".</p>
    </template>
    </template>

    <div class="ds-sec">Apariencia</div>
    <label class="ds-row">Color
      <input type="color" :value="sol.color || '#b0b0b0'" @input="upd({ color: $event.target.value })" />
    </label>
    <label class="ds-row">Opacidad ({{ Math.round((sol.opacity ?? 1) * 100) }}%)
      <input type="range" min="10" max="100" step="5" :value="Math.round((sol.opacity ?? 1) * 100)"
        @input="upd({ opacity: +$event.target.value / 100 })" />
    </label>

    <p class="ds-tip">Flechas en el visor: mover · Empujar: arrastrá una cara · Pintar: elegí color.
      Herramientas de sólidos: elegí dos con Ctrl+clic (o "Seleccionar varios") y clic derecho / mantené apretado.</p>
    <div class="ds-actions">
      <button class="ds-btn" @click="project.duplicateDrawnSolid(sol.id)">Duplicar</button>
      <button class="ds-btn ds-del" @click="project.removeDrawnSolid(sol.id)">Borrar</button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useProjectStore } from '../../stores/project'
import { useCatalogStore } from '../../stores/catalog'
import { isRectProfile } from '../../engine/drawnPieces.js'
import { profileBounds, resizeProfile } from '../../engine/drawnSolidShape.js'
import { meshBounds } from '../../engine/solidTools.js'
import { planeBasis } from '../../engine/sketchGeometry.js'
import { dominantAxis } from '../../engine/guides.js'
const project = useProjectStore()
const catalog = useCatalogStore()
const sol = computed(() => project.drawnSolids.find((s) => s.id === project.selectedDrawnSolidId) || null)
const bounds = computed(() => (sol.value?.profile ? profileBounds(sol.value.profile) : { width: 0, depth: 0 }))
const meshSize = computed(() => {
  if (!sol.value?.mesh) return ''
  const b = meshBounds(sol.value.mesh)
  return `${Math.round(b.maxX - b.minX)} × ${Math.round(b.maxY - b.minY)} × ${Math.round(b.maxZ - b.minZ)} mm (ancho × alto × prof.)`
})
// La curvatura no puede pasar de la mitad del lado más corto.
const maxRadius = computed(() => Math.max(0, Math.floor(Math.min(bounds.value.width, bounds.value.depth) / 2)))
// Cada medida se nombra según hacia dónde apunta en el MUNDO (no según los ejes del
// croquis): vertical = Altura, X = Ancho, Z = Profundidad; así "altura" es siempre lo
// que se ve como alto. u/v = medidas del perfil, n = extrusión (lo que se empuja).
const dims = computed(() => {
  const so = sol.value
  if (!so) return []
  const b = planeBasis(so.plane.origin, so.plane.normal, so.plane.xAxis)
  const items = [
    { key: 'u', axis: dominantAxis(b.xAxis), value: bounds.value.width },
    { key: 'v', axis: dominantAxis(b.yAxis), value: bounds.value.depth },
    { key: 'n', axis: dominantAxis(b.normal), value: so.height },
  ]
  const NAMES = ['Ancho', 'Altura', 'Profundidad'] // por eje: 0=X, 1=Y, 2=Z
  if (new Set(items.map((i) => i.axis)).size === 3) {
    items.forEach((i) => { i.label = NAMES[i.axis] })
    const order = [0, 2, 1] // Ancho, Profundidad, Altura
    items.sort((a, c) => order.indexOf(a.axis) - order.indexOf(c.axis))
  } else { // sólido girado en diagonal: nombres neutros
    ;['Medida A', 'Medida B', 'Extrusión'].forEach((l, i) => { items[i].label = l })
  }
  return items
})
function setDim(d, value) {
  if (!(value > 0)) return
  if (d.key === 'u') setSize({ width: value })
  else if (d.key === 'v') setSize({ depth: value })
  else upd({ height: Math.max(1, value) })
}
function upd(partial) { if (sol.value) project.updateDrawnSolid(sol.value.id, partial) }

// Pieza para exportar: la figura entra al despiece como una pieza de corte.
const SIDES = [{ k: 'top', label: 'Arriba' }, { k: 'bottom', label: 'Abajo' }, { k: 'left', label: 'Izq.' }, { k: 'right', label: 'Der.' }]
const piece = computed(() => sol.value?.piece || {})
const boards = computed(() => {
  const list = catalog.boardChoices.length ? catalog.boardChoices : catalog.materials.filter((m) => !['vidrio', 'espejo'].includes(m.type))
  const cur = piece.value.material_id
  const old = cur && !list.some((m) => m.code === cur) && catalog.materials.find((m) => m.code === cur)
  return old ? [{ ...old, name: `${old.name} (actual, no es de MAVEQ)` }, ...list] : list
})
const boardThickness = computed(() => Math.round(+(catalog.materials.find((m) => m.code === piece.value.material_id)?.thickness_mm || 0)))
const rect = computed(() => (sol.value?.profile ? isRectProfile(sol.value) : true))
const cutText = computed(() => {
  const v = [bounds.value.width, bounds.value.depth, sol.value?.height || 0].map((x) => Math.round(x)).sort((a, b) => b - a)
  return `${v[0]} × ${v[1]} × ${v[2]} mm`
})
function setPiece(partial) { if (sol.value) project.setDrawnSolidPiece(sol.value.id, partial) }
function togglePiece(on) {
  const p = piece.value
  setPiece({
    enabled: on,
    name: p.name ?? null,
    material_id: p.material_id || project.current.config?.default_material_id || boards.value[0]?.code || 'MEL-BLA-18',
    qty: p.qty || 1,
    sides: p.sides || []
  })
}
function setCanto(id) {
  const c = catalog.cantos.find((x) => x.id === id)
  if (c) setPiece({ banding: { canto_id: c.id, thickness: c.thickness, color: c.color, name: c.name, profile: c.profile || 'flat' } })
}
function toggleSide(k) {
  const sides = piece.value.sides || []
  const next = sides.includes(k) ? sides.filter((x) => x !== k) : [...sides, k]
  setPiece({ sides: next })
  if (next.length && !piece.value.banding && catalog.cantoChoices[0]) setCanto(catalog.cantoChoices[0].id)
}
function setSize(size) {
  if (!sol.value || !(Object.values(size)[0] > 0)) return
  upd({ profile: resizeProfile(sol.value.profile, size) })
}
function setOrigin(axis, value) {
  if (!sol.value) return
  const origin = [...sol.value.plane.origin]
  origin[axis] = Math.round(+value || 0)
  upd({ plane: { ...sol.value.plane, origin } })
}
</script>

<style scoped>
.ds-panel {
  position: absolute;
  right: 44px;
  top: 64px;
  z-index: var(--su-z-overlay);
  width: 250px;
  max-height: calc(100% - 80px);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px;
  background: var(--su-panel);
  border: 1px solid var(--su-border);
  border-radius: var(--su-radius);
  box-shadow: var(--su-shadow-float);
  color: var(--su-text);
  font-size: 0.8rem;
}
.ds-head { display: flex; align-items: center; gap: 8px; }
.ds-name { flex: 1; min-width: 0; background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); border-radius: 4px; padding: 3px 6px; }
.ds-lock { border: 1px solid var(--su-border); background: var(--su-panel-2); border-radius: 6px; cursor: pointer; padding: 2px 6px; }
.ds-lock.on { background: #fff4d6; border-color: #e0a800; }
.ds-x { background: none; border: none; color: var(--su-text-dim); cursor: pointer; font-size: 0.9rem; }
.ds-sec { margin-top: 6px; font-size: 0.7rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: var(--su-text-dim); }
.ds-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.ds-row input[type="number"] { width: 84px; background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); border-radius: 4px; padding: 2px 4px; }
.ds-row input[type="range"] { width: 100px; }
.ds-pos { display: flex; flex-direction: column; gap: 4px; }
.ds-lbl { color: var(--su-text); }
.ds-xyz { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; }
.ds-xyz label { display: flex; align-items: center; gap: 3px; color: var(--su-text-dim); }
.ds-xyz input[type="number"] { width: 100%; min-width: 0; background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); border-radius: 4px; padding: 2px 3px; }
.ds-chk { display: flex; align-items: flex-start; gap: 6px; line-height: 1.3; cursor: pointer; }
.ds-col { display: flex; flex-direction: column; gap: 3px; }
.ds-text { background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); border-radius: 4px; padding: 4px 6px; width: 100%; box-sizing: border-box; }
.ds-sides { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 8px; }
.ds-sides label { display: flex; align-items: center; gap: 4px; }
.ds-cut { margin: 2px 0 0; }
.ds-fit { flex: none; font-size: 0.72rem; }
.ds-tip { margin: 4px 0 0; font-size: 0.7rem; color: var(--su-text-dim); line-height: 1.3; }
.ds-actions { display: flex; gap: 6px; }
.ds-btn { flex: 1; background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); border-radius: var(--su-radius); padding: 6px; cursor: pointer; }
.ds-del { color: var(--su-danger); }
</style>
