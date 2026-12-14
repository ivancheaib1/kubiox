<!-- Vista 2D del plano (planta, vista desde arriba): ambiente, paredes, aberturas,
     muebles y accesorios con sus cotas. Se edita directo: arrastrar para mover,
     tiradores de los lados para estirar el ancho de un mueble (el alto solo en
     3D), tiradores del ambiente para el largo/ancho, aberturas por su pared y
     clic en una cota para escribir la medida. También se dibuja el ambiente
     (clic en cada esquina) y se sueltan muebles, accesorios y aberturas desde la
     biblioteca: se apoyan solos contra la pared más cercana, mirando al ambiente.
     Coordenadas en mm, igual que el
     modelo: x a la derecha, z hacia abajo (la pared del fondo queda arriba). -->
<template>
  <div ref="wrap" class="plan2d" :class="{ drawing: !!draw }" @wheel.prevent="onWheel"
    @dragover.prevent="onDragOver" @drop.prevent="onDrop" @dragleave="onDragLeave">
    <svg ref="svg" :viewBox="`${view.x} ${view.y} ${view.w} ${viewH}`" preserveAspectRatio="none"
      @pointerdown="onBgDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp">
      <defs>
        <pattern id="plan-grid" :width="500" :height="500" patternUnits="userSpaceOnUse">
          <path d="M 500 0 L 0 0 0 500" fill="none" class="grid-line" :stroke-width="k" />
        </pattern>
      </defs>
      <rect :x="view.x" :y="view.y" :width="view.w" :height="viewH" fill="url(#plan-grid)" />

      <!-- Ambiente -->
      <template v-if="env">
        <polygon v-if="floorPoly" class="floor" :points="pts(floorPoly)" :stroke-width="k" />
        <rect v-else class="floor" :x="0" :y="0" :width="room.length" :height="room.width" :stroke-width="k" />
        <rect v-for="w in fixedWalls" :key="w.k" class="wall" :x="w.x" :y="w.y" :width="w.w" :height="w.h" :stroke-width="k" />
      </template>

      <!-- Paredes módulo -->
      <polygon v-for="m in wallMods" :key="m.id" class="wall" :class="{ sel: m.id === project.selectedModuleId }"
        :points="pts(outline(m))" :stroke-width="k * (m.id === project.selectedModuleId ? 2 : 1)"
        @pointerdown.stop="(e) => onModuleDown(e, m)" />

      <!-- Aberturas -->
      <g v-for="op in openingShapes" :key="'op' + op.i" class="opening" :class="{ sel: op.i === project.selectedOpeningIndex }"
        @pointerdown.stop="(e) => onOpeningDown(e, op)">
        <polygon class="cut" :points="pts(op.cut)" />
        <template v-if="op.type === 'window'">
          <polygon class="win" :points="pts(op.cut)" :stroke-width="k" />
          <line v-for="(l, j) in op.lines" :key="j" class="win" :x1="l[0].x" :y1="l[0].z" :x2="l[1].x" :y2="l[1].z" :stroke-width="k" />
        </template>
        <template v-else>
          <line v-for="(l, j) in op.lines" :key="j" class="leaf" :x1="l[0].x" :y1="l[0].z" :x2="l[1].x" :y2="l[1].z" :stroke-width="k * 2" />
          <path v-for="(a, j) in op.arcs" :key="'a' + j" class="swing" :d="a" :stroke-width="k" :stroke-dasharray="`${6 * k} ${4 * k}`" />
        </template>
      </g>

      <!-- Muebles de piso y accesorios -->
      <g v-for="m in lowerMods" :key="m.id" class="mod" :class="{ sel: m.id === project.selectedModuleId, locked: m.locked }"
        @pointerdown.stop="(e) => onModuleDown(e, m)">
        <polygon :points="pts(outline(m))" :stroke-width="k * (m.id === project.selectedModuleId ? 2 : 1.2)" />
        <line v-if="frontLine(m)" class="front" v-bind="frontLine(m)" :stroke-width="k * 2.5" />
        <text v-if="labelFits(m)" class="mod-name" v-bind="labelPos(m)" :font-size="fs * 0.95">{{ m.name }}</text>
      </g>
      <g v-for="a in accessories" :key="a.id" class="acc" :class="{ sel: a.id === project.selectedAccessoryId }"
        @pointerdown.stop="(e) => onAccessoryDown(e, a)">
        <polygon :points="pts(accOutline(a))" :stroke-width="k" />
        <text v-bind="accCenter(a)" :font-size="fs * 0.9">{{ a.icon || '' }} {{ a.name }}</text>
      </g>
      <!-- Piezas separadas y figuras dibujadas (vistas desde arriba) -->
      <g v-for="dp in detached" :key="dp.id" class="acc piece" :class="{ sel: dp.id === project.selectedDetachedPieceId, locked: dp.locked }"
        @pointerdown.stop="(e) => onDetachedDown(e, dp)">
        <polygon :points="pts(detOutline(dp))" :stroke-width="k * (dp.id === project.selectedDetachedPieceId ? 2 : 1)" />
      </g>
      <g v-for="so in solids" :key="so.id" class="acc solid" :class="{ sel: so.id === project.selectedDrawnSolidId, locked: so.locked }"
        @pointerdown.stop="(e) => onSolidDown(e, so)">
        <polygon v-if="solidOutline(so).length > 2" :points="pts(solidOutline(so))" :stroke-width="k * (so.id === project.selectedDrawnSolidId ? 2 : 1)" />
      </g>
      <!-- Alacenas y muebles colgados: por encima, punteados -->
      <g v-for="m in upperMods" :key="m.id" class="mod upper" :class="{ sel: m.id === project.selectedModuleId, locked: m.locked }"
        @pointerdown.stop="(e) => onModuleDown(e, m)">
        <polygon :points="pts(outline(m))" :stroke-width="k * (m.id === project.selectedModuleId ? 2 : 1.2)"
          :stroke-dasharray="`${8 * k} ${5 * k}`" />
        <text v-bind="labelPos(m)" :font-size="fs * 0.9">{{ fmt(eff(m).p.width) }}</text>
      </g>

      <!-- Cotas -->
      <g class="dims">
        <g v-for="(d, i) in dims" :key="i" :class="{ editable: !!d.edit }" @pointerdown.stop="(e) => draw ? onBgDown(e) : (d.edit && startEdit(e, d))"
          @mousedown="(e) => !draw && d.edit && e.preventDefault()">
          <line v-for="(l, j) in d.lines" :key="j" :x1="l[0].x" :y1="l[0].z" :x2="l[1].x" :y2="l[1].z" :stroke-width="k" />
          <rect class="dim-bg" :x="d.text.x - d.tw / 2" :y="d.text.z - fs * 0.62" :width="d.tw" :height="fs * 1.24"
            :transform="`rotate(${d.text.a} ${d.text.x} ${d.text.z})`" :rx="fs * 0.25" />
          <text :x="d.text.x" :y="d.text.z" :font-size="fs" :transform="`rotate(${d.text.a} ${d.text.x} ${d.text.z})`">{{ d.label }}</text>
        </g>
      </g>

      <!-- Tiradores -->
      <template v-if="selMod && !selMod.isWall && !selMod.locked">
        <g v-for="h in widthHandles" :key="h.edge" class="handle" @pointerdown.stop="(e) => onHandleDown(e, h.edge)">
          <circle :cx="h.x" :cy="h.z" :r="9 * k" :stroke-width="k * 2" />
          <path :d="h.arrow" :stroke-width="k * 1.6" />
        </g>
      </template>
      <!-- Manija de giro: arrastrala alrededor del elemento elegido -->
      <g v-if="rotSel && !rotSel.locked && !draw" class="rot-handle" @pointerdown.stop="onRotHandleDown">
        <line :x1="rotSel.c.x" :y1="rotSel.c.z" :x2="rotKnob.x" :y2="rotKnob.z" :stroke-width="k * 1.5" :stroke-dasharray="`${4 * k} ${3 * k}`" />
        <circle :cx="rotKnob.x" :cy="rotKnob.z" :r="11 * k" :stroke-width="k * 2" />
        <path :d="rotArrow" :stroke-width="k * 1.8" />
        <text v-if="drag?.kind === 'rot'" :x="rotKnob.x" :y="rotKnob.z - 18 * k" :font-size="fs">{{ fmtDeg(rotSel.rot) }}°</text>
      </g>
      <template v-if="env && !env.locked && !floorPoly && !draw">
        <g v-for="h in roomHandles" :key="h.k" class="handle room" @pointerdown.stop="(e) => onRoomHandleDown(e, h.k)">
          <rect :x="h.x - 8 * k" :y="h.z - 8 * k" :width="16 * k" :height="16 * k" :rx="3 * k" :stroke-width="k * 2" />
        </g>
      </template>

      <!-- Lo que se está soltando desde la biblioteca -->
      <g v-if="ghost" class="ghost">
        <polygon v-if="ghost.outline" :points="pts(ghost.outline)" :stroke-width="k * 1.5" />
        <line v-if="ghost.seg" :x1="ghost.seg[0].x" :y1="ghost.seg[0].z" :x2="ghost.seg[1].x" :y2="ghost.seg[1].z" :stroke-width="k * 6" />
      </g>

      <!-- Dibujo del ambiente -->
      <g v-if="draw" class="draw">
        <polyline :points="pts(drawLine)" :stroke-width="k * 2.5" />
        <circle v-for="(q, i) in draw.pts" :key="i" :cx="q.x" :cy="q.z" :r="(i === 0 && draw.closeHint ? 9 : 5) * k"
          :class="{ first: i === 0 }" :stroke-width="k * 2" />
        <circle v-if="draw.cursor" class="cursor" :cx="draw.cursor.x" :cy="draw.cursor.z" :r="4 * k" />
        <g v-for="(d, i) in drawDims" :key="'dd' + i" class="dims">
          <line v-for="(l, j) in d.lines" :key="j" :x1="l[0].x" :y1="l[0].z" :x2="l[1].x" :y2="l[1].z" :stroke-width="k" />
          <rect class="dim-bg" :x="d.text.x - d.tw / 2" :y="d.text.z - fs * 0.62" :width="d.tw" :height="fs * 1.24"
            :transform="`rotate(${d.text.a} ${d.text.x} ${d.text.z})`" :rx="fs * 0.25" />
          <text :x="d.text.x" :y="d.text.z" :font-size="fs" :transform="`rotate(${d.text.a} ${d.text.x} ${d.text.z})`">{{ d.label }}</text>
        </g>
      </g>
    </svg>

    <div v-if="!draw" class="plan-bar">
      <template v-if="rotSel">
        <span class="rot-label">Girar</span>
        <button type="button" :disabled="rotSel.locked" title="90° a la izquierda (Mayús+R)" @click="rotateSelBy(90)">↺ 90°</button>
        <button type="button" :disabled="rotSel.locked" title="15° a la izquierda ( [ )" @click="rotateSelBy(15)">↺ 15°</button>
        <input class="rot-input" type="number" step="1" :disabled="rotSel.locked" :value="fmtDeg(rotSel.rot)" title="Ángulo exacto (°)"
          @keydown.stop @change="setSelRotation(+$event.target.value)" />
        <button type="button" :disabled="rotSel.locked" title="15° a la derecha ( ] )" @click="rotateSelBy(-15)">↻ 15°</button>
        <button type="button" :disabled="rotSel.locked" title="90° a la derecha (R)" @click="rotateSelBy(-90)">↻ 90°</button>
        <span class="rot-sep" aria-hidden="true"></span>
      </template>
      <button v-if="!env" type="button" @click="newRectRoom">▭ Ambiente rectangular</button>
      <button type="button" :disabled="env?.locked" @click="startDraw">✏️ Dibujar ambiente</button>
      <button type="button" class="primary" @click="openLibrary">＋ Muebles</button>
    </div>
    <div v-else class="draw-bar">
      <p>Clic en cada esquina <b>por dentro</b>. Para una medida exacta escribí el número y Enter. Clic en el primer punto (o «Cerrar») para terminar.
        <span v-if="env"> Reemplaza las paredes actuales.</span></p>
      <div class="draw-row">
        <span v-if="draw.typing" class="typing">{{ draw.typing }} mm ↵</span>
        <label>Alto <input type="number" step="10" min="1800" max="5000" v-model.number="draw.height" /></label>
        <label>Pared <input type="number" step="10" min="50" max="400" v-model.number="draw.thickness" /></label>
        <button type="button" :disabled="!draw.pts.length" @click="undoPoint">↶ Punto</button>
        <button type="button" @click="draw = null">Cancelar</button>
        <button type="button" class="primary" :disabled="draw.pts.length < 3" @click="finishDraw">Cerrar</button>
      </div>
    </div>

    <input v-if="edit" ref="editInput" class="dim-edit" type="number" step="10" :style="{ left: edit.px + 'px', top: edit.py + 'px' }"
      v-model.number="edit.value" @keydown.enter="commitEdit" @keydown.esc="edit = null" @blur="commitEdit" />

    <div class="plan-tools">
      <button type="button" title="Encuadrar todo" @click="fit">⤢</button>
      <button type="button" title="Acercar" @click="zoomBy(0.8)">+</button>
      <button type="button" title="Alejar" @click="zoomBy(1.25)">−</button>
    </div>
    <p v-if="!draw" class="plan-tip">Arrastrá para mover · ⟳ o R para girar (Mayús = libre, al grado) · tiradores ● para estirar el ancho · clic en una medida para escribirla · soltá muebles de la biblioteca contra una pared · el alto se cambia en 3D</p>
    <p v-if="!env && !mods.length && !draw" class="plan-empty">Todavía no hay ambiente. Dibujalo con «Dibujar ambiente» o empezá con uno rectangular.</p>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useProjectStore } from '../../stores/project'
import { useSettingsStore } from '../../stores/settings'
import { draggingTemplateId } from '../../stores/dragState'
import { blockByWalls, neighborEdgeSnap, envWallMagnet, resizeFromEdge, computeSnap } from '../../engine/Placement.js'
import { wallModuleOpeningTransform, wallModuleAxis, wallRefExtent } from '../../engine/WallOpenings.js'
import { getTemplate } from '../../engine/templates.js'
import { getAccessory } from '../../engine/accessories.js'
import { getOpeningItem } from '../../engine/openingsCatalog.js'
import { polygonArea } from '../../engine/planImport.js'
import { solidFootprintXZ, solidCenterWorld } from '../../engine/drawnSolidShape.js'

const project = useProjectStore()
const wrap = ref(null)
const svg = ref(null)
const editInput = ref(null)
const size = reactive({ w: 800, h: 600 })
const view = reactive({ x: -1000, y: -1000, w: 6000 })
const viewH = computed(() => view.w * (size.h / Math.max(1, size.w)))
const k = computed(() => view.w / Math.max(1, size.w)) // mm por píxel
const fs = computed(() => 12 * k.value)
const drag = ref(null) // arrastre en curso (con su vista previa)
const edit = ref(null) // cota que se está escribiendo

const env = computed(() => project.current.environments?.[0] || null)
const room = computed(() => {
  const d = env.value?.dimensions || { length: 0, width: 0 }
  const p = drag.value?.kind === 'room' ? drag.value.preview : null
  return { length: p?.length ?? d.length, width: p?.width ?? d.width }
})
const mods = computed(() => project.modules.filter((m) => !m.hidden))
const wallMods = computed(() => mods.value.filter((m) => m.isWall))
const isUpper = (m) => m.structure?.mount === 'wall'
const lowerMods = computed(() => mods.value.filter((m) => !m.isWall && !isUpper(m)))
const upperMods = computed(() => mods.value.filter((m) => !m.isWall && isUpper(m)))
const accessories = computed(() => project.accessories.filter((a) => !a.hidden))
const selMod = computed(() => project.selectedModule)
const detached = computed(() => (project.detachedPieces || []).filter((p) => !p.hidden && p.box))
const solids = computed(() => (project.drawnSolids || []).filter((s) => !s.hidden && s.plane))
const settings = useSettingsStore()
// Ambiente dibujado (polígono): el piso y las cotas siguen su contorno.
const floorPoly = computed(() => {
  const fp = env.value?.floor_polygon
  return fp?.length >= 3 ? fp.map(([x, z]) => ({ x, z })) : null
})

// Datos efectivos (con la vista previa del arrastre encima)
function eff(m) {
  const d = drag.value
  if (d && d.id === m.id && d.preview) return { t: { ...m.transform, ...d.preview.t }, p: { ...m.parameters, ...d.preview.p } }
  return { t: m.transform, p: m.parameters }
}
// Punto local del mueble (mm, esquina sin girar) → mundo. Misma convención que
// GeometryEngine: giro alrededor del centro width/2 × depth/2.
function toWorld(t, p, lx, lz) {
  const th = ((t.rotation_y || 0) * Math.PI) / 180
  const c = Math.cos(th), s = Math.sin(th)
  const ox = lx - p.width / 2, oz = lz - p.depth / 2
  return { x: t.x + p.width / 2 + ox * c + oz * s, z: t.z + p.depth / 2 - ox * s + oz * c }
}
function toLocal(t, p, wx, wz) {
  const th = ((t.rotation_y || 0) * Math.PI) / 180
  const c = Math.cos(th), s = Math.sin(th)
  const dx = wx - (t.x + p.width / 2), dz = wz - (t.z + p.depth / 2)
  return { x: dx * c - dz * s + p.width / 2, z: dx * s + dz * c + p.depth / 2 }
}
const dirOf = (t, lx, lz) => { // vector local → mundo (sin traslación)
  const th = ((t.rotation_y || 0) * Math.PI) / 180
  const c = Math.cos(th), s = Math.sin(th)
  return { x: lx * c + lz * s, z: -lx * s + lz * c }
}

// Huella local: rectángulo, o L / diamante en los esquineros.
function localOutline(m, p) {
  const W = p.width, D = p.depth
  const c = m.structure?.corner
  if (!c) return [[0, 0], [W, 0], [W, D], [0, D]]
  const B = c.arm || W
  const L = c.type === 'diamond'
    ? [[0, 0], [W, 0], [W, D], [D, B], [0, B]]
    : [[0, 0], [W, 0], [W, D], [D, D], [D, B], [0, B]]
  return c.side === 'left' ? L.map(([x, z]) => [W - x, z]) : L
}
function outline(m) {
  const { t, p } = eff(m)
  return localOutline(m, p).map(([x, z]) => toWorld(t, p, x, z))
}
const pts = (P) => P.map((q) => `${q.x},${q.z}`).join(' ')
function frontLine(m) {
  if (m.structure?.corner) return null
  const { t, p } = eff(m)
  const a = toWorld(t, p, 0, p.depth), b = toWorld(t, p, p.width, p.depth)
  return { x1: a.x, y1: a.z, x2: b.x, y2: b.z }
}
function labelPos(m) {
  const { t, p } = eff(m)
  const c = m.structure?.corner
  const q = c ? toWorld(t, p, c.side === 'left' ? p.width - p.depth / 2 : p.depth / 2, p.depth / 2) : toWorld(t, p, p.width / 2, p.depth / 2)
  return { x: q.x, y: q.z }
}
const labelFits = (m) => eff(m).p.width / k.value > (m.name?.length || 0) * 6.5 + 8
const fmt = (v) => `${Math.round(v)}`

function accDims(a) {
  const d = drag.value
  return d && d.id === a.id && d.preview ? { t: { ...a.transform, ...d.preview.t }, p: { width: a.dimensions.width, depth: a.dimensions.depth } }
    : { t: a.transform, p: { width: a.dimensions.width, depth: a.dimensions.depth } }
}
function accOutline(a) {
  const { t, p } = accDims(a)
  return [[0, 0], [p.width, 0], [p.width, p.depth], [0, p.depth]].map(([x, z]) => toWorld(t, p, x, z))
}
function accCenter(a) {
  const { t, p } = accDims(a)
  const q = toWorld(t, p, p.width / 2, p.depth / 2)
  return { x: q.x, y: q.z }
}

// Pieza separada: rectángulo de su caja (sx × sz) centrado en transform, girado
// rotation_y (+ el giro propio de la caja), igual que en el visor 3D.
function detT(dp) {
  const d = drag.value
  return d && d.id === dp.id && d.preview?.t ? { ...dp.transform, ...d.preview.t } : dp.transform
}
function detOutline(dp) {
  const t = detT(dp)
  const th = ((t.rotation_y || 0) * Math.PI) / 180 + (dp.box.ry || 0), c = Math.cos(th), sn = Math.sin(th)
  const hx = dp.box.sx / 2, hz = dp.box.sz / 2
  return [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, z]) => ({ x: t.x + x * c + z * sn, z: t.z - x * sn + z * c }))
}
function solidOutline(so) {
  const d = drag.value
  const P = solidFootprintXZ(so)
  if (d && d.kind === 'solid' && d.id === so.id && d.preview) return P.map((q) => ({ x: q.x + d.preview.dx, z: q.z + d.preview.dz }))
  return P
}

// ---- Girar en 2D (muebles, paredes, accesorios, piezas separadas y figuras) ----
// El elemento elegido, con su centro y giro actuales (con la vista previa del arrastre).
const rotSel = computed(() => {
  const m = selMod.value
  if (m && !m.hidden) {
    const { t, p } = eff(m)
    const c = toWorld(t, p, p.width / 2, p.depth / 2)
    return { kind: 'module', id: m.id, c, rot: t.rotation_y || 0, reach: Math.max(p.width, p.depth) / 2, locked: !!m.locked }
  }
  const a = project.accessories.find((x) => x.id === project.selectedAccessoryId)
  if (a) {
    const { t, p } = accDims(a)
    return { kind: 'acc', id: a.id, c: toWorld(t, p, p.width / 2, p.depth / 2), rot: t.rotation_y || 0, reach: Math.max(p.width, p.depth) / 2, locked: !!a.locked }
  }
  const dp = (project.detachedPieces || []).find((x) => x.id === project.selectedDetachedPieceId)
  if (dp?.box) {
    const t = detT(dp)
    return { kind: 'detached', id: dp.id, c: { x: t.x, z: t.z }, rot: t.rotation_y || 0, reach: Math.max(dp.box.sx, dp.box.sz) / 2, locked: !!dp.locked }
  }
  const so = (project.drawnSolids || []).find((x) => x.id === project.selectedDrawnSolidId)
  if (so?.plane) {
    const c = solidCenterWorld(so), P = solidFootprintXZ(so)
    const reach = P.reduce((r, q) => Math.max(r, Math.hypot(q.x - c[0], q.z - c[2])), 100)
    return { kind: 'solid', id: so.id, c: { x: c[0], z: c[2] }, rot: so.rotationDeg || 0, reach, locked: !!so.locked }
  }
  return null
})
// La manija va "arriba" en pantalla, un poco afuera del elemento.
const rotKnob = computed(() => rotSel.value && { x: rotSel.value.c.x, z: rotSel.value.c.z - rotSel.value.reach - 34 * k.value })
const rotArrow = computed(() => {
  const q = rotKnob.value
  if (!q) return ''
  const r = 6 * k.value
  return `M ${q.x - r} ${q.z} A ${r} ${r} 0 1 1 ${q.x} ${q.z + r} M ${q.x} ${q.z + r} l ${-3 * k.value} ${-3 * k.value} M ${q.x} ${q.z + r} l ${3 * k.value} ${-2 * k.value}`
})
const fmtDeg = (v) => Math.round(((((v || 0) % 360) + 540) % 360 - 180) * 10) / 10
// Ángulo del puntero alrededor del centro, en el mismo sentido que rotation_y
// (positivo = antihorario visto desde arriba).
const angleAt = (c, w) => (Math.atan2(-(w.z - c.z), w.x - c.x) * 180) / Math.PI
function onRotHandleDown(e) {
  const r = rotSel.value
  if (!r || r.locked) return
  const so = r.kind === 'solid' ? project.drawnSolids.find((x) => x.id === r.id) : null
  begin(e, { kind: 'rot', target: r.kind, id: r.id, c: { ...r.c }, rot0: r.rot, so0: so ? { origin: [...so.plane.origin], rot: so.rotationDeg || 0, cMm: solidCenterWorld(so) } : null })
  drag.value.a0 = angleAt(r.c, drag.value.start)
}
// Aplica un giro absoluto (grados) al elemento. live: durante el arrastre (sin
// acomodar contra vecinos); al soltar se acomoda (muebles) y se guarda en el historial.
function applyRotation(kind, id, deg, { live = false, so0 = null } = {}) {
  const v = Math.round(deg * 10) / 10
  if (kind === 'module') project.setRotationSelected('y', v, { settle: !live })
  else if (kind === 'acc') project.setAccessoryRotation(id, v)
  else if (kind === 'detached') project.setDetachedRotation(id, v)
  else if (kind === 'solid') {
    const so = project.drawnSolids.find((x) => x.id === id)
    if (!so) return
    const base = so0 || { origin: [...so.plane.origin], rot: so.rotationDeg || 0, cMm: solidCenterWorld(so) }
    // Mismo giro que la herramienta Rotar del 3D: el origen gira alrededor del centro.
    const dd = v - base.rot, t = (dd * Math.PI) / 180, cs = Math.cos(t), sn = Math.sin(t)
    const dx = base.origin[0] - base.cMm[0], dz = base.origin[2] - base.cMm[2]
    const origin = [base.cMm[0] + dx * cs + dz * sn, base.origin[1], base.cMm[2] - dx * sn + dz * cs]
    project.updateDrawnSolid(id, { rotationDeg: v, plane: { ...so.plane, origin } })
  }
}
function rotateSelBy(delta) {
  const r = rotSel.value
  if (!r || r.locked) return
  applyRotation(r.kind, r.id, (((r.rot + delta) % 360) + 360) % 360)
  project.snapshot()
}
function setSelRotation(deg) {
  const r = rotSel.value
  if (!r || r.locked || !Number.isFinite(deg)) return
  applyRotation(r.kind, r.id, ((deg % 360) + 360) % 360)
  project.snapshot()
}

// Paredes fijas (las que todavía no son módulo)
const WALL_T = 80
const fixedWalls = computed(() => {
  const e = env.value
  if (!e) return []
  const { length: L, width: W } = room.value
  const asMod = (key) => project.modules.some((m) => m.boundaryWall === key)
  const out = []
  if (e.walls?.back && !asMod('back')) out.push({ k: 'back', x: -WALL_T, y: -WALL_T, w: L + 2 * WALL_T, h: WALL_T })
  if (e.walls?.left && !asMod('left')) out.push({ k: 'left', x: -WALL_T, y: 0, w: WALL_T, h: W })
  if (e.walls?.right && !asMod('right')) out.push({ k: 'right', x: L, y: 0, w: WALL_T, h: W })
  return out
})

// Aberturas: inicio (mitad del espesor), dirección a lo largo, normal hacia el ambiente.
function openingFrame(o, x) {
  const { length: L, width: W } = room.value
  if (o.wallModuleId) {
    const wm = project.modules.find((m) => m.id === o.wallModuleId)
    if (!wm) return null
    const c = wallModuleOpeningTransform(wm.transform, wm.parameters, { ...o, x })
    const u = wallModuleAxis(wm.transform)
    let n = { x: -u.z, z: u.x }
    if (env.value && (L / 2 - c.x) * n.x + (W / 2 - c.z) * n.z < 0) n = { x: -n.x, z: -n.z }
    return { a: { x: c.x - (u.x * o.width) / 2, z: c.z - (u.z * o.width) / 2 }, u, n, t: wm.parameters.depth }
  }
  if (o.wall === 'back') return { a: { x, z: -WALL_T / 2 }, u: { x: 1, z: 0 }, n: { x: 0, z: 1 }, t: WALL_T }
  if (o.wall === 'left') return { a: { x: -WALL_T / 2, z: x }, u: { x: 0, z: 1 }, n: { x: 1, z: 0 }, t: WALL_T }
  if (o.wall === 'right') return { a: { x: L + WALL_T / 2, z: x }, u: { x: 0, z: 1 }, n: { x: -1, z: 0 }, t: WALL_T }
  return null
}
const add = (p, v, s = 1) => ({ x: p.x + v.x * s, z: p.z + v.z * s })
function arcPath(h, from, to, r) {
  const cr = (from.x - h.x) * (to.z - h.z) - (from.z - h.z) * (to.x - h.x)
  return `M ${from.x} ${from.z} A ${r} ${r} 0 0 ${cr > 0 ? 1 : 0} ${to.x} ${to.z}`
}
const openingShapes = computed(() => {
  const list = env.value?.openings || []
  return list.map((o, i) => {
    const x = drag.value?.kind === 'opening' && drag.value.index === i ? drag.value.preview.x : o.x
    const f = openingFrame(o, x)
    if (!f) return null
    const { a, u, n, t } = f
    const w = o.width
    const b = add(a, u, w)
    const half = t / 2 + 2
    const cut = [add(a, n, -half), add(b, n, -half), add(b, n, half), add(a, n, half)]
    const shape = { i, o, type: o.type, cut, lines: [], arcs: [], frame: f, x }
    if (o.type === 'window') {
      shape.lines = [[add(a, n, -t / 6), add(b, n, -t / 6)], [add(a, n, t / 6), add(b, n, t / 6)]]
      return shape
    }
    const style = o.style || 'hinged'
    const face = (p) => add(p, n, o.swing === 'out' ? -t / 2 : t / 2)
    const s = o.swing === 'out' ? -1 : 1
    if (style === 'sliding') {
      const lw = w * 0.55
      shape.lines = [[add(a, n, -t / 6), add(add(a, u, lw), n, -t / 6)], [add(add(b, u, -lw), n, t / 6), add(b, n, t / 6)]]
      return shape
    }
    const leaves = (o.leaves || 1) === 2 ? [[a, u, w / 2], [b, { x: -u.x, z: -u.z }, w / 2]]
      : o.hinge === 'right' ? [[b, { x: -u.x, z: -u.z }, w]] : [[a, u, w]]
    for (const [h0, dir, lw] of leaves) {
      const h = face(h0)
      const open = add(h, n, s * lw)
      const closed = add(h, dir, lw)
      shape.lines.push([h, open])
      shape.arcs.push(arcPath(h, closed, open, lw))
    }
    return shape
  }).filter(Boolean)
})

// ---- Cotas ----
function dimLine(a, b, nrm, off, label, edit = null) {
  const ext = 4 * k.value
  const A = add(a, nrm, off), B = add(b, nrm, off)
  const len = Math.hypot(B.x - A.x, B.z - A.z) || 1
  const d = { x: (B.x - A.x) / len, z: (B.z - A.z) / len }
  const tk = 5 * k.value
  const tick = (P) => [{ x: P.x - (d.x + nrm.x) * tk * 0.7, z: P.z - (d.z + nrm.z) * tk * 0.7 }, { x: P.x + (d.x + nrm.x) * tk * 0.7, z: P.z + (d.z + nrm.z) * tk * 0.7 }]
  const sg = Math.sign(off) || 1
  let ang = (Math.atan2(d.z, d.x) * 180) / Math.PI
  if (ang > 90) ang -= 180
  if (ang <= -90) ang += 180
  const mid = add({ x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 }, nrm, sg * fs.value * 0.75)
  return {
    lines: [[add(a, nrm, sg * 2 * k.value), add(A, nrm, sg * ext)], [add(b, nrm, sg * 2 * k.value), add(B, nrm, sg * ext)], [A, B], tick(A), tick(B)],
    text: { x: mid.x, z: mid.z, a: ang }, label, tw: label.length * fs.value * 0.62 + fs.value * 0.6, edit
  }
}
const dims = computed(() => {
  const out = []
  const K = k.value
  if (env.value) {
    const { length: L, width: W } = room.value
    if (floorPoly.value) {
      // Cada lado del contorno, por fuera de la pared
      const P = floorPoly.value
      const sg = polygonArea(P.map((q) => [q.x, q.z])) > 0 ? 1 : -1
      const wt = (i) => wallMods.value.find((m) => m.boundaryWall === `poly:${i}`)?.parameters.depth || wallMods.value[0]?.parameters.depth || WALL_T
      P.forEach((a, i) => {
        const b = P[(i + 1) % P.length]
        const l = Math.hypot(b.x - a.x, b.z - a.z) || 1
        const d = { x: (b.x - a.x) / l, z: (b.z - a.z) / l }
        const editEdge = env.value.room_drawn && !env.value.locked ? { kind: 'edge', index: i, value: l } : null
        out.push(dimLine(a, b, sg > 0 ? { x: d.z, z: -d.x } : { x: -d.z, z: d.x }, wt(i) + 46 * K, fmt(l), editEdge))
      })
    } else {
      out.push(dimLine({ x: 0, z: 0 }, { x: L, z: 0 }, { x: 0, z: -1 }, WALL_T + 46 * K, fmt(L), { kind: 'room', key: 'length', value: L }))
      out.push(dimLine({ x: 0, z: 0 }, { x: 0, z: W }, { x: -1, z: 0 }, WALL_T + 46 * K, fmt(W), { kind: 'room', key: 'width', value: W }))
    }
    // Aberturas: distancia desde el borde de la pared y ancho, del lado de afuera.
    for (const s of openingShapes.value) {
      const { a, u, n } = s.frame
      const out1 = { x: -n.x, z: -n.z }
      const off = s.frame.t / 2 + 22 * K
      const w0 = add(a, u, -s.x)
      if (s.x > 1) out.push(dimLine(w0, a, out1, off, fmt(s.x)))
      out.push(dimLine(a, add(a, u, s.o.width), out1, off, fmt(s.o.width), { kind: 'opening', index: s.i, value: s.o.width }))
    }
  }
  for (const m of lowerMods.value) {
    const { t, p } = eff(m)
    const c = m.structure?.corner
    if (c) {
      const left = c.side === 'left'
      const B = c.arm || p.width
      const xb = left ? p.width : 0
      out.push(dimLine(toWorld(t, p, 0, 0), toWorld(t, p, p.width, 0), dirOf(t, 0, -1), 24 * K, fmt(p.width), { kind: 'width', id: m.id, value: p.width }))
      out.push(dimLine(toWorld(t, p, xb, 0), toWorld(t, p, xb, B), dirOf(t, left ? 1 : -1, 0), 24 * K, fmt(B)))
    } else {
      out.push(dimLine(toWorld(t, p, 0, p.depth), toWorld(t, p, p.width, p.depth), dirOf(t, 0, 1), 18 * K, fmt(p.width), { kind: 'width', id: m.id, value: p.width }))
    }
  }
  const m = selMod.value
  if (m && !m.isWall) {
    const { t, p } = eff(m)
    if (!m.structure?.corner) {
      out.push(dimLine(toWorld(t, p, p.width, 0), toWorld(t, p, p.width, p.depth), dirOf(t, 1, 0), 18 * K, fmt(p.depth)))
      if (isUpper(m)) out.push(dimLine(toWorld(t, p, 0, p.depth), toWorld(t, p, p.width, p.depth), dirOf(t, 0, 1), 18 * K, fmt(p.width), { kind: 'width', id: m.id, value: p.width }))
    }
    // Distancias a las paredes del ambiente (mueble derecho, adentro)
    const rot = ((t.rotation_y || 0) % 90 + 90) % 90
    if (env.value && !floorPoly.value && rot === 0) {
      const P = outline(m)
      const x0 = Math.min(...P.map((q) => q.x)), x1 = Math.max(...P.map((q) => q.x))
      const z0 = Math.min(...P.map((q) => q.z)), z1 = Math.max(...P.map((q) => q.z))
      const { length: L, width: W } = room.value
      const zm = (z0 + z1) / 2, xm = (x0 + x1) / 2
      if (x0 > 1 && x0 < L) out.push(dimLine({ x: 0, z: zm }, { x: x0, z: zm }, { x: 0, z: 1 }, 0, fmt(x0)))
      if (x1 < L - 1 && x1 > 0) out.push(dimLine({ x: x1, z: zm }, { x: L, z: zm }, { x: 0, z: 1 }, 0, fmt(L - x1)))
      if (z0 > 1 && z0 < W) out.push(dimLine({ x: xm, z: 0 }, { x: xm, z: z0 }, { x: 1, z: 0 }, 0, fmt(z0)))
    }
  }
  return out
})

// ---- Tiradores ----
const widthHandles = computed(() => {
  const m = selMod.value
  if (!m) return []
  const { t, p } = eff(m)
  return ['left', 'right'].map((edge) => {
    const lx = edge === 'left' ? 0 : p.width
    const q = toWorld(t, p, lx, p.depth / 2)
    const d = dirOf(t, 1, 0)
    const r = 5 * k.value
    const arrow = `M ${q.x - d.x * r} ${q.z - d.z * r} L ${q.x + d.x * r} ${q.z + d.z * r}`
    return { edge, x: q.x, z: q.z, arrow }
  })
})
const roomHandles = computed(() => {
  const { length: L, width: W } = room.value
  return [{ k: 'length', x: L + WALL_T / 2, z: W / 2 }, { k: 'width', x: L / 2, z: W }]
})

// ---- Vista: zoom/pan ----
function screenToWorld(e) {
  const r = svg.value.getBoundingClientRect()
  return { x: view.x + ((e.clientX - r.left) / r.width) * view.w, z: view.y + ((e.clientY - r.top) / r.height) * viewH.value }
}
function zoomAt(f, px, py) {
  const r = svg.value.getBoundingClientRect()
  const wx = view.x + (px / r.width) * view.w, wz = view.y + (py / r.height) * viewH.value
  const nw = Math.max(200, Math.min(100000, view.w * f))
  view.x = wx - (px / r.width) * nw
  view.y = wz - (py / r.height) * nw * (size.h / Math.max(1, size.w))
  view.w = nw
}
function onWheel(e) {
  const r = svg.value.getBoundingClientRect()
  zoomAt(Math.exp(e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top)
}
function zoomBy(f) { zoomAt(f, size.w / 2, size.h / 2) }
function fit() {
  const P = []
  if (env.value) P.push({ x: -WALL_T, z: -WALL_T }, { x: room.value.length + WALL_T, z: room.value.width + WALL_T })
  for (const m of mods.value) P.push(...outline(m))
  for (const a of accessories.value) P.push(...accOutline(a))
  if (!P.length) P.push({ x: 0, z: 0 }, { x: 4000, z: 3000 })
  const x0 = Math.min(...P.map((q) => q.x)), x1 = Math.max(...P.map((q) => q.x))
  const z0 = Math.min(...P.map((q) => q.z)), z1 = Math.max(...P.map((q) => q.z))
  const pad = 0.12 * Math.max(x1 - x0, z1 - z0) + 400
  const aspect = size.h / Math.max(1, size.w)
  const w = Math.max(x1 - x0 + 2 * pad, (z1 - z0 + 2 * pad) / aspect)
  view.w = w
  view.x = (x0 + x1) / 2 - w / 2
  view.y = (z0 + z1) / 2 - (w * aspect) / 2
}

// ---- Interacción ----
const pointers = new Map()
let pinch = null
function capture(e) { try { svg.value.setPointerCapture(e.pointerId) } catch { /* sin captura */ } }
function begin(e, d) {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  capture(e)
  drag.value = { ...d, start: screenToWorld(e), sx: e.clientX, sy: e.clientY, moved: false, preview: null }
}
function onBgDown(e) {
  edit.value = null
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  capture(e)
  if (pointers.size === 2) {
    const [p1, p2] = [...pointers.values()]
    pinch = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y), cx: (p1.x + p2.x) / 2, cy: (p1.y + p2.y) / 2 }
    drag.value = null
    return
  }
  drag.value = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false }
}
function onModuleDown(e, m) {
  if (pointers.size || draw.value) return onBgDown(e)
  if (project.selectedModuleId !== m.id) project.selectModule(m.id)
  if (m.isWall || m.locked) { begin(e, { kind: 'pan-sel' }); drag.value.vx = view.x; drag.value.vy = view.y; return }
  begin(e, { kind: 'move', id: m.id, t0: { ...m.transform } })
}
function onAccessoryDown(e, a) {
  if (pointers.size || draw.value) return onBgDown(e)
  if (project.selectedAccessoryId !== a.id) project.selectAccessory(a.id)
  if (a.locked) return begin(e, { kind: 'none' })
  begin(e, { kind: 'acc', id: a.id, t0: { ...a.transform } })
}
function onDetachedDown(e, dp) {
  if (pointers.size || draw.value) return onBgDown(e)
  if (project.selectedDetachedPieceId !== dp.id) project.selectDetachedPiece(dp.id)
  if (dp.locked) return begin(e, { kind: 'none' })
  begin(e, { kind: 'detached', id: dp.id, t0: { ...dp.transform } })
}
function onSolidDown(e, so) {
  if (pointers.size || draw.value) return onBgDown(e)
  if (project.selectedDrawnSolidId !== so.id) { project.selectModule(null); project.selectDrawnSolid(so.id) }
  if (so.locked) return begin(e, { kind: 'none' })
  begin(e, { kind: 'solid', id: so.id, origin0: [...so.plane.origin] })
}
function onOpeningDown(e, op) {
  if (pointers.size || draw.value) return onBgDown(e)
  if (project.selectedOpeningIndex !== op.i) project.selectOpening(op.i)
  const len = wallRefExtent(op.o.wallModuleId || op.o.wall, env.value, project.modules).length
  begin(e, { kind: 'opening', index: op.i, x0: op.o.x, u: op.frame.u, len, width: op.o.width })
  drag.value.preview = { x: op.o.x }
}
function onHandleDown(e, edge) {
  const m = selMod.value
  begin(e, { kind: 'width', id: m.id, edge, t0: { ...m.transform }, p0: { ...m.parameters } })
}
function onRoomHandleDown(e, key) {
  begin(e, { kind: 'room', key })
  drag.value.preview = { length: env.value.dimensions.length, width: env.value.dimensions.width }
}
const snap = (v, s = 10) => Math.round(v / s) * s

function onMove(e) {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (draw.value) draw.value.cursor = drawSnap(screenToWorld(e), e)
  if (pinch && pointers.size === 2) {
    const [p1, p2] = [...pointers.values()]
    const d = Math.hypot(p1.x - p2.x, p1.y - p2.y)
    const cx = (p1.x + p2.x) / 2, cy = (p1.y + p2.y) / 2
    const r = svg.value.getBoundingClientRect()
    view.x -= (cx - pinch.cx) * k.value
    view.y -= (cy - pinch.cy) * k.value
    zoomAt(pinch.d / Math.max(1, d), cx - r.left, cy - r.top)
    pinch = { d, cx, cy }
    return
  }
  const d = drag.value
  if (!d) return
  if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return
  d.moved = true
  if (d.kind === 'pan' || d.kind === 'pan-sel') {
    view.x = d.vx - (e.clientX - d.sx) * k.value
    view.y = d.vy - (e.clientY - d.sy) * k.value
    return
  }
  const w = screenToWorld(e)
  const dx = w.x - d.start.x, dz = w.z - d.start.z
  if (d.kind === 'move') {
    const m = project.modules.find((mm) => mm.id === d.id)
    const rot = m.transform.rotation_y || 0
    let x = snap(d.t0.x + dx, 5), z = snap(d.t0.z + dz, 5)
    const others = project.modules.filter((o) => o.id !== m.id && !o.isWall && isUpper(o) === isUpper(m))
    ;({ x, z } = neighborEdgeSnap(others, null, m.parameters, x, z, 12 * k.value, rot))
    if (env.value && !m.structure?.corner) ({ x, z } = envWallMagnet(x, z, m.parameters.width, m.parameters.depth, rot, env.value, 12 * k.value))
    const walls = project.modules.filter((o) => o.isWall)
    ;({ x, z } = blockByWalls(walls, m.parameters, rot, Math.max(m.transform.y || 0, 0), d.t0, { x, z }))
    d.preview = { t: { x, z }, p: {} }
  } else if (d.kind === 'acc') {
    d.preview = { t: { x: snap(d.t0.x + dx, 5), z: snap(d.t0.z + dz, 5) } }
  } else if (d.kind === 'detached') {
    d.preview = { t: { x: snap(d.t0.x + dx, 5), z: snap(d.t0.z + dz, 5) } }
  } else if (d.kind === 'solid') {
    d.preview = { dx: snap(dx, 5), dz: snap(dz, 5) }
  } else if (d.kind === 'rot') {
    // Paso de la configuración (15° por defecto); con Mayús, libre al grado.
    // Cerca de un múltiplo de 90° se imanta (±3°).
    let deg = d.rot0 + (angleAt(d.c, w) - d.a0)
    const step = e.shiftKey ? 1 : (settings.rotateStep || 15)
    deg = Math.round(deg / step) * step
    const n90 = Math.round(deg / 90) * 90
    if (Math.abs(deg - n90) <= 3) deg = n90
    deg = ((deg % 360) + 360) % 360
    if (deg !== d.lastDeg) {
      d.lastDeg = deg
      if (d.target === 'module' || d.target === 'acc') d.preview = { t: { rotation_y: deg }, p: {} }
      else if (d.target === 'detached') d.preview = { t: { rotation_y: deg } }
      else { applyRotation('solid', d.id, deg, { live: true, so0: d.so0 }); d.preview = { solidRot: deg } }
    }
  } else if (d.kind === 'opening') {
    const along = dx * d.u.x + dz * d.u.z
    d.preview = { x: Math.max(0, Math.min(d.len - d.width, snap(d.x0 + along))) }
  } else if (d.kind === 'width') {
    const loc = toLocal(d.t0, d.p0, w.x, w.z)
    const raw = d.edge === 'right' ? loc.x : d.p0.width - loc.x
    const width = Math.max(100, Math.min(4000, snap(raw)))
    const t = resizeFromEdge(d.t0, d.p0, width, d.edge)
    d.preview = { t: { x: t.x, z: t.z }, p: { width } }
  } else if (d.kind === 'room') {
    const v0 = env.value.dimensions[d.key]
    d.preview = { ...d.preview, [d.key]: Math.max(500, snap(v0 + (d.key === 'length' ? dx : dz))) }
  }
}
function onUp(e) {
  pointers.delete(e.pointerId)
  if (pointers.size < 2) pinch = null
  const d = drag.value
  drag.value = null
  if (!d) return
  if (!d.moved) {
    if (d.kind === 'pan' && draw.value) return addDrawPoint(drawSnap(screenToWorld(e), e))
    if (d.kind === 'pan') { // clic en el vacío o el piso: suelta la selección
      if (project.selectedModuleId) project.selectModule(null)
      else if (project.selectedAccessoryId) project.selectAccessory(null)
      else if (project.selectedOpeningIndex !== null) project.selectOpening(null)
    }
    return
  }
  if (!d.preview) return
  if (d.kind === 'move') {
    const m = project.modules.find((mm) => mm.id === d.id)
    project.moveModule(d.id, d.preview.t.x, m.transform.y || 0, d.preview.t.z)
  } else if (d.kind === 'acc') {
    const a = project.accessories.find((o) => o.id === d.id)
    project.moveAccessory(d.id, d.preview.t.x, a.transform.y || 0, d.preview.t.z)
  } else if (d.kind === 'detached') {
    const dp = project.detachedPieces.find((o) => o.id === d.id)
    project.moveDetachedPiece(d.id, d.preview.t.x, dp.transform.y || 0, d.preview.t.z)
  } else if (d.kind === 'solid') {
    const so = project.drawnSolids.find((o) => o.id === d.id)
    if (so) project.updateDrawnSolid(d.id, { plane: { ...so.plane, origin: [d.origin0[0] + d.preview.dx, d.origin0[1], d.origin0[2] + d.preview.dz] } })
  } else if (d.kind === 'rot') {
    if (d.target !== 'solid') applyRotation(d.target, d.id, d.lastDeg ?? d.rot0)
  } else if (d.kind === 'opening') {
    project.updateOpening(d.index, { x: d.preview.x })
  } else if (d.kind === 'width') {
    project.resizeModuleWidth(d.id, d.preview.p.width, d.edge)
  } else if (d.kind === 'room') {
    project.resizeRoom({ [d.key]: d.preview[d.key] })
  }
  project.snapshot()
}

// ---- Paredes: caras para apoyar lo que se suelta ----
// Cada pared (módulo o fija) tiene dos caras largas; a: punto de la cara en x
// local 0, u: a lo largo (mismo sentido que opening.x), n: normal hacia afuera de
// la pared (del lado de esa cara).
function wallFaces() {
  const faces = []
  for (const m of wallMods.value) {
    const { t, p } = eff(m)
    const u = dirOf(t, 1, 0)
    faces.push({ ref: m.id, a: toWorld(t, p, 0, 0), u, n: dirOf(t, 0, -1), len: p.width, x0: 0 })
    faces.push({ ref: m.id, a: toWorld(t, p, 0, p.depth), u, n: dirOf(t, 0, 1), len: p.width, x0: 0 })
  }
  const { length: L, width: W } = room.value
  for (const w of fixedWalls.value) {
    if (w.k === 'back') faces.push({ ref: 'back', a: { x: 0, z: 0 }, u: { x: 1, z: 0 }, n: { x: 0, z: 1 }, len: L })
    if (w.k === 'left') faces.push({ ref: 'left', a: { x: 0, z: 0 }, u: { x: 0, z: 1 }, n: { x: 1, z: 0 }, len: W })
    if (w.k === 'right') faces.push({ ref: 'right', a: { x: L, z: 0 }, u: { x: 0, z: 1 }, n: { x: -1, z: 0 }, len: W })
  }
  return faces
}
// La cara más cercana al punto, del lado donde está el punto (a menos de `reach` mm).
function nearestFace(P, reach) {
  let best = null
  for (const f of wallFaces()) {
    const s = (P.x - f.a.x) * f.u.x + (P.z - f.a.z) * f.u.z
    const dist = (P.x - f.a.x) * f.n.x + (P.z - f.a.z) * f.n.z
    if (dist < -1 || dist > reach || s < -150 || s > f.len + 150) continue
    if (!best || dist < best.dist) best = { ...f, s, dist }
  }
  return best
}

// ---- Soltar desde la biblioteca ----
function resolveItem(id) {
  if (!id) return null
  const op = getOpeningItem(id)
  if (op) return { kind: 'opening', item: op }
  const acc = getAccessory(id)
  if (acc) return { kind: 'accessory', item: acc }
  try { return { kind: 'module', item: getTemplate(id) } } catch { return null }
}
const ghost = ref(null)
// Dónde queda lo que se suelta en P: contra la pared más cercana (de espaldas a
// ella, mirando al ambiente, pegado a los vecinos) o libre donde se suelta.
function placement(res, P) {
  if (res.kind === 'opening') {
    const f = nearestFace(P, 1500)
    if (!f) return null
    const w = Math.min(res.item.opening.width, f.len)
    const s = Math.max(w / 2, Math.min(f.len - w / 2, f.s))
    return { wallRef: f.ref, x: s, seg: [add(f.a, f.u, s - w / 2), add(f.a, f.u, s + w / 2)] }
  }
  const def = res.item.defaults || {}
  const p = { width: def.width || 600, depth: def.depth || 550, height: def.height || 700 }
  const upper = res.item.structure?.mount === 'wall'
  const corner = res.item.structure?.corner
  const fake = { structure: res.item.structure || {} }
  const f = res.item.isWall ? null : nearestFace(P, Math.max(700, p.depth + 400))
  let t
  if (f) {
    const rot = Math.round((Math.atan2(f.n.x, f.n.z) * 180) / Math.PI)
    let s0 = f.len >= p.width ? Math.max(p.width / 2, Math.min(f.len - p.width / 2, f.s)) : f.s
    if (f.len >= p.width && s0 - p.width / 2 < 80) s0 = p.width / 2
    if (f.len >= p.width && f.len - (s0 + p.width / 2) < 80) s0 = f.len - p.width / 2
    if (res.kind === 'module' && !corner) s0 = alongWallSnap(f, s0, p, upper)
    const c = add(add(f.a, f.u, s0), f.n, p.depth / 2)
    t = { x: Math.round(c.x - p.width / 2), z: Math.round(c.z - p.depth / 2), rotation_y: rot }
  } else {
    const others = project.modules.filter((m) => !m.isWall && isUpper(m) === upper)
    const q = res.kind === 'module'
      ? computeSnap(others, null, p, P.x - p.width / 2, P.z - p.depth / 2, null, 0, 0, upper ? 'wall' : 'floor')
      : { x: P.x - p.width / 2, z: P.z - p.depth / 2 }
    t = { x: Math.round(q.x), z: Math.round(q.z), rotation_y: 0 }
  }
  const local = res.kind === 'module' ? localOutline(fake, p) : [[0, 0], [p.width, 0], [p.width, p.depth], [0, p.depth]]
  return { t, outline: local.map(([x, z]) => toWorld(t, p, x, z)) }
}
// A lo largo de la pared: no pisar a los vecinos de la misma capa (bajos o
// alacenas) que están contra esa cara, y pegarse a ellos si queda a menos de 10 cm.
function alongWallSnap(f, s0, p, upper) {
  const iv = []
  for (const m of mods.value) {
    if (m.isWall || isUpper(m) !== upper) continue
    const P = outline(m)
    const ds = P.map((q) => (q.x - f.a.x) * f.n.x + (q.z - f.a.z) * f.n.z)
    if (Math.min(...ds) > p.depth || Math.max(...ds) < 1) continue
    const ss = P.map((q) => (q.x - f.a.x) * f.u.x + (q.z - f.a.z) * f.u.z)
    iv.push([Math.min(...ss), Math.max(...ss)])
  }
  let s = s0
  for (let it = 0; it < 4; it++) {
    let moved = false
    for (const [a, b] of iv) {
      const l = s - p.width / 2, r = s + p.width / 2
      if (r > a + 1 && l < b - 1) { s = (s < (a + b) / 2 ? a - p.width / 2 : b + p.width / 2); moved = true }
      else if (l >= b - 1 && l - b < 100) s = b + p.width / 2
      else if (r <= a + 1 && a - r < 100) s = a - p.width / 2
    }
    if (!moved) break
  }
  return s
}
function onDragOver(e) {
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
  const res = resolveItem(draggingTemplateId.value)
  ghost.value = res ? placement(res, screenToWorld(e)) : null
}
function onDragLeave(e) {
  if (e.target === wrap.value || !wrap.value.contains(e.relatedTarget)) ghost.value = null
}
function onDrop(e) {
  const id = draggingTemplateId.value || e.dataTransfer?.getData('text/plain')
  draggingTemplateId.value = null
  ghost.value = null
  const res = resolveItem(id)
  if (!res) return
  const pl = placement(res, screenToWorld(e))
  if (res.kind === 'opening') {
    if (!env.value) project.createEnvironment()
    project.addOpeningItem(res.item, pl ? { wallRef: pl.wallRef, x: pl.x } : {})
  } else if (res.kind === 'accessory') {
    const a = project.addAccessory(res.item, { x: pl.t.x, y: 0, z: pl.t.z })
    if (pl.t.rotation_y) project.setAccessoryRotation(a.id, pl.t.rotation_y)
  } else {
    project.addModule(res.item, { x: pl.t.x, z: pl.t.z })
    if (pl.t.rotation_y) project.setRotationSelected('y', pl.t.rotation_y)
  }
  project.snapshot()
}
function openLibrary() {
  if (settings.uiMode === 'pro') project.openGallery(null)
  else project.openLibrary()
}
function newRectRoom() {
  project.createEnvironment()
  project.snapshot()
  nextTick(fit)
}

// ---- Dibujar el ambiente ----
const draw = ref(null) // { pts:[{x,z}], cursor, typing, height, thickness, closeHint }
function startDraw() {
  project.selectModule(null)
  draw.value = { pts: [], cursor: null, typing: '', closeHint: false,
    height: env.value?.dimensions?.height || 2600, thickness: wallMods.value[0]?.parameters.depth > 80 ? wallMods.value[0].parameters.depth : 150 }
}
// Punto con imán: grilla de 10 mm, a escuadra con el anterior (±8°), alineado
// con el primero y pegado al primero para cerrar.
function drawSnap(P, e) {
  const d = draw.value
  let q = { x: Math.round(P.x / 10) * 10, z: Math.round(P.z / 10) * 10 }
  const last = d.pts[d.pts.length - 1]
  if (last && !e?.altKey) {
    const ang = Math.abs((Math.atan2(q.z - last.z, q.x - last.x) * 180) / Math.PI) % 90
    if (ang < 8 || ang > 82) {
      if (Math.abs(q.x - last.x) > Math.abs(q.z - last.z)) q.z = last.z
      else q.x = last.x
    }
  }
  const first = d.pts[0]
  d.closeHint = false
  if (first && d.pts.length >= 3) {
    if (Math.hypot(q.x - first.x, q.z - first.z) < 14 * k.value) { d.closeHint = true; return { ...first } }
    if (Math.abs(q.x - first.x) < 10 * k.value) q.x = first.x
    if (Math.abs(q.z - first.z) < 10 * k.value) q.z = first.z
  }
  return q
}
function addDrawPoint(q) {
  const d = draw.value
  if (d.closeHint && d.pts.length >= 3) return finishDraw()
  const last = d.pts[d.pts.length - 1]
  if (last && Math.hypot(q.x - last.x, q.z - last.z) < 50) return
  d.pts.push(q)
  d.typing = ''
}
function undoPoint() { draw.value?.pts.pop() }
function finishDraw() {
  const d = draw.value
  if (!d || d.pts.length < 3) return
  project.drawRoom(d.pts.map((q) => [q.x, q.z]), { height: d.height, thickness: d.thickness })
  project.snapshot()
  draw.value = null
  nextTick(fit)
}
const drawLine = computed(() => {
  const d = draw.value
  if (!d) return []
  return d.cursor && !d.typing ? [...d.pts, d.cursor] : d.pts
})
const drawDims = computed(() => {
  const d = draw.value
  if (!d) return []
  const P = drawLine.value
  const out = []
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1]
    const l = Math.hypot(b.x - a.x, b.z - a.z)
    if (l < 1) continue
    out.push(dimLine(a, b, { x: (b.z - a.z) / l, z: -(b.x - a.x) / l }, 22 * k.value, fmt(l)))
  }
  return out
})
function onKey(e) {
  const d = draw.value
  // Girar lo elegido: R = 90° a la derecha, Mayús+R = a la izquierda; ] / [ = 15°.
  if (!d && rotSel.value && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName) && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const delta = e.key === 'r' ? -90 : e.key === 'R' ? 90 : e.key === ']' ? -15 : e.key === '[' ? 15 : 0
    if (delta) { e.preventDefault(); e.stopPropagation(); rotateSelBy(delta); return }
  }
  if (!d || e.target?.tagName === 'INPUT') return
  if (/^[0-9]$|^(Backspace|Escape|Enter)$/.test(e.key)) e.stopPropagation()
  if (/^[0-9]$/.test(e.key)) { d.typing += e.key; e.preventDefault(); return }
  if (e.key === 'Backspace') { if (d.typing) d.typing = d.typing.slice(0, -1); else undoPoint(); e.preventDefault(); return }
  if (e.key === 'Escape') { draw.value = null; return }
  if (e.key === 'Enter') {
    e.preventDefault()
    const last = d.pts[d.pts.length - 1]
    if (d.typing && last && d.cursor) {
      const len = +d.typing
      const dx = d.cursor.x - last.x, dz = d.cursor.z - last.z
      const l = Math.hypot(dx, dz)
      if (l > 0 && len > 0) { d.closeHint = false; addDrawPoint({ x: Math.round(last.x + (dx / l) * len), z: Math.round(last.z + (dz / l) * len) }) }
      d.typing = ''
    } else if (d.pts.length >= 3) finishDraw()
  }
}

// Cota → escribir la medida
function startEdit(e, d) {
  // Sin esto, el mousedown que sigue al pointerdown le saca el foco al campo
  // recién abierto (blur → commitEdit) y se cerraba antes de poder escribir.
  e.preventDefault()
  const r = wrap.value.getBoundingClientRect()
  edit.value = { ...d.edit, value: Math.round(d.edit.value), px: e.clientX - r.left, py: e.clientY - r.top }
  nextTick(() => { editInput.value?.focus(); editInput.value?.select() })
}
function commitEdit() {
  const ed = edit.value
  edit.value = null
  if (!ed || !(ed.value > 0)) return
  if (ed.kind === 'room') project.resizeRoom({ [ed.key]: ed.value })
  else if (ed.kind === 'edge') { if (project.setRoomEdge(ed.index, ed.value) === false) return }
  else if (ed.kind === 'width') project.resizeModuleWidth(ed.id, ed.value, 'right')
  else if (ed.kind === 'opening') {
    const o = env.value.openings[ed.index]
    const len = wallRefExtent(o.wallModuleId || o.wall, env.value, project.modules).length
    const width = Math.round(Math.max(200, Math.min(ed.value, len)))
    project.updateOpening(ed.index, { width, x: Math.max(0, Math.min(o.x, len - width)) })
  } else return
  project.snapshot()
}

let ro = null
onMounted(() => {
  const r = wrap.value.getBoundingClientRect()
  size.w = r.width || 800
  size.h = r.height || 600
  fit()
  ro = new ResizeObserver(([en]) => {
    size.w = en.contentRect.width || size.w
    size.h = en.contentRect.height || size.h
  })
  ro.observe(wrap.value)
  window.addEventListener('keydown', onKey, true)
})
onBeforeUnmount(() => { ro?.disconnect(); window.removeEventListener('keydown', onKey, true) })
</script>

<style scoped>
.plan2d {
  --plan-bg: #f7f8f9; --plan-grid: #e3e6e9; --plan-floor: #ffffff; --plan-wall: #4b5157; --plan-mod: #e9eef3;
  --plan-mod-line: #5b6670; --plan-upper: rgba(43, 127, 196, 0.08); --plan-dim: #2f3a44; --plan-dim-bg: rgba(247, 248, 249, 0.92);
  --plan-acc: #fdf3e3; --plan-acc-line: #b98a3e; --plan-front: #8c98a3;
  position: absolute; inset: 0; z-index: 20; background: var(--plan-bg); touch-action: none; user-select: none; overflow: hidden;
}
:global(:root[data-theme='dark']) .plan2d {
  --plan-bg: #15171a; --plan-grid: #24282d; --plan-floor: #1c1f23; --plan-wall: #9aa3ab; --plan-mod: #262b31;
  --plan-mod-line: #aab4bd; --plan-upper: rgba(78, 161, 232, 0.10); --plan-dim: #dfe4e8; --plan-dim-bg: rgba(21, 23, 26, 0.9);
  --plan-acc: #2c261c; --plan-acc-line: #d1a45a; --plan-front: #6d7782;
}
svg { width: 100%; height: 100%; display: block; cursor: grab; }
svg:active { cursor: grabbing; }
.grid-line { stroke: var(--plan-grid); }
.floor { fill: var(--plan-floor); stroke: var(--plan-mod-line); }
.wall { fill: var(--plan-wall); stroke: var(--plan-wall); cursor: pointer; }
.wall.sel { stroke: var(--su-accent); }
.opening { cursor: ew-resize; }
.opening .cut { fill: var(--plan-floor); }
.opening .win { fill: none; stroke: var(--plan-mod-line); }
.opening .leaf { stroke: var(--plan-mod-line); }
.opening .swing { fill: none; stroke: var(--plan-mod-line); }
.opening.sel .win, .opening.sel .leaf, .opening.sel .swing { stroke: var(--su-accent); }
.mod { cursor: move; }
.mod polygon { fill: var(--plan-mod); stroke: var(--plan-mod-line); }
.mod .front { stroke: var(--plan-front); }
.mod.upper polygon { fill: var(--plan-upper); }
.mod.sel polygon { stroke: var(--su-accent); fill: color-mix(in srgb, var(--su-accent) 14%, var(--plan-mod)); }
.mod.upper.sel polygon { fill: color-mix(in srgb, var(--su-accent) 12%, transparent); }
.mod.locked { cursor: default; }
.mod text, .acc text { fill: var(--plan-mod-line); text-anchor: middle; dominant-baseline: central; pointer-events: none; font-family: inherit; }
.acc { cursor: move; }
.acc polygon { fill: var(--plan-acc); stroke: var(--plan-acc-line); }
.acc.sel polygon { stroke: var(--su-accent); }
.dims line { stroke: var(--plan-dim); }
.dims text { fill: var(--plan-dim); text-anchor: middle; dominant-baseline: central; font-family: inherit; font-weight: 600; }
.dims .dim-bg { fill: var(--plan-dim-bg); }
.dims .editable { cursor: text; }
.dims .editable text { fill: var(--su-accent); }
.handle { cursor: ew-resize; }
.handle circle, .handle rect { fill: #fff; stroke: var(--su-accent); }
.handle path { stroke: var(--su-accent); fill: none; }
.handle.room { cursor: move; }
.dim-edit {
  position: absolute; transform: translate(-50%, -50%); width: 96px; padding: 5px 8px; border-radius: 8px; z-index: 2;
  border: 2px solid var(--su-accent); background: var(--su-panel); color: var(--su-text); font-size: 0.9rem; font-weight: 700; text-align: center;
}
.plan2d.drawing svg { cursor: crosshair; }
.ghost polygon { fill: color-mix(in srgb, var(--su-accent) 22%, transparent); stroke: var(--su-accent); }
.ghost line { stroke: var(--su-accent); stroke-linecap: round; }
.draw polyline { fill: none; stroke: var(--su-accent); stroke-linejoin: round; }
.draw circle { fill: #fff; stroke: var(--su-accent); }
.draw circle.first { fill: var(--su-accent); }
.draw circle.cursor { fill: var(--su-accent); stroke: none; }
.plan-bar, .draw-bar {
  position: absolute; top: 56px; left: 50%; transform: translateX(-50%); z-index: 2; display: flex; gap: 6px; align-items: center;
  padding: 6px; border-radius: 12px; background: var(--su-panel); border: 1px solid var(--su-border); box-shadow: var(--su-shadow-float);
  max-width: calc(100% - 32px);
}
.draw-bar { flex-direction: column; align-items: stretch; width: min(640px, calc(100% - 32px)); padding: 8px 10px; }
.draw-bar p { margin: 0; font-size: 0.75rem; color: var(--su-text-dim); }
.draw-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; justify-content: flex-end; }
.draw-row label { display: flex; align-items: center; gap: 4px; font-size: 0.72rem; color: var(--su-text-dim); }
.draw-row input { width: 70px; padding: 4px 6px; border-radius: 6px; border: 1px solid var(--su-border); background: var(--su-panel); color: var(--su-text); }
.typing { margin-right: auto; font-weight: 700; color: var(--su-accent); font-size: 0.85rem; }
.plan-bar button, .draw-row button {
  height: 32px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--su-border); background: var(--su-panel-2, var(--su-panel));
  color: var(--su-text); font-size: 0.78rem; font-weight: 600; cursor: pointer; white-space: nowrap;
}
.plan-bar button.primary, .draw-row button.primary { background: var(--su-accent); border-color: var(--su-accent); color: #fff; }
.plan-bar button:disabled, .draw-row button:disabled { opacity: 0.5; cursor: default; }
.rot-handle { cursor: grab; }
.rot-handle line { stroke: var(--su-accent); }
.rot-handle circle { fill: var(--plan-floor); stroke: var(--su-accent); }
.rot-handle path { fill: none; stroke: var(--su-accent); stroke-linecap: round; }
.rot-handle text { fill: var(--su-accent); text-anchor: middle; font-weight: 700; }
.rot-label { font-size: 0.75rem; font-weight: 700; color: var(--su-text-dim); padding: 0 2px 0 4px; }
.rot-input { width: 64px; height: 32px; padding: 0 6px; border-radius: 8px; border: 1px solid var(--su-border); background: var(--su-panel); color: var(--su-text); text-align: right; }
.rot-sep { width: 1px; height: 22px; background: var(--su-border); margin: 0 2px; }
.acc.piece polygon { fill: var(--plan-mod); stroke: var(--plan-mod-line); }
.acc.solid polygon { fill: rgba(124, 58, 237, 0.10); stroke: #7c3aed; }
.acc.piece.sel polygon, .acc.solid.sel polygon { stroke: var(--su-accent); stroke-width: inherit; }
.plan-tools { position: absolute; right: 12px; bottom: 56px; display: flex; flex-direction: column; gap: 6px; }
.plan-tools button {
  width: 36px; height: 36px; border-radius: 10px; border: 1px solid var(--su-border); background: var(--su-panel);
  color: var(--su-text); font-size: 1.05rem; cursor: pointer; box-shadow: var(--su-shadow-float);
}
.plan-tip { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); margin: 0; max-width: calc(100% - 32px);
  padding: 5px 12px; border-radius: 999px; font-size: 0.72rem; color: var(--su-text-dim); background: var(--su-panel); border: 1px solid var(--su-border);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none; }
.plan-empty { position: absolute; top: 45%; left: 50%; transform: translate(-50%, -50%); margin: 0; color: var(--su-text-dim); font-size: 0.85rem; text-align: center; }
</style>
