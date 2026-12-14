<template>
  <div ref="container" class="three-container">
    <div ref="dimLabel" class="dim-label" v-show="pushing || rotating"></div>
    <!-- Metro: cuadro de medición (como el de SketchUp). Muestra la distancia en
         vivo; con teclado se tipea directo (sin tocar nada) y Enter fija la guía;
         en tablet se toca el cuadro, se escribe y OK. -->
    <div v-if="tapeBox" class="tape-vcb" @pointerdown.stop @pointerup.stop @click.stop>
      <span class="tv-lbl">{{ tapeBox.typeable ? 'Distancia' : 'Medición' }}</span>
      <input ref="tapeInput" class="tv-input" :value="tapeTyped || tapeBox.measure" inputmode="decimal" :disabled="!tapeBox.typeable"
        :placeholder="String(tapeBox.measure)" aria-label="Distancia de la guía en mm"
        @focus="$event.target.select()" @input="onTapeInput($event.target.value)"
        @keydown.enter.prevent="commitGuideTyped()" @keydown.esc.prevent="cancelGuideDraw()" @keydown.stop />
      <span class="tv-unit">mm</span>
      <button v-if="tapeBox.typeable" class="tv-ok" @click="commitGuideTyped()">OK</button>
      <span class="tv-note">{{ tapeBox.typeable ? (tapeBox.note ? tapeBox.note.replace(' · ', '') + ' · ' : '') + 'escribí la medida y Enter' : 'Ctrl: solo medir' }}</span>
    </div>
    <div v-if="rulerEdit.visible" class="ruler-edit" @pointerdown.stop @pointerup.stop @click.stop @keydown.stop>
      <span class="re-title">Cota</span>
      <input v-model="rulerEdit.value" class="re-input" :class="{ err: rulerEdit.error }" inputmode="decimal"
        placeholder="ej. 3050, 305 cm, 3,05 m" @input="rulerEdit.error = false"
        @keydown.enter.prevent="applyRulerEdit" @keydown.esc.prevent="deselectMeasurement" />
      <button class="re-btn" @click="applyRulerEdit">Aplicar</button>
      <select v-model="rulerEdit.moveEnd" class="re-sel" title="Qué extremo se mueve">
        <option value="b">Mover extremo B</option>
        <option value="a">Mover extremo A</option>
      </select>
    </div>
    <div v-if="marquee.visible" class="marquee"
      :style="{ left: marquee.x + 'px', top: marquee.y + 'px', width: marquee.w + 'px', height: marquee.h + 'px' }"></div>
    <div v-if="project.groupCount > 1" class="group-chip" @pointerdown.stop @pointerup.stop>
      <strong>{{ project.groupCount }} elementos seleccionados</strong>
      <span>Movelos con la herramienta Mover o las flechas · Supr borra · Esc suelta</span>
      <button @click="project.setGroupLocked(!project.groupLocked)">{{ project.groupLocked ? '🔓 Desbloquear' : '🔒 Bloquear' }}</button>
      <button @click="project.clearGroupSelection()">Soltar</button>
    </div>
    <div v-else-if="project.multiSelectMode" class="group-chip">
      <strong>Seleccionar varios</strong>
      <span>Tocá cada mueble u objeto para sumarlo o sacarlo</span>
      <button @click="project.setMultiSelectMode(false)">Listo</button>
    </div>
    <!-- Mira de precisión táctil (Medir/Metro/Croquis/Hueco): arriba del dedo -->
    <svg v-if="aimCursor.visible" class="aim-layer" aria-hidden="true">
      <line :x1="aimCursor.fx" :y1="aimCursor.fy - 18" :x2="aimCursor.x" :y2="aimCursor.y + 15" class="aim-tether" />
      <circle :cx="aimCursor.x" :cy="aimCursor.y" r="14" class="aim-ring" />
      <line :x1="aimCursor.x - 22" :y1="aimCursor.y" :x2="aimCursor.x - 5" :y2="aimCursor.y" class="aim-cross" />
      <line :x1="aimCursor.x + 5" :y1="aimCursor.y" :x2="aimCursor.x + 22" :y2="aimCursor.y" class="aim-cross" />
      <line :x1="aimCursor.x" :y1="aimCursor.y - 22" :x2="aimCursor.x" :y2="aimCursor.y - 5" class="aim-cross" />
      <line :x1="aimCursor.x" :y1="aimCursor.y + 5" :x2="aimCursor.x" :y2="aimCursor.y + 22" class="aim-cross" />
      <circle :cx="aimCursor.x" :cy="aimCursor.y" r="1.8" class="aim-dot" />
    </svg>
    <div v-if="lockNotice" class="lock-notice">🔒 Bloqueado — desbloquealo con el candado para moverlo o editarlo</div>
    <!-- En el body y en coordenadas de pantalla: en celular el panel lateral corre el
         visor y el menú quedaba debajo del panel. -->
    <Teleport to="body">
      <div v-if="solidToolNotice" class="solid-notice" role="status">{{ solidToolNotice }}</div>
      <div v-if="ctxMenu.visible" ref="ctxMenuEl" class="ctx-menu" :style="{ left: ctxMenu.x + 'px', top: ctxMenu.y + 'px' }">
        <button v-for="(item, i) in ctxMenu.items" :key="i" @click="item.action(); ctxMenu.visible = false">
          {{ item.label }}
        </button>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import gsap from 'gsap'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { toRenderObjects, pieceWorldPosition, TYPE_COLORS, parseHex } from '../../engine/GeometryEngine.js'
import { renderMaterialSpecFor, tileRepeatFor } from '../../engine/renderMaterials.js'
import { layoutSpaceTree, shelvesToTree } from '../../engine/SpaceTree.js'
import { innerPlinth } from '../../engine/ModuleTemplate.js'
import { buildAccessoryDetail } from './AccessoryShapes.js'
import { snapMm, axisParamAtRay, pixelsAlongAxis, slideDirectionX, closestParam, paramLimits } from './PushPullTool.js'
import { snapDeg, axisKeyFromNormal, angleOnPlane, closestAxisKey } from './RotateTool.js'
import { clampedBevelOffsets } from './BevelTool.js'
import { computeCentroid, explodeDir, animateExplode } from './ExplodedView.js'
import { registerViewer } from './viewerApi.js'
import { fitCameraToBox } from '../../engine/cameraFit.js'
import { cursorForTool, zoomDollyFactor } from '../../engine/toolCamera.js'
import { getTemplate } from '../../engine/templates.js'
import { getAccessory } from '../../engine/accessories.js'
import { getOpeningItem } from '../../engine/openingsCatalog.js'
import { getLoadedModel, ensureModel } from '../../importers/modelStore.js'
import { computeSnap as sharedComputeSnap, neighborEdgeSnap, neighborEdgeSnapDetail, resolveOverlaps, isPlinth, envWallMagnet, wallEdgeFlushSnap, wallEdgeSnapDetail, edgeMidpoint, edgeWorldNormal, footprintCorners, cornerWorldPosition, moveByCorner } from '../../engine/Placement.js'
import { maxDoorSwing, footprintSegments } from '../../engine/DoorSwing.js'
import {
  wallModuleOpeningTransform,
  wallModuleAxis,
  wallModuleNormal,
  cycleWallRef,
  wallRefExtent
} from '../../engine/WallOpenings.js'
import { wavyBandOutline } from '../../engine/WavyBand.js'
import { cutFromDrawnSolid, shouldApplyCutToDrawnSolid, drawnSolidHasOpening } from '../../engine/drawnSolidToOpening.js'
import { OPS, OP_LABELS, runSolidOp, solidWorldMesh, SolidError } from '../../engine/solidTools.js'
import { loadManifold } from '../../engine/manifoldLoader.js'
import { roundedRectContour, frenchCleatContour, cornerCutRectContour, edgeBevelContour, caladoContour, lNotchRectContour, lNotchBoxes } from '../../engine/PieceShape.js'
import { sectionPlaneParams } from '../../engine/sectionPlane.js'
import { offsetGuideFromEdge, nearestEdge, nearestAxisAtPoint, snapDirToAxis, snapToCenterPlanes, dominantAxis, snapToGuides, guidesOnPlane } from '../../engine/guides.js'
import { parseLengthMm, resizeSegment } from '../../engine/measureEdit.js'
import { drawerPieceOffset } from '../../engine/Fronts.js'
import { effectiveProfile, solidCenterWorld, nearestProfileEdge, pushProfileEdge } from '../../engine/drawnSolidShape.js'
import { planeBasis, worldToPlane, planeToWorld, ensureCCW, rectProfile, snapPoint, axisLock, circleProfile, polygonProfile, arcSegmentProfile } from '../../engine/sketchGeometry.js'
import { resolveSnap } from '../../engine/snapGeometry.js'
import { pixelToWorld } from '../../engine/planImport.js'
import { cutPrism, cutWorldBBox, bboxIntersects, throughDepthForBBox } from '../../engine/cutGeometry.js'
import { occupiedBackDepth, backBoard } from '../../engine/AssemblyRules.js'
import { ceilingShape, bbox, roofSolid } from '../../engine/roofGeometry.js'
import { loadRefPlan } from '../../db/refPlan.js'
import { useProjectStore } from '../../stores/project'
import { useCatalogStore } from '../../stores/catalog'
import { useSettingsStore } from '../../stores/settings'
import { draggingTemplateId } from '../../stores/dragState'
import { getShape } from '../../engine/shapes.js'
import { useViewerGestures } from '../../composables/useViewerGestures.js'

const container = ref(null)
const dimLabel = ref(null)
const pushing = ref(false)
const rotating = ref(false)
const ctxMenu = ref({ visible: false, x: 0, y: 0, items: [] })
const ctxMenuEl = ref(null)
let lastPointerTouch = false // el último gesto fue con el dedo (acomoda el menú contextual)
// El menú se acomoda a su tamaño REAL (no a un alto supuesto): si no entra hacia
// abajo se abre hacia arriba del dedo/puntero, y si tampoco, se pega al borde y
// queda con scroll (alto máximo = la pantalla). Igual a lo ancho.
const CTX_MARGIN = 8
watch(() => ctxMenu.value.visible && ctxMenu.value.items, async (open) => {
  if (!open) return
  await nextTick()
  const el = ctxMenuEl.value
  if (!el) return
  const x0 = 0, y0 = 0, x1 = window.innerWidth, y1 = window.innerHeight
  el.style.maxHeight = `${y1 - y0 - 2 * CTX_MARGIN}px`
  el.style.maxWidth = `${x1 - x0 - 2 * CTX_MARGIN}px`
  const { offsetWidth: w, offsetHeight: h } = el
  const m = ctxMenu.value
  const ax = m.ax ?? m.x, ay = m.ay ?? m.y
  let x = ax + w + CTX_MARGIN <= x1 ? ax : ax - w
  let y = ay + h + CTX_MARGIN <= y1 ? ay : ay - h
  // Con el dedo: centrado y ARRIBA del dedo (la mano tapa lo que queda abajo);
  // si no entra arriba, abajo con aire. El clamp de abajo lo mete en pantalla.
  if (lastPointerTouch) {
    const GAP = 22
    x = ax - w / 2
    y = ay - GAP - h >= y0 + CTX_MARGIN ? ay - GAP - h : ay + GAP
  }
  x = Math.max(x0 + CTX_MARGIN, Math.min(x, x1 - w - CTX_MARGIN))
  y = Math.max(y0 + CTX_MARGIN, Math.min(y, y1 - h - CTX_MARGIN))
  if (x !== m.x || y !== m.y) { m.ax = ax; m.ay = ay; m.x = x; m.y = y }
})
// Selección por recuadro: arrastre en vacío (mouse/lápiz) o toque largo + arrastre (dedo).
const marquee = ref({ visible: false, x: 0, y: 0, w: 0, h: 0 })
const MARQUEE_TOUCH_MS = 1000 // tiempo de dedo quieto en el vacío para empezar el recuadro
// Táctil: dejar el dedo quieto sobre un mueble/accesorio lo AGARRA (vibra) y se
// arrastra sin que gire la cámara. Si ya estaba seleccionado, se agarra al toque.
const TOUCH_GRAB_MS = 350
const TOUCH_DRAG_PX = 18 // con el dedo: recién a esta distancia empieza a mover
let touchGrab = null // { id: pointerId, x, y, timer }
let marqueeState = null // { id, x0, y0, x1, y1, active, additive }
let marqueePending = null // toque esperando el tiempo del toque largo: { id, x0, y0, timer }
const activeTouchIds = new Set()
// Aviso breve cuando se intenta mover/editar algo bloqueado.
const lockNotice = ref(false)
let lockNoticeTimer = null
// Editor numérico de la cota seleccionada (mm / cm / m): cambia su largo exacto.
const rulerEdit = ref({ visible: false, id: null, value: '', moveEnd: 'b', error: false })

const project = useProjectStore()
const catalog = useCatalogStore()
const settings = useSettingsStore()
watch(() => project.lockNoticeSignal, () => {
  lockNotice.value = true
  clearTimeout(lockNoticeTimer)
  lockNoticeTimer = setTimeout(() => { lockNotice.value = false }, 1800)
})

let renderer, labelRenderer, scene, camera, controls, animationId, resizeObserver
// Kill switch temporal del toggle "Modo realista" en vivo: sobreexponía la
// escena (HDRI sintético sumado a luces ya ajustadas para el editor) y era
// lento (sombras + AO por frame). Se reemplaza por un módulo de render
// aparte; ver comentario junto al watch(() => project.realisticRender, ...).
const REALISTIC_RENDER_ENABLED = false
// Estudio de render (spec render-studio-design.md): variables propias,
// separadas de composer/gtaoPass/aoCamera/envRT del toggle desactivado
// — ver nota de aislamiento en el plan, Task 3.
let renderStudioComposer = null
let renderStudioGtaoPass = null
let renderStudioAoCamera = null
let renderStudioEnvRT = null
let composer = null
// Dibujar solo cuando hace falta (rendimiento): ver animate() en onMounted.
let markViewerActive = () => {}
let stopActivityTracking = () => {}
let gtaoPass = null
// Cámara clon SOLO para el paso de AO, con near/far acotados (no los 0.001/20000
// de la cámara real, necesarios para el zoom extremo del visor). GTAOPass
// reconstruye posición en view-space a partir del buffer de profundidad con la
// fórmula estándar de perspectiva (perspectiveDepthToViewZ) parametrizada por
// camera.near/far; con un ratio far/near de 2×10^7 esa reconstrucción pierde
// toda precisión y el AO calcula oclusión total (parches negros, sobre todo en
// esquinas cóncavas pared-pared) — reproducido y confirmado en vivo (Step 8),
// independiente de logarithmicDepthBuffer del renderer principal (probado con
// un WebGLRenderer secundario sin log-depth: el artefacto persiste igual).
// Fov/aspect/posición/rotación se sincronizan con la cámara real cada frame;
// solo near/far quedan fijos en un rango típico de ambiente (5cm a 50m).
let aoCamera = null
let envRT = null // render target del PMREM (reflejos) — se dispone al desarmar el pipeline
let dirLight = null // luz principal — promovida a module-scope para poder togglear castShadow desde el watcher
let hemiLight = null, ambientLight = null, fillLight = null
let qualityEnvRT = null // reflejos del ambiente (RoomEnvironment → PMREM), se arma una sola vez
let shadowCatcher = null // piso invisible que solo muestra las sombras (fuera del ambiente)
let modulesGroup = null
let accessoriesGroup = null
let accessoryMeshes = []
let detachedPiecesGroup = null
let detachedPieceMeshes = []
let envGroup = null
let grid = null
let gizmoGroup = null
let gizmoState = null
let pieceFreeState = null // arrastre libre de una pieza de un mueble desagrupado
let swallowPointerUp = false // el clic que suelta una pieza levantada no elige nada
let pieceGroups = []
let pieceMeshes = []
let envOpeningMeshes = []
let envStructureMeshes = [] // piso + paredes, para que la regla también imante ahí
let openingMoveState = null
let openingPushState = null
let moveState = null
let spaceMeshesGroup = null // mallas invisibles de los espacios vacíos del módulo seleccionado
let spaceMeshes = []
let spaceHighlightGroup = null // resaltado del espacio actualmente elegido
let moveHandlesGroup = null // 4 tiradores de esquina del modo Mover (M)
let moveHandleMeshes = []
let moveHandleScalables = [] // {mesh, px}: tamaño constante en píxeles de pantalla, se ajusta cada frame
let moveCornerState = null // arrastre en curso desde una esquina, sin clamp al ambiente
let moveEdgeState = null // arrastre en curso desde una manija de borde-medio (pared, 1 grado de libertad)
let moveFreeState = null // herramienta Mover estilo SketchUp: se agarra el módulo en cualquier punto y sigue al puntero
let zoomDragState = null // herramienta Zoom en táctil: arrastre de 1 dedo hace dolly (ver applyZoomDolly)
let lastGuideSnap = null // último imán a una guía de snapPointFromRay: { kind:'line'|'point'|'intersection', guideId, ... }
let lastCenterAxes = [] // ejes (0=X,1=Y,2=Z) donde el último snapPointFromRay imantó al centro de la pieza
let tapeSwallowUp = false // Metro: el pointerup del clic que cierra un trazo armado se ignora
let guideDrawState = null // Metro (B4): arrastre en curso para crear una guía línea/punto
let guidePreviewGroup = null // Metro: línea de referencia paralela a una arista (preview a trazos durante el arrastre)
let tapeLabel = null // Metro (B4): etiqueta CSS2D efímera con la distancia mientras se arrastra
let tapeHoverGroup = null // Metro: glifo de snap ANTES del primer click (hover con la herramienta armada)
let tapeVCB = null // Metro: cuadro de medición (VCB) tipo SketchUp, esquina inferior derecha del viewer
let guideGroup = null // guía visual: arista al ras entre paredes / cara empujada
let guidesGroup = null // Metro (B4): líneas punteadas + cruces de las guías del proyecto
let refPlanGroup = null // Importar plano (C): quad texturizado de fondo — ahora seleccionable/movible/escalable
let refPlanMesh = null // C: el quad en sí (raycast propio, NO en pieceMeshes)
let refPlanBorder = null // C: borde de selección (LineSegments, hijo del mesh; visible sii project.selectedRefPlan)
let refPlanMoveState = null // C: arrastre en curso del plano de referencia con la herramienta Mover
let roofGroup = null // Techo / cielorraso (D): grupo propio, solo-lectura (no raycasteable)
let drawnSolidsGroup = null // Sólidos dibujados (E1): grupo raycasteable reconstruido desde project.drawnSolids
let drawnSolidMeshes = [] // E1: mallas de los sólidos dibujados (raycast propio, NO en pieceMeshes/envStructureMeshes)
let dsRotateState = null // Rotar una figura dibujada (transportador alrededor de su centro)
let dsPushState = null // Empujar sobre un sólido dibujado: arrastre de una cara (altura o arista del perfil)
let drawnSolidMoveState = null // E1: arrastre en curso de un sólido dibujado con la herramienta Mover
let cutsGroup = null // E2b: wireframe de solo-lectura de los cortes
let CSG = null            // { Evaluator, Brush, SUBTRACTION } — cargado on-demand
let csgEvaluator = null
let csgFailed = false
let csgPromise = null    // memoiza el import() para que dos rebuild seguidos no re-entren ensureCSG()
const cutBrushCache = new Map()  // cutHash → THREE.Brush
const cutGeoCache = new Map()    // meshKey → BufferGeometry cortada
let cutsToken = 0        // E2b: coalescer de applyCuts() — solo la ÚLTIMA llamada corre el CSG
let viewerDisposed = false // E2b: onBeforeUnmount; se chequea después de cada await de applyCuts()
const CUT_COALESCE_MS = 120 // ventana de fusión: cubre sliders/arrastres que bumpean rev por frame
// E2b: el prisma 'through' mide 100 m (CUT_THROUGH_MM) — correcto como brush de
// CSG, inservible como dibujo: la cámara queda DENTRO del ghost y el wireframe
// cruza toda la escena. El dibujo usa esta profundidad acotada.
const CUT_DISPLAY_DEPTH_MM = 200
// Croquis (E1). phase: 'draw' (dibujando el perfil) | 'extrude' (perfil cerrado,
// arrastrando altura). verts en UV mm sobre sketchState.basis. Module-scope: Task 5 los consume.
let sketchState = null
// C4: el click que CONFIRMA un hueco cierra el croquis (sketchClear()) en el
// pointerdown, así que el pointerup del MISMO gesto ya no ve sketchState. Sin
// esta bandera ese pointerup hacía el raycast de cortes, no pegaba nada y
// borraba la selección que addCut() acababa de hacer.
let justConfirmedCut = false
let sketchPreviewGroup = null
let sketchHoverGroup = null // E1: glifo de snap ANTES del primer click (hover con la herramienta armada, sin trazo)
let sketchLabel = null // CSS2DObject efímero de medida
let sketchLabel2 = null // E1: 2ª etiqueta (alto del rectángulo; la 1ª lleva el ancho)
let refPlanTexture = null // cache de la textura cargada
let refPlanDataURL = null // cache del dataURL traído de Dexie
let refPlanBuilding = false // reentrancy guard: apply() dispara rev->rebuildScene y el watch(refPlan) en el mismo tick
let sidePanState = null // paneo lateral: click del scroll + click derecho juntos
let gestures = null // composable de gestos táctiles (Task 9): doble-tap, 2/3 dedos, swipe de bandeja
let longPressTimer = null
let longPressFired = false
let rulerLongPressTimer = null
const SNAP_MM = 30
// Color de las guías del Metro (B4). Hardcodeado acá porque un material de
// Three.js no puede leer var(--su-guide); mantener en sync con theme.css.
const GUIDE_COLOR = 0xc026a3
const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()
let downPos = null
let push = null
let pushArrow = null
let pushSelectedFace = null // Paso 1 del modo "P": cara resaltada, todavía sin extruir
let rotateSelectedAxis = null // Paso 1 del modo "Q": eje elegido, todavía sin rotar
let rotateState = null
let rotateRing = null
const explodeState = { value: 0 }

function setPointerFromEvent(e) {
  const rect = renderer.domElement.getBoundingClientRect()
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
}

// --- Puntero de precisión táctil (Medir, Metro, Croquis, Hueco) ---
// Con el dedo, el punto exacto queda tapado y antes se marcaba apenas se
// apoyaba. Ahora: al apoyar aparece una mira AIMOFFSET px arriba del dedo, se
// la lleva con vista previa e imanes (como el hover del mouse) y el punto se
// marca recién al LEVANTAR el dedo. Internamente se traduce a "mouse": mover =
// hover, levantar = click en la mira. Un 2º dedo cancela (pellizco/zoom).
const PRECISE_TOOLS = ['tape', 'ruler', 'sketch', 'hole']
const AIM_OFFSET_PX = 72
let aimState = null // { id, prevRotate, prevPan }
const aimCursor = ref({ visible: false, x: 0, y: 0, fx: 0, fy: 0 })

function aimedEvent(e, type) {
  return {
    __aimed: true, type, pointerId: e.pointerId, pointerType: 'mouse', isPrimary: true,
    clientX: e.clientX, clientY: e.clientY - AIM_OFFSET_PX,
    button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerdown' ? 1 : 0,
    shiftKey: false, ctrlKey: false, metaKey: false, altKey: false,
    preventDefault() {}, stopPropagation() {}, target: renderer.domElement
  }
}
function updateAimCursor(e) {
  const r = container.value.getBoundingClientRect()
  aimCursor.value = { visible: true, x: e.clientX - r.left, y: e.clientY - AIM_OFFSET_PX - r.top, fx: e.clientX - r.left, fy: e.clientY - r.top }
}
function cancelAim() {
  if (!aimState) return
  if (controls) { controls.enableRotate = aimState.prevRotate; controls.enablePan = aimState.prevPan }
  aimState = null
  aimCursor.value = { ...aimCursor.value, visible: false }
}

// Corte en ángulo (bisel real) de una pieza suelta: caja con los dos extremos de
// alto (Y) cortados en un plano que varía a lo largo del ancho (X) — igual que el
// corte de una moldura/marco. 90° = corte recto (sin bisel). El desplazamiento del
// borde X+ respecto al X- en cada punta se calcula en BevelTool.js (trigonometría
// simple), acotado ahí para que el corte de un extremo nunca cruce al otro cuando
// la pieza es más ancha que alta.
function beveledPieceGeometry(w, h, d, angleStart, angleEnd) {
  const { offB, offT } = clampedBevelOffsets(w, h, angleStart, angleEnd)
  const yB = -h / 2, yT = h / 2
  const v = {
    bl: [-w / 2, yB, -d / 2], br: [w / 2, yB + offB, -d / 2],
    fl: [-w / 2, yB, d / 2], fr: [w / 2, yB + offB, d / 2],
    tl: [-w / 2, yT, -d / 2], tr: [w / 2, yT - offT, -d / 2],
    tfl: [-w / 2, yT, d / 2], tfr: [w / 2, yT - offT, d / 2]
  }
  const quad = (a, b, c, e) => [...a, ...b, ...c, ...a, ...c, ...e]
  const positions = [
    ...quad(v.bl, v.br, v.fr, v.fl), // punta inferior (corte en ángulo)
    ...quad(v.tl, v.tfl, v.tfr, v.tr), // punta superior (corte en ángulo)
    ...quad(v.bl, v.fl, v.tfl, v.tl), // lado X-
    ...quad(v.br, v.tr, v.tfr, v.fr), // lado X+
    ...quad(v.bl, v.tl, v.tr, v.br), // cara Z-
    ...quad(v.fl, v.fr, v.tfr, v.tfl) // cara Z+
  ]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.computeVertexNormals()
  return geo
}

// Geometría de una pieza con esquinas redondeadas (shape.corner_radii). El
// contorno se arma en el plano perpendicular al eje delgado de la pieza
// (tAxis, mismo criterio que ya usa addBandingStrips para canto rizado) y
// se remapea a los ejes reales cuando tAxis no es 'z' — mismo mecanismo ya
// validado en producción para la herramienta Rotar y el canto rizado
// (ExtrudeGeometry siempre construye en sus ejes locales nativos; acá se
// permutan las componentes del buffer de posiciones si hace falta). Ver
// PieceShape.js para la matemática pura del contorno.
// IMPORTANTE: la permutación (uAxis, vAxis, tAxis) tiene que preservar la
// orientación, es decir ser una permutación cíclica/par de ('x','y','z')
// —('x','y','z'), ('y','z','x') o ('z','x','y')— nunca una transposición/impar
// (como ('x','z','y')). Si tAxis === 'y', filtrar ['x','y','z'] deja
// [uAxis,vAxis] = ['x','z'], que da la permutación ('x','z','y'): impar,
// determinante −1. Eso espeja la geometría e invierte el winding de los
// triángulos, y computeVertexNormals() calcula las normales hacia adentro
// de la pieza (invisible con material DoubleSide, pero con FrontSide deja
// la pieza viéndose hueca). Por eso el caso tAxis==='y' se resuelve aparte
// con ['z','x'], que da la cíclica ('z','x','y').
// Extruye un contorno 2D (segmentos move/line/quadratic en u,v) a lo largo del
// eje más angosto de la pieza (tAxis), remapeando a los ejes reales — mecánica
// compartida por roundedPieceGeometry y cornerCutPieceGeometry.
function extrudeContourAlongThinAxis(sx, sy, sz, segs) {
  const dims = { x: sx, y: sy, z: sz }
  const tAxis = sx <= sy && sx <= sz ? 'x' : sy <= sz ? 'y' : 'z'
  const [uAxis, vAxis] = tAxis === 'y' ? ['z', 'x'] : ['x', 'y', 'z'].filter((k) => k !== tAxis)
  const depth = dims[tAxis]

  const shape = new THREE.Shape()
  for (const s of segs) {
    if (s.type === 'move') shape.moveTo(s.to.u, s.to.v)
    else if (s.type === 'line') shape.lineTo(s.to.u, s.to.v)
    else if (s.type === 'quadratic') shape.quadraticCurveTo(s.control.u, s.control.v, s.to.u, s.to.v)
  }
  shape.closePath()

  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 })
  geo.translate(0, 0, -depth / 2)

  const nativeToReal = { x: uAxis, y: vAxis, z: tAxis }
  if (nativeToReal.x !== 'x' || nativeToReal.y !== 'y' || nativeToReal.z !== 'z') {
    const pos = geo.attributes.position
    const arr = pos.array
    const remapped = new Float32Array(arr.length)
    const targetIndex = { x: 0, y: 1, z: 2 }
    for (let i = 0; i < arr.length; i += 3) {
      const native = { x: arr[i], y: arr[i + 1], z: arr[i + 2] }
      remapped[i + targetIndex[nativeToReal.x]] = native.x
      remapped[i + targetIndex[nativeToReal.y]] = native.y
      remapped[i + targetIndex[nativeToReal.z]] = native.z
    }
    pos.array.set(remapped)
    pos.needsUpdate = true
    geo.computeVertexNormals()
  }
  return geo
}

function roundedPieceGeometry(sx, sy, sz, cornerRadii) {
  const dims = { x: sx, y: sy, z: sz }
  const tAxis = sx <= sy && sx <= sz ? 'x' : sy <= sz ? 'y' : 'z'
  const [uAxis, vAxis] = tAxis === 'y' ? ['z', 'x'] : ['x', 'y', 'z'].filter((k) => k !== tAxis)
  const uLen = dims[uAxis]
  const vLen = dims[vAxis]
  const segs = roundedRectContour(uLen, vLen, cornerRadii)
  return extrudeContourAlongThinAxis(sx, sy, sz, segs)
}

// Esquinero diamante (generateCorner en ModuleTemplate.js): la base/tapa/
// estante que cierra el hueco triangular detrás de la puerta diagonal —
// mismo mecanismo que roundedPieceGeometry pero con un corte recto de punta
// a punta en vez de una curva (ver cornerCutRectContour).
function cornerCutPieceGeometry(sx, sy, sz, corner) {
  const dims = { x: sx, y: sy, z: sz }
  const tAxis = sx <= sy && sx <= sz ? 'x' : sy <= sz ? 'y' : 'z'
  const [uAxis, vAxis] = tAxis === 'y' ? ['z', 'x'] : ['x', 'y', 'z'].filter((k) => k !== tAxis)
  const uLen = dims[uAxis]
  const vLen = dims[vAxis]
  const segs = cornerCutRectContour(uLen, vLen, corner)
  return extrudeContourAlongThinAxis(sx, sy, sz, segs)
}

// Anclaje francés (spec 2026-09-11 §5): prisma con corte real a 45° en un
// extremo. El largo del listón coincide con el eje X nativo de la pieza
// (sx) — sin permutación de ejes (a diferencia de roundedPieceGeometry, que
// permuta porque su eje de extrusión es el más angosto de la pieza; acá el
// eje de extrusión SIEMPRE es sx por construcción, ver Ruling 3 del plan).
// El contorno (frenchCleatContour) vive en el plano Y-Z (sy=ancho del
// listón, sz=espesor) — se extruye a lo largo de X armando 2 tapas
// (triangulares/trapezoidales) + 4 caras laterales (una por lado del
// contorno, 4 lados porque el contorno tiene 4 puntos).
// cleatSide 'module' es la pieza espejada 180° (rotación alrededor de X,
// determinante +1 — no invierte normales) para que encaje con 'wall'.
function frenchCleatGeometry(sx, sy, sz, cleatSide) {
  const geo = prismAlongX(sx, frenchCleatContour(sy, sz)) // u=eje Y, v=eje Z
  if (cleatSide === 'module') geo.rotateX(Math.PI) // reflexión 180° — encaja con 'wall'
  geo.computeVertexNormals()
  return geo
}

// Prisma de largo sx (eje X) con un contorno convexo antihorario [{u,v}] en el
// plano Y-Z: 2 tapas (abanico) + una cara lateral por cada lado del contorno.
function prismAlongX(sx, pts) {
  const hx = sx / 2
  const front = pts.map((p) => [-hx, p.u, p.v]) // cara X-
  const back = pts.map((p) => [hx, p.u, p.v]) // cara X+
  const N = pts.length
  const positions = []
  const push = (p) => positions.push(p[0], p[1], p[2])
  // tapa X- (fan) — normal hacia -X
  for (let i = 1; i < N - 1; i++) { push(front[0]); push(front[i + 1]); push(front[i]) }
  // tapa X+ (fan) — normal hacia +X
  for (let i = 1; i < N - 1; i++) { push(back[0]); push(back[i]); push(back[i + 1]) }
  // laterales: por cada arista (i,i+1) del contorno, un quad front→back
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N
    push(front[i]); push(front[j]); push(back[j])
    push(front[i]); push(back[j]); push(back[i])
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  return geo
}

// Frente con un canto cortado a 45° por detrás (agarre sin tirador, ver
// edgeBevelContour). Arriba/abajo: el perfil está en Y-Z y se extruye a lo ancho
// (X). Izquierda/derecha: se arma a lo alto y se gira 90° en Z (x' = -u, y' = X
// nativo), por eso el lado derecho se bisela en u<0.
function edgeBevelGeometry(sx, sy, sz, bevel) {
  const size = bevel.size / 1000
  let geo
  if (bevel.edge === 'top' || bevel.edge === 'bottom') {
    geo = prismAlongX(sx, edgeBevelContour(sy, sz, size, bevel.edge === 'top'))
  } else {
    geo = prismAlongX(sy, edgeBevelContour(sx, sz, size, bevel.edge === 'left'))
    geo.rotateZ(Math.PI / 2)
  }
  geo.computeVertexNormals()
  return geo
}

// Perfil tirador p/ placa: sección en "C" que envuelve el canto del frente (la
// placa entra en el canal de abajo) con el labio de agarre arriba, extruida a lo
// largo del frente. Medidas en metros (obj.size); +d = hacia afuera de la cara.
function profileHandleGeometry(obj) {
  const P = obj.handleProfile
  const zWide = obj.profileAxis === 'z'
  const [sx, sy, sz] = obj.size
  const len = zWide ? sz : sx, Dp = zWide ? sx : sz, Hp = sy
  if (P.kind !== 'placa') return new THREE.BoxGeometry(sx, sy, sz)
  const t = 0.0015, e = (P.engage || 12) / 1000, lip = Math.min(0.007, Hp / 5)
  const d0 = -Dp / 2, d1 = Dp / 2, H0 = -Hp / 2, H1 = Hp / 2
  let pts = [[d0, H0], [d0, H1], [d1, H1], [d1, H1 - lip], [d1 - t, H1 - lip], [d1 - t, H1 - t], [d0 + t, H1 - t],
    [d0 + t, H0 + e + t], [d1, H0 + e + t], [d1, H0], [d1 - t, H0], [d1 - t, H0 + e], [d0 + t, H0 + e], [d0 + t, H0]]
  if (P.edge === 'bottom') pts = pts.map(([d, h]) => [d, -h]).reverse() // en alacenas va abajo, dado vuelta
  // x de la forma = d (o −d si después se gira 90° para extruir a lo largo de X)
  const shape = new THREE.Shape(pts.map(([d, h]) => new THREE.Vector2(zWide ? d : -d, h)))
  const g = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false })
  g.translate(0, 0, -len / 2)
  if (!zWide) g.rotateY(Math.PI / 2)
  g.computeVertexNormals()
  return g
}

function pieceGeometry(obj) {
  if (obj.handleProfile) return profileHandleGeometry(obj)
  // Banqueta de la isla: asiento redondo sobre un pie redondo.
  if (obj.type === 'stool_seat' || obj.type === 'stool_post') {
    return new THREE.CylinderGeometry(obj.size[0] / 2, obj.size[0] / 2, obj.size[1], obj.type === 'stool_seat' ? 28 : 12)
  }
  if (obj.type === 'leg_round_tube' || obj.type === 'leg_adjustable') {
    return new THREE.CylinderGeometry(obj.size[0] / 2, obj.size[0] / 2, obj.size[1], 12)
  }
  if (obj.type === 'french_cleat') {
    return frenchCleatGeometry(obj.size[0], obj.size[1], obj.size[2], obj.cleatSide)
  }
  if (obj.edgeBevel) {
    return edgeBevelGeometry(obj.size[0], obj.size[1], obj.size[2], obj.edgeBevel)
  }
  if (obj.calado) {
    // Calado del frente de cajón (medidas en mm → m, el visor trabaja en metros).
    const [sx, sy, sz] = obj.size
    const c = obj.calado
    return extrudeContourAlongThinAxis(sx, sy, sz, caladoContour(sx, sy, {
      ...c, width: c.width / 1000, height: c.height / 1000, radius: c.radius / 1000
    }))
  }
  if (obj.shape?.corner_cut) {
    return cornerCutPieceGeometry(obj.size[0], obj.size[1], obj.size[2], obj.shape.corner_cut)
  }
  if (obj.shape?.l_notch) {
    // Placa en L del esquinero: u = eje z, v = eje x (pieza acostada, ver extrudeContourAlongThinAxis).
    const [sx, sy, sz] = obj.size
    const n = obj.shape.l_notch
    return extrudeContourAlongThinAxis(sx, sy, sz, lNotchRectContour(sz, sx, n.u / 1000, n.v / 1000, n.corner, n.diagonal))
  }
  const cr = obj.shape?.corner_radii
  const hasRoundedCorners = cr && Object.values(cr).some((v) => v > 0)
  if (hasRoundedCorners) {
    return roundedPieceGeometry(obj.size[0], obj.size[1], obj.size[2], cr)
  }
  if (obj.cutAngleStart !== 90 || obj.cutAngleEnd !== 90) {
    return beveledPieceGeometry(obj.size[0], obj.size[1], obj.size[2], obj.cutAngleStart, obj.cutAngleEnd)
  }
  return new THREE.BoxGeometry(...obj.size)
}

const PIECE_SEL_COLOR = 0xff8a00
function rebuildScene() {
  if (!scene) return
  if (modulesGroup) {
    scene.remove(modulesGroup)
    modulesGroup.traverse((o) => {
      // M2: una geometría cortada que sigue en cutGeoCache la va a reusar el
      // próximo rebuild — disponerla acá dejaría la caché llena de geometrías
      // muertas (y la malla nueva renderizaría vacía).
      if (!o.geometry?.userData?._cutCached) o.geometry?.dispose()
      o.userData?._srcGeo?.dispose() // E2b: geometría fuente huérfana si la pieza tenía corte
      o.material?.dispose?.()
      if (o.isCSS2DObject) o.element.remove()
    })
  }
  modulesGroup = new THREE.Group()
  pieceGroups = []
  pieceMeshes = []
  const colors = catalog.materialColors

  // Obstáculos de planta (mm) para el freno de apertura de puertas batientes:
  // footprints de todos los módulos + los 4 bordes del ambiente.
  const swingObstacles = []
  for (const m of project.modules) {
    const d = { width: m.parameters.width, depth: m.parameters.depth }
    const cs = footprintCorners(d).map((c) =>
      cornerWorldPosition(m.transform.x, m.transform.z, d, m.transform.rotation_y || 0, c))
    // Con su franja de altura: solo frena lo que está a la altura de la puerta
    // (la mesada o la alacena de arriba no frenan a la puerta del bajo).
    const y0 = m.transform.y || 0
    for (const sg of footprintSegments(cs, m.id)) swingObstacles.push({ ...sg, y0, y1: y0 + m.parameters.height })
  }
  // Las paredes del ambiente ya son módulos (isWall): el borde del rectángulo no
  // frena (el frente está abierto y un mueble puede estar afuera).
  const doorSwingByKey = {}

  for (const mod of project.modules) {
    if (mod.hidden) continue // oculto desde el Navegador (sigue en cortes y presupuesto)
    const modSelected = mod.id === project.selectedModuleId || project.groupSelection.modules.includes(mod.id)
    const clash = project.clashIds.includes(mod.id) // chequeo de interferencias: en rojo
    const objs = toRenderObjects(mod, colors, catalog.boardTextures)
    // Grupo por módulo: posición en el centro y rotación en los 3 ejes
    const centroidL = computeCentroid(objs.map((o) => ({ position: o.local })))
    const modGroup = new THREE.Group()
    modGroup.userData.moduleId = mod.id
    if (objs.length) {
      modGroup.position.set(...objs[0].moduleCenter)
      modGroup.rotation.set(...objs[0].moduleRotation)
    }
    modulesGroup.add(modGroup)

    const doorPivots = new Map() // nombre de puerta → { group, pivot, off } (tiradores colgados)
    for (const obj of objs) {
      const pieceSelected = obj.id === project.selectedPieceId
      const multiSelected = project.multiSelectedPieceIds.some(
        (t) => t.moduleId === obj.moduleId && t.pieceId === obj.id
      )
      const group = new THREE.Group()
      group.position.set(...obj.local)
      group.rotation.set(obj.pieceRotX || 0, obj.pieceRotY || 0, 0)
      group.userData = {
        moduleId: obj.moduleId,
        pieceId: obj.id,
        pieceName: obj.name,
        basePos: new THREE.Vector3(...obj.local),
        explodeDir: new THREE.Vector3(...explodeDir(obj.local, centroidL))
      }
      // E2b/I1: matriz LOCAL del grupo en la pose BASE — sin el offset de
      // explotado (applyExplode mueve group.position) y sin la apertura de
      // puertas/cajones (el pivot de más abajo). En pose base el pivot y el
      // mesh están en identidad, así que la matriz mundo base del mesh es
      // modGroup.matrixWorld × _baseMatrix. applyCuts() corta contra ESA pose
      // (spec §7), no contra la pose animada que se está viendo. Va fuera de
      // userData (que el mesh comparte con el grupo) para no meter ciclos ahí.
      group._baseMatrix = new THREE.Matrix4().compose(
        new THREE.Vector3(...obj.local),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(obj.pieceRotX || 0, obj.pieceRotY || 0, 0)),
        new THREE.Vector3(1, 1, 1)
      )

      // Pivot interno: permite abrir puertas (rotación en bisagra) y cajones (deslizamiento)
      const pivot = new THREE.Group()
      group.add(pivot)
      const off = new THREE.Vector3()
      let frontKey = null
      if (obj.type === 'door') frontKey = `${obj.moduleId}|${obj.name}`
      else if (obj.type === 'handle' && (obj.hingeOffsetX !== null || obj.hingeOffsetY != null)) frontKey = `${obj.moduleId}|${obj.name.replace('Tirador ', '')}`
      else if (obj.drawerIndex) frontKey = `${obj.moduleId}|Frente cajón ${obj.drawerIndex}`
      // Puerta en L: abrir cualquiera de las dos hojas abre las dos.
      const frontOpen = frontKey && (project.openFronts[frontKey] || (obj.joinedWith && project.openFronts[`${obj.moduleId}|${obj.joinedWith}`]))
      if (frontOpen && !project.exploded) {
        if (obj.sliding) {
          // Corrediza: se desliza HACIA la otra hoja hasta taparla del todo — no
          // gira. (Antes el signo estaba invertido: las hojas se alejaban del
          // centro del mueble en vez de superponerse — ver plan Fase 2.)
          const dist = obj.slideDistance || 0.4
          pivot.position.x = slideDirectionX(obj.hinge) * dist
        } else if (obj.type === 'door' && obj.joined) {
          // Hoja B de la puerta en L: va abisagrada a la hoja A y gira con ella
          // sobre la bisagra de la A (mismo ángulo), sin meterse en el mueble.
          const j = obj.joined
          const dx = (j.hx - mod.parameters.width / 2) / 1000 - obj.local[0]
          const dz = (j.hz - mod.parameters.depth / 2) / 1000 - obj.local[2]
          pivot.position.set(dx, 0, dz)
          off.set(-dx, 0, -dz)
          const aKey = `${obj.moduleId}|${j.with}`
          pivot.rotation.y = j.sign * (doorSwingByKey[aKey] ?? obj.swingMax ?? Math.PI / 2)
        } else if (obj.type === 'door' && obj.hingeAxis === 'z') {
          // Puerta de esquinero brazo B: bisagra en el borde lejano (far) o en la
          // esquina (near), sobre el eje Z; espejado (esquina izquierda) gira al revés.
          const near = obj.hinge === 'near'
          const dz = (near ? -1 : 1) * obj.size[2] / 2
          pivot.position.z = dz
          off.z = -dz
          pivot.rotation.y = (near ? 1 : -1) * (obj.mirrored ? -1 : 1) * (obj.swingMax || 1.75)
        } else if ((obj.type === 'door' && (obj.hinge === 'top' || obj.hinge === 'bottom')) || obj.hingeOffsetY != null) {
          // Puerta abatible: gira sobre su canto de arriba (se levanta) o de abajo (cae).
          const top = obj.type === 'door' ? obj.hinge === 'top' : obj.hingeOffsetY > 0
          const dy = obj.type === 'door' ? (top ? 1 : -1) * obj.size[1] / 2 : obj.hingeOffsetY
          pivot.position.y = dy
          off.y = -dy
          const f = project.openFronts[frontKey]
          pivot.rotation.x = (top ? -1.35 : 1.5) * (typeof f === 'number' ? f : 1)
        } else if (obj.type === 'door' || obj.hingeOffsetX !== null) {
          // La puerta (y su tirador) giran alrededor de la bisagra
          const dx = obj.type === 'door'
            ? (obj.hinge === 'left' ? -obj.size[0] / 2 : obj.size[0] / 2)
            : obj.hingeOffsetX
          pivot.position.x = dx
          off.x = -dx
          const sign = obj.hinge === 'left' ? -1 : 1
          let swing = Math.PI / 2
          if (obj.type === 'door') {
            // Freno: tope de 90° y menos si hay pared/módulo en el arco de giro.
            const d = { width: mod.parameters.width, depth: mod.parameters.depth }
            const rot = ((mod.transform.rotation_y || 0) * Math.PI) / 180
            const c = Math.cos(rot), s = Math.sin(rot)
            const cX = mod.transform.x + d.width / 2
            const cZ = mod.transform.z + d.depth / 2
            const toWorld = (ox, oz) => ({ x: cX + ox * c + oz * s, z: cZ - ox * s + oz * c })
            const lx = obj.local[0] * 1000, lz = obj.local[2] * 1000
            const hdx = (obj.hinge === 'left' ? -1 : 1) * (obj.size[0] * 1000) / 2
            swing = maxDoorSwing({
              hinge: toWorld(lx + hdx, lz),
              freeClosed: toWorld(lx - hdx, lz),
              pivotSign: sign,
              obstacles: swingObstacles.filter((o) => {
                const dy0 = (mod.transform.y || 0) + mod.parameters.height / 2 + obj.local[1] * 1000 - (obj.size[1] * 1000) / 2
                return Math.min(o.y1, dy0 + obj.size[1] * 1000) - Math.max(o.y0, dy0) > 1
              }),
              excludeModuleId: mod.id,
              ...(obj.swingMax ? { desired: obj.swingMax } : {})
            })
            doorSwingByKey[frontKey] = swing
          } else if (frontKey in doorSwingByKey) {
            // El tirador acompaña el ángulo (frenado) de su puerta.
            swing = doorSwingByKey[frontKey]
          }
          pivot.rotation.y = sign * swing
        } else {
          // Cajones: al 100% salen enteros (recorrido de su guía); la apertura
          // puede ser parcial. El cubertero sale aparte, solo si su cajón abrió.
          const slideOf = (tray) => mod.pieces.find((p) => p.type === 'drawer_slide' && p.drawer_index === obj.drawerIndex && !!p.tray === tray)?.slide_length || 0
          pivot.position.z = drawerPieceOffset({
            depthM: obj.moduleDepth / 1000,
            idx0: (obj.drawerIndex || 1) - 1,
            travelM: slideOf(false) / 1000,
            trayTravelM: slideOf(true) / 1000,
            drawerOpen: project.openFronts[frontKey],
            trayOpen: obj.tray ? project.openFronts[`${obj.moduleId}|Cubertero cajón ${obj.drawerIndex}`] : 0,
            isTray: obj.tray
          })
        }
      }

      const isBeveled = obj.cutAngleStart !== 90 || obj.cutAngleEnd !== 90
      const geo = pieceGeometry(obj)
      const highlighted = pieceSelected || multiSelected
      const mat = new THREE.MeshStandardMaterial({
        // Pieza elegida: además del brillo, el color propio se tiñe de naranja
        // (en placas blancas el brillo solo casi no se notaba).
        color: highlighted
          ? new THREE.Color(obj.texture || obj.boardTexture ? 0xffffff : obj.color).lerp(new THREE.Color(PIECE_SEL_COLOR), 0.6)
          : (obj.texture || obj.boardTexture ? 0xffffff : obj.color),
        map: obj.texture ? getTexture(obj.texture) : obj.boardTexture ? boardTextureMap(obj) : null,
        roughness: 0.7,
        // Pieza elegida: naranja fuerte, bien distinto del azul del mueble elegido.
        emissive: highlighted ? PIECE_SEL_COLOR : clash ? 0xd9372f : modSelected ? 0x2b7fc4 : 0x000000,
        emissiveIntensity: highlighted ? 0.35 : clash ? 0.55 : modSelected ? 0.22 : 0,
        side: isBeveled ? THREE.DoubleSide : THREE.FrontSide,
        // La pared-módulo admite opacidad ajustable (RightPanel, "Apariencia")
        // para poder notar una puerta/ventana embutida sin recorte geométrico
        // real (ver spec Fase 3) — 90% por defecto, el usuario la controla
        // directamente en vez de una regla automática por color/textura.
        transparent: !!mod.isWall || obj.glass,
        opacity: obj.glass ? 0.32 : mod.isWall ? (mod.parameters?.wall_opacity ?? 90) / 100 : 1,
        depthWrite: !obj.glass,
        clippingPlanes: (project.section && project.section.active)
          ? [new THREE.Plane(
              new THREE.Vector3(...sectionPlaneParams(project.section.axis, project.section.offset, project.section.flipped).normal),
              sectionPlaneParams(project.section.axis, project.section.offset, project.section.flipped).constant
            )]
          : null
      })
      // "Transparente" (modo alambre) puede acotarse a la pieza/módulo
      // seleccionado en vez de afectar toda la escena (project.transparentScope).
      const wireActive = project.viewMode === 'wire' && (
        project.transparentScope === 'all' ||
        (project.transparentScope === 'module' && modSelected) ||
        (project.transparentScope === 'piece' && pieceSelected)
      )
      const mesh = new THREE.Mesh(geo, mat)
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.position.copy(off)
      mesh.userData = group.userData
      mesh.visible = !wireActive
      // E2b: visibilidad "deseada" (modo Transparente/alambre) que applyCuts()
      // debe respetar al re-aplicar un corte — si no, una pieza cortada ya no
      // se puede ocultar en wire. Único lugar donde se decide la visibilidad
      // de una malla de pieza.
      mesh.userData._srcVisible = !wireActive
      // E2b/I1: de dónde sale la matriz mundo BASE de este mesh (ver group._baseMatrix)
      mesh._baseGroup = group
      pivot.add(mesh)
      pieceMeshes.push(mesh)

      const lines = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: highlighted ? PIECE_SEL_COLOR : clash ? 0xff6b6b : modSelected ? 0x2b7fc4 : 0x9aa0a6 })
      )
      lines.position.copy(off)
      pivot.add(lines)
      // Contorno de la pieza elegida que se ve aunque otra pieza la tape.
      if (highlighted) {
        const through = new THREE.LineSegments(lines.geometry, new THREE.LineBasicMaterial({ color: PIECE_SEL_COLOR, depthTest: false, transparent: true, opacity: 0.85 }))
        through.position.copy(off)
        through.renderOrder = 20
        through.raycast = () => {}
        pivot.add(through)
      }

      // Cantos pintados con el color del tapacanto elegido
      if (obj.banding && !wireActive) addBandingStrips(pivot, obj, off)
      if (obj.led && !wireActive) addLedStrip(pivot, obj.led, off)
      if (obj.hingeCups && !wireActive && !project.exploded) addHingeCups(pivot, obj, off, group)
      if (obj.type === 'shelf' && !wireActive && !project.exploded) addShelfSupports(pivot, obj, off)
      if (obj.screws?.length && settings.showScrews && !project.exploded) addScrewMarks(pivot, obj, off)

      // Etiqueta flotante: nombre + medidas (visible en vista explotada)
      const el = document.createElement('div')
      el.className = 'piece-label'
      el.textContent = `${obj.name} — ${obj.dims}`
      const label = new CSS2DObject(el)
      label.position.set(0, obj.size[1] / 2 + 0.02, 0)
      group.add(label)

      if (obj.type === 'door') doorPivots.set(obj.name, { group, pivot, off: off.clone() })
      // Tirador de una puerta del esquinero (brazo B o diamante): va colgado del
      // pivote de su puerta, así abre y cierra con ella.
      const host = obj.attachTo && doorPivots.get(obj.attachTo)
      if (host) {
        const rel = new THREE.Matrix4().copy(host.group._baseMatrix).invert().multiply(group._baseMatrix)
        rel.decompose(group.position, group.quaternion, group.scale)
        // La animación de vista explotada parte de basePos: acá es relativa a la puerta.
        if (group.userData.basePos) group.userData.basePos = group.position.clone()
        const holder = new THREE.Group()
        holder.position.copy(host.off)
        holder.add(group)
        host.pivot.add(holder)
      } else modGroup.add(group)
      pieceGroups.push(group)
    }
  }
  scene.add(modulesGroup)
  // Aislado: un error al reconstruir accesorios nunca debe impedir que se llegue
  // al encuadre de cámara de abajo — si no, un módulo recién soltado (drag and
  // drop) se agrega a los datos pero la cámara nunca lo enmarca y parece que
  // "no pasó nada".
  try {
    rebuildAccessories()
  } catch (err) {
    console.error('rebuildAccessories() falló', err)
  }
  rebuildEnvironment()
  rebuildGuides()
  rebuildRefPlan()
  rebuildDrawnSolids()
  rebuildDetachedPieces()
  rebuildCuts()
  rebuildGizmo()
  updateMoveHandles()
  updateSpaceMeshes() // ya resincroniza updateSpaceHighlight() internamente
  applyExplode()
  // Fuerza el recálculo de matrices mundiales YA: si un raycast (ej. el menú
  // contextual) corre justo después de esta reconstrucción pero antes del
  // próximo frame renderizado, los meshes nuevos aún no tienen matrixWorld
  // actualizada y el rayo no encuentra nada (o encuentra cualquier cosa vieja).
  scene.updateMatrixWorld(true)
  fitShadowCamera() // calidad buena/alta: la sombra abarca lo que hay ahora
  // Si se agregó un módulo o accesorio nuevo (no solo se editó uno existente),
  // centrar la cámara ahí — si no, algo agregado lejos del encuadre actual
  // quedaba fuera de vista y parecía que "no aparecía".
  if (project.modules.length > prevModuleCount || project.accessories.length > prevAccessoryCount) frameOnSelected()
  prevModuleCount = project.modules.length
  prevAccessoryCount = project.accessories.length
  // fire-and-forget; async, el corte aparece un tick después. El .catch() es
  // obligatorio: el try/catch interno solo cubre evaluate(), y cualquier otra
  // falla (Brush, applyMatrix4, una geometría malformada) subiría como
  // unhandled rejection.
  applyCuts().catch((e) => console.warn('[hueco] applyCuts falló', e))
}

// Cajas simples con medidas reales (heladera, vajilla, etc.) — sin BOM ni piezas
// de corte, solo referencia visual de espacio; seleccionables y borrables.
function rebuildAccessories() {
  if (accessoriesGroup) {
    scene.remove(accessoriesGroup)
    accessoriesGroup.traverse((o) => {
      if (o.userData.sharedModel) return // geometría del modelo importado: queda en caché
      o.geometry?.dispose()
      o.material?.dispose?.()
      if (o.isCSS2DObject) o.element.remove()
    })
  }
  accessoriesGroup = new THREE.Group()
  accessoryMeshes = []
  for (const acc of project.accessories) {
    if (acc.hidden) continue
    const w = acc.dimensions.width / 1000
    const h = acc.dimensions.height / 1000
    const d = acc.dimensions.depth / 1000
    const selected = acc.id === project.selectedAccessoryId || project.groupSelection.accessories.includes(acc.id)
    const accClash = project.clashIds.includes(acc.id)
    const geo = new THREE.BoxGeometry(w, h, d)
    // Caja invisible: sigue siendo el volumen de referencia para planificar espacio
    // y el objetivo del raycast (selección/borrado); casi transparente porque la
    // silueta real del accesorio (debajo) es ahora la que se ve.
    const mat = new THREE.MeshStandardMaterial({
      color: accClash ? 0xd9372f : selected ? 0x2b7fc4 : 0x94a3b8, roughness: 0.85, transparent: true, opacity: accClash ? 0.35 : selected ? 0.12 : 0.03
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(
      (acc.transform.x + acc.dimensions.width / 2) / 1000,
      acc.transform.y / 1000 + h / 2,
      (acc.transform.z + acc.dimensions.depth / 2) / 1000
    )
    mesh.rotation.y = ((acc.transform.rotation_y || 0) * Math.PI) / 180 // giro alrededor de su centro
    mesh.userData.accessoryId = acc.id
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: selected ? 0x2b7fc4 : 0x9aa0a6, transparent: true, opacity: 0.5 })
    )
    mesh.add(edges)
    // Aislado con try/catch a propósito: un error acá NUNCA debe cortar el resto
    // de rebuildScene() (drag-and-drop, cámara, ambiente, gizmo dependen de que
    // esta función termine sin tirar excepción).
    try {
      if (acc.model?.asset_id) {
        // Modelo importado (SketchUp/.obj/.glb): se estira a las medidas del accesorio.
        const src = getLoadedModel(acc.model.asset_id)
        if (src) {
          const obj = src.clone(true)
          obj.traverse((o) => { o.userData.sharedModel = true; if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
          const sz = acc.model.size
          obj.scale.set(acc.dimensions.width / (sz.w || 1), acc.dimensions.height / (sz.h || 1), acc.dimensions.depth / (sz.d || 1))
          obj.position.set(-w / 2, -h / 2, -d / 2)
          mesh.add(obj)
          mesh.raycast = modelShapeRaycast
        } else {
          ensureModel(acc.model.asset_id, () => { if (scene && accessoriesGroup) rebuildAccessories() })
        }
      } else {
        // La forma va por tipo (heladera, anafe…), no por el id de la instancia (acc-N).
        const detail = buildAccessoryDetail(acc.catalogId || acc.id, w, h, d)
        if (detail) mesh.add(detail)
      }
    } catch (err) {
      console.error('No se pudo armar la forma real del accesorio', acc.id, err)
    }
    // Sin cartel con el nombre: el accesorio ya se reconoce por su forma.
    accessoriesGroup.add(mesh)
    accessoryMeshes.push(mesh)
  }
  scene.add(accessoriesGroup)
}

// Accesorio con modelo importado: el toque cuenta solo sobre la forma real, no
// sobre la caja que lo envuelve (si no, la caja de los "detalles" de un mueble
// importado tapaba las piezas que quedan adentro y no se podían tocar). El hit
// se reporta sobre la caja (userData.accessoryId) para que todo lo demás siga igual.
const _boxHits = []
function modelShapeRaycast(raycaster, intersects) {
  _boxHits.length = 0
  THREE.Mesh.prototype.raycast.call(this, raycaster, _boxHits)
  if (!_boxHits.length) return
  const hits = []
  for (const c of this.children) if (!c.isLineSegments && !c.isCSS2DObject) c.traverse((o) => { if (o.isMesh) o.raycast(raycaster, hits) })
  if (!hits.length) return
  const near = hits.reduce((x, y) => (y.distance < x.distance ? y : x))
  intersects.push({ ...near, object: this })
}

// Separar pieza (Task 2): piezas sueltas del mueble, renderizadas como objetos
// libres e independientes en su posición/rotación mundo. Selección/menú
// contextual/mover se cablean en la Task 3 con su propia rama de raycast.
function rebuildDetachedPieces() {
  if (detachedPiecesGroup) {
    scene.remove(detachedPiecesGroup)
    detachedPiecesGroup.traverse((o) => {
      // M2: una geometría cortada que sigue en cutGeoCache la va a reusar el
      // próximo rebuild — disponerla acá dejaría la caché llena de geometrías
      // muertas (y la malla nueva renderizaría vacía).
      if (!o.geometry?.userData?._cutCached) o.geometry?.dispose()
      o.userData?._srcGeo?.dispose() // E2b: geometría fuente huérfana si la pieza tenía corte
      o.material?.dispose?.()
    })
  }
  detachedPiecesGroup = new THREE.Group()
  detachedPieceMeshes = []
  const colors = catalog.materialColors
  for (const p of project.detachedPieces) {
    if (p.hidden) continue
    const geo = pieceGeometry({
      type: p.type,
      size: [p.box.sx / 1000, p.box.sy / 1000, p.box.sz / 1000],
      shape: p.shape || null,
      cutAngleStart: p.cutAngleStart ?? 90,
      cutAngleEnd: p.cutAngleEnd ?? 90,
      cleatSide: p.cleat_side || null,
      edgeBevel: p.edge_bevel || null,
      calado: p.calado || null,
    })
    let color = TYPE_COLORS[p.type] ?? TYPE_COLORS.default
    const hex = colors[p.material_id]
    if (hex && p.type !== 'handle') color = parseHex(hex)
    if (p.custom_color && p.type !== 'handle') color = parseHex(p.custom_color)
    const selected = p.id === project.selectedDetachedPieceId || project.groupSelection.detached.includes(p.id)
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color, roughness: 0.7,
      emissive: selected ? 0x2b7fc4 : 0x000000,
      emissiveIntensity: selected ? 0.3 : 0,
    }))
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.position.set(p.transform.x / 1000, p.transform.y / 1000, p.transform.z / 1000)
    mesh.rotation.y = ((p.transform.rotation_y || 0) * Math.PI) / 180 + (p.box.ry || 0)
    mesh.userData.detachedPieceId = p.id
    detachedPiecesGroup.add(mesh)
    detachedPieceMeshes.push(mesh)
  }
  scene.add(detachedPiecesGroup)
}

// Guías del Metro (B4): una THREE.Line punteada larga por cada guía de tipo
// 'line' y una crucecita (LineSegments) por cada guía de tipo 'point', todas
// magenta (GUIDE_COLOR). Se reconstruye entero en cada cambio de project.guides.
function rebuildGuides() {
  if (guidesGroup) { scene.remove(guidesGroup); guidesGroup.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.() }) }
  guidesGroup = new THREE.Group()
  const L = 20 // metros de largo total de la línea guía
  for (const g of project.guides) {
    const sel = g.id === project.selectedGuideId
    const col = sel ? 0x1e88e5 : GUIDE_COLOR // azul brillante la elegida, magenta el resto
    const o = new THREE.Vector3(g.origin[0] / 1000, g.origin[1] / 1000, g.origin[2] / 1000)
    if (g.type === 'line') {
      const d = new THREE.Vector3(g.direction[0], g.direction[1], g.direction[2]).normalize()
      const a = o.clone().addScaledVector(d, -L / 2)
      const b = o.clone().addScaledVector(d, L / 2)
      const geo = new THREE.BufferGeometry().setFromPoints([a, b])
      const line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: col, dashSize: sel ? 0.08 : 0.05, gapSize: 0.035, transparent: true, opacity: sel ? 1 : 0.9, depthWrite: false }))
      line.computeLineDistances()
      line.userData = { guideId: g.id }
      line.renderOrder = 6
      guidesGroup.add(line)
    } else {
      // punto guía: crucecita
      const s = 0.04
      const pts = [
        new THREE.Vector3(o.x - s, o.y, o.z), new THREE.Vector3(o.x + s, o.y, o.z),
        new THREE.Vector3(o.x, o.y, o.z - s), new THREE.Vector3(o.x, o.y, o.z + s),
        new THREE.Vector3(o.x, o.y - s, o.z), new THREE.Vector3(o.x, o.y + s, o.z)
      ]
      const geo = new THREE.BufferGeometry().setFromPoints(pts)
      const cross = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: sel ? 1 : 0.95, depthWrite: false }))
      cross.userData = { guideId: g.id }
      cross.renderOrder = 6
      guidesGroup.add(cross)
    }
  }
  scene.add(guidesGroup)
}

// Sólidos dibujados (E1): grupo raycasteable reconstruido desde project.drawnSolids.
// Perfil 2D (base del plano) → THREE.Shape → ExtrudeGeometry (extruye local +Z =
// normal del plano) → malla transformada por la matriz de la base.
function rebuildDrawnSolids() {
  if (drawnSolidsGroup) {
    scene.remove(drawnSolidsGroup)
    drawnSolidsGroup.traverse((o) => { // M2: ver rebuildScene
      if (!o.geometry?.userData?._cutCached) o.geometry?.dispose()
      o.userData?._srcGeo?.dispose(); o.material?.dispose?.()
    })
  }
  drawnSolidsGroup = new THREE.Group()
  drawnSolidMeshes = []
  for (const s of project.drawnSolids) {
    if (s.hidden) continue
    if (s.mesh && s.plane) { addFreeformSolidMesh(s); continue }
    if (!s.plane || !s.profile || s.profile.length < 3) continue
    // "Hacer abertura": este dibujo ya generó un corte con su mismo plano+
    // perfil — dejarlo visible tapa la abertura con un sólido idéntico a su
    // forma (se veía como "otra pared" con el mismo corte). No se dibuja
    // mientras el corte exista; borrar el corte lo hace reaparecer (mismo
    // rebuild-on-rev de siempre), que es el "deshacer" que pide el spec.
    if (drawnSolidHasOpening(project.cuts, s.id)) continue
    const prof = ensureCCW(effectiveProfile(s)) // base + esquinas redondeadas
    const shape = new THREE.Shape(prof.map(([u, v]) => new THREE.Vector2(u / 1000, v / 1000)))
    const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1, s.height || 1) / 1000, bevelEnabled: false })
    const b = planeBasis(s.plane.origin, s.plane.normal, s.plane.xAxis)
    const m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(...b.xAxis), new THREE.Vector3(...b.yAxis), new THREE.Vector3(...b.normal))
    m.setPosition(s.plane.origin[0] / 1000, s.plane.origin[1] / 1000, s.plane.origin[2] / 1000)
    const selected = s.id === project.selectedDrawnSolidId || project.groupSelection.solids.includes(s.id)
    const mat = new THREE.MeshStandardMaterial({
      color: s.color || '#b0b0b0', roughness: 0.8, metalness: 0,
      emissive: selected ? 0x2244aa : 0x000000,
      transparent: s.opacity != null && s.opacity < 1,
      opacity: s.opacity != null ? Math.min(1, Math.max(0.05, s.opacity)) : 1,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.applyMatrix4(m)
    // Giro del sólido alrededor de la normal del plano, pivotando en su propio
    // origen (mesh.position ya es plane.origin/1000 tras applyMatrix4).
    if (s.rotationDeg) {
      mesh.rotateOnWorldAxis(new THREE.Vector3(...b.normal).normalize(), (s.rotationDeg * Math.PI) / 180)
    }
    mesh.userData.drawnSolidId = s.id
    drawnSolidsGroup.add(mesh)
    drawnSolidMeshes.push(mesh)
  }
  scene.add(drawnSolidsGroup)
}

// Sólido de forma libre (resultado de las herramientas de sólidos): malla en mm
// relativa a su origen, girada `rotationDeg` alrededor del eje vertical.
function addFreeformSolidMesh(s) {
  const geo0 = new THREE.BufferGeometry()
  geo0.setAttribute('position', new THREE.Float32BufferAttribute(s.mesh.pos.map((v) => v / 1000), 3))
  geo0.setIndex(s.mesh.tri)
  const geo = geo0.toNonIndexed() // caras planas, aristas marcadas
  geo0.dispose()
  geo.computeVertexNormals()
  const selected = s.id === project.selectedDrawnSolidId || project.groupSelection.solids.includes(s.id)
  const mat = new THREE.MeshStandardMaterial({
    color: s.color || '#b0b0b0', roughness: 0.8, metalness: 0,
    emissive: selected ? 0x2244aa : 0x000000,
    transparent: s.opacity != null && s.opacity < 1,
    opacity: s.opacity != null ? Math.min(1, Math.max(0.05, s.opacity)) : 1,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.position.set(s.plane.origin[0] / 1000, s.plane.origin[1] / 1000, s.plane.origin[2] / 1000)
  if (s.rotationDeg) mesh.rotation.y = (s.rotationDeg * Math.PI) / 180
  // Aristas marcadas (las de más de 20°), como en el resto del modelo.
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), new THREE.LineBasicMaterial({ color: 0x333333 }))
  edges.raycast = () => {}
  mesh.add(edges)
  mesh.userData.drawnSolidId = s.id
  drawnSolidsGroup.add(mesh)
  drawnSolidMeshes.push(mesh)
}

// E2b: wireframe fino del prisma de cada corte (contorno frente + fondo +
// verticales). Solo-lectura; raycasteable únicamente para seleccionar.
function rebuildCuts() {
  if (cutsGroup) {
    scene.remove(cutsGroup)
    cutsGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
  }
  cutsGroup = new THREE.Group()
  for (const c of project.cuts) {
    if (!c.plane || !c.profile || c.profile.length < 3) continue
    // I5: profundidad de DIBUJO acotada — el brush real sigue usando c.depth
    // ('through' = 100 m), pero trazar eso como wireframe pinta tres líneas de
    // 100 m encima de toda la escena.
    const { positions } = cutPrism(c.plane, c.profile, c.depth === 'through' ? CUT_DISPLAY_DEPTH_MM : c.depth)
    if (!positions.length) continue
    const N = c.profile.length
    const V = (i) => new THREE.Vector3(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2])
    const segs = []
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N
      segs.push(V(i), V(j))          // contorno frente
      segs.push(V(N + i), V(N + j))  // contorno fondo
      segs.push(V(i), V(N + i))      // vertical
    }
    const geo = new THREE.BufferGeometry().setFromPoints(segs)
    const sel = c.id === project.selectedCutId
    const mat = new THREE.LineBasicMaterial({ color: sel ? 0x1e88e5 : GUIDE_COLOR, transparent: true, opacity: sel ? 1 : 0.85, depthWrite: false })
    const lines = new THREE.LineSegments(geo, mat)
    lines.userData = { cutId: c.id }
    // Un hueco con dueño ya se ve en el objeto cortado: su caja de alambre solo
    // aparece elegido (antes quedaba "flotando" en el ambiente).
    if (c.targets?.length && !sel) lines.visible = false
    lines.renderOrder = 6
    cutsGroup.add(lines)
  }
  scene.add(cutsGroup)
}

// E2b: carga diferida de three-bvh-csg. Solo la primera vez que se necesita
// (activar la herramienta Hueco o aplicar un corte). Si falla (offline en la
// primera vez), csgFailed queda en true y los cortes se omiten sin crash.
async function ensureCSG() {
  if (csgEvaluator || csgFailed) return CSG
  try {
    csgPromise ||= import('three-bvh-csg')
    CSG = await csgPromise
    if (!csgEvaluator) {
      csgEvaluator = new CSG.Evaluator()
      csgEvaluator.useGroups = false
    }
  } catch (e) {
    csgFailed = true
    console.warn('[hueco] three-bvh-csg no cargó; los cortes se omiten', e)
  }
  return CSG
}

const _cutHash = (c) => JSON.stringify([c.plane.origin, c.plane.normal, c.plane.xAxis, c.profile, c.depth])
// La clave lleva la uuid de la geometría FUENTE. Se intentó cambiarla por un
// hash de forma (cantidad de vértices + caja envolvente) para que la caché
// acertara entre reconstrucciones, pero eso es INCORRECTO: roundedRectContour
// siempre toca ±hu/±hv y roundedPieceGeometry usa curveSegments fijo, así que
// dos radios de esquina distintos dan la MISMA cantidad de vértices y la misma
// caja — el mismo problema con cutAngleStart/End en beveledPieceGeometry. Con
// esa clave, arrastrar el slider de radio devolvía un acierto de caché viejo y
// la pieza se quedaba con el hueco calculado para el radio anterior. Volver a
// la uuid deja la caché fría entre rebuilds (el CSG se recalcula en cada
// rebuildScene: costo conocido y ya triado como no-bloqueante) pero nunca
// miente.
const _meshKey = (mesh, baseMatrix, cutIds) => {
  const m = baseMatrix.elements
  const src = mesh.userData._srcGeo || mesh.geometry // nunca la ya cortada
  return `${mesh.userData.moduleId || mesh.userData.drawnSolidId || 'env'}|${mesh.userData.pieceId || ''}|${src.uuid}|` +
    m.map((n) => Math.round(n * 1000)).join(',') + '|' + cutIds.join(',')
}

// E2b/I1: matriz mundo del mesh en la pose BASE — sin el offset de explotado ni
// la apertura de puertas/cajones. Paredes, piso y sólidos dibujados no se
// animan nunca, así que ahí la pose viva YA es la base.
function baseMatrixWorldOf(mesh, out) {
  const g = mesh._baseGroup
  if (g && g._baseMatrix && g.parent) return out.multiplyMatrices(g.parent.matrixWorld, g._baseMatrix)
  return out.copy(mesh.matrixWorld)
}

// M2: nunca disponer una geometría cortada que siga asignada a una malla viva
// (rebuildScene y la poda de la caché tocan mesh.geometry directamente).
function disposeCutGeo(g, live) {
  if (!g) return
  g.userData._cutCached = false
  if (!live || !live.has(g)) g.dispose()
}
const liveGeometries = () =>
  new Set([...pieceMeshes, ...envStructureMeshes, ...drawnSolidMeshes, ...detachedPieceMeshes].map((m) => m.geometry))

// Un corte "pasante" fijo en CUT_THROUGH_MM (100 m) atraviesa CUALQUIER
// pieza/pared alineada con su normal, sin importar la distancia — un corte
// pensado para una pared terminaba también agujereando otra pared lejana que
// compartía la misma orientación (bug real, 2026-09-16). Acá se detecta QUÉ
// pieza/pared toca el corte (raycast corto a cada lado del plano) y se acota
// la profundidad a esa pieza + margen — si no toca nada, se mantiene el
// comportamiento viejo ('through' = 100 m; spec: sin efecto visible igual).
function boundedThroughDepth(plane) {
  const candidates = [...pieceMeshes, ...envStructureMeshes]
  if (!candidates.length) return 'through'
  const origin = new THREE.Vector3(...plane.origin).multiplyScalar(0.001)
  const normal = new THREE.Vector3(...plane.normal).normalize()
  const PROBE_M = 0.05 // 5cm a cada lado: alcanza de sobra la superficie tocada
  let best = null
  for (const dir of [1, -1]) {
    const rc = new THREE.Raycaster(
      origin.clone().addScaledVector(normal, dir * PROBE_M),
      normal.clone().multiplyScalar(-dir),
      0, PROBE_M * 2
    )
    const hit = rc.intersectObjects(candidates, false)[0]
    if (hit && (!best || hit.distance < best.distance)) best = hit
  }
  if (!best) return 'through'
  const box = new THREE.Box3().setFromObject(best.object)
  const bboxM = { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] }
  return throughDepthForBBox(plane, bboxM)
}

// Huecos "con dueño" (como el Empujar/Tirar de IngeTrazo): un hueco dibujado
// sobre la cara de algo corta SOLO ese objeto (pieza, sólido, pared, piso), no
// todo lo que su prisma toque en el ambiente. La clave identifica la malla y
// sobrevive a los rebuilds (ids del store, no uuids de Three).
function cutTargetKey(obj) {
  const u = obj?.userData || {}
  if (u.drawnSolidId) return `ds:${u.drawnSolidId}`
  if (u.detachedPieceId) return `dp:${u.detachedPieceId}`
  if (u.moduleId) return `pc:${u.moduleId}:${[].concat(u.path ?? '').join('/')}`
  if (u.wallKey) return `wall:${u.wallKey}`
  if (u.isFloor) return 'floor'
  return null
}
// Espesor del objeto a lo largo de la normal del plano del hueco (mm): hasta
// dónde llega un hueco pasante que corta solo a ese objeto.
function hostThicknessMm(obj, plane) {
  if (!obj) return null
  const box = new THREE.Box3().setFromObject(obj)
  const n = plane.normal
  let max = 0
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    const d = (plane.origin[0] - x * 1000) * n[0] + (plane.origin[1] - y * 1000) * n[1] + (plane.origin[2] - z * 1000) * n[2]
    max = Math.max(max, d)
  }
  return max > 0.5 ? max : null
}
function meshForTargetKey(key) {
  if (!key) return null
  return [...pieceMeshes, ...envStructureMeshes, ...drawnSolidMeshes, ...detachedPieceMeshes].find((m) => cutTargetKey(m) === key) || null
}
// El objeto sobre cuya cara está apoyado un plano (sonda corta a los dos lados).
function hostUnderPlane(plane, exclude = null, profile = null) {
  const candidates = [...pieceMeshes, ...envStructureMeshes, ...drawnSolidMeshes, ...detachedPieceMeshes].filter((m) => m !== exclude && !(exclude && m.userData.drawnSolidId && m.userData.drawnSolidId === exclude.userData?.drawnSolidId))
  // Sonda en el centro del perfil (no en el origen: puede caer justo en el
  // borde de otro hueco o fuera de la cara).
  let o = plane.origin
  if (profile?.length) {
    const b = planeBasis(plane.origin, plane.normal, plane.xAxis)
    const cu = profile.reduce((a, q) => a + q[0], 0) / profile.length
    const cv = profile.reduce((a, q) => a + q[1], 0) / profile.length
    o = planeToWorld([cu, cv], b)
  }
  const origin = new THREE.Vector3(...o).multiplyScalar(0.001)
  const normal = new THREE.Vector3(...plane.normal).normalize()
  const PROBE_M = 0.01
  const rc = new THREE.Raycaster(origin.clone().addScaledVector(normal, PROBE_M), normal.clone().negate(), 0, PROBE_M * 3)
  return rc.intersectObjects(candidates, false)[0]?.object || null
}

// I7: ventana de fusión. Devuelve al event loop para que las llamadas que
// vienen en ráfaga (un slider, un arrastre) se pisen entre sí por token.
const _cutIdle = () => new Promise((r) => setTimeout(r, CUT_COALESCE_MS))

// E2b: resta CSG de cada corte a toda malla candidata. NUNCA por frame.
async function applyCuts() {
  const myToken = ++cutsToken
  if (!project.cuts.length) {
    // spec §7: sin cortes, AMBAS cachés vacías (no solo la de geometrías)
    for (const b of cutBrushCache.values()) b.geometry?.dispose()
    cutBrushCache.clear()
    if (cutGeoCache.size) {
      const live = liveGeometries()
      for (const g of cutGeoCache.values()) disposeCutGeo(g, live)
      cutGeoCache.clear()
    }
    return
  }
  // Atajo barato (NO es el mecanismo de corrección — ese es el token de abajo):
  // durante un arrastre ni siquiera vale la pena encolar un timer por frame.
  // Al soltar, cada teardown llama reapplyCutsAfterDrag() → applyCuts().
  if (moveFreeState || moveState || moveCornerState || moveEdgeState || drawnSolidMoveState || dsPushState || dsRotateState ||
      refPlanMoveState || rotateState || push || openingMoveState || openingPushState || gizmoState) return
  // I1: snapshot SÍNCRONO (antes del primer await) de las mallas y de su matriz
  // mundo BASE. Después del await las matrices pueden haberse movido y las
  // mallas pueden ser de otra reconstrucción.
  scene?.updateMatrixWorld(true)
  const snapshot = [...pieceMeshes, ...envStructureMeshes, ...drawnSolidMeshes, ...detachedPieceMeshes]
    .map((mesh) => ({ mesh, base: baseMatrixWorldOf(mesh, new THREE.Matrix4()) }))
  // I7: coalescer. Cualquier fuente que bumpee rev por frame — el slider de
  // radio de esquina del RightPanel, por ejemplo — dispara una applyCuts() por
  // evento sin tocar ningún estado de arrastre del viewer. Solo la última
  // sobrevive al token; las anteriores se caen acá.
  await _cutIdle()
  if (myToken !== cutsToken || viewerDisposed) return
  await ensureCSG()
  if (myToken !== cutsToken || viewerDisposed) return
  if (!CSG || !csgEvaluator) return

  // brushes de corte (cacheados por hash)
  const brushes = new Map() // cutId → { brush, bbox }
  const liveHashes = new Set()
  for (const c of project.cuts) {
    if (!c.plane || !c.profile || c.profile.length < 3) continue
    const h = _cutHash(c)
    liveHashes.add(h)
    let brush = cutBrushCache.get(h)
    if (!brush) {
      const { positions, indices, uvs } = cutPrism(c.plane, c.profile, c.depth)
      if (!positions.length) continue
      const bg = new THREE.BufferGeometry()
      bg.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      bg.setIndex(indices)
      bg.computeVertexNormals()
      // C3: el Evaluator exige que los dos brushes declaren los mismos
      // atributos. Los objetivos son BoxGeometry/ExtrudeGeometry (traen uv);
      // sin uv acá tira "CSG Operations: Attribute uv not available on
      // geometry." y NINGÚN corte llega a verse.
      bg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
      brush = new CSG.Brush(bg)
      brush.updateMatrixWorld()
      cutBrushCache.set(h, brush)
    }
    brushes.set(c.id, { brush, bbox: cutWorldBBox(c.plane, c.profile, c.depth), h })
  }
  // limpiar brushes de cortes borrados/editados
  for (const [h, b] of cutBrushCache) if (!liveHashes.has(h)) { b.geometry?.dispose(); cutBrushCache.delete(h) }

  const _box = new THREE.Box3()
  const _inv = new THREE.Matrix4()
  for (const { mesh, base } of snapshot) {
    const src0 = mesh.userData._srcGeo || mesh.geometry
    if (!src0.boundingBox) src0.computeBoundingBox()
    _box.copy(src0.boundingBox).applyMatrix4(base) // bbox en la MISMA pose base del CSG
    const meshBB = { min: [_box.min.x, _box.min.y, _box.min.z], max: [_box.max.x, _box.max.y, _box.max.z] }
    // "Hacer abertura": el corte tiene el mismo plano+perfil que el dibujo del
    // que salió, así que su propia malla SIEMPRE cae en su propia bbox — sin
    // este guard, un corte pasante se restaría a sí mismo y el dibujo original
    // desaparecería (spec: el dibujo debe quedar intacto).
    const hits = project.cuts.filter((c) => {
      if (!brushes.has(c.id)) return false
      if (!shouldApplyCutToDrawnSolid(c, mesh.userData.drawnSolidId)) return false
      if (c.targets?.length && !c.targets.includes(cutTargetKey(mesh))) return false
      return bboxIntersects(meshBB, brushes.get(c.id).bbox)
    })
    if (!hits.length) { mesh.visible = mesh.userData._srcVisible ?? mesh.visible; continue }

    const key = _meshKey(mesh, base, hits.map((c) => brushes.get(c.id).h))
    if (cutGeoCache.has(key)) {
      if (!mesh.userData._srcGeo) mesh.userData._srcGeo = mesh.geometry
      mesh.geometry = cutGeoCache.get(key)
      mesh.visible = mesh.userData._srcVisible ?? true
      continue
    }
    // guardar la geometría fuente (para restaurar si se borra el corte)
    if (!mesh.userData._srcGeo) mesh.userData._srcGeo = mesh.geometry
    const src = mesh.userData._srcGeo
    const srcClone = src.clone()
    // C3 (mismo motivo, del otro lado): beveledPieceGeometry arma la pieza a
    // mano con position+normal y SIN uv, así que una pieza con corte en ángulo
    // hacía tirar al Evaluator lo mismo que el brush sin uv. Se le agrega un uv
    // en cero SOLO al clon que va al CSG — la malla original no se toca (su
    // material ya lee uv=(0,0) por defecto, así que no cambia nada en pantalla).
    if (!srcClone.getAttribute('uv')) {
      srcClone.setAttribute('uv', new THREE.Float32BufferAttribute(
        new Float32Array(srcClone.attributes.position.count * 2), 2))
    }
    // Hornear `base` en los VÉRTICES en vez de asignarla a brush.matrix: con
    // matrix.copy(base) + matrixAutoUpdate=false, three-bvh-csg fallaba en
    // silencio (0 triángulos restados, ningún error) contra mallas ROTADAS y
    // finas — el caso de CUALQUIER pared izquierda/derecha (rotation_y ±90°),
    // verificado comparando ambos caminos con los mismos datos reales. Horneado
    // en la geometría, el mismo corte sí funciona.
    srcClone.applyMatrix4(base)
    let result = new CSG.Brush(srcClone)
    result.updateMatrixWorld()
    try {
      for (const c of hits) result = csgEvaluator.evaluate(result, brushes.get(c.id).brush, CSG.SUBTRACTION)
    } catch (err) {
      // Un objetivo raro no debe tumbar TODA la pasada (antes el throw subía
      // como unhandled rejection y ningún corte llegaba a aplicarse).
      console.warn('[hueco] CSG falló sobre una malla; queda sin cortar', err)
      mesh.visible = mesh.userData._srcVisible ?? true
      continue
    }
    let cutGeo = result.geometry
    const tri = cutGeo.index ? cutGeo.index.count / 3 : cutGeo.attributes.position.count / 3
    if (tri === 0) { mesh.visible = false; continue }
    // volver a espacio local del mesh (la misma matriz base, no la animada)
    _inv.copy(base).invert()
    cutGeo.applyMatrix4(_inv)
    cutGeo.computeVertexNormals()
    mesh.geometry = cutGeo
    mesh.visible = mesh.userData._srcVisible ?? true // respetar modo Transparente/alambre
    cutGeo.userData._cutCached = true // M2: rebuildScene no debe disponerla
    cutGeoCache.set(key, cutGeo)
  }
  // podar la caché de geometrías (LRU simple: si pasa de 200 entradas, limpiar las viejas)
  if (cutGeoCache.size > 200) {
    const live = liveGeometries()
    const it = cutGeoCache.keys()
    for (let i = 0; i < 50; i++) {
      const k = it.next().value
      if (k === undefined) break
      const g = cutGeoCache.get(k)
      cutGeoCache.delete(k)
      disposeCutGeo(g, live)
    }
  }
}

// C1 (spec §7: "el corte se re-aplica al soltar"). Cada teardown de arrastre
// limpia su variable de estado SIN mutar el store, así que no hay rev++ ni
// rebuildScene: sin esto los huecos desaparecían apenas se movía/rotaba/empujaba
// algo y no volvían hasta una edición ajena. El coalescer de applyCuts() se
// encarga de que esto no dispare CSG de más.
function reapplyCutsAfterDrag() {
  flushPendingMove()
  // Fin de un arrastre de muebles con camino rápido: una sola reconstrucción
  // completa (puertas frenadas por vecinos, huecos, etc.); ya re-aplica cortes.
  if (moduleDragRev && !moduleDragActive()) { moduleDragRev = false; clearSnapGhost(); rebuildScene(); return }
  clearSnapGhost()
  if (project.cuts.length) applyCuts().catch((e) => console.warn('[hueco] applyCuts falló', e))
}

// --- Arrastre fluido de muebles ---
let moduleDragRev = false
function moduleDragActive() {
  return !!((moveState && moveState.active) || moveFreeState || moveCornerState || moveEdgeState ||
    (gizmoState && !gizmoState.solidId && !gizmoState.pieceName) || rotateState)
}
// Reubica cada grupo de módulo según su transform (misma fórmula que
// toRenderObjects: centro del módulo + giro en los 3 ejes). Accesorios, piezas
// sueltas y figuras que viajan en un grupo se reconstruyen (son pocas mallas).
function fastSyncModuleTransforms() {
  if (!modulesGroup) { rebuildScene(); return }
  const byId = new Map(project.modules.map((m) => [m.id, m]))
  const DEG = Math.PI / 180
  for (const g of modulesGroup.children) {
    const m = byId.get(g.userData.moduleId)
    if (!m) continue
    const t = m.transform, p = m.parameters
    g.position.set((t.x + p.width / 2) / 1000, ((t.y || 0) + p.height / 2) / 1000, (t.z + p.depth / 2) / 1000)
    g.rotation.set((t.rotation_x || 0) * DEG, (t.rotation_y || 0) * DEG, (t.rotation_z || 0) * DEG)
  }
  const st = moveFreeState || moveState
  if (st?.group || st?.accessoryId) { try { rebuildAccessories() } catch (err) { console.error(err) } }
  if (st?.group || st?.detachedPieceId) rebuildDetachedPieces()
  if (st?.group?.solids?.length) rebuildDrawnSolids()
  const sel = byId.get(project.selectedModuleId)
  if (gizmoGroup && sel) {
    gizmoGroup.position.set((sel.transform.x + sel.parameters.width / 2) / 1000, ((sel.transform.y || 0) + sel.parameters.height / 2) / 1000, (sel.transform.z + sel.parameters.depth / 2) / 1000)
  }
  if (moveHandlesGroup) moveHandlesGroup.visible = false
}
// Los pointermove de un arrastre se juntan y se procesan una vez por cuadro
// (requestAnimationFrame): el mouse puede mandar 120–1000 eventos/s y cada uno
// calculaba imanes y colisiones contra todos los muebles.
let pendingMoveEvent = null
let pendingMoveRaf = 0
function queuePointerMove(e) {
  if (!moduleDragActive() || aimState) { onPointerMove(e); return }
  pendingMoveEvent = e
  if (!pendingMoveRaf) {
    pendingMoveRaf = requestAnimationFrame(() => {
      pendingMoveRaf = 0
      const ev = pendingMoveEvent
      pendingMoveEvent = null
      if (ev) onPointerMove(ev)
    })
  }
}
// Al soltar: se aplica el último movimiento pendiente (si no, el mueble queda
// unos px antes de donde se soltó).
function flushPendingMove(run = false) {
  if (!pendingMoveRaf) return
  cancelAnimationFrame(pendingMoveRaf)
  pendingMoveRaf = 0
  const ev = pendingMoveEvent
  pendingMoveEvent = null
  if (run && ev) onPointerMove(ev)
}

// --- Croquis (E1): máquina de puntero línea/rectángulo + push-pull ---
const SKETCH_TOL_PX = 12
const SKETCH_NEUTRAL = 0x1e88e5

// Ejes mundiales +X/+Z/+Y proyectados a la base del plano (se descartan los
// ~paralelos a la normal) + 'parallel' (dirección del último segmento confirmado).
function sketchAxes() {
  const b = sketchState.basis
  const out = []
  const worldAxes = [['x', [1, 0, 0]], ['z', [0, 0, 1]], ['y', [0, 1, 0]]]
  for (const [key, w] of worldAxes) {
    const u = w[0] * b.xAxis[0] + w[1] * b.xAxis[1] + w[2] * b.xAxis[2]
    const v = w[0] * b.yAxis[0] + w[1] * b.yAxis[1] + w[2] * b.yAxis[2]
    const L = Math.hypot(u, v)
    if (L > 0.05) out.push({ key, dirUV: [u / L, v / L] })
  }
  const vs = sketchState.verts
  if (vs.length >= 2) {
    const a = vs[vs.length - 2]; const c = vs[vs.length - 1]
    const d = [c[0] - a[0], c[1] - a[1]]; const L = Math.hypot(d[0], d[1])
    if (L > 1e-6) out.push({ key: 'parallel', dirUV: [d[0] / L, d[1] / L] })
  }
  return out
}

// null = gris neutro (sin bloqueo) para que los tres colores de eje resalten,
// sobre todo el azul del eje Y en croquis de pared. SKETCH_NEUTRAL sigue azul
// para el contorno del rectángulo y el ghost del extrude.
const AXIS_COLORS = { x: 0xd11a2a, z: 0x1a9a3a, y: 0x2563eb, parallel: GUIDE_COLOR, null: 0x8a8a8a }

const norm2 = ([x, y]) => { const L = Math.hypot(x, y) || 1; return [x / L, y / L] }

// Reaplica axisLock con el largo tipeado vigente sobre el último _curUV y
// redibuja, para que el segmento elástico + etiqueta salten al valor tipeado
// sin esperar al próximo movimiento del puntero.
function sketchReflowTyped() {
  if (sketchState.phase === 'draw' && sketchState.mode === 'line' &&
      sketchState.verts.length && sketchState._curUV) {
    const from = sketchState.verts[sketchState.verts.length - 1]
    const lockLen = sketchState.typed ? parseFloat(sketchState.typed.replace(',', '.')) : null
    const r = axisLock(from, sketchState._curUV, sketchAxes(), {
      forcedKey: sketchState.lockKey, tolDeg: 3, lockLen: Number.isFinite(lockLen) ? lockLen : null,
    })
    sketchState._curUV = r.uv
    sketchState._lockKey = r.key
  }
  redrawSketchPreview(sketchState._curUV, null, sketchState._lockKey)
}

// Plano candidato bajo el puntero: cara raycasteada (piezas, ambiente, sólidos
// dibujados) o el piso y=0. Devuelve { origin(mm), normal, xAxis(hint) }.
function sketchPlaneUnderPointer() {
  const hit = raycaster.intersectObjects([...pieceMeshes, ...envStructureMeshes, ...drawnSolidMeshes], false)[0]
  if (hit && hit.face) {
    const nWorld = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize()
    const hint = Math.abs(nWorld.y) > 0.999 ? [1, 0, 0] : [0, 1, 0]
    return {
      origin: [hit.point.x * 1000, hit.point.y * 1000, hit.point.z * 1000],
      normal: [nWorld.x, nWorld.y, nWorld.z],
      xAxis: hint,
      obj: hit.object,
    }
  }
  const gp = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const v = new THREE.Vector3()
  if (raycaster.ray.intersectPlane(gp, v)) {
    return { origin: [v.x * 1000, 0, v.z * 1000], normal: [0, 1, 0], xAxis: [1, 0, 0] }
  }
  return null
}

// Punto UV sobre el plano fijo de sketchState, ya pasado por snapPoint. Ajuste
// (Self-Review): además de los vértices ya trazados, imanta a esquinas/aristas
// de la cara bajo el puntero que caen (~2 mm) sobre el plano del croquis.
// Las guías también sirven para dibujar con el lápiz: los puntos donde cruzan el plano del croquis y
// las guías que yacen en él (imán a punto / a la línea) se suman a los candidatos del croquis.
function addGuideSketchCandidates(cands, b) {
  if (!project.guides.length) return
  const g = guidesOnPlane(project.guides, b.origin, b.normal)
  for (const p of g.points) cands.points.push(worldToPlane(p, b))
  const FAR = 30000
  for (const l of g.lines) {
    const a = worldToPlane([l.origin[0] - l.dir[0] * FAR, l.origin[1] - l.dir[1] * FAR, l.origin[2] - l.dir[2] * FAR], b)
    const c = worldToPlane([l.origin[0] + l.dir[0] * FAR, l.origin[1] + l.dir[1] * FAR, l.origin[2] + l.dir[2] * FAR], b)
    cands.edges.push([a, c])
  }
}

function sketchPointUV() {
  const b = sketchState.basis
  const o = new THREE.Vector3(b.origin[0] / 1000, b.origin[1] / 1000, b.origin[2] / 1000)
  const n = new THREE.Vector3(...b.normal)
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, o)
  const v = new THREE.Vector3()
  if (!raycaster.ray.intersectPlane(plane, v)) return null
  const rawUV = worldToPlane([v.x * 1000, v.y * 1000, v.z * 1000], b)
  const g = project.sketchGrid
  // screenScale (pase P) devuelve METROS a `px` de pantalla sobre `v`; *1000 → mm.
  const radiusMm = screenScale(v, SKETCH_TOL_PX) * 1000
  const cands = { points: sketchState.verts.slice(), midpoints: [], edges: [] }
  addGuideSketchCandidates(cands, b)
  const faceHit = raycaster.intersectObjects([...pieceMeshes, ...envStructureMeshes, ...drawnSolidMeshes], false)[0]
  if (faceHit) {
    const fc = snapCandidatesForHit(faceHit.object) // { points, midpoints, edges } world (m)
    if (fc) {
      const oMm = new THREE.Vector3(...b.origin)
      const onPlane = (pMm) => Math.abs(n.dot(new THREE.Vector3(...pMm).sub(oMm))) <= 2 // mm
      const toMm = (p) => [p[0] * 1000, p[1] * 1000, p[2] * 1000]
      for (const p of [...(fc.points || []), ...(fc.midpoints || [])]) {
        const pm = toMm(p)
        if (onPlane(pm)) cands.points.push(worldToPlane(pm, b))
      }
      for (const [p, q] of (fc.edges || [])) {
        const pm = toMm(p), qm = toMm(q)
        if (onPlane(pm) && onPlane(qm)) cands.edges.push([worldToPlane(pm, b), worldToPlane(qm, b)])
      }
    }
  }
  return snapPoint(rawUV, cands, { gridMm: g.mm, gridOn: g.on, radiusMm }, b)
}

// Umbral en mm para "cerrar el perfil" tocando el primer vértice: ~SKETCH_TOL_PX
// px convertidos a mundo sobre ese vértice.
function closeThresholdMm() {
  if (!sketchState || !sketchState.verts.length) return 0
  const w = planeToWorld(sketchState.verts[0], sketchState.basis)
  const v3 = new THREE.Vector3(w[0] / 1000, w[1] / 1000, w[2] / 1000)
  return screenScale(v3, SKETCH_TOL_PX) * 1000
}

// suavizado 0 = sin inercia; 0.9 = mucha (dampingFactor 0.1, el valor viejo)
function applyCameraSettings() {
  if (!controls) return
  const c = settings.camera
  controls.rotateSpeed = c.rotateSpeed
  controls.zoomSpeed = c.zoomSpeed
  controls.panSpeed = c.panSpeed
  controls.enableDamping = c.smoothing > 0
  controls.dampingFactor = Math.max(0.1, 1 - c.smoothing)
}

// Bloquea SOLO órbita y pan durante un arrastre de herramienta (croquis, mover
// sólido/plano); el zoom con la rueda sigue vivo (como SketchUp).
function lockControlsForDrag() { if (controls) { controls.enableRotate = false; controls.enablePan = false } }
function unlockControlsForDrag() { if (controls) { controls.enableRotate = true; controls.enablePan = true } }

function sketchClear() {
  if (sketchPreviewGroup) {
    scene.remove(sketchPreviewGroup)
    sketchPreviewGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
    sketchPreviewGroup = null
  }
  if (sketchLabel) { scene.remove(sketchLabel); sketchLabel.element.remove(); sketchLabel = null }
  if (sketchLabel2) { scene.remove(sketchLabel2); sketchLabel2.element.remove(); sketchLabel2 = null }
  clearSketchHover()
  sketchState = null
  unlockControlsForDrag()
}

// E1 (item A): quita el glifo de hover previo al primer click.
function clearSketchHover() {
  if (!sketchHoverGroup) return
  scene.remove(sketchHoverGroup)
  sketchHoverGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
  sketchHoverGroup = null
}

// E1 (item B): glifo de snap según el tipo devuelto por snapPoint. Pequeño,
// GUIDE_COLOR, siempre visible (depthTest:false, renderOrder 999) y escalado a
// pantalla por animate() vía userData.scalable. Se usa en el preview y en el hover.
function makeSnapMarker(kind) {
  const mat = () => new THREE.MeshBasicMaterial({ color: GUIDE_COLOR, depthTest: false })
  let obj
  if (kind === 'endpoint') {
    obj = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6), mat()) // cuadrado
  } else if (kind === 'midpoint') {
    obj = new THREE.Group() // una X (dos barras cruzadas)
    const a = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.7, 0.7), mat()); a.rotation.z = Math.PI / 4
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.7, 0.7), mat()); b.rotation.z = -Math.PI / 4
    obj.add(a, b)
  } else if (kind === 'edge') {
    obj = new THREE.Mesh(new THREE.OctahedronGeometry(1.3), mat()) // rombo
  } else {
    obj = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), mat()) // grid / free / null
  }
  obj.traverse((o) => { o.renderOrder = 999 })
  obj.userData.scalable = true
  return obj
}

function sketchCommitSolid(profileUV, heightMm) {
  const b = sketchState.basis
  const id = project.addDrawnSolid({
    plane: { origin: b.origin, normal: b.normal, xAxis: b.xAxis },
    profile: ensureCCW(profileUV.map((p) => [Math.round(p[0]), Math.round(p[1])])),
    height: Math.max(1, Math.round(heightMm)),
    ...(sketchState.host ? { host: sketchState.host } : {}),
  })
  // Igual que los otros dos caminos de selección de sólido (tap corto y agarre
  // con Mover): apagar el módulo seleccionado, si no el panel del sólido no
  // aparece (DrawnSolidPanel v-if exige !selectedModuleId).
  project.selectModule(null)
  project.selectDrawnSolid(id)
  sketchClear()
}

// Confirma un hueco dibujado (herramienta Hueco, o Empujar hacia adentro con el
// lápiz). Si se dibujó sobre la cara de algo, corta SOLO ese objeto; "pasante"
// atraviesa justo su espesor. Sin dueño (en el aire), el corte de siempre.
function sketchCommitHole(depthVal) {
  const b = sketchState.basis
  const plane = { origin: b.origin, normal: b.normal, xAxis: b.xAxis }
  const host = sketchState.host
  const hostObj = (sketchState.hostObj?.parent ? sketchState.hostObj : null) || meshForTargetKey(host)
  const thick = host ? hostThicknessMm(hostObj, plane) : null
  let depth
  if (depthVal === 'through') depth = thick ? Math.round(thick + 2) : boundedThroughDepth(plane)
  else {
    depth = Math.max(1, Math.round(depthVal))
    if (thick && depth >= thick - 0.5) depth = Math.round(thick + 2)
  }
  const id = project.addCut({
    plane,
    profile: ensureCCW(sketchState.pendingProfile.map((p) => [Math.round(p[0]), Math.round(p[1])])),
    depth,
    ...(host ? { targets: [host] } : {})
  })
  project.selectModule(null); project.selectDrawnSolid(null); project.selectCut(id)
  sketchClear()
  return id
}

function setSketchLabel(text, pos) {
  if (!sketchLabel) {
    const el = document.createElement('div')
    el.className = 'ruler-label'
    sketchLabel = new CSS2DObject(el)
    scene.add(sketchLabel)
  }
  sketchLabel.element.textContent = text
  sketchLabel.position.copy(pos)
}

// E1 (item C): 2ª etiqueta efímera, para el par ancho×alto del rectángulo.
function setSketchLabel2(text, pos) {
  if (!sketchLabel2) {
    const el = document.createElement('div')
    el.className = 'ruler-label'
    sketchLabel2 = new CSS2DObject(el)
    scene.add(sketchLabel2)
  }
  sketchLabel2.element.textContent = text
  sketchLabel2.position.copy(pos)
}

function redrawSketchPreview(curUV, curKind, lockKey) {
  if (!sketchState) return
  if (sketchPreviewGroup) {
    scene.remove(sketchPreviewGroup)
    sketchPreviewGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
  }
  sketchPreviewGroup = new THREE.Group()
  const b = sketchState.basis
  const toW = (uv) => { const w = planeToWorld(uv, b); return new THREE.Vector3(w[0] / 1000, w[1] / 1000, w[2] / 1000) }

  if (sketchState.phase === 'draw') {
    // En rect, tras la 1ª esquina el preview es el rectángulo elástico (no la
    // diagonal c0→cursor); en line es la polilínea de vértices + cursor.
    const rectDraw = sketchState.mode === 'rect' && sketchState.verts.length === 1 && curUV
    const shapeDraw = (sketchState.mode === 'circle' || sketchState.mode === 'polygon') && sketchState.verts.length === 1 && curUV
    const arcDraw = sketchState.mode === 'arc' && sketchState.verts.length === 2 && curUV
    let pts
    if (rectDraw) {
      pts = rectProfile(sketchState.verts[0], curUV).map(toW)
      pts.push(pts[0])
    } else if (shapeDraw) {
      const sh = project.sketchShape
      const prof = sketchState.mode === 'circle'
        ? circleProfile(sketchState.verts[0], curUV, sh.circleSegments)
        : polygonProfile(sketchState.verts[0], curUV, sh.polygonSides)
      pts = prof.map(toW)
      if (pts.length) pts.push(pts[0])
    } else if (arcDraw) {
      const prof = arcSegmentProfile(sketchState.verts[0], sketchState.verts[1], curUV, project.sketchShape.circleSegments)
      pts = prof.map(toW) // abierto A..B; la cuerda se dibuja aparte abajo
    } else {
      pts = sketchState.verts.map(toW)
      if (curUV) pts.push(toW(curUV))
    }
    if (pts.length >= 2) {
      const g = new THREE.BufferGeometry().setFromPoints(pts)
      // El segmento elástico del lápiz Línea se colorea según el eje bloqueado;
      // el contorno elástico del rectángulo mantiene el neutro.
      const col = (rectDraw || arcDraw) ? SKETCH_NEUTRAL : AXIS_COLORS[lockKey ?? 'null']
      sketchPreviewGroup.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: col })))
    }
    if (curUV) {
      const mk = makeSnapMarker(curKind)
      mk.position.copy(toW(curUV))
      sketchPreviewGroup.add(mk)
    }
    if (rectDraw) {
      // Dos etiquetas: ancho sobre el medio de la arista inferior, alto sobre la izquierda.
      const a = sketchState.verts[0]
      const w = Math.round(Math.abs(curUV[0] - a[0]))
      const h = Math.round(Math.abs(curUV[1] - a[1]))
      const uMid = (a[0] + curUV[0]) / 2
      const vMid = (a[1] + curUV[1]) / 2
      const uLeft = Math.min(a[0], curUV[0])
      const vBot = Math.min(a[1], curUV[1])
      setSketchLabel(`${w} mm`, toW([uMid, vBot]))
      setSketchLabel2(`${h} mm`, toW([uLeft, vMid]))
    } else if (shapeDraw) {
      const c = sketchState.verts[0]
      const r = Math.round(Math.hypot(curUV[0] - c[0], curUV[1] - c[1]))
      setSketchLabel(`r ${r} mm`, toW(curUV))
    } else if (arcDraw) {
      const [A, B] = sketchState.verts
      const mu = curUV[0] - (A[0] + B[0]) / 2
      const mv = curUV[1] - (A[1] + B[1]) / 2
      const chord = [B[0] - A[0], B[1] - A[1]]
      const cl = Math.hypot(chord[0], chord[1]) || 1
      const bulge = Math.round(Math.abs((mu * -chord[1] + mv * chord[0]) / cl))
      setSketchLabel(`↕ ${bulge} mm`, toW(curUV))
      // cuerda punteada B->A
      const cg = new THREE.BufferGeometry().setFromPoints([toW(B), toW(A)])
      const cm = new THREE.LineDashedMaterial({ color: SKETCH_NEUTRAL, dashSize: 0.03, gapSize: 0.02, transparent: true, opacity: 0.7 })
      const cLine = new THREE.Line(cg, cm); cLine.computeLineDistances()
      sketchPreviewGroup.add(cLine)
    } else if (sketchState.verts.length && curUV) {
      const a = sketchState.verts[sketchState.verts.length - 1]
      const d = Math.round(Math.hypot(curUV[0] - a[0], curUV[1] - a[1]))
      setSketchLabel(`${d} mm`, toW(a).clone().add(toW(curUV)).multiplyScalar(0.5))
      if (sketchLabel2) sketchLabel2.element.textContent = ''
    } else {
      // Sin segmento en curso (Backspace, o ray paralelo al plano): no dejar la
      // última medida flotando en el aire hasta sketchClear().
      if (sketchLabel) sketchLabel.element.textContent = ''
      if (sketchLabel2) sketchLabel2.element.textContent = ''
    }
  } else if (sketchState.phase === 'depth') {
    // E2b: ghost sustractivo rojizo del prisma de corte
    if (sketchLabel2) sketchLabel2.element.textContent = ''
    const face = sketchState.pendingProfile.map(toW)
    const g = new THREE.BufferGeometry().setFromPoints([...face, face[0]])
    sketchPreviewGroup.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xd11a2a })))
    const through = project.holeThrough
    // I5: el ghost es DIBUJO, no brush — con 'through' (100 m) la cámara queda
    // adentro de la caja translúcida y tiñe todo el viewport. El corte real
    // sigue usando c.depth en applyCuts().
    const depthMm = (through || sketchState.depth === 'through')
      ? CUT_DISPLAY_DEPTH_MM
      : (sketchState.depth || project.holeDepth)
    const { positions, indices, uvs } = cutPrism(
      { origin: b.origin, normal: b.normal, xAxis: b.xAxis },
      sketchState.pendingProfile, depthMm)
    if (positions.length) {
      const pg = new THREE.BufferGeometry()
      pg.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      pg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)) // C3: consistencia con el brush
      pg.setIndex(indices)
      const ghost = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0xd11a2a, transparent: true, opacity: 0.20, depthWrite: false }))
      sketchPreviewGroup.add(ghost)
    }
    const c = face.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / face.length)
    setSketchLabel(through ? 'pasante' : `-${Math.round(typeof sketchState.depth === 'number' ? sketchState.depth : project.holeDepth)} mm`, c)
  } else if (sketchState.phase === 'extrude' && sketchState.height < 0) {
    // Empujando hacia adentro: el mismo fantasma rojo de la herramienta Hueco.
    if (sketchLabel2) sketchLabel2.element.textContent = ''
    const face = sketchState.pendingProfile.map(toW)
    const g = new THREE.BufferGeometry().setFromPoints([...face, face[0]])
    sketchPreviewGroup.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xd11a2a })))
    const d = -sketchState.height
    const { positions, indices } = cutPrism({ origin: b.origin, normal: b.normal, xAxis: b.xAxis }, sketchState.pendingProfile, d)
    if (positions.length) {
      const pg = new THREE.BufferGeometry()
      pg.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      pg.setIndex(indices)
      sketchPreviewGroup.add(new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0xd11a2a, transparent: true, opacity: 0.25, depthWrite: false, depthTest: false })))
    }
    const c = face.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / face.length)
    const through = sketchState.hostThick && d >= sketchState.hostThick - 0.5
    setSketchLabel(through ? `hueco pasante · ${Math.round(d)} mm` : `hueco ${Math.round(d)} mm`, c)
  } else if (sketchState.phase === 'extrude') {
    if (sketchLabel2) sketchLabel2.element.textContent = ''
    const face = sketchState.pendingProfile.map(toW)
    const g = new THREE.BufferGeometry().setFromPoints([...face, face[0]])
    sketchPreviewGroup.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: SKETCH_NEUTRAL })))
    const shape = new THREE.Shape(sketchState.pendingProfile.map(([u, v]) => new THREE.Vector2(u / 1000, v / 1000)))
    const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1, sketchState.height) / 1000, bevelEnabled: false })
    const m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(...b.xAxis), new THREE.Vector3(...b.yAxis), new THREE.Vector3(...b.normal))
    m.setPosition(b.origin[0] / 1000, b.origin[1] / 1000, b.origin[2] / 1000)
    const ghost = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: SKETCH_NEUTRAL, transparent: true, opacity: 0.25, depthWrite: false }))
    ghost.applyMatrix4(m)
    sketchPreviewGroup.add(ghost)
    const c = face.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / face.length)
    setSketchLabel(`${Math.round(sketchState.height)} mm`, c)
  }
  scene.add(sketchPreviewGroup)
}

// Plano de referencia (sub-proyecto C): un quad texturizado en y=0.002,
// solo-lectura — NO se agrega a pieceMeshes ni a ningún array de raycast, no
// es seleccionable. Tamaño/posición desde project.refPlan.calib; el raster se
// trae de Dexie una sola vez y se cachea (refPlanDataURL/refPlanTexture).
async function rebuildRefPlan() {
  const rp = project.refPlan
  // desmontar si no corresponde (sin refPlan, oculto o sin calibración)
  if (!rp || !rp.visible || !rp.calib) {
    if (refPlanGroup) {
      scene.remove(refPlanGroup)
      refPlanGroup.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.() })
      refPlanGroup = null
      refPlanMesh = null
      refPlanBorder = null
    }
    return
  }
  // Guarda de reentrancia: apply() dispara rev->rebuildScene->rebuildRefPlan()
  // y el watch(project.refPlan) en el mismo tick; ambos pasarían el chequeo
  // refPlanDataURL === null, harían await loadRefPlan y cada uno scene.add(un
  // grupo) -> mesh duplicado + fuga de GPU. El teardown de arriba es síncrono
  // y reentrante-seguro, queda afuera.
  if (refPlanBuilding) return
  refPlanBuilding = true
  try {
    const c = rp.calib
    const wM = c.imgW / c.pxPerMm / 1000
    // reconstruir si cambió el calib (nuevo plano / otro proyecto): el grupo
    // cacheado ya no sirve y hay que recargar el raster correcto de Dexie.
    if (refPlanGroup && Math.abs(refPlanGroup.userData.wM - wM) > 1e-6) {
      scene.remove(refPlanGroup)
      refPlanGroup.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.() })
      refPlanGroup = null
      refPlanMesh = null
      refPlanBorder = null
      refPlanDataURL = null
      refPlanTexture = null
    }
    // traer el raster de Dexie una sola vez
    if (refPlanDataURL === null) {
      refPlanDataURL = await loadRefPlan('current')
      if (!refPlanDataURL) {
        // blob perdido (otro dispositivo / cache limpiada): autolimpiar
        project.clearRefPlan()
        return
      }
      refPlanTexture = new THREE.TextureLoader().load(refPlanDataURL)
      refPlanTexture.colorSpace = THREE.SRGBColorSpace
    }
    // solo cambió opacidad -> no reconstruir la geometría (pero sí re-aplicar transform)
    if (refPlanGroup) {
      refPlanGroup.children[0].material.opacity = rp.opacity
      applyRefPlanTransform()
      return
    }
    const hM = c.imgH / c.pxPerMm / 1000
    const geo = new THREE.PlaneGeometry(wM, hM)
    const mat = new THREE.MeshBasicMaterial({ map: refPlanTexture, transparent: true, opacity: rp.opacity, depthWrite: false })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.rotation.x = -Math.PI / 2
    // centro de la imagen en mundo (mm -> m). El flipY por defecto de la textura
    // + la convención "+Z de mundo = Y de imagen hacia abajo" de pixelToWorld ya
    // dejan el raster derecho y sin espejar; no hace falta invertir nada.
    const [cxMm, czMm] = pixelToWorld(c.imgW / 2, c.imgH / 2, c)
    mesh.position.set(cxMm / 1000, 0.002, czMm / 1000)
    mesh.renderOrder = -0.5 // arriba del ground (-1), debajo de todo lo demás
    // Borde de selección: hijo del mesh -> hereda su transform (rot + escala).
    const border = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: GUIDE_COLOR })
    )
    border.renderOrder = 1
    border.visible = !!project.selectedRefPlan
    mesh.add(border)
    refPlanMesh = mesh
    refPlanBorder = border
    refPlanGroup = new THREE.Group()
    refPlanGroup.userData = { wM }
    refPlanGroup.add(mesh)
    scene.add(refPlanGroup)
    applyRefPlanTransform()
  } finally {
    refPlanBuilding = false
  }
}

// Plano de referencia (C): aplica project.refPlan.transform (offset mm + escala)
// sobre el quad ya construido. El centro base sale de la calibración; el offset
// se suma en mm de mundo.
function applyRefPlanTransform() {
  if (!refPlanMesh) return
  const t = project.refPlan?.transform || { x: 0, y: 0, z: 0, scale: 1 }
  const c = project.refPlan?.calib
  if (!c) return
  const [cxMm, czMm] = pixelToWorld(c.imgW / 2, c.imgH / 2, c)
  refPlanMesh.position.set((cxMm + (t.x || 0)) / 1000, 0.002 + (t.y || 0) / 1000, (czMm + (t.z || 0)) / 1000)
  refPlanMesh.scale.setScalar(t.scale || 1)
}

// Centra suavemente la cámara sobre el módulo/accesorio seleccionado, sin
// cambiar el ángulo/distancia de vista (solo desplaza cámara + target en paralelo).
let prevModuleCount = 0
let prevAccessoryCount = 0
function frameOnSelected() {
  if (!camera || !controls) return
  let targetPos = null
  if (project.selectedModuleId && modulesGroup) {
    const modGroup = modulesGroup.children.find((g) => g.userData.moduleId === project.selectedModuleId)
    if (modGroup) targetPos = modGroup.position.clone()
  } else if (project.selectedAccessoryId) {
    const mesh = accessoryMeshes.find((m) => m.userData.accessoryId === project.selectedAccessoryId)
    if (mesh) targetPos = mesh.position.clone()
  }
  if (!targetPos) return
  const offset = camera.position.clone().sub(controls.target)
  const newCamPos = targetPos.clone().add(offset)
  gsap.to(controls.target, { x: targetPos.x, y: targetPos.y, z: targetPos.z, duration: 0.5, onUpdate: () => controls.update() })
  gsap.to(camera.position, { x: newCamPos.x, y: newCamPos.y, z: newCamPos.z, duration: 0.5 })
}

// --- Control de cámara externo: cubo de navegación + cluster (Task 8) ---
// Vector unitario cámara→target; lo consume NavCube para orientarse. Se
// mantiene al día desde el listener 'change' de OrbitControls (que también
// dispara durante las animaciones gsap, vía controls.update()).
const cameraDir = ref([1, 1, 1])
function updateCameraDir() {
  if (!camera || !controls) return
  const d = camera.position.clone().sub(controls.target)
  const len = d.length() || 1
  cameraDir.value = [d.x / len, d.y / len, d.z / len]
  applyRoofVisibility()
}

// Visibilidad del techo/cielorraso (D): respeta project.roofView.show y se
// auto-oculta en vista cenital (cameraDir es cámara->target; si la cámara está
// bien arriba, cameraDir[1] es grande). Compartido por updateCameraDir (listener
// 'change' de OrbitControls) y rebuildEnvironment (para no "reaparecer" tras un
// rebuild disparado con la cámara ya en cenital).
function applyRoofVisibility() {
  if (roofGroup) roofGroup.visible = project.roofView.show && cameraDir.value[1] <= 0.6
}

// Anima cámara + target con gsap (mismo patrón que frameOnSelected). Si viene
// `up`, se aplica antes para poder llegar a vistas cenital/inferior.
function animateCameraTo({ position, target, up }) {
  if (!camera || !controls) return
  // Si no viene `up`, se vuelve al horizonte por defecto [0,1,0] con la misma
  // animación (zoomExtents / zoomToObject omiten `up` y deben enderezar la
  // cámara si venía de una cara cenital/inferior del cubo).
  const upTarget = up || [0, 1, 0]
  gsap.to(camera.up, {
    x: upTarget[0], y: upTarget[1], z: upTarget[2],
    duration: 0.5, onUpdate: () => controls.update()
  })
  gsap.to(camera.position, {
    x: position[0], y: position[1], z: position[2],
    duration: 0.5, onUpdate: () => controls.update()
  })
  gsap.to(controls.target, {
    x: target[0], y: target[1], z: target[2],
    duration: 0.5, onUpdate: () => controls.update()
  })
}

// Encuadra todo el contenido: bounding box de módulos + ambiente + accesorios
// (se excluyen grilla, ejes, gizmos y tiradores porque no están en esos grupos).
function zoomExtents() {
  if (!camera || !controls || !container.value) return
  const box = new THREE.Box3()
  for (const g of [modulesGroup, envGroup, accessoriesGroup]) {
    if (g) box.expandByObject(g)
  }
  if (box.isEmpty()) return
  const dir = camera.position.clone().sub(controls.target)
  const fit = fitCameraToBox(
    { min: box.min.toArray(), max: box.max.toArray() },
    {
      fovDeg: camera.fov,
      aspect: container.value.clientWidth / container.value.clientHeight,
      dir: dir.toArray()
    }
  )
  animateCameraTo(fit)
}

// Vista de frente (al abrir un proyecto): cámara de frente a los muebles,
// encuadrándolos completos, sin tener que alejar a mano. Encuadra los muebles
// (no la habitación entera) y, si hay ambiente, deja la cámara dentro de la
// habitación para que la pared de enfrente no tape la vista.
function frontView({ animate = false } = {}) {
  if (!camera || !controls || !container.value) return
  const box = new THREE.Box3()
  for (const g of [modulesGroup, accessoriesGroup]) if (g) box.expandByObject(g)
  if (box.isEmpty() && envGroup) box.expandByObject(envGroup)
  if (box.isEmpty()) return
  const fit = fitCameraToBox(
    { min: box.min.toArray(), max: box.max.toArray() },
    // De frente pero un poco desde arriba (~25°): con la cámara a ras del piso
    // el arrastre quedaba "de canto" (dragDelta solo deja mover de costado) y
    // en tablet no había forma de acercar un mueble a la pared del fondo.
    { fovDeg: camera.fov, aspect: container.value.clientWidth / container.value.clientHeight, dir: [0, 0.47, 1] }
  )
  const env = project.current.environments?.[0]
  const roomFrontZ = env?.dimensions?.width ? env.dimensions.width / 1000 - 0.05 : null
  if (roomFrontZ && box.max.z < roomFrontZ && fit.position[2] > roomFrontZ) fit.position[2] = roomFrontZ
  if (animate) { animateCameraTo(fit); return }
  camera.up.set(0, 1, 0)
  camera.position.set(...fit.position)
  controls.target.set(...fit.target)
  controls.update()
  markViewerActive()
}

// Encuadra UN objeto de la escena (doble-tap táctil, Task 9). Mismo patrón que
// zoomExtents pero con la Box3 de ese objeto.
function zoomToObject(object) {
  if (!object || !camera || !controls || !container.value) return
  const box = new THREE.Box3().setFromObject(object)
  if (box.isEmpty()) return
  const dir = camera.position.clone().sub(controls.target)
  const fit = fitCameraToBox(
    { min: box.min.toArray(), max: box.max.toArray() },
    {
      fovDeg: camera.fov,
      aspect: container.value.clientWidth / container.value.clientHeight,
      dir: dir.toArray()
    }
  )
  animateCameraTo(fit)
}

// Raycast liviano para el composable de gestos (Task 9): qué hay bajo el
// puntero — piezas + accesorios + aberturas. Es un subconjunto de lo que
// raycastea onPointerUp (no incluye espacios vacíos, piso/paredes del ambiente
// ni cotas); alcanza para elegir el objetivo del doble-tap.
function pickAt(e) {
  if (!camera) return null
  setPointerFromEvent(e)
  raycaster.setFromCamera(pointer, camera)
  const hit = raycaster.intersectObjects(
    [...pieceMeshes, ...accessoryMeshes, ...envOpeningMeshes],
    false
  )[0]
  return hit ? { object: hit.object, point: hit.point.clone() } : null
}

// Paneo por 3 dedos (Task 9): desplaza cámara + objetivo en el plano de la
// pantalla, misma fórmula que OrbitControls / sidePan (para igualar el "feel").
function panScreen(dxPx, dyPx) {
  if (!camera || !controls) return
  const offset = camera.position.clone().sub(controls.target)
  const targetDistance = offset.length() * Math.tan((camera.fov / 2) * Math.PI / 180)
  const h = renderer.domElement.clientHeight || 1
  const panX = (2 * dxPx * targetDistance) / h
  const panY = (2 * dyPx * targetDistance) / h
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0)
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1)
  const delta = right.multiplyScalar(-panX).add(up.multiplyScalar(panY))
  camera.position.add(delta)
  controls.target.add(delta)
}

// Plano de sección (B3): THREE.Plane vivo derivado de project.section, o null.
let sectionClipPlane = null
function rebuildSectionPlane() {
  const s = project.section
  if (!s || !s.active) { sectionClipPlane = null; return }
  const { normal, constant } = sectionPlaneParams(s.axis, s.offset, s.flipped)
  sectionClipPlane = new THREE.Plane(new THREE.Vector3(normal[0], normal[1], normal[2]), constant)
}
// Aplica (o quita) el plano de recorte sobre todos los materiales de pieza.
function applySectionClipping() {
  rebuildSectionPlane()
  const planes = sectionClipPlane ? [sectionClipPlane] : []
  for (const mesh of pieceMeshes) {
    if (mesh.material) {
      mesh.material.clippingPlanes = planes
      mesh.material.needsUpdate = true
    }
  }
}

// Dolly táctil de la herramienta Zoom (B1): reescala la distancia
// cámara↔target según el arrastre vertical de 1 dedo. En desktop el dolly
// por arrastre ya lo hace OrbitControls nativamente (mouseButtons.LEFT =
// THREE.MOUSE.DOLLY, ver watch de project.tool en la Task 4) — esta función
// es solo para touch, que no tiene un modo de dolly de 1 dedo nativo.
function applyZoomDolly(dyPx) {
  if (!camera || !controls) return
  const offset = camera.position.clone().sub(controls.target)
  offset.multiplyScalar(zoomDollyFactor(dyPx))
  camera.position.copy(controls.target).add(offset)
  controls.update()
}

function getCameraDistance() {
  return (camera && controls) ? camera.position.distanceTo(controls.target) : 4
}
function getTarget() {
  return controls ? controls.target.toArray() : [0, 0, 0]
}

// Cache de texturas cargadas por el usuario (dataURL → THREE.Texture)
const texCache = new Map()
// repeatX/repeatY opcionales: para el piso, la imagen se tesela a una escala
// física (cada texture_size_mm) — se cachea aparte por repetición para no
// mutar la instancia compartida con las texturas de módulo.
function getTexture(dataURL, repeatX, repeatY) {
  const key = repeatX ? `${dataURL}|${repeatX}x${repeatY}` : dataURL
  if (!texCache.has(key)) {
    const tex = new THREE.TextureLoader().load(dataURL)
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.colorSpace = THREE.SRGBColorSpace
    if (repeatX) tex.repeat.set(repeatX, repeatY)
    texCache.set(key, tex)
  }
  return texCache.get(key)
}

// Textura de la placa (Materiales y precios → Texturas) en una pieza: mosaicos del
// tamaño real de la imagen y girada para que la veta corra por el eje de la pieza que
// corresponde (obj.boardTexture.axis). En una caja, la cara grande de la pieza mapea
// u/v así: espesor en x → (z, y); en y → (x, z); en z → (x, y).
const boardTexBase = new Map()
function boardTextureMap(obj) {
  const bt = obj.boardTexture
  const size = { x: obj.size[0] * 1000, y: obj.size[1] * 1000, z: obj.size[2] * 1000 }
  const thin = ['x', 'y', 'z'].reduce((a, k) => (size[k] < size[a] ? k : a), 'x')
  const [u, v] = thin === 'x' ? ['z', 'y'] : thin === 'y' ? ['x', 'z'] : ['x', 'y']
  // En la imagen la veta corre vertical (a lo largo de v) u horizontal (a lo largo de u).
  const rotate = bt.grain !== 'none' && (bt.axis === v) !== (bt.grain === 'vertical')
  const rx = Math.max(0.05, Math.round((size[u] / bt.sizeMm) * 100) / 100)
  const ry = Math.max(0.05, Math.round((size[v] / bt.sizeMm) * 100) / 100)
  const key = `${bt.image.length}|${bt.image.slice(-48)}|${rx}|${ry}|${rotate ? 1 : 0}`
  if (texCache.has(key)) return texCache.get(key)
  const baseKey = `${bt.image.length}|${bt.image.slice(-48)}`
  if (!boardTexBase.has(baseKey)) {
    const base = new THREE.TextureLoader().load(bt.image, () => { for (const t of texCache.values()) if (t.source === base.source) t.needsUpdate = true })
    base.colorSpace = THREE.SRGBColorSpace
    boardTexBase.set(baseKey, base)
  }
  const tex = boardTexBase.get(baseKey).clone()
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.center.set(0.5, 0.5)
  // Girada 90°, la repetición se aplica antes del giro: se intercambian los ejes.
  if (rotate) { tex.rotation = Math.PI / 2; tex.repeat.set(ry, rx) } else tex.repeat.set(rx, ry)
  tex.needsUpdate = true
  texCache.set(key, tex)
  return tex
}

// Geometría de una tira de canto ondulada: mismo sistema de coordenadas
// locales que la caja plana que reemplaza (dimX,dimY,dimZ centrados en el
// origen). La extrusión NO siempre va en Z: va a lo largo de tAxis (el eje
// delgado de la pieza), por eso hace falta el remapeo de abajo — ver
// wavyBandOutline en WavyBand.js para la matemática pura del contorno.
function wavyBandGeometry(dimX, dimY, dimZ, tAxis) {
  const dims = { x: dimX, y: dimY, z: dimZ }
  const otherAxes = ['x', 'y', 'z'].filter((k) => k !== tAxis)
  const [k1, k2] = otherAxes
  const thinAxis = dims[k1] <= dims[k2] ? k1 : k2
  const lengthAxis = thinAxis === k1 ? k2 : k1
  const length = dims[lengthAxis]
  const thin = dims[thinAxis]
  const depth = dims[tAxis]

  const { outer, inner } = wavyBandOutline(length, thin)
  const shape = new THREE.Shape()
  shape.moveTo(outer[0][0], outer[0][1])
  for (const [pos, offVal] of outer.slice(1)) shape.lineTo(pos, offVal)
  for (let i = inner.length - 1; i >= 0; i--) shape.lineTo(inner[i][0], inner[i][1])
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 })
  geo.translate(0, 0, -depth / 2)

  // ExtrudeGeometry siempre construye en sus ejes locales (largo, delgado,
  // profundidad) = su X/Y/Z nativos. Los remapeamos a los ejes reales
  // (lengthAxis/thinAxis/tAxis), que solo coinciden con X/Y/Z cuando
  // tAxis==='z'; para tAxis 'x'/'y' permutamos las componentes del buffer.
  const nativeToReal = { x: lengthAxis, y: thinAxis, z: tAxis }
  if (nativeToReal.x !== 'x' || nativeToReal.y !== 'y' || nativeToReal.z !== 'z') {
    const pos = geo.attributes.position
    const arr = pos.array
    const remapped = new Float32Array(arr.length)
    const targetIndex = { x: 0, y: 1, z: 2 }
    for (let i = 0; i < arr.length; i += 3) {
      const native = { x: arr[i], y: arr[i + 1], z: arr[i + 2] }
      remapped[i + targetIndex[nativeToReal.x]] = native.x
      remapped[i + targetIndex[nativeToReal.y]] = native.y
      remapped[i + targetIndex[nativeToReal.z]] = native.z
    }
    pos.array.set(remapped)
    pos.needsUpdate = true
    geo.computeVertexNormals()
  }
  return geo
}

// Tiras de color sobre las aristas cantadas de la pieza
// LED empotrado: el canal (perfil de aluminio) y la tira encendida, con un brillo
// suave alrededor para que se note la luz sin agregar luces reales a la escena.
// La tira y el brillo van apenas por DELANTE de la cara de la placa (y con
// polygonOffset): al ras, en tablets y celulares (menos precisión de profundidad)
// la placa los tapaba y la luz no se veía.
const LED_LIFT = 0.0006 // m por delante de la cara
function addLedStrip(parent, led, off) {
  const channel = new THREE.Mesh(new THREE.BoxGeometry(...led.groove.size.map((v) => Math.max(v, 0.001))),
    new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.6, roughness: 0.35 }))
  channel.position.set(...led.groove.pos).add(off)
  parent.add(channel)
  const n = new THREE.Vector3(...(led.normal || [0, 0, 0]))
  const onTop = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }
  const strip = new THREE.Mesh(new THREE.BoxGeometry(...led.strip.size.map((v) => Math.max(v, 0.001))),
    new THREE.MeshBasicMaterial({ color: led.color, toneMapped: false, ...onTop }))
  strip.position.set(...led.strip.pos).add(off).addScaledVector(n, LED_LIFT)
  strip.renderOrder = 2
  strip.userData.decal = true // marca visual: no sale en STEP/3MF/STL
  parent.add(strip)
  // El halo es más ancho que la tira (sobre la cara), pero del mismo largo (no sale del mueble).
  const longest = Math.max(...led.strip.size)
  const glowSize = led.strip.size.map((v, i) => (v === longest ? v : i === led.across ? Math.max(v * 3, 0.03) : 0.001))
  const glow = new THREE.Mesh(new THREE.BoxGeometry(...glowSize),
    new THREE.MeshBasicMaterial({ color: led.color, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false, ...onTop }))
  glow.position.copy(strip.position).addScaledVector(n, LED_LIFT)
  glow.renderOrder = 3
  glow.userData.decal = true // marca visual: no sale en STEP/3MF/STL
  parent.add(glow)
}

// Bisagra de cazoleta dibujada como la real (medidas en m, coordenadas de la puerta
// cerrada: x a lo ancho, y a lo alto, z hacia afuera; la cara de adentro es -sz/2):
//  - en la PUERTA (gira con ella): la cazoleta Ø35/Ø26 con su ala y el brazo que va
//    hacia el lateral;
//  - en el MUEBLE (queda fija): la placa sobre el lateral (o la tapa/base en las
//    abatibles) con sus dos tornillos a `spacing`, a `setback` de la cara de la puerta.
const hingeSteel = new THREE.MeshStandardMaterial({ color: 0xc3c8ce, metalness: 0.75, roughness: 0.32 })
const hingeDark = new THREE.MeshBasicMaterial({ color: 0x3b4149 })
const hingeScrew = new THREE.MeshBasicMaterial({ color: 0x23272d })
// Soportes de estante (escuadrita con perno), uno en cada esquina: debajo del
// estante, contra el lateral, a 35 mm del canto de adelante y del de atrás.
// Solo visual (no entra al despiece ni a la ferretería).
const SHELF_SUPPORT_INSET = 0.035
let shelfSupportGeos = null
function addShelfSupports(pivot, obj, off) {
  const [sx, sy, sz] = obj.size
  if (!(sy < sx && sy < sz) || sz < 0.1) return // solo estantes acostados
  shelfSupportGeos ||= {
    tab: new THREE.BoxGeometry(0.010, 0.0012, 0.008),   // ala bajo el estante
    wall: new THREE.BoxGeometry(0.0012, 0.011, 0.008),  // ala contra el lateral
    pin: new THREE.CylinderGeometry(0.0025, 0.0025, 0.008, 12)
  }
  const inset = Math.min(SHELF_SUPPORT_INSET, sz / 4)
  const yb = -sy / 2
  // Estante en L del esquinero (con corte recto o en diagonal): del lado del corte
  // el soporte de adelante va donde termina el estante, no en la esquina recortada
  // (quedaba flotando delante de la puerta).
  const n = obj.shape?.l_notch
  const nu = n ? n.u / 1000 : 0
  const nus = n?.corner?.[2] === '1' ? 1 : -1, nvs = n?.corner?.[3] === '1' ? 1 : -1
  for (const side of [-1, 1]) {
    for (const zs of [-1, 1]) {
      let z = zs * (sz / 2 - inset)
      if (n && side === nvs && zs === nus) {
        z = nus * (sz / 2 - nu - inset)
        if (nus * z < -(sz / 2 - inset)) continue
      }
      const g = new THREE.Group()
      const tab = new THREE.Mesh(shelfSupportGeos.tab, hingeSteel)
      tab.position.set(side * (sx / 2 - 0.005), yb - 0.0006, z)
      const wall = new THREE.Mesh(shelfSupportGeos.wall, hingeSteel)
      wall.position.set(side * (sx / 2 + 0.0006), yb - 0.0055, z)
      const pin = new THREE.Mesh(shelfSupportGeos.pin, hingeSteel)
      pin.rotation.z = Math.PI / 2
      pin.position.set(side * (sx / 2 + 0.004), yb - 0.004, z)
      for (const m of [tab, wall, pin]) { m.userData.decal = true; m.userData.keepGeo = true; m.raycast = () => {}; g.add(m) }
      g.position.copy(off)
      pivot.add(g)
    }
  }
}

function addHingeCups(pivot, obj, off, group) {
  const h = obj.hingeCups
  const [sx, sy, sz] = obj.size
  const r = h.d / 2
  const zIn = -sz / 2
  const vertical = h.edge === 'left' || h.edge === 'right'
  const sgn = h.edge === 'left' || h.edge === 'bottom' ? -1 : 1
  // Eje del canto ("a": x en laterales, y en tapa/base) y el otro eje de la cara ("b").
  const P = (a, b, z) => (vertical ? new THREE.Vector3(a, b, z) : new THREE.Vector3(b, a, z))
  const panelFace = sgn * ((vertical ? sx : sy) / 2 - h.overlap) // cara del lateral donde va la placa
  const plateLen = 0.050, plateW = 0.016, plateT = 0.008
  const armW = 0.011, armT = 0.007
  const cupGeo = new THREE.CylinderGeometry(r * 1.3, r * 1.3, 0.0015, 28)
  const holeGeo = new THREE.CircleGeometry(r * 0.72, 24)
  const bodyGeo = new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.008, 20)
  const screwGeo = new THREE.CircleGeometry(0.0028, 12)
  const box = (len, from, to) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(vertical ? armT : armW, vertical ? armW : armT, len), hingeSteel)
    m.position.copy(from).add(to).multiplyScalar(0.5)
    m.lookAt(m.position.clone().add(to.clone().sub(from)))
    m.userData.decal = true
    return m
  }
  for (const [x, y] of h.pts) {
    const along = vertical ? y : x // posición de la bisagra a lo largo del canto
    const cupA = vertical ? x : y // centro de la cazoleta sobre el eje del canto
    // ---- En la puerta (gira con ella): ala de la cazoleta, hueco y cuerpo de la bisagra.
    const cup = new THREE.Mesh(cupGeo, hingeSteel)
    cup.rotation.x = Math.PI / 2
    cup.position.copy(P(cupA, along, zIn - 0.0008)).add(off)
    cup.userData.decal = true
    pivot.add(cup)
    const hole = new THREE.Mesh(holeGeo, hingeDark)
    hole.rotation.y = Math.PI
    hole.position.copy(P(cupA, along, zIn - 0.0017)).add(off)
    hole.userData.decal = true
    pivot.add(hole)
    const body = new THREE.Mesh(bodyGeo, hingeSteel)
    body.rotation.x = Math.PI / 2
    body.position.copy(P(cupA, along, zIn - 0.0055)).add(off)
    body.userData.decal = true
    pivot.add(body)
    // ---- En el mueble (fijo): placa en el lateral, tornillos y brazo hasta la cazoleta.
    const plateA = panelFace - sgn * plateT / 2
    const pc = P(plateA, along, zIn - h.setback)
    const plate = new THREE.Mesh(new THREE.BoxGeometry(vertical ? plateT : plateLen, vertical ? plateLen : plateT, plateW), hingeSteel)
    plate.position.copy(pc)
    plate.userData.decal = true
    group.add(plate)
    for (const k of [-1, 1]) {
      const sc = new THREE.Mesh(screwGeo, hingeScrew)
      const sp = P(plateA - sgn * (plateT / 2 + 0.0004), along + k * h.spacing / 2, zIn - h.setback)
      if (vertical) sc.rotation.y = -sgn * Math.PI / 2
      else sc.rotation.x = sgn * Math.PI / 2
      sc.position.copy(sp)
      sc.userData.decal = true
      group.add(sc)
    }
    // Brazo: sale de la placa hacia el frente, pegado al lateral, y dobla hacia la cazoleta.
    const armA = panelFace - sgn * (plateT + armT / 2)
    const p1 = P(armA, along, zIn - h.setback + plateW / 2)
    const p2 = P(armA, along, zIn - 0.0095)
    const p3 = P(cupA, along, zIn - 0.0095)
    group.add(box(p1.distanceTo(p2), p1, p2))
    if (p2.distanceTo(p3) > 0.001) group.add(box(p2.distanceTo(p3), p2, p3))
  }
}

// Dónde va cada tornillo (armado del zócalo interno): cabeza oscura con una cruz,
// apoyada sobre la cara por la que entra. Se ven también en modo transparente.
const screwHeadMat = new THREE.MeshBasicMaterial({ color: 0x2b2f35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
const screwRingMat = new THREE.MeshBasicMaterial({ color: 0xd9a400, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
function addScrewMarks(parent, obj, off) {
  const head = new THREE.CircleGeometry(0.0042, 16)
  const ring = new THREE.RingGeometry(0.0046, 0.0068, 20)
  const zAxis = new THREE.Vector3(0, 0, 1)
  for (const s of obj.screws) {
    const n = new THREE.Vector3(...s.n).normalize()
    const q = new THREE.Quaternion().setFromUnitVectors(zAxis, n)
    for (const [geo, mat, lift] of [[ring, screwRingMat, 0.0005], [head, screwHeadMat, 0.0007]]) {
      const m = new THREE.Mesh(geo, mat)
      m.quaternion.copy(q)
      m.position.set(...s.p).addScaledVector(n, lift).add(off)
      m.userData.decal = true
      parent.add(m)
    }
  }
}

function addBandingStrips(parent, obj, off) {
  const [sx, sy, sz] = obj.size
  const g = 0.004
  const e = 0.002
  const tAxis = sx <= sy && sx <= sz ? 'x' : sy <= sz ? 'y' : 'z'
  const defs = {
    z: {
      top: [[sx, g, sz + e], [0, sy / 2, 0]], bottom: [[sx, g, sz + e], [0, -sy / 2, 0]],
      left: [[g, sy, sz + e], [-sx / 2, 0, 0]], right: [[g, sy, sz + e], [sx / 2, 0, 0]]
    },
    x: {
      top: [[sx + e, g, sz], [0, sy / 2, 0]], bottom: [[sx + e, g, sz], [0, -sy / 2, 0]],
      left: [[sx + e, sy, g], [0, 0, sz / 2]], right: [[sx + e, sy, g], [0, 0, -sz / 2]]
    },
    y: {
      top: [[sx, sy + e, g], [0, 0, sz / 2]], bottom: [[sx, sy + e, g], [0, 0, -sz / 2]],
      left: [[g, sy + e, sz], [-sx / 2, 0, 0]], right: [[g, sy + e, sz], [sx / 2, 0, 0]]
    }
  }
  for (const s of obj.banding.sides) {
    const def = defs[tAxis][s]
    if (!def) continue
    const geometry = obj.banding.profile === 'wavy'
      ? wavyBandGeometry(...def[0], tAxis)
      : new THREE.BoxGeometry(...def[0])
    const strip = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(obj.banding.color), side: THREE.DoubleSide })
    )
    strip.position.set(def[1][0] + off.x, def[1][1] + off.y, def[1][2] + off.z)
    strip.userData.decal = true // marca visual: no sale en STEP/3MF/STL
    parent.add(strip)
  }
}

// Arranca un arrastre restringido a un eje del mundo (flechas del gizmo o,
// en Mover, las teclas ← → ↑ como en SketchUp) para el módulo o sólido
// seleccionado. Devuelve false si no hay nada que mover.
function startAxisDrag(axis) {
  const mod = project.modules.find((m) => m.id === project.selectedModuleId)
  const sol = !mod ? project.drawnSolids.find((x) => x.id === project.selectedDrawnSolidId) : null
  if ((!mod && !sol) || mod?.locked || sol?.locked) return false
  if (mod && project.selectedPieceId && gizmoGroup) {
    const st = pieceAxisDragFor(axis, gizmoGroup.position.clone())
    if (!st) return false
    gizmoState = st
    controls.enabled = false
    return true
  }
  const origin = mod
    ? new THREE.Vector3((mod.transform.x + mod.parameters.width / 2) / 1000, (mod.transform.y + mod.parameters.height / 2) / 1000, (mod.transform.z + mod.parameters.depth / 2) / 1000)
    : gizmoGroup ? gizmoGroup.position.clone() : null
  if (!origin || (sol && !sol.plane)) return false
  gizmoState = mod
    ? { axis: axis.clone(), origin, orig: { ...mod.transform }, group: groupDragFor('modules', mod.id), t0: null }
    : { axis: axis.clone(), origin, solidId: sol.id, origOrigin: [...sol.plane.origin], group: groupDragFor('solids', sol.id), t0: null }
  controls.enabled = false
  return true
}

// Centro (mundo, en metros) de la pieza elegida del módulo seleccionado, o null.
function selectedPieceCenter() {
  if (!project.selectedPieceId || !project.selectedModuleId) return null
  const mesh = pieceMeshes.find((m) => m.userData.pieceId === project.selectedPieceId && m.userData.moduleId === project.selectedModuleId)
  if (!mesh) return null
  mesh.updateWorldMatrix(true, false)
  return new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3())
}

// Con una pieza elegida, las flechas mueven SOLO esa pieza (structure.size_overrides
// dx/dy/dz, lo mismo que "Medidas de esta pieza → Mover"), no el mueble entero.
// Lo que necesita el arrastre de una pieza para no meterse en el piso ni en otras
// placas: su caja SIN el corrimiento actual (coords del mueble) y las cajas de las
// placas fijas del mueble (sin puertas/frentes/tiradores ni piezas giradas o con
// corte en diagonal, cuya caja no es su forma).
function pieceDragBase(mod, piece, ov) {
  const b = piece.box
  const base = b && !b.ry && !b.rx
    ? { cx: b.cx - (+ov.dx || 0), cy: b.cy - (+ov.dy || 0), cz: b.cz - (+ov.dz || 0), sx: b.sx, sy: b.sy, sz: b.sz } : null
  const solids = []
  if (base) {
    for (const q of mod.pieces) {
      if (q === piece || !q.box || q.box.ry || q.box.rx || q.shape?.l_notch?.diagonal) continue
      if (['door', 'drawer_front', 'handle', 'hardware'].includes(q.type)) continue
      for (const bb of lNotchBoxes(q)) solids.push(bb)
    }
  }
  const sy = b?.sy || 0
  return { base, solids, minY: b ? sy / 2 - (b.cy - (+ov.dy || 0)) - (mod.transform.y || 0) : -Infinity }
}

function pieceAxisDragFor(axis, origin) {
  const mod = project.modules.find((m) => m.id === project.selectedModuleId)
  const piece = mod?.pieces.find((p) => p.id === project.selectedPieceId)
  if (!mod || !piece || mod.locked) return null
  const ov = mod.structure.size_overrides?.[piece.name] || {}
  return { axis: axis.clone(), origin, pieceModuleId: mod.id, pieceName: piece.name, ...pieceDragBase(mod, piece, ov),
    origD: { x: +ov.dx || 0, y: +ov.dy || 0, z: +ov.dz || 0 }, rotY: ((mod.transform.rotation_y || 0) * Math.PI) / 180, t0: null }
}

// Arrastre libre (sobre el piso, a la altura del punto tocado) de una pieza del
// mueble desagrupado. Arranca después de unos px: un clic quieto solo la elige.
function startPieceFreeDrag(hit, e) {
  const mod = project.modules.find((m) => m.id === hit.object.userData.moduleId)
  const piece = mod?.pieces.find((p) => p.id === hit.object.userData.pieceId)
  if (!mod || !piece || mod.locked) return false
  const wasSelected = project.selectedPieceId === piece.id
  if (!wasSelected) project.selectPiece(mod.id, piece.id)
  const ov = mod.structure.size_overrides?.[piece.name] || {}
  // Agarre desde la esquina de la pieza más cercana al puntero (o el punto tocado):
  // esa esquina sigue al puntero y se pega a esquinas/puntos medios de lo demás.
  const touch = e.pointerType !== 'mouse'
  const own = pieceWorldCorners(hit.object)
  const near = nearestScreenPoint(own, e.clientX, e.clientY, touch ? MOVE_GRAB_PX.touch : MOVE_GRAB_PX.mouse)
  const anchor = near ? { x: near.x, y: near.y, z: near.z } : { x: hit.point.x * 1000, y: hit.point.y * 1000, z: hit.point.z * 1000 }
  // Destinos: los demás muebles y las otras piezas de este (sin la que se mueve).
  const targets = [...moveSnapTargets([mod.id]),
    // (sin puertas, frentes ni tiradores: se mueven y sus puntas confunden el imán)
    ...pieceMeshes.filter((m) => {
      if (m.userData.moduleId !== mod.id || m.userData.pieceId === piece.id || m.visible === false) return false
      const t = mod.pieces.find((q) => q.id === m.userData.pieceId)?.type
      return !['door', 'drawer_front', 'handle', 'hardware'].includes(t)
    }).flatMap(pieceWorldCorners)]
  setPointerFromEvent(e)
  raycaster.setFromCamera(pointer, camera)
  // Plano del arrastre: mirando de costado, uno vertical de frente a la cámara (o el
  // de la cara tocada) — así también sube y baja; mirando desde arriba, el del piso.
  const am = new THREE.Vector3(anchor.x / 1000, anchor.y / 1000, anchor.z / 1000)
  let v = null
  if (Math.abs(raycaster.ray.direction.y) < 0.75) {
    v = hit.face && !near ? verticalGrabPlane(hit, anchor) : null
    if (!v) {
      const n = raycaster.ray.direction.clone().setY(0)
      if (n.lengthSq() > 1e-6) {
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n.normalize(), am)
        const start = new THREE.Vector3()
        if (raycaster.ray.intersectPlane(plane, start)) v = { plane, start }
      }
    }
  }
  const hplane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -am.y)
  const st0 = new THREE.Vector3()
  pieceFreeState = {
    pieceModuleId: mod.id, pieceName: piece.name, ...pieceDragBase(mod, piece, ov),
    origD: { x: +ov.dx || 0, y: +ov.dy || 0, z: +ov.dz || 0 }, rotY: ((mod.transform.rotation_y || 0) * Math.PI) / 180,
    plane: v ? v.plane : hplane, vertical: !!v,
    start: v ? v.start : (raycaster.ray.intersectPlane(hplane, st0) ? st0 : hit.point.clone()),
    anchor, targets, touch, anchorIsCorner: !!near, wasSelected, sticky: false,
    sx: e.clientX, sy: e.clientY, active: false
  }
  if (near) showMoveSnap(anchor, null)
  controls.enabled = false
  return true
}

function selectedPieceMesh() {
  return pieceMeshes.find((m) => m.userData.pieceId === project.selectedPieceId && m.userData.moduleId === project.selectedModuleId) || null
}
// ¿Hay una esquina de la pieza elegida cerca del puntero? (gana a la zona de agarre de las flechas)
function selectedPieceCornerNear(e) {
  const mesh = project.selectedPieceId && selectedPieceMesh()
  if (!mesh) return null
  return nearestScreenPoint(pieceWorldCorners(mesh), e.clientX, e.clientY, e.pointerType !== 'mouse' ? MOVE_GRAB_PX.touch : MOVE_GRAB_PX.mouse)
}

// Las 8 esquinas (mundo, mm) de la malla de una pieza (sirve también girada).
function pieceWorldCorners(mesh) {
  const g = mesh.geometry
  if (!g) return []
  if (!g.boundingBox) g.computeBoundingBox()
  const b = g.boundingBox
  mesh.updateWorldMatrix(true, false)
  const out = []
  for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(mesh.matrixWorld)
    out.push({ x: v.x * 1000, y: v.y * 1000, z: v.z * 1000, kind: 'endpoint' })
  }
  return out
}

function dragPieceBy(st, d) {
  const mod = project.modules.find((m) => m.id === st.pieceModuleId)
  if (!mod) return
  // Del mundo a los ejes del mueble (giro en Y).
  const c = Math.cos(st.rotY), s = Math.sin(st.rotY)
  const lx = d.x * c - d.z * s, lz = d.x * s + d.z * c
  const all = { ...(mod.structure.size_overrides || {}) }
  const cur = { ...(all[st.pieceName] || {}) }
  const vals = { dx: st.origD.x + lx, dy: st.origD.y + d.y, dz: st.origD.z + lz }
  // Nunca debajo del piso.
  if (Number.isFinite(st.minY) && vals.dy < st.minY) vals.dy = st.minY
  // No se mete en las demás placas del mueble: se la saca por el lado que menos entró.
  if (st.base && st.solids?.length) {
    for (let it = 0; it < 4; it++) {
      let moved = false
      for (const b of st.solids) {
        const c = { x: st.base.cx + vals.dx, y: st.base.cy + vals.dy, z: st.base.cz + vals.dz }
        let best = null
        for (const [a, sk] of [['x', 'sx'], ['y', 'sy'], ['z', 'sz']]) {
          const ov = Math.min(c[a] + st.base[sk] / 2, b[`c${a}`] + b[sk] / 2) - Math.max(c[a] - st.base[sk] / 2, b[`c${a}`] - b[sk] / 2)
          if (ov <= 0.5) { best = null; break }
          if (!best || ov < best.ov) best = { a, ov, sign: c[a] >= b[`c${a}`] ? 1 : -1 }
        }
        if (best) { vals[`d${best.a}`] += best.sign * best.ov; moved = true }
      }
      if (!moved) break
    }
    if (Number.isFinite(st.minY) && vals.dy < st.minY) vals.dy = st.minY
  }
  for (const [k, v] of Object.entries(vals)) {
    const r = Math.round(v)
    if (r) cur[k] = r
    else delete cur[k]
  }
  if (Object.keys(cur).length) all[st.pieceName] = cur
  else delete all[st.pieceName]
  project.updateSelectedStructure({ size_overrides: all })
}

// Gizmo de flechas en el centro del módulo seleccionado (mover en X/Y/Z)
function rebuildGizmo() {
  if (gizmoGroup) {
    scene.remove(gizmoGroup)
    gizmoGroup.traverse((o) => {
      o.geometry?.dispose()
      o.material?.dispose?.()
      if (o.isCSS2DObject) o.element.remove()
    })
    gizmoGroup = null
  }
  const mod = project.modules.find((m) => m.id === project.selectedModuleId)
  // Sin módulo elegido, un sólido dibujado seleccionado también lleva las flechas.
  const sol = !mod ? project.drawnSolids.find((x) => x.id === project.selectedDrawnSolidId) : null
  if ((!mod && !sol) || project.exploded) return
  if ((mod && mod.locked) || (sol && sol.locked)) return // bloqueado: sin flechas de mover
  if (sol && (!sol.plane || !(sol.profile || sol.mesh) || drawnSolidHasOpening(project.cuts, sol.id))) return
  gizmoGroup = new THREE.Group()
  const pc = mod ? selectedPieceCenter() : null
  // Con Mover (M) la pieza se agarra de sus esquinas: las flechas sobre ella tapaban
  // justo esas esquinas (la punta de la Y caía en la de arriba). Quedan para Elegir.
  if (pc && project.tool === 'move') { gizmoGroup = null; return }
  if (pc) {
    gizmoGroup.position.copy(pc)
  } else if (mod) {
    gizmoGroup.position.set(
      (mod.transform.x + mod.parameters.width / 2) / 1000,
      (mod.transform.y + mod.parameters.height / 2) / 1000,
      (mod.transform.z + mod.parameters.depth / 2) / 1000
    )
  } else {
    const c = solidCenterWorld(sol)
    gizmoGroup.position.set(c[0] / 1000, c[1] / 1000, c[2] / 1000)
  }
  const axes = [
    { dir: [1, 0, 0], color: 0xd1352b, label: 'X' }, { dir: [-1, 0, 0], color: 0xd1352b },
    { dir: [0, 1, 0], color: 0x2b6fd1, label: 'Y' }, { dir: [0, -1, 0], color: 0x2b6fd1 },
    { dir: [0, 0, 1], color: 0x2e8b3d, label: 'Z' }, { dir: [0, 0, -1], color: 0x2e8b3d }
  ]
  const len = GIZMO_LEN
  const up = new THREE.Vector3(0, 1, 0)
  for (const a of axes) {
    const dir = new THREE.Vector3(...a.dir)
    // Punta de color lleno y vara fina casi transparente: se ve el eje sin tapar la pieza.
    const mat = (opacity) => new THREE.MeshBasicMaterial({ color: a.color, depthTest: false, transparent: true, opacity })
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 14), mat(0.85))
    cone.position.copy(dir.clone().multiplyScalar(len))
    cone.quaternion.setFromUnitVectors(up, dir)
    cone.renderOrder = 999
    cone.userData.gizmoAxis = dir.clone()
    cone.userData.gizmoCone = true
    gizmoGroup.add(cone)
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, len, 8), mat(pc ? 0.15 : 0.3))
    shaft.position.copy(dir.clone().multiplyScalar(len / 2))
    shaft.quaternion.copy(cone.quaternion)
    shaft.renderOrder = 998
    shaft.userData.gizmoAxis = dir.clone()
    gizmoGroup.add(shaft)
    // Zona de agarre invisible y gruesa (dedo en tablet), solo en la mitad de
    // afuera de la flecha: el centro sigue agarrando el módulo para moverlo libre.
    const hitLen = len * 0.6
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, hitLen, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false }))
    grip.position.copy(dir.clone().multiplyScalar(len + 0.05 - hitLen / 2))
    grip.quaternion.copy(cone.quaternion)
    grip.userData.gizmoAxis = dir.clone()
    gizmoGroup.add(grip)
    // Etiqueta de eje (solo en el sentido positivo, para no duplicar) — mismo
    // color que la flecha, para asociar el color al eje sin tener que memorizarlo.
    if (a.label) {
      const el = document.createElement('div')
      el.className = 'gizmo-axis-label'
      el.textContent = a.label
      el.style.color = `#${a.color.toString(16).padStart(6, '0')}`
      const gizmoLabel = new CSS2DObject(el)
      gizmoLabel.position.copy(dir.clone().multiplyScalar(len + 0.09))
      gizmoGroup.add(gizmoLabel)
    }
  }
  scene.add(gizmoGroup)
}

// Esquinas candidatas para el imán del arrastre por esquina: las 4 de cada
// OTRO módulo (mundo, mm, con su altura real) + las 4 del rectángulo del
// ambiente si existe.
function cornerSnapCandidates(excludeModuleId) {
  const candidates = []
  for (const m of project.modules) {
    if (m.id === excludeModuleId) continue
    const dims = { width: m.parameters.width, depth: m.parameters.depth }
    const y = m.transform.y || 0
    for (const corner of footprintCorners(dims)) {
      const p = cornerWorldPosition(m.transform.x, m.transform.z, dims, m.transform.rotation_y || 0, corner)
      candidates.push({ x: p.x, y, z: p.z })
    }
  }
  const env = project.current.environments?.[0]
  if (env) {
    const { length, width } = env.dimensions
    candidates.push({ x: 0, y: 0, z: 0 }, { x: length, y: 0, z: 0 }, { x: 0, y: 0, z: width }, { x: length, y: 0, z: width })
  }
  return candidates
}

// Radio de enganche del imán de esquina, en PÍXELES de pantalla (no mm del
// mundo) — así se siente igual sin importar el zoom, como el motor de
// inferencia de SketchUp. Con un umbral fijo en mm, a full zoom (ver
// controls.minDistance) 30mm equivale a casi nada en pantalla y el imán no
// llega a engancharse nunca.
const CORNER_SNAP_PX = 24

// Punto de destino (mm, mundo) para el arrastre por esquina: si alguna
// candidata cae a menos de CORNER_SNAP_PX del cursor en pantalla, se engancha
// ahí exacto; si no, el punto crudo del raycast contra el piso, sin tocar.
function screenSnapTarget(candidates, rawX, rawZ, clientX, clientY) {
  const rect = container.value.getBoundingClientRect()
  let best = null
  const v = new THREE.Vector3()
  for (const c of candidates) {
    v.set(c.x / 1000, c.y / 1000, c.z / 1000).project(camera)
    const sx = (v.x * 0.5 + 0.5) * rect.width
    const sy = (-v.y * 0.5 + 0.5) * rect.height
    const d = Math.hypot(sx - (clientX - rect.left), sy - (clientY - rect.top))
    if (d < CORNER_SNAP_PX && (!best || d < best.d)) best = { d, x: c.x, z: c.z }
  }
  return best ? { x: best.x, z: best.z } : { x: rawX, z: rawZ }
}

// Espacios vacíos seleccionables del módulo actualmente seleccionado — una
// malla invisible por cada hoja del árbol de subdivisión (o del mueble
// completo si todavía no tiene space_tree), para poder tocarla y agregar ahí
// un estante/divisor. Coordenadas 2D de layoutSpaceTree (x=ancho, y=alto,
// YA en mm absolutos dentro del mueble — leaf.box.x arranca en T, no en 0)
// se resuelven a mundo aplicando la MISMA rotación que engine/GeometryEngine.js
// (toRenderObjects) — necesario para que funcione con un mueble rotado.
function updateSpaceMeshes() {
  if (spaceMeshesGroup) {
    scene.remove(spaceMeshesGroup)
    spaceMeshesGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
    spaceMeshesGroup = null
  }
  spaceMeshes = []
  const mod = project.modules.find((m) => m.id === project.selectedModuleId)
  // Los muebles single/table/corner tienen caminos propios en generateModule
  // que NUNCA leen structure.space_tree: mostrarles mallas de espacio genera
  // falsos positivos de raycast (tapan las patas de una mesa) y deja el mueble
  // con un space_tree que nada renderiza si el usuario aprieta "+ Estante".
  if (!mod || project.exploded || project.selectedPieceId || mod.structure.single || mod.structure.table || mod.structure.corner) {
    // Re-sincroniza el resaltado: si el espacio elegido queda huérfano (se
    // seleccionó un módulo/pieza distinto, o no quedan mallas de espacio),
    // updateSpaceHighlight() no encuentra el mesh y limpia el resaltado
    // anterior — sin esto, el plano ámbar quedaría pegado en la escena para
    // siempre, porque selectedSpace no se limpia solo al elegir otra cosa.
    updateSpaceHighlight()
    return
  }
  const T = mod.parameters.thickness || 18
  // Placares con zócalo interno: el cuerpo arranca arriba del zócalo.
  const ph = innerPlinth(mod.structure)?.height || 0
  const innerBox = { x: T, y: T + ph, width: mod.parameters.width - 2 * T, height: mod.parameters.height - ph - 2 * T }
  // Sin space_tree todavía, los espacios reales del mueble son los N+1 huecos
  // que ya dejan los estantes automáticos — mostrar un único espacio gigante
  // daría paths que no coinciden con el árbol que splitSelectedSpace migra.
  const tree = mod.structure.space_tree || shelvesToTree(mod.structure.shelves || 0)
  const { leaves } = layoutSpaceTree(tree, innerBox, T)
  const recessMm = mod.structure.french_cleat?.enabled ? (mod.structure.french_cleat.recess || 15) : 0
  const occ = occupiedBackDepth(mod.structure.back, T, recessMm, backBoard(mod.structure).thickness)
  const cz = occ + (mod.parameters.depth || 0) / 2
  const theta = ((mod.transform.rotation_y || 0) * Math.PI) / 180
  const cos = Math.cos(theta), sin = Math.sin(theta)
  const WC = mod.parameters.width / 2, DC = mod.parameters.depth / 2
  spaceMeshesGroup = new THREE.Group()
  for (const leaf of leaves) {
    const w = leaf.box.width / 1000, h = leaf.box.height / 1000
    if (w <= 0 || h <= 0) continue
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, (mod.parameters.depth || 0) / 1000 * 0.9),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    )
    const cxLocal = leaf.box.x + leaf.box.width / 2
    const cyLocal = leaf.box.y + leaf.box.height / 2
    const ox = cxLocal - WC
    const oz = cz - DC
    const rx = WC + ox * cos + oz * sin
    const rz = DC - ox * sin + oz * cos
    mesh.position.set(
      (mod.transform.x + rx) / 1000,
      (mod.transform.y + cyLocal) / 1000,
      (mod.transform.z + rz) / 1000
    )
    mesh.rotation.y = theta
    mesh.userData = { moduleId: mod.id, path: leaf.path }
    spaceMeshesGroup.add(mesh)
    spaceMeshes.push(mesh)
  }
  scene.add(spaceMeshesGroup)
  // Resincroniza el resaltado con el nuevo set de mallas — cubre el caso de
  // cambiar de módulo/pieza seleccionado sin que el store limpie
  // selectedSpace (ver comentario arriba, en el return temprano).
  updateSpaceHighlight()
}

// Resalta el espacio elegido con project.selectSpace — un plano ámbar
// semitransparente del tamaño exacto de esa celda.
function updateSpaceHighlight() {
  if (spaceHighlightGroup) {
    scene.remove(spaceHighlightGroup)
    spaceHighlightGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
    spaceHighlightGroup = null
  }
  const sel = project.selectedSpace
  if (!sel) return
  const mesh = spaceMeshes.find((m) => m.userData.moduleId === sel.moduleId && JSON.stringify(m.userData.path) === JSON.stringify(sel.path))
  if (!mesh) return
  spaceHighlightGroup = new THREE.Group()
  const highlight = new THREE.Mesh(
    mesh.geometry.clone(),
    new THREE.MeshBasicMaterial({ color: 0x5aa9e0, transparent: true, opacity: 0.25, depthWrite: false })
  )
  highlight.position.copy(mesh.position)
  highlight.rotation.copy(mesh.rotation)
  spaceHighlightGroup.add(highlight)
  scene.add(spaceHighlightGroup)
}

// Herramienta Mover (M): 4 tiradores en las esquinas del pie del módulo
// seleccionado — agarrando uno y arrastrando, ESA esquina sigue al puntero
// (sin clamp al ambiente: puede salir afuera), manteniendo altura y rotación.
function updateMoveHandles() {
  if (moveHandlesGroup) {
    scene.remove(moveHandlesGroup)
    moveHandlesGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
    moveHandlesGroup = null
  }
  moveHandleMeshes = []
  moveHandleScalables = []
  const mod = project.tool === 'move' ? project.modules.find((m) => m.id === project.selectedModuleId) : null
  if (!mod || project.exploded) return
  moveHandlesGroup = new THREE.Group()
  const dims = { width: mod.parameters.width, depth: mod.parameters.depth }
  const y = (mod.transform.y || 0) / 1000
  const cornersL = footprintCorners(dims)
  // Manijas de borde-medio: solo para paredes (spec 2026-08-27 parte C). Se
  // arrastran perpendicular al borde (1 grado de libertad, ver moveEdgeState).
  // Se ubican a media altura de la pared (no en la base) y más grandes que los
  // tiradores de esquina, para que se vean y se agarren fácil.
  if (mod.isWall) {
    const midY = y + (mod.parameters.height || 0) / 2000
    const edges = [[cornersL[0], cornersL[1]], [cornersL[1], cornersL[3]], [cornersL[3], cornersL[2]], [cornersL[2], cornersL[0]]]
    for (const [a, b] of edges) {
      const mid = edgeMidpoint(a, b)
      const w = cornerWorldPosition(mod.transform.x, mod.transform.z, dims, mod.transform.rotation_y || 0, mid)
      const p = [w.x / 1000, midY, w.z / 1000]
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(1, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0x2b7fc4, transparent: true, opacity: 0.95, depthTest: false })
      )
      dot.position.set(...p)
      dot.renderOrder = 999
      moveHandlesGroup.add(dot)
      moveHandleScalables.push({ mesh: dot, px: 5 })
      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(1, 8, 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      )
      hit.position.set(...p)
      hit.userData.edgeMid = { a, b }
      moveHandleScalables.push({ mesh: hit, px: 16 })
      moveHandlesGroup.add(hit)
      moveHandleMeshes.push(hit)
    }
  }
  // Módulos normales: sin tiradores de esquina — con la herramienta Mover se
  // agarra el módulo entero desde cualquier punto (ver moveFreeState en
  // onPointerDown), no hace falta un tirador puntual. Las manijas de
  // borde-medio de arriba son solo para paredes (mover en 1 grado de libertad,
  // además del agarre libre que ya tienen igual que cualquier módulo).
  if (!mod.isWall) return
  for (const corner of cornersL) {
    const world = cornerWorldPosition(mod.transform.x, mod.transform.z, dims, mod.transform.rotation_y || 0, corner)
    const pos = [world.x / 1000, y, world.z / 1000]
    // Punto visible chico y sutil — geometría de radio 1: el tamaño real se
    // fija cada frame en updateMoveHandleScale() en píxeles de pantalla (vía
    // screenScale, FOV + altura del viewport), para que se vea igual de chico
    // sin importar el zoom.
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(1, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x5aa9e0, transparent: true, opacity: 0.75 })
    )
    dot.position.set(...pos)
    moveHandlesGroup.add(dot)
    moveHandleScalables.push({ mesh: dot, px: 4 })
    // ...con un área de toque más grande para que siga siendo fácil de
    // agarrar en tablet/teléfono. Invisible vía opacity:0 (no mesh.visible)
    // porque el raycaster de Three.js ignora los objetos con visible:false.
    const hitArea = new THREE.Mesh(
      new THREE.SphereGeometry(1, 8, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    )
    hitArea.position.set(...pos)
    hitArea.userData.corner = corner
    moveHandleScalables.push({ mesh: hitArea, px: 14 })
    moveHandlesGroup.add(hitArea)
    moveHandleMeshes.push(hitArea)
  }
  scene.add(moveHandlesGroup)
  updateMoveHandleScale()
}

// Tamaño constante en PÍXELES de pantalla para los tiradores de esquina/borde:
// la escala real (metros) se recalcula cada frame vía screenScale (FOV +
// altura del viewport, no solo la distancia cámara-mesh) — así se ven igual
// de chicos de lejos o pegado con el zoom, sin depender de qué tan grande sea
// `dist` (antes usaba `baseRadius * dist` a secas, sin FOV/viewport: con el
// rango de zoom bien amplio de P4 eso podía dar tiradores desproporcionados).
// Flechas de mover: nunca más grandes que GIZMO_MAX_PX en pantalla (de cerca tapaban
// todo); sobre una pieza, más chicas todavía.
const GIZMO_LEN = 0.42
const GIZMO_MAX_PX = { module: 120, piece: 70 }
function updateMoveHandleScale() {
  if (gizmoGroup && camera) {
    const px = project.selectedPieceId ? GIZMO_MAX_PX.piece : GIZMO_MAX_PX.module
    gizmoGroup.scale.setScalar(Math.min(1, screenScale(gizmoGroup.position, px) / GIZMO_LEN))
  }
  if (!moveHandleScalables.length || !camera) return
  for (const { mesh, px } of moveHandleScalables) {
    mesh.scale.setScalar(screenScale(mesh.position, px))
  }
}

// Tamaño en unidades-mundo que ocupan `px` píxeles de pantalla a la distancia
// de `worldPos` — para marcadores/imanes de la regla y el metro que se ven
// constantes sin importar el zoom (P2/P3). Default 6 px = marcadores (~12 px de
// diámetro); el radio del imán pasa 12 explícito.
function screenScale(worldPos, px = 6) {
  const d = camera.position.distanceTo(worldPos)
  const h = renderer?.domElement?.clientHeight || 1
  return (d * 2 * Math.tan((camera.fov * Math.PI / 180) / 2) / h) * px
}

// Proyecta un punto (metros, mundo) a píxeles de pantalla — mismo cálculo que
// ya usa screenSnapTarget más arriba.
function worldToScreenPx(vec3) {
  const rect = container.value.getBoundingClientRect()
  const v = vec3.clone().project(camera)
  return { x: (v.x * 0.5 + 0.5) * rect.width, y: (-v.y * 0.5 + 0.5) * rect.height }
}

// Datos de sensibilidad en pantalla para el push/pull (ver pixelsAlongAxis en
// PushPullTool.js): dirección en píxeles del eje que se empuja (con qué lado
// del arrastre agranda/achica) + mm por píxel, fijo durante todo el drag ya
// que la cámara no se mueve (controls.enabled=false mientras se empuja).
function pushScreenSetup(origin, dir) {
  const AXIS_EPS = 0.05 // metros — chico, para aproximar la tangente en pantalla
  const p0 = worldToScreenPx(origin)
  const p1 = worldToScreenPx(origin.clone().addScaledVector(dir, AXIS_EPS))
  return {
    axisDirPx: { x: p1.x - p0.x, y: p1.y - p0.y },
    mmPerPixel: screenScale(origin, 1) * 1000
  }
}

// Metro (B4): saca la etiqueta efímera de distancia (fin de arrastre, Esc,
// apagar la herramienta).
function clearTapeLabel() {
  clearTapeVCB()
  if (!tapeLabel) return
  scene.remove(tapeLabel)
  tapeLabel.element.remove()
  tapeLabel = null
}

// Metro: descarta la línea de preview paralela a la arista (fin de arrastre, Esc,
// apagar la herramienta, desmontar).
function clearGuidePreview() {
  if (!guidePreviewGroup) return
  scene.remove(guidePreviewGroup)
  guidePreviewGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
  guidePreviewGroup = null
}

// Metro: quita el glifo de hover previo al primer click.
function clearTapeHover() {
  if (!tapeHoverGroup) return
  scene.remove(tapeHoverGroup)
  tapeHoverGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); if (o.isCSS2DObject) o.element.remove() })
  tapeHoverGroup = null
}

// Metro: oculta el cuadro de medición (VCB). Se llama junto con clearTapeLabel().
function clearTapeVCB() {
  if (tapeVCB) tapeVCB.style.display = 'none'
  tapeBox.value = null
  tapeTyped.value = ''
}
// Cuadro de medición del Metro (ver template): estado reactivo.
const tapeBox = ref(null) // { measure (mm en vivo), note, typeable } mientras se ubica una guía
const tapeTyped = ref('')
const tapeInput = ref(null)
function onTapeInput(v) {
  if (!guideDrawState) return
  const clean = String(v).replace(/[^0-9.,]/g, '')
  guideDrawState.typed = clean
  tapeTyped.value = clean
}
function cancelGuideDraw() {
  if (!guideDrawState) return
  guideDrawState = null; clearTapeLabel(); clearGuidePreview(); clearTapeHover(); if (controls) controls.enabled = true; unlockControlsForDrag()
}
// Fija la guía a la distancia tipeada (Enter del teclado o OK del cuadro).
function commitGuideTyped() {
  const st = guideDrawState
  if (!st) return
  const off = parseFloat(String(st.typed || '').replace(',', '.'))
  const typedVal = Number.isFinite(off) && off > 0 ? off : null
  if (st.edge) {
    const og = offsetGuideFromEdge(st.edge.a, st.edge.b, st.cur, typedVal)
    if (og) project.addGuide({ type: 'line', origin: og.origin, direction: og.direction })
  } else if (st.axis) {
    const a = st.origin
    const b = [a[0] + st.axis.dir[0] * 1000, a[1] + st.axis.dir[1] * 1000, a[2] + st.axis.dir[2] * 1000]
    const og = offsetGuideFromEdge(a, b, st.cur, typedVal)
    if (og) project.addGuide({ type: 'line', origin: og.origin, direction: og.direction })
  } else if (st.infer) {
    const d = st.infer.dir
    const pt = typedVal != null
      ? [st.origin[0] + d[0] * typedVal, st.origin[1] + d[1] * typedVal, st.origin[2] + d[2] * typedVal]
      : st.infer.point
    project.addGuide({ type: 'point', origin: pt })
  }
  cancelGuideDraw()
}

// Ambiente: piso, paredes y aberturas (ventanas/puertas del cuarto)
// Forma 3D de una abertura (centrada en el origen; +z = cara hacia el ambiente):
// marco + hojas según el tipo (ver engine/openingsCatalog.js). Las viejas sin
// style siguen como antes: ventana corrediza / puerta de abrir. Con o.open cada
// modelo abre a su manera: de abrir gira sobre las bisagras, corrediza se
// corre, banderola se inclina, guillotina sube la hoja de abajo; el paño fijo no.
function buildOpeningShape(g, o, ow, oh, selected) {
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra })
  const box = (parent, w, h, d, m, x = 0, y = 0, z = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
    b.position.set(x, y, z)
    parent.add(b)
    return b
  }
  const add = (...a) => box(g, ...a)
  const pivotAt = (x, y, z) => { const p = new THREE.Group(); p.position.set(x, y, z); g.add(p); return p }
  const isWin = o.type === 'window'
  const style = o.style || (isWin ? 'sliding' : 'hinged')
  const open = !!o.open
  // Hueco: invisible (solo para tocar, arrastrar y estirar); seleccionado se marca en azul.
  const hole = add(ow, oh, 0.06, selected
    ? mat(0x2b7fc4, { emissive: 0x2b7fc4, emissiveIntensity: 0.5, transparent: true, opacity: 0.18, depthWrite: false })
    : mat(0x000000, { transparent: true, opacity: 0, depthWrite: false, colorWrite: false }))
  hole.userData.isOpeningFrame = true
  const F = isWin ? 0.045 : 0.06, FD = 0.1
  const fm = mat(new THREE.Color(o.frame_color || (isWin ? '#f5f5f4' : '#f1ece4')), selected ? { emissive: 0x2b7fc4, emissiveIntensity: 0.35 } : {})
  add(F, oh, FD, fm, -ow / 2 + F / 2, 0, 0)
  add(F, oh, FD, fm, ow / 2 - F / 2, 0, 0)
  add(ow, F, FD, fm, 0, oh / 2 - F / 2, 0)
  if (isWin) add(ow, F, FD, fm, 0, -oh / 2 + F / 2, 0)
  const iw = ow - 2 * F, ih = isWin ? oh - 2 * F : oh - F
  const cy = isWin ? 0 : -F / 2
  const metal = mat(0xd4d4d8, { metalness: 0.7, roughness: 0.3 })
  // Vidrio transparente: apenas un tinte y un brillo, sin tapar lo que hay detrás.
  const glass = mat(0xe0f2fe, { transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide })
  const towardRoom = o.swing === 'out' ? -1 : 1
  // Picaporte: roseta + manija horizontal a 1 m del piso, de los dos lados de la hoja.
  const picaporte = (parent, x, towardHinge) => {
    const y = Math.min(1.0 - (o.sill || 0) / 1000, oh - 0.1) - oh / 2
    for (const side of [1, -1]) {
      const ros = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.01, 20), metal)
      ros.rotation.x = Math.PI / 2
      ros.position.set(x, y, side * 0.025)
      parent.add(ros)
      box(parent, 0.12, 0.018, 0.018, metal, x + towardHinge * 0.06, y, side * 0.045)
    }
  }
  if (!isWin) {
    const leafM = mat(new THREE.Color(o.color || '#a47148'), { roughness: 0.75 })
    if (style === 'sliding') {
      const dir = o.hinge === 'right' ? -1 : 1 // hacia dónde se corre al abrir
      const leaf = pivotAt(open ? -dir * (iw - 0.05) : 0, cy, 0.07)
      box(leaf, iw, ih, 0.035, leafM)
      box(leaf, 0.02, 0.18, 0.012, metal, dir * (iw / 2 - 0.06), 0, 0.022) // manija embutida
      add(iw * 2 + 0.1, 0.05, 0.05, metal, -dir * iw / 2, oh / 2 + 0.03, 0.07) // riel
    } else {
      const n = (o.leaves || 1) >= 2 ? 2 : 1
      const lw = n === 2 ? iw / 2 - 0.003 : iw
      for (let i = 0; i < n; i++) {
        // Bisagra: 1 hoja → o.hinge; 2 hojas → cada una en su costado.
        const hs = n === 2 ? (i === 0 ? -1 : 1) : (o.hinge === 'right' ? 1 : -1)
        const p = pivotAt(hs * iw / 2, cy, 0)
        box(p, lw, ih, 0.04, leafM, -hs * lw / 2, 0, 0)
        picaporte(p, -hs * (lw - 0.07), hs)
        for (const yy of [ih / 2 - 0.2, 0, -ih / 2 + 0.2]) box(p, 0.012, 0.1, 0.012, metal, 0, yy, towardRoom * 0.022)
        if (open) p.rotation.y = hs * towardRoom * 1.45
      }
    }
    return
  }
  // Hoja de ventana: perfil de 4 lados + vidrio, armada en `parent` centrada en (x, y, z).
  const sash = (parent, w, h, x, y, z) => {
    const S = 0.035
    box(parent, w, S, 0.04, fm, x, y + h / 2 - S / 2, z)
    box(parent, w, S, 0.04, fm, x, y - h / 2 + S / 2, z)
    box(parent, S, h, 0.04, fm, x - w / 2 + S / 2, y, z)
    box(parent, S, h, 0.04, fm, x + w / 2 - S / 2, y, z)
    box(parent, w - 2 * S, h - 2 * S, 0.008, glass, x, y, z)
  }
  const knob = (parent, x, y, vertical = true) => box(parent, vertical ? 0.015 : 0.1, vertical ? 0.1 : 0.015, 0.02, metal, x, y, 0.035)
  if (style === 'fixed') {
    add(iw, ih, 0.008, glass)
  } else if (style === 'casement') {
    const n = Math.max(1, Math.min(2, o.leaves || 2))
    const w = iw / n
    for (let i = 0; i < n; i++) {
      const hingeLeft = n === 2 ? i === 0 : o.hinge !== 'right'
      const hx = hingeLeft ? -iw / 2 + w * i : -iw / 2 + w * (i + 1)
      const p = pivotAt(hx, 0, 0)
      const sx = hingeLeft ? w / 2 : -w / 2
      sash(p, w, ih, sx, 0, 0)
      knob(p, sx + (hingeLeft ? 1 : -1) * (w / 2 - 0.06), 0)
      if (open) p.rotation.y = (hingeLeft ? -1 : 1) * 1.4 // abre hacia adentro
    }
  } else if (style === 'awning') {
    // Banderola: bisagra abajo, la parte de arriba se inclina hacia adentro.
    const p = pivotAt(0, -ih / 2, 0)
    sash(p, iw, ih, 0, ih / 2, 0)
    knob(p, 0, ih - 0.06, false)
    if (open) p.rotation.x = 0.5
  } else if (style === 'hung') {
    sash(g, iw, ih / 2 + 0.02, 0, ih / 4 - 0.01, -0.022)
    const lower = pivotAt(0, open ? ih / 2 - 0.04 : 0, 0)
    sash(lower, iw, ih / 2 + 0.02, 0, -ih / 4 + 0.01, 0.022)
    knob(lower, 0, 0.03, false)
  } else {
    sash(g, iw / 2 + 0.02, ih, iw / 4 - 0.01, 0, -0.022)
    const moving = pivotAt(open ? iw / 2 - 0.04 : 0, 0, 0)
    sash(moving, iw / 2 + 0.02, ih, -iw / 4 + 0.01, 0, 0.022)
    knob(moving, -0.04, 0)
  }
}

function rebuildEnvironment() {
  if (envGroup) {
    scene.remove(envGroup)
    envGroup.traverse((o) => {
      if (!o.geometry?.userData?._cutCached) o.geometry?.dispose() // M2: ver rebuildScene
      o.userData?._srcGeo?.dispose() // E2b: geometría fuente huérfana si la pared/piso tenía corte
      o.material?.dispose?.()
    })
  }
  roofGroup = null // el traverse de arriba ya dispuso su geometría/material (era hijo de envGroup)
  envGroup = new THREE.Group()
  envOpeningMeshes = []
  envStructureMeshes = []
  const env = project.current.environments?.[0]
  if (grid) grid.visible = !env
  if (env) {
    const M = 0.001
    const L = env.dimensions.length * M
    const Wd = env.dimensions.width * M
    const Hh = env.dimensions.height * M
    const floorColor = new THREE.Color(env.colors?.floor || '#e7e8ea')
    const wallColor = new THREE.Color(env.colors?.wall || '#f0f1f2')
    const fl = env.floor || {}
    const floorSelected = project.selectedFloor || project.groupSelection.floor
    const floorOpacity = (fl.opacity ?? 100) / 100
    const texSizeMm = fl.texture_size_mm || 600
    // Losa fina con la cara superior EXACTA en y=0 (antes 2cm de espesor a
    // y=-0.011 → colgaba 21mm por debajo de la base de las paredes y "sobresalía").
    const FLOOR_T = 0.004
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(L, FLOOR_T, Wd),
      new THREE.MeshStandardMaterial({
        color: fl.texture ? 0xffffff : floorColor,
        map: fl.texture
          ? getTexture(fl.texture, env.dimensions.length / texSizeMm, env.dimensions.width / texSizeMm)
          : null,
        roughness: 0.9,
        emissive: floorSelected ? 0x2b7fc4 : 0x000000,
        emissiveIntensity: floorSelected ? 0.25 : 0,
        transparent: floorOpacity < 1,
        opacity: floorOpacity
      })
    )
    floor.receiveShadow = true
    // Piso oculto: no se dibuja, pero sigue tocable (click derecho / mantener
    // presionado) para volver a mostrarlo o desbloquearlo.
    if (fl.hidden) {
      floor.material.colorWrite = false
      floor.material.depthWrite = false
      floor.receiveShadow = false
    }
    floor.position.set(L / 2, -FLOOR_T / 2, Wd / 2)
    floor.userData.isFloor = true
    envGroup.add(floor)
    envStructureMeshes.push(floor)
    const wallDefs = {
      back: { size: [L, Hh, 0.08], pos: [L / 2, Hh / 2, -0.041] },
      left: { size: [0.08, Hh, Wd], pos: [-0.041, Hh / 2, Wd / 2] },
      right: { size: [0.08, Hh, Wd], pos: [L + 0.041, Hh / 2, Wd / 2] }
    }
    for (const [key, def] of Object.entries(wallDefs)) {
      // No dibujar la pared fija si ya se convirtió a módulo individualmente
      // (walls_migrated solo es true con las 3 convertidas).
      if (env.walls_migrated || !env.walls?.[key] || project.modules.some((m) => m.boundaryWall === key)) continue
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(...def.size),
        new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.85, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
      )
      wall.castShadow = true
      wall.receiveShadow = true
      wall.position.set(...def.pos)
      wall.userData.wallKey = key
      envGroup.add(wall)
      envStructureMeshes.push(wall)
    }
    // Aberturas embutidas en la pared: ventana corrediza de vidrio o puerta con manija
    ;(env.openings || []).forEach((o, openingIdx) => {
      const ow = o.width * M, oh = o.height * M
      const openingSelected = openingIdx === project.selectedOpeningIndex
      const openingGroup = new THREE.Group()
      buildOpeningShape(openingGroup, o, ow, oh, openingSelected)
      if (o.wallModuleId) {
        const wallMod = project.modules.find((m) => m.id === o.wallModuleId)
        if (!wallMod) return // huérfana (no debería pasar, ver removeOpeningsForModule): se omite
        const world = wallModuleOpeningTransform(wallMod.transform, wallMod.parameters, o)
        openingGroup.position.set(world.x * M, world.y * M, world.z * M)
        openingGroup.rotation.y = world.rotationY
      } else if (o.wall === 'back') {
        openingGroup.position.set(o.x * M + ow / 2, (o.sill || 0) * M + oh / 2, -0.041)
      } else {
        openingGroup.rotation.y = Math.PI / 2
        openingGroup.position.set(o.wall === 'left' ? -0.041 : L + 0.041, (o.sill || 0) * M + oh / 2, o.x * M + ow / 2)
      }
      openingGroup.traverse((child) => {
        if (child.isMesh) {
          child.userData.openingIndex = openingIdx
          envOpeningMeshes.push(child)
        }
      })
      envGroup.add(openingGroup)
    })

    // Techo / cielorraso (sub-proyecto D). Grupo propio, solo-lectura (no
    // raycasteable). La visibilidad la maneja updateCameraDir (auto-ocultar) +
    // project.roofView.show; acá solo se (re)construye la geometría.
    roofGroup = new THREE.Group()
    const cd = env.dimensions
    const baseY = cd.height / 1000
    if (env.ceiling?.enabled) {
      const pts = ceilingShape(env)
      const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x / 1000, z / 1000)))
      const geo = new THREE.ShapeGeometry(shape)
      const op = (env.ceiling.opacity ?? 100) / 100
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(env.ceiling.color || '#e8e8e8'),
        roughness: 0.95, side: THREE.DoubleSide,
        transparent: op < 1, opacity: op
      })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.rotation.x = Math.PI / 2 // ShapeGeometry (X,Y,0) con Y=z_mm -> (X,0,Y): sobre la sala
      mesh.position.y = baseY + (env.ceiling.offsetMm || 0) / 1000
      roofGroup.add(mesh)
    }
    if (env.roof) {
      const bb = bbox(ceilingShape(env))
      const oh = env.roof.overhangMm || 0
      const rect = { x0: bb.x0 - oh, z0: bb.z0 - oh, x1: bb.x1 + oh, z1: bb.z1 + oh }
      const { positions, indices } = roofSolid(rect, env.roof, cd.height)
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geo.setIndex(indices)
      geo.computeVertexNormals()
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(env.roof.color || '#c8c8c8'),
        roughness: 0.9, flatShading: true, side: THREE.DoubleSide
      })
      roofGroup.add(new THREE.Mesh(geo, mat))
    }
    if (roofGroup.children.length) {
      envGroup.add(roofGroup)
      applyRoofVisibility()
    } else {
      roofGroup = null
    }
  }
  scene.add(envGroup)
}

// Plano vertical de la pared que contiene la abertura, para arrastrarla dentro
// de su propio plano (no en el piso, como los módulos). Para una pared-módulo
// (opening.wallModuleId) el plano sale de su transform (posición + rotación);
// para las 3 paredes fijas se mantiene el cálculo axis-aligned de siempre.
function wallPlaneFor(opening, env) {
  const M = 0.001
  if (opening.wallModuleId) {
    const wallMod = project.modules.find((m) => m.id === opening.wallModuleId)
    if (wallMod) {
      const world = wallModuleOpeningTransform(wallMod.transform, wallMod.parameters, opening)
      const normal = wallModuleNormal(wallMod.transform)
      const constant = -(world.x * normal.x + world.z * normal.z) * M
      return new THREE.Plane(new THREE.Vector3(normal.x, 0, normal.z), constant)
    }
  }
  const L = env.dimensions.length * M
  if (opening.wall === 'left') return new THREE.Plane(new THREE.Vector3(1, 0, 0), 0.041)
  if (opening.wall === 'right') return new THREE.Plane(new THREE.Vector3(1, 0, 0), -(L + 0.041))
  return new THREE.Plane(new THREE.Vector3(0, 0, 1), 0.041) // 'back'
}

// Arranca el redimensionado (P) de una ventana/puerta: según a qué borde del
// marco esté más cerca el clic, extiende ancho (izq/der) o alto (arriba/abajo).
function startOpeningPush(hit) {
  const idx = hit.object.userData.openingIndex
  const env = project.current.environments?.[0]
  const opening = env?.openings[idx]
  if (!env || !opening) return
  const local = hit.object.worldToLocal(hit.point.clone())
  const geo = hit.object.geometry.parameters
  const nx = local.x / (geo.width / 2)
  const ny = local.y / (geo.height / 2)
  const edge = Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? 'right' : 'left') : (ny > 0 ? 'top' : 'bottom')
  const wallMod = opening.wallModuleId ? project.modules.find((m) => m.id === opening.wallModuleId) : null
  const extent = wallRefExtent(opening.wallModuleId || opening.wall, env, project.modules)
  openingPushState = {
    index: idx,
    axis: wallMod ? wallModuleAxis(wallMod.transform) : (opening.wall === 'back' ? { x: 1, z: 0 } : { x: 0, z: 1 }),
    wallLen: extent.length,
    wallHeight: extent.height,
    edge,
    plane: wallPlaneFor(opening, env),
    start: hit.point.clone(),
    startWidth: opening.width,
    startHeight: opening.height,
    startX: opening.x,
    startSill: opening.sill || 0
  }
  controls.enabled = false
}

// Snap del módulo arrastrado a aristas de vecinos; se apila si queda sobre otro.
// Nunca traspasa las paredes del ambiente ni se superpone con otros muebles.
// Lógica compartida con el alta por click (project.js) en engine/Placement.js.
function computeSnap(excludeId, dims, nx, nz, rotationY = 0, currentY = 0, mount = 'floor') {
  const env = project.current.environments?.[0]
  return sharedComputeSnap(project.modules, excludeId, dims, nx, nz, env, rotationY, currentY, mount)
}

// Radio de enganche del imán "al ras contra pared" (wallEdgeFlushSnap), en
// píxeles de pantalla (ver pxToMm). Ampliado de 24 a 48: con 24 el arrastre
// normal podía "saltear" la zona de enganche en un solo frame y el módulo
// quedaba superpuesto/detrás de la pared en vez de quedar al ras — reportado
// en vivo. El movimiento libre (milimétrico, más allá de este radio) sigue
// intacto: esto solo agranda el radio en el que el imán agarra, no agrega
// ningún clamp nuevo.
const WALL_SNAP_PX = 20

// Umbral en píxeles de pantalla convertido a mm según la distancia cámara→target
// del frame — así el imán se siente igual de "pegajoso" sin importar el zoom.
function pxToMm(px) {
  const dist = camera.position.distanceTo(controls.target)
  const vFov = (camera.fov * Math.PI) / 180
  const worldPerPx = (2 * Math.tan(vFov / 2) * dist) / renderer.domElement.clientHeight
  return worldPerPx * px * 1000
}

// Las 4 esquinas mundiales (mm) del pie de un módulo, en el orden de footprintCorners.
function worldFootprint(m) {
  const dims = { width: m.parameters.width, depth: m.parameters.depth }
  return footprintCorners(dims).map((c) =>
    cornerWorldPosition(m.transform.x, m.transform.z, dims, m.transform.rotation_y || 0, c)
  )
}

// --- Guía visual (arista al ras entre paredes / cara empujada) ---
function clearGuide() {
  clearSnapGhost()
  clearWallGuide()
}
function clearWallGuide() {
  if (!guideGroup) return
  scene.remove(guideGroup)
  guideGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
  guideGroup = null
}

// Rectángulo (contorno) vertical en verde lima entre dos puntos mundiales
// {x,z} (mm), de y=0 a `heightMm`. `strong` = enganchado (opaco); si no,
// guía tenue previa. Siempre por delante de las paredes (depthTest off).
function drawGuideRect(p1, p2, heightMm, strong) {
  clearWallGuide()
  const M = 0.001
  const h = (heightMm || 2600) * M
  const a = [p1.x * M, 0, p1.z * M]
  const b = [p2.x * M, 0, p2.z * M]
  const pts = [
    new THREE.Vector3(a[0], 0, a[2]), new THREE.Vector3(b[0], 0, b[2]),
    new THREE.Vector3(b[0], h, b[2]), new THREE.Vector3(a[0], h, a[2]),
    new THREE.Vector3(a[0], 0, a[2])
  ]
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0x12a150, transparent: true, opacity: strong ? 1 : 0.35, depthTest: false })
  )
  line.renderOrder = 998
  guideGroup = new THREE.Group()
  guideGroup.add(line)
  scene.add(guideGroup)
}

// Durante el arrastre de un módulo cualquiera: dibuja la guía de arista al ras
// contra las paredes (fuerte si va a enganchar, tenue si solo se está acercando).
function updateWallGuide(A, x, z) {
  if (!A) { clearGuide(); return }
  const others = project.modules.filter((m) => m.isWall && m.id !== A.id)
  if (!others.length) { clearGuide(); return }
  const movingWorld = worldFootprint({ ...A, transform: { ...A.transform, x, z } })
  const info = wallEdgeSnapDetail(movingWorld, others.map(worldFootprint), wallSnapMm(A), pxToMm(90))
  if (!info) { clearWallGuide(); return }
  drawGuideRect(info.edge[0], info.edge[1], A.parameters.height, info.engaged)
}

// Imán del arrastre en la herramienta Mover: imán de aristas de vecinos
// cercanos (con su giro real) y al ras contra las paredes. Los muebles además
// nunca quedan metidos en otro mueble ni en una pared (resolveOverlaps): se
// corren hasta quedar al ras. Las paredes se mueven libres (sin anti-superposición).
const NEIGHBOR_SNAP_PX = 14
// Imán corto para piezas que se acomodan al milímetro (zócalos).
const FINE_SNAP_PX = 6
// Radio del imán de vecinos: chico y medido en pantalla (14 px, entre 5 y
// 40 mm) — engancha al acercarse pero se suelta apenas se sigue unos mm más
// allá, así se puede dejar una luz a propósito. Alt = sin imán.
function neighborSnapMm(A) {
  if (snapFree) return 0
  return isPlinth(A) ? Math.min(8, pxToMm(FINE_SNAP_PX)) : Math.min(40, Math.max(5, pxToMm(NEIGHBOR_SNAP_PX)))
}
function wallSnapMm(A) {
  if (snapFree) return 0
  return pxToMm(A && isPlinth(A) ? FINE_SNAP_PX : WALL_SNAP_PX)
}
function snapModule(id, nx, nz) {
  const A = project.modules.find((m) => m.id === id)
  const rotY = A.transform.rotation_y || 0
  const snapMm = neighborSnapMm(A)
  // Imán de aristas de vecinos + línea guía fantasma (tenue al acercarse,
  // fuerte cuando engancha: ahí es donde queda el mueble).
  const det = snapMm > 0
    ? neighborEdgeSnapDetail(project.modules, id, A.parameters, nx, nz, snapMm, rotY, snapMm * 3, A.transform.y || 0)
    : { x: nx, z: nz, guides: [] }
  let { x, z } = det
  // Las guías del Metro son solo referencia visual: NO frenan ni enganchan a los
  // muebles (antes el origen del mueble quedaba pegado a la línea y no salía).
  // Imán de aristas al ras contra las PAREDES — para TODOS los módulos: los
  // muebles se pegan a la pared, y las paredes entre sí (spec 2026-08-27).
  const walls = project.modules.filter((m) => m.isWall && m.id !== id)
  if (walls.length) {
    const movingWorld = worldFootprint({ ...A, transform: { ...A.transform, x, z } })
    const corr = wallEdgeFlushSnap(movingWorld, walls.map(worldFootprint), wallSnapMm(A))
    if (corr) { x += corr.dx; z += corr.dz }
    updateWallGuide(A, x, z)
  } else {
    clearGuide()
  }
  if (!A.isWall) {
    ;({ x, z } = resolveOverlaps(project.modules, id, A.parameters, x, z, A.transform.y || 0, rotY))
  }
  drawSnapGhost(det.guides) // después de clearGuide/updateWallGuide (que la borrarían)
  return { x, y: A.transform.y || 0, z }
}

// Línea guía fantasma del imán: un rectángulo vertical a trazos sobre la cara
// donde se pega el mueble (verde = enganchado, gris azulado tenue = cerca).
let snapGhostGroup = null
let snapFree = false // Alt apretado durante el arrastre: sin imanes
function clearSnapGhost() {
  if (!snapGhostGroup) return
  scene?.remove(snapGhostGroup)
  snapGhostGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
  snapGhostGroup = null
}
function drawSnapGhost(guides) {
  clearSnapGhost()
  if (!guides?.length || !scene) return
  const M = 0.001
  snapGhostGroup = new THREE.Group()
  for (const g of guides) {
    const pt = (u, y) => (g.axis === 'x' ? new THREE.Vector3(g.at * M, y * M, u * M) : new THREE.Vector3(u * M, y * M, g.at * M))
    const ext = 60 // se pasa un poco de los muebles para que se lea como línea guía
    const a = g.from - ext, b = g.to + ext
    const pts = [pt(a, g.y0), pt(b, g.y0), pt(b, g.y1), pt(a, g.y1), pt(a, g.y0)]
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineDashedMaterial({ color: g.engaged ? 0x12a150 : 0x7a8ca3, dashSize: 0.04, gapSize: 0.025, transparent: true, opacity: g.engaged ? 1 : 0.55, depthTest: false })
    )
    line.computeLineDistances()
    line.renderOrder = 999
    line.raycast = () => {}
    snapGhostGroup.add(line)
    if (g.engaged) {
      // Plano translúcido: se ve dónde va a quedar la cara del mueble.
      const w = b - a, h = g.y1 - g.y0
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(w * M, h * M),
        new THREE.MeshBasicMaterial({ color: 0x12a150, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false, depthTest: false })
      )
      plane.position.copy(pt((a + b) / 2, (g.y0 + g.y1) / 2))
      if (g.axis === 'x') plane.rotation.y = Math.PI / 2
      plane.renderOrder = 998
      plane.raycast = () => {}
      snapGhostGroup.add(plane)
    }
  }
  scene.add(snapGhostGroup)
}

// --- Herramienta Mover estilo SketchUp: punto de agarre + imán punto a punto ---
// Al apretar sobre un mueble se toma el punto de inferencia (esquina o punto
// medio de una arista, abajo o arriba) más cercano al dedo/puntero: ESE punto
// sigue al dedo y se engancha exacto sobre las esquinas/puntos medios de otros
// muebles y paredes (ej. la esquina de un bajo sobre la esquina del de al lado).
// Radios en píxeles de pantalla: con el dedo más grandes (el dedo tapa el punto).
const MOVE_GRAB_PX = { touch: 46, mouse: 24 }
const MOVE_POINT_SNAP_PX = { touch: 32, mouse: 18 }
const MOVE_ANCHOR_COLOR = 0x2b7fc4
const MOVE_SNAP_COLOR = 0x12a150
let moveSnapGroup = null

// Puntos de inferencia (mm, mundo) de un módulo: esquinas del pie y puntos
// medios de sus aristas, a la altura de la base y del tope (con su giro real).
function moduleInferencePoints(m) {
  const y0 = m.transform.y || 0
  const y1 = y0 + (m.parameters.height || 0)
  const c = worldFootprint(m) // TL, TR, BL, BR
  const pts = []
  // Esquineros: su planta no es el rectángulo ancho × fondo (brazo B, separadores
  // del diamante). Se agarra / engancha desde las esquinas reales de su contorno:
  // las de los laterales de cada brazo, las traseras y los separadores.
  if (m.structure?.corner && m.pieces?.length) {
    const dims = { width: m.parameters.width, depth: m.parameters.depth }
    const seen = new Set()
    for (const p of m.pieces) {
      if (!p.box || p.box.ry || !/^(Lateral extremo|Trasera brazo|Separador lateral)/.test(p.name)) continue
      const b = p.box
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const w = cornerWorldPosition(m.transform.x, m.transform.z, dims, m.transform.rotation_y || 0,
          { cx: b.cx + sx * b.sx / 2, cz: b.cz + sz * b.sz / 2 })
        const k = `${Math.round(w.x)},${Math.round(w.z)}`
        if (seen.has(k)) continue
        seen.add(k)
        for (const y of [y0, y1]) pts.push({ x: w.x, y, z: w.z, kind: 'endpoint' })
      }
    }
    if (pts.length) return pts
  }
  for (const y of [y0, y1]) {
    for (const p of c) pts.push({ x: p.x, y, z: p.z, kind: 'endpoint' })
    for (const [a, b] of [[c[0], c[1]], [c[1], c[3]], [c[3], c[2]], [c[2], c[0]]]) {
      pts.push({ x: (a.x + b.x) / 2, y, z: (a.z + b.z) / 2, kind: 'midpoint' })
    }
  }
  return pts
}

// Puntos de inferencia de una figura dibujada (mundo, mm): las esquinas y los
// puntos medios de sus aristas marcadas (las que separan caras de más de 20°;
// no las diagonales de los triángulos). Cache por forma/posición.
const solidPointsCache = new WeakMap()
function solidInferencePoints(s) {
  const key = JSON.stringify([s.plane, s.profile, s.height, s.rotationDeg, s.cornerRadius, s.mesh?.tri.length])
  const hit = solidPointsCache.get(s)
  if (hit && hit.key === key) return hit.pts
  const { pos, tri } = solidWorldMesh(s)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setIndex(Array.from(tri))
  const edges = new THREE.EdgesGeometry(geo, 20).attributes.position.array
  geo.dispose()
  const seen = new Set()
  const pts = []
  const add = (x, y, z, kind) => {
    const k = `${Math.round(x)},${Math.round(y)},${Math.round(z)}`
    if (seen.has(k)) return
    seen.add(k)
    pts.push({ x, y, z, kind })
  }
  const segs = []
  for (let i = 0; i < edges.length; i += 6) {
    const [x1, y1, z1, x2, y2, z2] = edges.slice(i, i + 6)
    add(x1, y1, z1, 'endpoint'); add(x2, y2, z2, 'endpoint')
    if (Math.hypot(x2 - x1, y2 - y1, z2 - z1) > 30) add((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, 'midpoint')
    segs.push({ a: { x: x1, y: y1, z: z1 }, b: { x: x2, y: y2, z: z2 } })
  }
  solidPointsCache.set(s, { key, pts, segs })
  return pts
}
// Aristas (mundo, mm) de una figura, para el imán "en arista" de Mover.
function solidInferenceSegs(s) {
  solidInferencePoints(s)
  return solidPointsCache.get(s)?.segs || []
}
// Las 12 aristas de la caja de un mueble (base, tope y las 4 verticales),
// incluidas las de atrás aunque no se vean (como el imán de IngeTrazo).
function moduleInferenceSegs(m) {
  const y0 = m.transform.y || 0
  const y1 = y0 + (m.parameters.height || 0)
  const c = worldFootprint(m) // TL, TR, BL, BR
  const ring = [[c[0], c[1]], [c[1], c[3]], [c[3], c[2]], [c[2], c[0]]]
  const segs = []
  for (const y of [y0, y1]) for (const [a, b] of ring) segs.push({ a: { x: a.x, y, z: a.z }, b: { x: b.x, y, z: b.z } })
  for (const p of c) segs.push({ a: { x: p.x, y: y0, z: p.z }, b: { x: p.x, y: y1, z: p.z } })
  return segs
}
function moveSnapSegs(excludeIds) {
  const skip = new Set(excludeIds)
  return [...project.modules.filter((m) => !skip.has(m.id) && !m.hidden).flatMap(moduleInferenceSegs),
    ...project.drawnSolids.filter((s) => !skip.has(s.id) && !s.hidden && s.plane).flatMap(solidInferenceSegs)]
}
// El punto de una arista más cercano (en pantalla) a clientX/Y dentro de
// radiusPx: se mide en 2D y el punto exacto se saca con el rayo de la cámara
// por ese píxel (correcto en perspectiva). Devuelve mm de mundo + kind 'edge'.
const _edgeRay = new THREE.Raycaster()
function nearestScreenEdge(segs, clientX, clientY, radiusPx) {
  if (!segs?.length) return null
  let best = null
  for (const sg of segs) {
    const A = mmToClient(sg.a.x, sg.a.y, sg.a.z), B = mmToClient(sg.b.x, sg.b.y, sg.b.z)
    if (!A || !B) continue
    const dx = B.x - A.x, dy = B.y - A.y, L = dx * dx + dy * dy
    if (L < 4) continue
    const t = Math.max(0, Math.min(1, ((clientX - A.x) * dx + (clientY - A.y) * dy) / L))
    const d = Math.hypot(clientX - (A.x + t * dx), clientY - (A.y + t * dy))
    if (d <= radiusPx && (!best || d < best.d)) best = { sg, d }
  }
  if (!best) return null
  const r = container.value.getBoundingClientRect()
  _edgeRay.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera)
  const a = new THREE.Vector3(best.sg.a.x / 1000, best.sg.a.y / 1000, best.sg.a.z / 1000)
  const b = new THREE.Vector3(best.sg.b.x / 1000, best.sg.b.y / 1000, best.sg.b.z / 1000)
  const on = new THREE.Vector3()
  _edgeRay.ray.distanceSqToSegment(a, b, null, on)
  return { x: on.x * 1000, y: on.y * 1000, z: on.z * 1000, kind: 'edge', d: best.d }
}

// Punto mundial (mm) → píxel de pantalla (clientX/Y). null si queda detrás de la cámara.
function mmToClient(x, y, z) {
  const v = new THREE.Vector3(x / 1000, y / 1000, z / 1000).project(camera)
  if (v.z > 1) return null
  const r = container.value.getBoundingClientRect()
  return { x: (v.x * 0.5 + 0.5) * r.width + r.left, y: (-v.y * 0.5 + 0.5) * r.height + r.top }
}

// El punto más cercano (en pantalla) a clientX/Y dentro de radiusPx. Con
// atY se comparan TODOS proyectados a esa altura: alinea en planta (la esquina
// de una alacena se engancha sobre la de un bajo aunque estén a otra altura).
function nearestScreenPoint(points, clientX, clientY, radiusPx, atY = null) {
  let best = null
  for (const p of points) {
    const s = mmToClient(p.x, atY ?? p.y, p.z)
    if (!s) continue
    const d = Math.hypot(s.x - clientX, s.y - clientY)
    if (d <= radiusPx && (!best || d < best.d || (d < best.d + 3 && p.kind === 'endpoint' && best.kind !== 'endpoint'))) best = { ...p, d }
  }
  return best
}

function clearMoveSnap() {
  if (!moveSnapGroup) return
  scene.remove(moveSnapGroup)
  moveSnapGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
  moveSnapGroup = null
}

// Marcadores: punto de agarre (azul) y, si está enganchado, el destino (verde:
// cuadrado = esquina, X = punto medio) con una línea punteada entre los dos.
function showMoveSnap(anchor, target) {
  clearMoveSnap()
  if (!anchor) return
  moveSnapGroup = new THREE.Group()
  const dot = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 12), new THREE.MeshBasicMaterial({ color: target ? MOVE_SNAP_COLOR : MOVE_ANCHOR_COLOR, depthTest: false }))
  dot.position.set(anchor.x / 1000, anchor.y / 1000, anchor.z / 1000)
  dot.renderOrder = 999
  dot.userData.scalable = true
  moveSnapGroup.add(dot)
  if (target) {
    const mk = makeSnapMarker(target.kind || 'endpoint')
    mk.traverse((o) => { if (o.material) o.material.color.setHex(MOVE_SNAP_COLOR) })
    mk.position.set(target.x / 1000, target.y / 1000, target.z / 1000)
    moveSnapGroup.add(mk)
    if (Math.abs(target.y - anchor.y) > 1) {
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([dot.position.clone(), mk.position.clone()]),
        new THREE.LineDashedMaterial({ color: MOVE_SNAP_COLOR, dashSize: 0.03, gapSize: 0.02, depthTest: false })
      )
      line.computeLineDistances()
      line.renderOrder = 998
      moveSnapGroup.add(line)
    }
  }
  scene.add(moveSnapGroup)
}

// Agarre: el punto de inferencia del módulo más cercano al dedo/puntero, o el
// punto tocado si no hay ninguno cerca (agarre libre de siempre).
function moveGrabAnchor(mod, hitPoint, clientX, clientY, touch) {
  const p = nearestScreenPoint(moduleInferencePoints(mod), clientX, clientY, touch ? MOVE_GRAB_PX.touch : MOVE_GRAB_PX.mouse)
  if (p) return { x: p.x, y: p.y, z: p.z, kind: p.kind }
  return { x: hitPoint.x * 1000, y: hitPoint.y * 1000, z: hitPoint.z * 1000, kind: null }
}

// Destinos del imán punto a punto: puntos de los demás módulos (y paredes),
// sin los que se mueven en el mismo grupo.
function moveSnapTargets(excludeIds) {
  const skip = new Set(excludeIds)
  return [...project.modules.filter((m) => !skip.has(m.id) && !m.hidden).flatMap(moduleInferencePoints),
    ...project.drawnSolids.filter((s) => !skip.has(s.id) && !s.hidden && s.plane).flatMap(solidInferencePoints)]
}

// Imán punto a punto: dónde queda el ancla cruda (mm) y, si cae cerca en
// pantalla de un punto destino, la corrección para que coincidan exacto.
function pointSnap(st, rawAX, rawAZ) {
  if (snapFree || !st.anchor || !st.targets?.length) return null
  const sp = mmToClient(rawAX, st.anchor.y, rawAZ)
  if (!sp) return null
  // Zócalo: imán corto (se acomoda al mm; solo engancha bien pegado al punto).
  const fine = isPlinth(project.modules.find((m) => m.id === st.moduleId))
  const r = fine ? FINE_SNAP_PX : st.touch ? MOVE_POINT_SNAP_PX.touch : MOVE_POINT_SNAP_PX.mouse
  return nearestScreenPoint(st.targets, sp.x, sp.y, r, st.anchor.y)
}

// Imán del grupo: el mueble agarrado se pega a vecinos/paredes FUERA del grupo
// y todo el grupo se corre lo mismo (antes el grupo se movía sin ningún imán).
function snapGroupDelta(group, grabbedId, dx, dz) {
  const A = project.modules.find((m) => m.id === grabbedId)
  const o = group.modules.find((g) => g.id === grabbedId)
  if (!A || !o) return { dx, dz }
  const inGroup = new Set(group.modules.map((g) => g.id))
  const others = project.modules.filter((m) => !inGroup.has(m.id))
  const rotY = A.transform.rotation_y || 0
  let { x, z } = snapFree ? { x: o.x + dx, z: o.z + dz } : neighborEdgeSnap(others, grabbedId, A.parameters, o.x + dx, o.z + dz, neighborSnapMm(A), rotY)
  const walls = others.filter((m) => m.isWall)
  if (walls.length) {
    const moving = worldFootprint({ ...A, transform: { ...A.transform, x, z } })
    const corr = wallEdgeFlushSnap(moving, walls.map(worldFootprint), wallSnapMm(A))
    if (corr) { x += corr.dx; z += corr.dz }
  }
  return { dx: x - o.x, dz: z - o.z }
}

// Desplazamiento del arrastre (m) sobre el plano horizontal y = planeY desde
// startPt. Con la cámara casi horizontal (vista de frente/costado) ese plano
// queda "de canto": unos pocos píxeles mandaban el mueble metros atrás o
// adelante. En ese caso solo se mueve de costado (sobre el eje derecho de la
// cámara); la profundidad se cambia mirando desde arriba o con la flecha verde.
const GRAZING_RAY_Y = 0.22
// Mover agarrando una cara lateral o el frente: se arrastra en el plano de esa
// cara, así el objeto también sube y baja (estilo SketchUp). Agarrando la tapa
// sigue siendo sobre el piso. null si la cara es horizontal o el rayo va rasante.
function verticalGrabPlane(hit, anchorMm) {
  const n = hit?.face?.normal?.clone().transformDirection(hit.object.matrixWorld)
  if (!n || Math.abs(n.y) > 0.5) return null
  n.y = 0
  if (n.lengthSq() < 1e-6) return null
  n.normalize()
  if (Math.abs(raycaster.ray.direction.dot(n)) < 0.15) return null
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(anchorMm.x / 1000, anchorMm.y / 1000, anchorMm.z / 1000))
  const start = new THREE.Vector3()
  return raycaster.ray.intersectPlane(plane, start) ? { plane, start } : null
}
function vplaneDelta(v) {
  const pt = new THREE.Vector3()
  if (!raycaster.ray.intersectPlane(v.plane, pt)) return null
  let dx = (pt.x - v.start.x) * 1000, dy = (pt.y - v.start.y) * 1000, dz = (pt.z - v.start.z) * 1000
  // Inferencia de eje (como SketchUp): casi vertical → solo sube/baja (eje azul);
  // casi de costado → no cambia la altura. Así la perspectiva no lo desvía.
  const lat = Math.hypot(dx, dz)
  if (lat < Math.abs(dy) * 0.35) { dx = 0; dz = 0 } else if (Math.abs(dy) < lat * 0.35) dy = 0
  return { dx, dy, dz }
}
// Imán de altura: piso, la altura de partida, apoyado sobre otro mueble, colgado
// justo debajo, base o tapa alineada con la de otro.
function snapHeight(excludeIds, h, y, oy, touch) {
  const r = pxToMm(touch ? MOVE_POINT_SNAP_PX.touch : MOVE_POINT_SNAP_PX.mouse)
  const cands = [0, oy]
  for (const m of project.modules) {
    if (excludeIds.includes(m.id) || m.isWall) continue
    const by = m.transform.y || 0
    const bh = m.parameters.height
    cands.push(by + bh, by - h, by, by + bh - h)
  }
  let best = y
  let bd = r
  for (const c of cands) {
    const d = Math.abs(c - y)
    if (c >= 0 && d < bd) { bd = d; best = c }
  }
  return Math.max(0, Math.round(best))
}
function footprintBox(m, x, z) {
  const rot = m.transform.rotation_y || 0
  const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot))
  const { width: w, depth: d } = m.parameters
  const hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2
  return { x0: x + w / 2 - hw, x1: x + w / 2 + hw, z0: z + d / 2 - hd, z1: z + d / 2 + hd }
}
// Subiendo o bajando, el mueble se apoya sobre el de abajo (o frena contra el de
// arriba) en vez de atravesarlo o salir empujado de costado.
function stopVertical(A, x, z, y, prevY) {
  const a = footprintBox(A, x, z)
  const h = A.parameters.height
  for (const B of project.modules) {
    if (B.id === A.id || B.isWall) continue
    const b = footprintBox(B, B.transform.x, B.transform.z)
    if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) <= 1 || Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) <= 1) continue
    const bBot = B.transform.y || 0
    const bTop = bBot + B.parameters.height
    if (prevY >= bTop - 1 && y < bTop) y = bTop
    else if (prevY + h <= bBot + 1 && y + h > bBot) y = Math.max(0, bBot - h)
  }
  return y
}

function dragDelta(planeY, startPt) {
  const dir = raycaster.ray.direction
  if (Math.abs(dir.y) >= GRAZING_RAY_Y) {
    const pt = new THREE.Vector3()
    if (!raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY), pt)) return null
    return { dx: pt.x - startPt.x, dz: pt.z - startPt.z }
  }
  const fwd = camera.getWorldDirection(new THREE.Vector3()).setY(0)
  if (fwd.lengthSq() < 1e-6) return null
  fwd.normalize()
  const pt = new THREE.Vector3()
  if (!raycaster.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(fwd, startPt), pt)) return null
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x)
  const lateral = pt.clone().sub(startPt).dot(right)
  return { dx: right.x * lateral, dz: right.z * lateral }
}

// Imán de accesorios (heladera, cama, sillas…): se pegan a muebles, a otros
// accesorios y a las paredes del ambiente. Los grandes no se meten en otros; los
// chicos (vajilla, cubiertos) sí pueden ir dentro de un mueble.
function snapAccessory(id, nx, nz) {
  const a = project.accessories.find((o) => o.id === id)
  if (!a) return { x: nx, z: nz }
  const dims = { width: a.dimensions.width, depth: a.dimensions.depth, height: a.dimensions.height }
  const rot = a.transform.rotation_y || 0
  const asMod = (o) => ({ id: o.id, transform: o.transform, parameters: { width: o.dimensions.width, depth: o.dimensions.depth, height: o.dimensions.height } })
  const others = [...project.modules, ...project.accessories.filter((o) => o.id !== id).map(asMod)]
  const snapMm = Math.max(20, pxToMm(NEIGHBOR_SNAP_PX))
  let { x, z } = neighborEdgeSnap(others, id, dims, nx, nz, snapMm, rot)
  ;({ x, z } = envWallMagnet(x, z, dims.width, dims.depth, rot, project.current.environments?.[0], Math.max(60, pxToMm(WALL_SNAP_PX))))
  if (dims.height > 300) ({ x, z } = resolveOverlaps(others, id, dims, x, z, a.transform.y || 0, rot))
  return { x, z }
}

// --- Arrastrar una tarjeta de la biblioteca y soltarla en el piso 3D ---
let dragGhost = null

function groundPointFromEvent(e) {
  const rect = container.value.getBoundingClientRect()
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
  raycaster.setFromCamera(pointer, camera)
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const v = new THREE.Vector3()
  return raycaster.ray.intersectPlane(ground, v) ? v : null
}

// Punto de destino (corner mm) + snap para el template que se está arrastrando
function dragTargetSnap(e, template) {
  const pt = groundPointFromEvent(e)
  if (!pt) return null
  // Con la estructura: un esquinero ocupa también su brazo B (resolveOverlaps).
  const dims = { ...template.defaults, structure: template.structure }
  const nx = pt.x * 1000 - dims.width / 2
  const nz = pt.z * 1000 - dims.depth / 2
  return { dims, snapped: computeSnap(null, dims, nx, nz) }
}

function removeDragGhost() {
  if (!dragGhost) return
  scene.remove(dragGhost)
  dragGhost.geometry.dispose()
  dragGhost.material.dispose()
  dragGhost.children.forEach((c) => { c.geometry?.dispose(); c.material?.dispose() })
  dragGhost = null
}

// Un id arrastrado desde la biblioteca puede ser un módulo (templates.js) o un
// accesorio (accessories.js) — ambos catálogos comparten la forma { defaults }
// que necesita dragTargetSnap, así que el resto del flujo de arrastre es común.
function resolveDragItem(id) {
  if (!id) return null
  const op = getOpeningItem(id)
  if (op) return { kind: 'opening', item: op }
  const acc = getAccessory(id)
  if (acc) return { kind: 'accessory', item: acc }
  const shp = getShape(id)
  if (shp) return { kind: 'shape', item: shp }
  try {
    return { kind: 'module', item: getTemplate(id) }
  } catch {
    return null
  }
}

function onDragOver(e) {
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
  const id = draggingTemplateId.value
  if (!id) return
  const resolved = resolveDragItem(id)
  if (!resolved) return
  const result = dragTargetSnap(e, resolved.item)
  if (!result) return
  const { dims, snapped } = result
  if (!dragGhost) {
    const geo = new THREE.BoxGeometry(1, 1, 1)
    const mat = new THREE.MeshBasicMaterial({ color: 0x2b7fc4, transparent: true, opacity: 0.35, depthWrite: false })
    dragGhost = new THREE.Mesh(geo, mat)
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x2b7fc4 }))
    dragGhost.add(edges)
    scene.add(dragGhost)
  }
  dragGhost.scale.set(dims.width / 1000, dims.height / 1000, dims.depth / 1000)
  dragGhost.position.set(
    (snapped.x + dims.width / 2) / 1000,
    snapped.y / 1000 + dims.height / 2000,
    (snapped.z + dims.depth / 2) / 1000
  )
}

// Abertura soltada en el 3D: la pared bajo el cursor y la posición a lo largo
// de ella (mm desde su inicio, como opening.x). Sin pared bajo el cursor → null.
function wallDropTarget(e) {
  setPointerFromEvent(e)
  raycaster.setFromCamera(pointer, camera)
  for (const h of raycaster.intersectObjects([...envStructureMeshes, ...pieceMeshes], false)) {
    const key = h.object.userData.wallKey
    if (key) return { wallRef: key, x: key === 'back' ? h.point.x * 1000 : h.point.z * 1000 }
    let o = h.object
    while (o && !o.userData?.moduleId) o = o.parent
    const m = o && project.modules.find((mm) => mm.id === o.userData.moduleId)
    if (!m) continue
    if (!m.isWall) return null
    const c0 = cornerWorldPosition(m.transform.x, m.transform.z, m.parameters, m.transform.rotation_y || 0, { cx: 0, cz: 0 })
    const ax = wallModuleAxis(m.transform)
    return { wallRef: m.id, x: (h.point.x * 1000 - c0.x) * ax.x + (h.point.z * 1000 - c0.z) * ax.z }
  }
  return null
}

function onDragLeave(e) {
  if (e.target === container.value) removeDragGhost()
}

function onDrop(e) {
  e.preventDefault()
  const id = draggingTemplateId.value || e.dataTransfer?.getData('text/plain')
  removeDragGhost()
  draggingTemplateId.value = null
  if (!id) return
  const resolved = resolveDragItem(id)
  if (!resolved) return
  if (resolved.kind === 'opening') { project.addOpeningItem(resolved.item, wallDropTarget(e) || {}); return }
  const result = dragTargetSnap(e, resolved.item)
  if (!result) return
  if (resolved.kind === 'accessory') project.addAccessory(resolved.item, result.snapped)
  else if (resolved.kind === 'shape') project.addShape(resolved.item, result.snapped)
  else project.addModule(resolved.item, result.snapped)
}

function applyExplode() {
  const f = explodeState.value
  for (const g of pieceGroups) {
    // Con un módulo objetivo, solo ese explota
    const gf = (!project.explodeTarget || g.userData.moduleId === project.explodeTarget) ? f : 0
    g.position.copy(g.userData.basePos).addScaledVector(g.userData.explodeDir, gf)
    const label = g.children.find((c) => c.isCSS2DObject)
    if (label) label.element.style.opacity = gf > 0.3 ? '1' : '0'
  }
}

// --- Menú contextual: click derecho o mantener presionado (tablet/teléfono) ---
function openContextMenu(e) {
  const rect = container.value.getBoundingClientRect()
  // Punto del clic/toque en la pantalla; el menú se acomoda al abrirse (ver ctxMenuEl).
  const pos = { x: e.clientX, y: e.clientY }
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
  scene.updateMatrixWorld(true)
  raycaster.setFromCamera(pointer, camera)

  // Cota de la regla: prioridad sobre piezas/aberturas
  const rulerHit = raycaster.intersectObjects(rulerPickables, false)[0]
  if (rulerHit) {
    const rulerId = rulerHit.object.userData.rulerId
    selectMeasurement(rulerId)
    ctxMenu.value = { visible: true, ...pos, items: [{ label: '🗑 Eliminar cota', action: () => deleteMeasurement(rulerId) }] }
    return
  }

  // Accesorios (heladera, vajilla, etc.)
  const accHit = raycaster.intersectObjects(accessoryMeshes, false)[0]
  const dpFront = accHit ? raycaster.intersectObjects(detachedPieceMeshes, false)[0] : null
  if (accHit && (!dpFront || accHit.distance <= dpFront.distance + 0.002)) {
    const accId = accHit.object.userData.accessoryId
    project.selectAccessory(accId)
    const acc = project.accessories.find((a) => a.id === accId)
    ctxMenu.value = { visible: true, ...pos, items: [
      { label: acc?.locked ? '🔓 Desbloquear accesorio' : '🔒 Bloquear accesorio', action: () => project.toggleLock('accessories', accId) },
      { label: '🗑 Eliminar accesorio', action: () => project.removeAccessory(accId) }
    ] }
    return
  }

  // Pieza ya separada de su módulo: propio menú, no el de módulo/pieza.
  const dpHit = raycaster.intersectObjects(detachedPieceMeshes, false)[0]
  if (dpHit) {
    const id = dpHit.object.userData.detachedPieceId
    project.selectDetachedPiece(id)
    const dp = project.detachedPieces.find((x) => x.id === id)
    ctxMenu.value = { visible: true, ...pos, items: [
      { label: dp?.locked ? '🔓 Desbloquear pieza' : '🔒 Bloquear pieza', action: () => project.toggleLock('detached', id) },
      { label: '🗑 Eliminar pieza suelta', action: () => project.removeDetachedPiece(id) }
    ] }
    return
  }

  // Sólido dibujado: ofrece convertir el dibujo en una abertura (hueco
  // pasante) sobre lo que toque — reusa el motor de cortes de la
  // herramienta Hueco (E2b), no crea un cauce de corte nuevo. El sólido
  // original queda intacto; el corte es un objeto aparte (mismo criterio
  // que ya usa la herramienta Hueco).
  const dsHit = raycaster.intersectObjects(drawnSolidMeshes, false)[0]
  if (dsHit) {
    const dsId = dsHit.object.userData.drawnSolidId
    const solid = project.drawnSolids.find((x) => x.id === dsId)
    if (solid) {
      // Dos o más sólidos elegidos (Ctrl+clic o "Seleccionar varios"), con este
      // entre ellos: Herramientas de sólidos, en el orden en que se eligieron.
      const picked = project.groupSelection.solids
      if (picked.length >= 2 && picked.includes(dsId)) {
        ctxMenu.value = { visible: true, ...pos, items: OPS.map((op) => ({
          label: `⬢ ${OP_LABELS[op]}`,
          action: () => runSolidTool(op, [...picked])
        })) }
        return
      }
      project.selectModule(null)
      project.selectDrawnSolid(dsId)
      if (solid.mesh) return // forma libre: (todavía) sin "Hacer abertura"
      ctxMenu.value = { visible: true, ...pos, items: [{
        label: '▦ Hacer abertura',
        action: () => {
          const s = project.drawnSolids.find((x) => x.id === dsId)
          if (!s) return
          // Corta SOLO el objeto sobre el que está apoyada la figura (no todo
          // lo que su prisma toque en el ambiente), de lado a lado.
          const partial = cutFromDrawnSolid(s)
          const host = s.host || cutTargetKey(hostUnderPlane(partial.plane, { userData: { drawnSolidId: dsId } }, partial.profile))
          const thick = host ? hostThicknessMm(meshForTargetKey(host), partial.plane) : null
          const depth = thick ? Math.round(thick + 2) : boundedThroughDepth(partial.plane)
          const cutId = project.addCut({ ...partial, depth, ...(host ? { targets: [host] } : {}), sourceDrawnSolidId: dsId })
          project.selectDrawnSolid(null)
          project.selectCut(cutId)
        }
      }] }
    }
    return
  }

  // Un solo raycast contra piezas + aberturas + paredes fijas: gana lo que esté
  // MÁS CERCA de la cámara (antes se chequeaban por separado y una ventana
  // detrás de un mueble "ganaba" siempre, aunque el mueble clickeado estuviera
  // claramente delante).
  const fixedWalls = envStructureMeshes.filter((o) => o.userData.wallKey || o.userData.isFloor)
  const combinedHit = raycaster.intersectObjects([...envOpeningMeshes, ...pieceMeshes, ...fixedWalls], false)[0]
  if (!combinedHit) {
    ctxMenu.value.visible = false
    return
  }

  // Piso del ambiente: bloquear (la medida del ambiente no se toca), ocultar
  // (sigue ahí para volver a tocarlo) o eliminar el ambiente entero.
  if (combinedHit.object.userData.isFloor) {
    const env = project.current.environments?.[0]
    if (!env) { ctxMenu.value.visible = false; return }
    project.selectFloor()
    const hidden = !!env.floor?.hidden
    ctxMenu.value = { visible: true, ...pos, items: [
      { label: env.locked ? '🔓 Desbloquear piso' : '🔒 Bloquear piso', action: () => project.toggleLock('floor') },
      { label: hidden ? '👁 Mostrar piso' : '🚫 Ocultar piso', action: () => project.updateFloor({ hidden: !hidden }) },
      { label: '🗑 Eliminar ambiente (piso y paredes)', action: () => {
        if (env.locked) { project.lockNoticeSignal++; return }
        if (window.confirm('¿Eliminar el ambiente (piso y paredes)? Los muebles quedan.')) { project.removeEnvironment(); project.snapshot() }
      } }
    ] }
    return
  }

  // Pared fija: único ítem, convertir esa pared a módulo.
  if (combinedHit.object.userData.wallKey) {
    const key = combinedHit.object.userData.wallKey
    const label = { back: 'fondo', left: 'izquierda', right: 'derecha' }[key]
    ctxMenu.value = { visible: true, ...pos, items: [{
      label: `Convertir pared ${label} a módulo`,
      action: () => { const m = project.convertWallToModule(key); if (m) project.selectModule(m.id) }
    }] }
    return
  }

  if (combinedHit.object.userData.openingIndex !== undefined) {
    const idx = combinedHit.object.userData.openingIndex
    const opening = project.current.environments?.[0]?.openings[idx]
    if (opening) {
      const wallRefs = ['back', 'left', 'right', ...project.modules.filter((m) => m.isWall).map((m) => m.id)]
      const items = [
        { label: '◀ Mover 100mm', action: () => project.updateOpening(idx, { x: Math.max(0, opening.x - 100) }) },
        { label: 'Mover 100mm ▶', action: () => project.updateOpening(idx, { x: opening.x + 100 }) }
      ]
      if ((opening.style || '') !== 'fixed') {
        items.push({ label: opening.open ? '✕ Cerrar' : `↔ Abrir ${opening.type === 'window' ? 'ventana' : 'puerta'}`, action: () => project.updateOpening(idx, { open: !opening.open }) })
      }
      if (opening.type === 'window') {
        items.push(
          { label: '▲ Subir 100mm', action: () => project.updateOpening(idx, { sill: (opening.sill || 0) + 100 }) },
          { label: '▼ Bajar 100mm', action: () => project.updateOpening(idx, { sill: Math.max(0, (opening.sill || 0) - 100) }) }
        )
      }
      items.push(
        {
          label: '⇄ Cambiar de pared',
          action: () => {
            const nextEnv = project.current.environments[0]
            const next = cycleWallRef(wallRefs, opening.wallModuleId || opening.wall)
            const isMod = project.modules.some((m) => m.id === next && m.isWall)
            const nextLen = wallRefExtent(next, nextEnv, project.modules).length
            project.updateOpening(idx, {
              wallModuleId: isMod ? next : null,
              wall: isMod ? null : next,
              x: Math.max(0, Math.min(opening.x, nextLen - opening.width))
            })
          }
        },
        { label: `🗑 Eliminar ${opening.type === 'window' ? 'ventana' : 'puerta'}`, action: () => project.removeOpening(idx) }
      )
      ctxMenu.value = { visible: true, ...pos, items }
      return
    }
  }

  // Módulos / piezas
  const hit = combinedHit
  const { moduleId, pieceId } = hit.object.userData
  const mod = project.modules.find((m) => m.id === moduleId)
  const piece = mod?.pieces.find((p) => p.id === pieceId)
  const open = project.openModuleId === moduleId
  if (open) project.selectPiece(moduleId, pieceId)
  else project.selectModule(moduleId)
  project.clearMultiSelect()
  const items = [
    open
      ? { label: '▣ Agrupar módulo', action: () => project.closeModule() }
      : { label: '⊞ Desagrupar (elegir y mover piezas)', action: () => project.selectPiece(moduleId, pieceId) },
    { label: mod?.locked ? '🔓 Desbloquear módulo' : '🔒 Bloquear módulo', action: () => project.toggleLock('modules', moduleId) },
    { label: '⧉ Duplicar módulo', action: () => project.duplicateModule(moduleId) },
    { label: '↻ Rotar +90° (Y)', action: () => { project.selectModule(moduleId); project.rotateSelected('y', 90) } },
    { label: '↻ Rotar +45° (Y)', action: () => { project.selectModule(moduleId); project.rotateSelected('y', 45) } },
    { label: '⤺ Rotar +90° (X)', action: () => { project.selectModule(moduleId); project.rotateSelected('x', 90) } }
  ]
  if (piece && (piece.type === 'door' || piece.type === 'drawer_front')) {
    const isDoor = piece.type === 'door'
    const v = project.openFronts[`${moduleId}|${piece.name}`]
    // Cajón: "Abrir" lo deja al 100% (también si estaba a medio abrir).
    const isOpen = isDoor ? !!v : (v === true || v === 1)
    items.push({
      label: isOpen ? (isDoor ? '⬛ Cerrar puerta' : '⬛ Cerrar cajón') : (isDoor ? '⬜ Abrir puerta' : '⬜ Abrir cajón'),
      action: () => project.toggleFront(moduleId, piece.name)
    })
  }
  const drawerPieces = mod?.pieces.filter((p) => p.type === 'drawer_front') || []
  if (drawerPieces.length > 1) {
    const allFull = drawerPieces.every((p) => { const v = project.openFronts[`${moduleId}|${p.name}`]; return v === true || v === 1 })
    items.push({
      label: allFull ? '⬛⬛ Cerrar cajones' : '⬜⬜ Abrir cajones (100%)',
      action: () => project.toggleAllDrawers(moduleId)
    })
  }
  // "Abrir puertas" (todas las del módulo): solo tiene sentido con 2+ puertas —
  // con una sola sería idéntico a la opción individual de arriba.
  const doorPieces = mod?.pieces.filter((p) => p.type === 'door') || []
  if (doorPieces.length > 1) {
    const allOpen = doorPieces.every((p) => project.openFronts[`${moduleId}|${p.name}`])
    items.push({
      label: allOpen ? '⬛⬛ Cerrar puertas' : '⬜⬜ Abrir puertas',
      action: () => project.toggleAllFronts(moduleId)
    })
  }
  if (piece && open) {
    items.push({
      label: '✂ Separar pieza',
      action: () => project.separatePiece(moduleId, pieceId)
    })
  }
  if (open) items.push({ label: `🗑 Eliminar pieza${piece ? ` (${piece.name})` : ''}`, action: () => project.removeSelectedPiece() })
  items.push(
    { label: '🗑 Eliminar módulo', action: () => { project.selectModule(moduleId); project.removeSelected() } }
  )
  ctxMenu.value = { visible: true, ...pos, items }
}

// Zoom con la rueda (propio, reemplaza al de OrbitControls): el de la órbita
// achica la distancia al centro en proporción, así que cerca de él cada paso es
// más chico y nunca lo pasa (se siente topado). Acá cada paso avanza por la línea
// del cursor una fracción de la distancia a lo que hay bajo el cursor (mueble,
// pared, piso), con un paso mínimo: se puede entrar sin límite en cualquier parte,
// atravesando lo que haya. El centro de giro queda delante de la cámara, a la
// distancia de lo que se está mirando, y la dirección de la vista no cambia.
const ZOOM_MIN_STEP = 0.03 // m
const ZOOM_MIN_TARGET = 0.05 // m
const zoomGround = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
// Suave: cada paso de la rueda se anima (gsap) hacia su destino; los pasos
// seguidos se acumulan sobre el destino pendiente, así una ruedada rápida
// avanza todo lo que tiene que avanzar sin saltos.
let zoomTween = null
let zoomDest = null
function onWheelZoom(e) {
  if (!camera || !controls) return
  e.preventDefault()
  e.stopImmediatePropagation() // OrbitControls no hace su zoom
  if (!e.deltaY) return
  setPointerFromEvent(e)
  raycaster.setFromCamera(pointer, camera)
  const pending = zoomTween?.isActive() && zoomDest
  const fromPos = pending ? zoomDest.pos.clone() : camera.position.clone()
  const fromTarget = pending ? zoomDest.target.clone() : controls.target.clone()
  raycaster.ray.origin.copy(fromPos)
  const ray = raycaster.ray
  const targetDist = fromPos.distanceTo(fromTarget)
  const hit = raycaster.intersectObjects([...pieceMeshes, ...accessoryMeshes, ...detachedPieceMeshes, ...drawnSolidMeshes, ...envStructureMeshes], false)[0]
  let d = hit?.distance
  if (!d) {
    const g = ray.intersectPlane(zoomGround, new THREE.Vector3())
    d = g ? fromPos.distanceTo(g) : targetDist
  }
  d = Math.min(d, Math.max(targetDist * 4, 1))
  // Trackpad (pellizco o deltaMode línea) y ruedas de pasos grandes: proporcional y acotado.
  const px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY
  const notch = Math.min(3, Math.abs(px) / 100) || 0.2
  const k = Math.min(0.5, 0.15 * notch * (settings.camera?.zoomSpeed || 1))
  const zoomIn = px < 0
  const step = zoomIn ? Math.max(d * k, ZOOM_MIN_STEP * notch) : -Math.max(d, 0.2) * k * 1.3
  const pos = fromPos.addScaledVector(ray.direction, step)
  const forward = camera.getWorldDirection(new THREE.Vector3())
  const left = Math.max(ZOOM_MIN_TARGET, hit ? d - step : targetDist - step)
  const target = pos.clone().addScaledVector(forward, left)
  zoomTween?.kill()
  zoomDest = { pos, target }
  const smooth = settings.camera?.smoothing ?? 0.5
  if (smooth <= 0) {
    camera.position.copy(pos)
    controls.target.copy(target)
    controls.update()
  } else {
    const p0 = camera.position.clone(), t0 = controls.target.clone()
    const k = { t: 0 }
    zoomTween = gsap.to(k, {
      t: 1, duration: 0.18 + 0.22 * Math.min(1, smooth), ease: 'power2.out',
      onUpdate: () => {
        camera.position.lerpVectors(p0, pos, k.t)
        controls.target.lerpVectors(t0, target, k.t)
        controls.update()
      }
    })
  }
  markViewerActive()
}

// Mouse (como IngeTrazo): clic derecho SIN arrastrar = menú de opciones;
// arrastrar con el derecho = desplazar la cámara (y entonces no hay menú). En
// Linux el navegador manda 'contextmenu' al APRETAR, así que con mouse el menú
// se abre recién al soltar el botón derecho quieto (ver onPointerUp).
let rightDown = null
let rightDragged = false
let lastMouseCtx = false
function onContextMenu(e) {
  e.preventDefault()
  if (lastMouseCtx) return
  contextMenuAt(e)
}
// Rueda + derecho apretados juntos: desplaza la cámara (en vez de orbitar).
let chordPan = null
function onChordMove(e) {
  if (e.pointerType !== 'mouse' || !controls) return
  if ((e.buttons & 6) === 6) {
    if (!chordPan) { chordPan = { x: e.clientX, y: e.clientY }; controls.enableRotate = false }
    controls._pan((e.clientX - chordPan.x) * controls.panSpeed, (e.clientY - chordPan.y) * controls.panSpeed)
    controls.update()
    chordPan = { x: e.clientX, y: e.clientY }
    rightDragged = true
  } else if (chordPan) { chordPan = null; controls.enableRotate = true }
}
function contextMenuAt(e) {
  // Metro (B4): click derecho sobre una guía → eliminarla (o borrarlas todas)
  if (project.tool === 'tape' && !project.exploded) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const prev = raycaster.params.Line.threshold
    raycaster.params.Line.threshold = 0.18
    const gHit = raycaster.intersectObjects(guidesGroup ? guidesGroup.children : [], false)[0]
    raycaster.params.Line.threshold = prev
    if (gHit) {
      const id = gHit.object.userData.guideId
      const rect = container.value.getBoundingClientRect()
      // Punto del clic/toque en la pantalla; el menú se acomoda al abrirse (ver ctxMenuEl).
  const pos = { x: e.clientX, y: e.clientY }
      ctxMenu.value = { visible: true, ...pos, items: [
        { label: '🗑 Eliminar guía', action: () => project.removeGuide(id) },
        { label: `🗑 Borrar todas las guías (${project.guides.length})`, action: () => project.clearGuides() }
      ] }
      return
    }
  }
  // Multitarea: con cualquier herramienta elegida (mover, rotar, estirar, pintar,
  // medir…) el clic derecho igual abre el menú del mueble. Solo no, mientras se
  // está dibujando un croquis o un hueco (ahí el clic es parte del dibujo).
  if (project.exploded || ((project.tool === 'sketch' || project.tool === 'hole') && sketchState)) return
  // Si hubo arrastre (pan con click derecho), no abrir menú
  // (con mouse eso ya lo resolvió onPointerUp con su propio punto de apriete)
  if (!lastMouseCtx && downPos && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return
  openContextMenu(e)
}

function onGlobalPointerDown(e) {
  if (!ctxMenu.value.visible) return
  if (e.target.closest?.('.ctx-menu')) return
  ctxMenu.value.visible = false
}

function onGlobalKeyDown(e) {
  // Rotar figura: tipear los grados + Enter gira exacto (negativo = al revés).
  if (dsRotateState && !e.target?.closest?.('input, textarea, select')) {
    const st = dsRotateState
    if (/^[0-9]$/.test(e.key) || e.key === '.' || e.key === ',' || (e.key === '-' && !st.typed)) { st.typed += e.key === ',' ? '.' : e.key; if (dimLabel.value) dimLabel.value.textContent = `${st.typed}°`; e.preventDefault(); return }
    if (e.key === 'Backspace') { st.typed = st.typed.slice(0, -1); e.preventDefault(); return }
    if (e.key === 'Enter') {
      const v = parseFloat(st.typed)
      if (Number.isFinite(v)) applyDrawnSolidRotate(v)
      endDrawnSolidRotate(); e.preventDefault(); return
    }
  }
  // Mover (estilo SketchUp): durante un arrastre, ↑/↓ pasa a subir/bajar, → al
  // eje X y ← al eje Z, desde donde está el módulo en ese momento.
  if (project.tool === 'move' && moveFreeState?.moduleId && /^Arrow(Up|Down|Left|Right)$/.test(e.key)) {
    const dir = e.key === 'ArrowUp' || e.key === 'ArrowDown' ? [0, 1, 0] : e.key === 'ArrowRight' ? [1, 0, 0] : [0, 0, 1]
    e.preventDefault()
    moveFreeState = null
    clearMoveSnap()
    startAxisDrag(new THREE.Vector3(...dir))
    return
  }
  // Tipeo de largo (segmento) / altura (extrude) + fijado de eje con Shift.
  if ((project.tool === 'sketch' || project.tool === 'hole') && sketchState) {
    const _tag = e.target.tagName
    // Guarda: si el foco está en un input (p.ej. el paso de grilla de la barra
    // de opciones), los dígitos NO se capturan como largo del croquis.
    if (_tag !== 'INPUT' && _tag !== 'SELECT' && _tag !== 'TEXTAREA') {
      if (/^[0-9]$/.test(e.key) || e.key === '.' || e.key === ',') {
        sketchState.typed += e.key
        sketchReflowTyped()
        return
      }
      if (e.key === 'Backspace' && sketchState.typed) {
        sketchState.typed = sketchState.typed.slice(0, -1)
        sketchReflowTyped()
        return
      }
      if (e.key === 'Shift') { // fija el eje actualmente enganchado
        sketchState.lockKey = sketchState._lockKey || sketchState.lockKey
        return
      }
      if (e.key === 'Enter') {
        const val = parseFloat(sketchState.typed.replace(',', '.'))
        if (sketchState.phase === 'depth') {
          // E2b: Enter confirma el hueco; la profundidad tipeada (>0, no pasante) sobreescribe
          sketchCommitHole(project.holeThrough ? 'through'
            : (Number.isFinite(val) && val > 0 ? val : (typeof sketchState.depth === 'number' ? sketchState.depth : project.holeDepth)))
          return
        }
        if (sketchState.phase === 'extrude') {
          // Tipeado: conserva el sentido actual (adentro/afuera); "-30" invierte.
          let h = sketchState.height
          if (Number.isFinite(val) && val !== 0) h = val * (sketchState.height < 0 ? -1 : 1)
          if (h < 0 && sketchState.host) { sketchCommitHole(-h); return }
          sketchCommitSolid(sketchState.pendingProfile, Math.abs(h))
          return
        }
        if (sketchState.phase === 'draw') {
          if (Number.isFinite(val) && val > 0) {
            if (sketchState.mode === 'line' && sketchState.verts.length) {
              // confirma un segmento de largo exacto en la dirección vigente
              const from = sketchState.verts[sketchState.verts.length - 1]
              const dirUV = sketchState._curUV
                ? norm2([sketchState._curUV[0] - from[0], sketchState._curUV[1] - from[1]])
                : (sketchAxes().find((a) => a.key === sketchState.lockKey)?.dirUV || [1, 0])
              sketchState.verts.push([from[0] + dirUV[0] * val, from[1] + dirUV[1] * val])
              sketchState.typed = ''
              sketchState._curUV = null; sketchState._lockKey = null
              redrawSketchPreview()
              return
            }
            if ((sketchState.mode === 'circle' || sketchState.mode === 'polygon') && sketchState.verts.length === 1) {
              const c = sketchState.verts[0]
              const dir = sketchState._curUV
                ? norm2([sketchState._curUV[0] - c[0], sketchState._curUV[1] - c[1]])
                : [1, 0]
              const rim = [c[0] + dir[0] * val, c[1] + dir[1] * val]
              const sh = project.sketchShape
              const prof = sketchState.mode === 'circle'
                ? circleProfile(c, rim, sh.circleSegments)
                : polygonProfile(c, rim, sh.polygonSides)
              if (prof.length >= 3) {
                sketchState.pendingProfile = prof; sketchState.phase = sketchState.hole ? 'depth' : 'extrude'; sketchState.height = 0
              }
              sketchState.typed = ''; sketchState._curUV = null; sketchState._lockKey = null
              redrawSketchPreview()
              return
            }
            if (sketchState.mode === 'arc' && sketchState.verts.length === 2) {
              const [A, B] = sketchState.verts
              const mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]
              const chord = [B[0] - A[0], B[1] - A[1]]
              const cl = Math.hypot(chord[0], chord[1]) || 1
              const perp = [-chord[1] / cl, chord[0] / cl]
              let s = 1
              if (sketchState._curUV) {
                const du = sketchState._curUV[0] - mid[0]
                const dv = sketchState._curUV[1] - mid[1]
                s = du * perp[0] + dv * perp[1] >= 0 ? 1 : -1
              }
              const M = [mid[0] + perp[0] * val * s, mid[1] + perp[1] * val * s]
              const prof = arcSegmentProfile(A, B, M, project.sketchShape.circleSegments)
              if (prof.length >= 3) {
                sketchState.pendingProfile = prof; sketchState.phase = sketchState.hole ? 'depth' : 'extrude'; sketchState.height = 0
              }
              sketchState.typed = ''; sketchState._curUV = null; sketchState._lockKey = null
              redrawSketchPreview()
              return
            }
          }
          // sin largo tipeado: intentar cerrar
          if (sketchState.verts.length >= 3) {
            sketchState.phase = sketchState.hole ? 'depth' : 'extrude'
            sketchState.pendingProfile = sketchState.verts.slice()
            sketchState.height = 0
            sketchState.typed = ''
            redrawSketchPreview()
          }
          return
        }
      }
    }
  }
  // Metro: con una arista enganchada, se puede tipear el offset perpendicular
  // exacto y confirmarlo con Enter (estilo SketchUp).
  if (project.tool === 'tape' && guideDrawState && (guideDrawState.edge || guideDrawState.axis || guideDrawState.infer)) {
    const tag = e.target.tagName
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') { /* cae al resto */ }
    else if (/^[0-9]$/.test(e.key) || e.key === '.' || e.key === ',') { guideDrawState.typed += e.key; tapeTyped.value = guideDrawState.typed; return }
    else if (e.key === 'Backspace' && guideDrawState.typed) { guideDrawState.typed = guideDrawState.typed.slice(0, -1); tapeTyped.value = guideDrawState.typed; return }
    else if (e.key === 'Enter') { commitGuideTyped(); return }
  }
  if (project.tool === 'ruler' && rulerPoints.length === 1) {
    const rtag = e.target.tagName
    if (rtag !== 'INPUT' && rtag !== 'SELECT' && rtag !== 'TEXTAREA') {
      if (/^[0-9]$/.test(e.key) || e.key === '.' || e.key === ',') { rulerTyped += e.key; updateRulerPreview(); return }
      if (e.key === 'Backspace' && rulerTyped) { rulerTyped = rulerTyped.slice(0, -1); updateRulerPreview(); return }
      if (e.key === 'Enter' && rulerTyped) { finishRulerTyped(); return }
    }
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && project.groupCount > 1) return
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if ((project.tool === 'sketch' || project.tool === 'hole') && sketchState && sketchState.phase === 'draw' && sketchState.verts.length) {
      const tag = e.target.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      sketchState.verts.pop()
      redrawSketchPreview()
      return
    }
    if (project.selectedCutId && !project.selectedModuleId && !project.selectedPieceId &&
        !project.selectedDrawnSolidId && !project.selectedAccessoryId && !project.selectedDetachedPieceId && project.selectedOpeningIndex === null) {
      const tag = e.target.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      project.removeCut(project.selectedCutId)
      return
    }
    if (project.selectedDrawnSolidId && !project.selectedModuleId && !project.selectedPieceId &&
        !project.selectedAccessoryId && !project.selectedDetachedPieceId && project.selectedOpeningIndex === null) {
      const tag = e.target.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      project.removeDrawnSolid(project.selectedDrawnSolidId)
      return
    }
    if (project.selectedRefPlan && !project.selectedModuleId && !project.selectedDrawnSolidId) {
      const tag = e.target.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      project.clearRefPlan()
      return
    }
    if (project.selectedGuideId) {
      const tag = e.target.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      project.removeGuide(project.selectedGuideId)
      if (guideDrawState) { guideDrawState = null; clearTapeLabel(); clearGuidePreview(); clearTapeHover(); if (controls) controls.enabled = true; unlockControlsForDrag() }
      return
    }
    if (!selectedRulerId) return
    const tag = e.target.tagName
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
    deleteMeasurement(selectedRulerId)
    return
  }
  if (e.key !== 'Escape') return
  ctxMenu.value.visible = false
  if (marqueeState || marqueePending) { cancelMarquee(); return }
  if (project.groupCount > 1 && !moveFreeState && !gizmoState) { project.clearGroupSelection(); return }
  if (project.multiSelectMode) { project.setMultiSelectMode(false); return }
  if (pieceFreeState) {
    const st = pieceFreeState
    pieceFreeState = null
    if (st.active || st.sticky) dragPieceBy(st, { x: 0, y: 0, z: 0 }) // vuelve a donde estaba
    clearMoveSnap(); controls.enabled = true; return
  }
  if (project.openModuleId) { project.closeModule(); return }
  if (refPlanMoveState) { refPlanMoveState = null; unlockControlsForDrag(); rebuildRefPlan(); reapplyCutsAfterDrag(); return }
  if (dsPushState) { cancelDrawnSolidPush(); return }
  if (dsRotateState) { cancelDrawnSolidRotate(); return }
  if (drawnSolidMoveState) { drawnSolidMoveState = null; clearMoveSnap(); unlockControlsForDrag(); flushFigureDrag(); rebuildDrawnSolids(); reapplyCutsAfterDrag(); return }
  if (sketchState) { sketchClear(); return }
  if (rulerPoints.length) clearRulerHover()
  if (selectedRulerId) deselectMeasurement()
  project.selectGuide(null)
  if (guideDrawState) { guideDrawState = null; clearTapeLabel(); clearGuidePreview(); clearTapeHover(); if (controls) controls.enabled = true; unlockControlsForDrag() }
  if (push) endPush()
  else clearPushSelection()
  if (rotateState) endRotate()
  else clearRotateSelection()
  if (project.tool) project.setTool(project.tool)
  project.clearMultiSelect()
}

// Soltar Shift libera el eje fijado del lápiz Línea (Task 5).
function onGlobalKeyUp(e) {
  if (e.key === 'Shift' && sketchState) sketchState.lockKey = null
}

// Paneo lateral dedicado (click del scroll + click derecho juntos, computadora
// con mouse): desplaza cámara y objetivo en el eje horizontal de la cámara,
// con la misma fórmula que usa OrbitControls para su pan (mismo "feel").
function sidePan(deltaXpx) {
  const offset = camera.position.clone().sub(controls.target)
  const targetDistance = offset.length() * Math.tan((camera.fov / 2) * Math.PI / 180)
  const panAmount = (2 * deltaXpx * targetDistance) / renderer.domElement.clientHeight
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0)
  right.multiplyScalar(-panAmount)
  camera.position.add(right)
  controls.target.add(right)
}

// --- Selección (tap corto) y arrastre de módulo seleccionado ---
// ¿Hay algo bajo el puntero que no sea el piso/fondo? (para no empezar un
// recuadro encima de un mueble, pared, flecha, cota, etc.)
function marqueeBlockerHit() {
  const objs = [...pieceMeshes, ...accessoryMeshes, ...detachedPieceMeshes, ...drawnSolidMeshes,
    ...rulerPickables, ...moveHandleMeshes, ...envOpeningMeshes,
    ...envStructureMeshes.filter((o) => o.userData.wallKey)]
  if (refPlanMesh) objs.push(refPlanMesh)
  if (gizmoGroup) gizmoGroup.traverse((o) => { if (o.isMesh) objs.push(o) })
  if (spaceMeshesGroup) spaceMeshesGroup.traverse((o) => { if (o.isMesh) objs.push(o) })
  return raycaster.intersectObjects(objs, false)[0] || null
}

function onMarqueePointerCancel(e) {
  if (e.pointerType === 'touch') activeTouchIds.delete(e.pointerId)
  cancelMarquee()
  cancelTouchGrab()
  if (aimState && e.pointerId === aimState.id) cancelAim()
}

function updateMarqueeBox() {
  const st = marqueeState
  if (!st || !container.value) return
  const r = container.value.getBoundingClientRect()
  marquee.value = {
    visible: true,
    x: Math.min(st.x0, st.x1) - r.left, y: Math.min(st.y0, st.y1) - r.top,
    w: Math.abs(st.x1 - st.x0), h: Math.abs(st.y1 - st.y0)
  }
}

// Rectángulo en pantalla (px de la ventana) que ocupa un objeto 3D; null si
// queda detrás de la cámara.
const _mqBox = new THREE.Box3()
const _mqV = new THREE.Vector3()
function screenRectOf(obj) {
  _mqBox.setFromObject(obj)
  if (_mqBox.isEmpty()) return null
  const r = container.value.getBoundingClientRect()
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, front = 0
  for (let i = 0; i < 8; i++) {
    _mqV.set(i & 1 ? _mqBox.max.x : _mqBox.min.x, i & 2 ? _mqBox.max.y : _mqBox.min.y, i & 4 ? _mqBox.max.z : _mqBox.min.z)
    _mqV.project(camera)
    if (_mqV.z > 1) continue
    front++
    const x = r.left + (_mqV.x + 1) / 2 * r.width
    const y = r.top + (1 - _mqV.y) / 2 * r.height
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y)
  }
  return front ? { minX, minY, maxX, maxY } : null
}

// Selecciona todo lo que toca el recuadro (muebles, figuras, accesorios, piezas
// sueltas; las paredes no). Shift/Ctrl suma a lo que ya estaba.
function finishMarquee(st) {
  const sel = { minX: Math.min(st.x0, st.x1), maxX: Math.max(st.x0, st.x1), minY: Math.min(st.y0, st.y1), maxY: Math.max(st.y0, st.y1) }
  const touches = (o) => {
    const b = screenRectOf(o)
    return b && b.maxX >= sel.minX && b.minX <= sel.maxX && b.maxY >= sel.minY && b.minY <= sel.maxY
  }
  const out = { modules: [], solids: [], accessories: [], detached: [], floor: false }
  for (const g of modulesGroup?.children || []) {
    const id = g.userData.moduleId
    const mod = id && project.modules.find((m) => m.id === id)
    if (mod && touches(g)) out.modules.push(id)
  }
  // Piso del ambiente: entra cuando el recuadro lo abarca entero (si no, casi
  // cualquier recuadro lo tocaría, porque se arrastra desde el piso).
  const floorMesh = envStructureMeshes.find((o) => o.userData.isFloor)
  if (floorMesh) {
    const b = screenRectOf(floorMesh)
    if (b && b.minX >= sel.minX && b.maxX <= sel.maxX && b.minY >= sel.minY && b.maxY <= sel.maxY) out.floor = true
  }
  const pick = (meshes, key, list) => {
    for (const m of meshes) {
      const id = m.userData[key]
      if (id != null && !list.includes(id) && touches(m)) list.push(id)
    }
  }
  pick(drawnSolidMeshes, 'drawnSolidId', out.solids)
  pick(accessoryMeshes, 'accessoryId', out.accessories)
  pick(detachedPieceMeshes, 'detachedPieceId', out.detached)
  project.setGroupSelection(out, st.additive)
}

function cancelMarquee() {
  if (marqueePending) { clearTimeout(marqueePending.timer); marqueePending = null }
  if (marqueeState) {
    marqueeState = null
    marquee.value = { visible: false, x: 0, y: 0, w: 0, h: 0 }
    if (controls) controls.enabled = true
  }
}

// Foto del grupo para moverlo junto (si el elemento agarrado es parte de él).
function groupDragFor(kind, id) {
  if (project.groupCount < 2 || !project.groupSelection[kind].includes(id)) return null
  return project.groupSnapshot()
}

// Mueble o accesorio bajo el dedo (el más cercano); sin paredes ni bloqueados.
function touchGrabTarget() {
  const mh = raycaster.intersectObjects(pieceMeshes, false)[0]
  const ah = raycaster.intersectObjects(accessoryMeshes, false)[0]
  if (ah && (!mh || ah.distance <= mh.distance + 0.002)) {
    const a = project.accessories.find((x) => x.id === ah.object.userData.accessoryId)
    return a && !a.locked ? { kind: 'accessories', id: a.id, point: ah.point.clone(), hit: ah } : null
  }
  if (mh) {
    const m = project.modules.find((x) => x.id === mh.object.userData.moduleId)
    return m && !m.locked && !m.isWall ? { kind: 'modules', id: m.id, point: mh.point.clone(), hit: mh } : null
  }
  return null
}

function startTouchGrab(target, e) {
  const grabX = e.clientX, grabY = e.clientY
  const isSel = target.kind === 'modules'
    ? target.id === project.selectedModuleId || project.groupSelection.modules.includes(target.id)
    : target.id === project.selectedAccessoryId || project.groupSelection.accessories.includes(target.id)
  const begin = () => {
    if (!isSel) {
      if (target.kind === 'modules') project.selectModule(target.id)
      else project.selectAccessory(target.id)
    }
    const el = target.kind === 'modules'
      ? project.modules.find((m) => m.id === target.id)
      : project.accessories.find((a) => a.id === target.id)
    if (!el) return
    const group = groupDragFor(target.kind, el.id)
    // Mueble: punto de agarre (esquina/punto medio cerca del dedo) que se
    // engancha punto a punto, igual que la herramienta Mover.
    let anchor = null, start = target.point.clone()
    if (target.kind === 'modules') {
      anchor = moveGrabAnchor(el, target.point, grabX, grabY, true)
      setPointerFromEvent({ clientX: grabX, clientY: grabY })
      raycaster.setFromCamera(pointer, camera)
      const p = new THREE.Vector3()
      if (raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -anchor.y / 1000), p)) start = p
      else anchor = null
    }
    setPointerFromEvent({ clientX: grabX, clientY: grabY })
    raycaster.setFromCamera(pointer, camera)
    const ptMm = { x: target.point.x * 1000, y: target.point.y * 1000, z: target.point.z * 1000 }
    const v = verticalGrabPlane(target.hit, anchor || ptMm)
    moveState = {
      ...(target.kind === 'modules' ? { moduleId: el.id } : { accessoryId: el.id }),
      active: false,
      plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -start.y),
      start,
      orig: { ...el.transform },
      y: el.transform.y || 0,
      v,
      group,
      ...(anchor ? {
        anchor,
        anchorOff: { x: anchor.x - el.transform.x, z: anchor.z - el.transform.z },
        targets: moveSnapTargets(group ? group.modules.map((g) => g.id) : [el.id]),
        touch: true
      } : {})
    }
    if (anchor) showMoveSnap(anchor, null)
    controls.enabled = false // el dedo ya no gira la cámara: mueve el mueble
  }
  if (isSel) { begin(); return }
  touchGrab = {
    id: e.pointerId, x: e.clientX, y: e.clientY,
    timer: setTimeout(() => { touchGrab = null; begin(); navigator.vibrate?.(25) }, TOUCH_GRAB_MS)
  }
}
function cancelTouchGrab() {
  if (touchGrab) { clearTimeout(touchGrab.timer); touchGrab = null }
}

function onPointerDown(e) {
  lastPointerTouch = e.pointerType === 'touch' || e.pointerType === 'pen'
  lastMouseCtx = e.pointerType === 'mouse'
  // Pieza levantada con un clic (Mover): este clic la suelta donde está.
  if (pieceFreeState?.sticky) {
    pieceFreeState = null
    clearMoveSnap()
    controls.enabled = true
    swallowPointerUp = true
    project.snapshot?.()
    reapplyCutsAfterDrag()
    return
  }
  if (e.pointerType === 'mouse' && e.button === 2) { rightDown = { x: e.clientX, y: e.clientY }; rightDragged = false; return }
  if (e.pointerType === 'touch') {
    activeTouchIds.add(e.pointerId)
    // Segundo dedo (pellizco/paneo): nunca recuadro ni agarre.
    if (activeTouchIds.size > 1) { cancelMarquee(); cancelTouchGrab() }
  }
  // Herramienta de precisión con el dedo: mira arriba del dedo, se marca al levantar.
  if (!e.__aimed && e.pointerType === 'touch' && PRECISE_TOOLS.includes(project.tool) && !project.exploded) {
    if (activeTouchIds.size === 1) {
      aimState = { id: e.pointerId, prevRotate: controls.enableRotate, prevPan: controls.enablePan }
      controls.enableRotate = false
      controls.enablePan = false
      updateAimCursor(e)
      onPointerMove(aimedEvent(e, 'pointermove'))
    } else {
      cancelAim() // 2º dedo: pellizco/zoom de la cámara, no marca nada
    }
    return
  }
  downPos = { x: e.clientX, y: e.clientY }
  justConfirmedCut = false // C4: nunca sobrevive más de un gesto
  ctxMenu.value.visible = false
  // Long-press en táctil abre el menú contextual
  clearTimeout(longPressTimer)
  clearTimeout(rulerLongPressTimer)
  longPressFired = false
  // Combo click del scroll (medio) + click derecho: paneo lateral, tiene
  // prioridad sobre cualquier otra interacción y le saca el control a
  // OrbitControls mientras ambos botones sigan presionados.
  if ((e.buttons & 6) === 6) {
    sidePanState = { x: e.clientX }
    controls.enabled = false
    return
  }
  // Selección por recuadro, solo con la herramienta Seleccionar y empezando en
  // el vacío (piso/fondo). Mouse o lápiz: arrastrar. Dedo: dejarlo quieto
  // MARQUEE_TOUCH_MS y después arrastrar (si se mueve antes, gira la cámara).
  if (!project.tool && !project.exploded && !push && !sketchState && e.button === 0) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    if (!marqueeBlockerHit()) {
      const base = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, additive: e.shiftKey || e.ctrlKey || e.metaKey }
      if (e.pointerType !== 'touch') {
        marqueeState = { ...base, active: false }
      } else if (activeTouchIds.size === 1) {
        marqueePending = {
          ...base,
          timer: setTimeout(() => {
            const p = marqueePending
            marqueePending = null
            if (!p) return
            marqueeState = { ...p, active: true, timer: undefined }
            controls.enabled = false // corta el giro de cámara que había empezado con el dedo
            navigator.vibrate?.(15)
            updateMarqueeBox()
          }, MARQUEE_TOUCH_MS)
        }
      }
    }
  }
  // Herramienta Zoom en táctil (B1): el arrastre de 1 dedo hace dolly a mano
  // (OrbitControls no tiene un modo de dolly de 1 dedo). En desktop el mouse
  // ya lo resuelve OrbitControls solo (mouseButtons.LEFT = DOLLY).
  if (project.tool === 'zoom' && e.pointerType === 'touch') {
    if (zoomDragState) {
      // Bajó un 2º dedo mientras había un arrastre de dolly a mano en curso:
      // se cancela el arrastre manual y se deja el gesto a OrbitControls
      // (pellizco de 2 dedos — touches.TWO ya quedó pre-armado abajo).
      zoomDragState = null
      return
    }
    zoomDragState = { id: e.pointerId, lastY: e.clientY }
    // Pre-armar el pellizco de 2 dedos por si baja un 2º dedo: como
    // controls.enabled sigue true (no se deshabilita más), el composable de
    // gestos no lo va a pre-armar él solo mientras toolBusy() sea true.
    if (controls.touches) controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE
    return
  }
  if (project.tool === 'tape' && guideDrawState && guideDrawState.sticky && e.button === 0) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    // En táctil no hubo pointermove previo: se actualiza el destino con este toque.
    const sp2 = snapPointFromRay(guideDrawState.origin[1] / 1000, tapeSnapOpts())
    if (sp2) guideDrawState.cur = [sp2.x * 1000, sp2.y * 1000, sp2.z * 1000]
    guideDrawState.start = { x: e.clientX - 100, y: e.clientY } // fuerza "hubo desplazamiento" para fijar cur
    finishGuideDraw(e.clientX, e.clientY, e.ctrlKey)
    tapeSwallowUp = true
    return
  }
  // Metro (B4): tocar un punto de referencia (pieza o piso) arranca una guía.
  if (project.tool === 'tape' && !project.exploded && e.button === 0) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    // Origen imantado a esquinas/aristas de piezas y ambiente (P3); reserva:
    // piso y=0 (comportamiento previo).
    const sp = snapPointFromRay(0, { centerSnap: true })
    // Si el cursor está pegado a una guía, esa guía queda elegida y se toma de REFERENCIA: arrastrar
    // (o clic, mover, clic) crea una guía nueva paralela a ella, a la distancia que se lleve o se tipee.
    const onGuide = lastGuideSnap && lastGuideSnap.kind === 'line' ? project.guides.find((x) => x.id === lastGuideSnap.guideId) : null
    project.selectGuide(onGuide ? onGuide.id : null)
    const origin = sp ? [sp.x * 1000, sp.y * 1000, sp.z * 1000] : null
    if (origin) {
      guideDrawState = { origin, start: { x: e.clientX, y: e.clientY }, cur: origin.slice(), typed: '' }
      clearTapeHover() // a partir del primer click manda el preview, no el hover
      // Solo órbita y pan quedan bloqueados: la rueda sigue haciendo zoom para
      // alejarse y ver dónde fijar el segundo punto (como SketchUp).
      lockControlsForDrag()
      if (onGuide) {
        const d = onGuide.direction
        guideDrawState.edge = { a: [...onGuide.origin], b: [onGuide.origin[0] + d[0] * 1000, onGuide.origin[1] + d[1] * 1000, onGuide.origin[2] + d[2] * 1000] }
        guideDrawState.fromGuide = onGuide.id
      }
      // Si el primer click cae sobre/cerca de una arista de una pieza o pared,
      // "engancha" esa arista: el arrastre perpendicular previsualiza una guía
      // paralela a ella al offset perpendicular (estilo SketchUp).
      const eHit = onGuide ? null : raycaster.intersectObjects([...pieceMeshes, ...envStructureMeshes], false)[0]
      if (eHit) {
        const corners = boxCornersWorld(eHit.object)
        if (corners) {
          const edgesW = _BOX_EDGES_I.map(([i, j]) => [
            [corners[i].x * 1000, corners[i].y * 1000, corners[i].z * 1000],
            [corners[j].x * 1000, corners[j].y * 1000, corners[j].z * 1000],
          ])
          const p = [eHit.point.x * 1000, eHit.point.y * 1000, eHit.point.z * 1000]
          const ne = nearestEdge(edgesW, p)
          const thresholdMm = screenScale(eHit.point, 14) * 1000 // ≈14 px en unidades de mundo a esa profundidad
          if (ne && ne.dist <= thresholdMm) guideDrawState.edge = { a: ne.a, b: ne.b }
          guideDrawState.centerObj = eHit.object // pieza a cuyo centro se imanta el arrastre
        }
      }
      // Sin arista enganchada: si el origen cae sobre un eje mundial (X/Z/Y,
      // recta infinita por el origen del mundo), "engancha" ese eje — el
      // arrastre perpendicular previsualiza una guía paralela al eje.
      if (!guideDrawState.edge) {
        const p = [origin[0], origin[1], origin[2]] // origin ya es el punto snappeado, en mm
        const w = new THREE.Vector3(origin[0] / 1000, origin[1] / 1000, origin[2] / 1000)
        const na = nearestAxisAtPoint(p, screenScale(w, 14) * 1000) // ~14 px a esa profundidad
        if (na) guideDrawState.axis = { key: na.axis, dir: na.dir }
      }
      // El eje paralelo a la guía no se imanta (moverse sobre él no cambia la guía).
      if (guideDrawState.edge) {
        const e0 = guideDrawState.edge
        guideDrawState.skipAxes = [dominantAxis([e0.b[0] - e0.a[0], e0.b[1] - e0.a[1], e0.b[2] - e0.a[2]])]
      } else if (guideDrawState.axis) {
        guideDrawState.skipAxes = [{ x: 0, y: 1, z: 2 }[guideDrawState.axis.key]]
      }
    }
    return
  }
  // Croquis (E1): dibujar Línea/Rectángulo sobre un plano y hacer push-pull.
  if ((project.tool === 'sketch' || project.tool === 'hole') && !project.exploded && e.button === 0) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    if (!sketchState) {
      const pl = sketchPlaneUnderPointer()
      if (!pl) return
      const basis = planeBasis(pl.origin, pl.normal, pl.xAxis)
      sketchState = { basis, verts: [], mode: project.sketchMode, phase: 'draw', pendingProfile: null, height: 0, typed: '', lockKey: null, _curUV: null, _lockKey: null, hole: project.tool === 'hole', host: cutTargetKey(pl.obj), hostObj: pl.obj || null }
      clearSketchHover() // E1 (item A): a partir del primer click manda el preview, no el hover
      lockControlsForDrag()
    }
    const snap = sketchPointUV()
    if (!snap) return
    if (sketchState.phase === 'depth') {
      // E2b: click confirma el hueco con la profundidad actual
      sketchCommitHole(project.holeThrough ? 'through' : (typeof sketchState.depth === 'number' ? sketchState.depth : project.holeDepth))
      justConfirmedCut = true // C4: el pointerup de este mismo click no debe re-raycastear
      return
    }
    if (sketchState.phase === 'extrude') {
      // click confirma la altura actual (negativa = hueco en el objeto de abajo)
      if (sketchState.height < 0) { sketchCommitHole(-sketchState.height); justConfirmedCut = true; return }
      sketchCommitSolid(sketchState.pendingProfile, sketchState.height)
      return
    }
    if (sketchState.mode === 'rect') {
      if (sketchState.verts.length === 0) {
        sketchState.verts.push(snap.uv)
      } else {
        const prof = rectProfile(sketchState.verts[0], snap.uv)
        sketchState.phase = sketchState.hole ? 'depth' : 'extrude'; sketchState.pendingProfile = prof; sketchState.height = 0
      }
      sketchState.typed = ''
      sketchState._curUV = null; sketchState._lockKey = null
      return
    }
    if (sketchState.mode === 'circle' || sketchState.mode === 'polygon') {
      if (sketchState.verts.length === 0) {
        sketchState.verts.push(snap.uv)
      } else {
        const c = sketchState.verts[0]
        const rim = sketchState._curUV || snap.uv
        const sh = project.sketchShape
        sketchState.pendingProfile = sketchState.mode === 'circle'
          ? circleProfile(c, rim, sh.circleSegments)
          : polygonProfile(c, rim, sh.polygonSides)
        if (sketchState.pendingProfile.length >= 3) { sketchState.phase = sketchState.hole ? 'depth' : 'extrude'; sketchState.height = 0 }
      }
      sketchState.typed = ''; sketchState._curUV = null; sketchState._lockKey = null
      return
    }
    if (sketchState.mode === 'arc') {
      if (sketchState.verts.length < 2) {
        sketchState.verts.push(snap.uv)
      } else {
        const [A, B] = sketchState.verts
        const prof = arcSegmentProfile(A, B, snap.uv, project.sketchShape.circleSegments)
        if (prof.length >= 3) { sketchState.pendingProfile = prof; sketchState.phase = sketchState.hole ? 'depth' : 'extrude'; sketchState.height = 0 }
      }
      sketchState.typed = ''; sketchState._curUV = null; sketchState._lockKey = null
      return
    }
    // mode 'line'
    const first = sketchState.verts[0]
    const uv = sketchState._curUV || snap.uv // Task 5 llena _curUV con el bloqueo de eje aplicado
    if (first && sketchState.verts.length >= 3 &&
        Math.hypot(uv[0] - first[0], uv[1] - first[1]) < closeThresholdMm()) {
      sketchState.phase = sketchState.hole ? 'depth' : 'extrude'
      sketchState.pendingProfile = sketchState.verts.slice()
      sketchState.height = 0
      sketchState.typed = ''
      sketchState._curUV = null; sketchState._lockKey = null
      return
    }
    sketchState.verts.push(uv)
    sketchState.typed = ''
    sketchState._curUV = null; sketchState._lockKey = null
    return
  }
  if (e.pointerType === 'touch' && !push && !project.tool && !project.exploded) {
    const ev = { clientX: e.clientX, clientY: e.clientY }
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const grab = activeTouchIds.size === 1 && !project.multiSelectMode ? touchGrabTarget() : null
    const overRuler = raycaster.intersectObjects(rulerPickables, false)[0]
    if (overRuler) {
      // Sobre una cota: 2s para no borrarla sin querer al andar tocando la pantalla
      rulerLongPressTimer = setTimeout(() => {
        longPressFired = true
        if (controls) controls.enabled = true
        openContextMenu(ev)
      }, 2000)
    } else if (!marqueePending) {
      longPressTimer = setTimeout(() => {
        if (moveState?.active) return // ya está arrastrando el mueble: sin menú
        longPressFired = true
        moveState = null
        gizmoState = null
        if (controls) controls.enabled = true
        reapplyCutsAfterDrag() // C1
        openContextMenu(ev)
      }, grab ? 1000 : 600) // sobre un mueble: primero se agarra (0,35 s), el menú recién a 1 s quieto
    }
    if (grab) { startTouchGrab(grab, e); return }
  }
  // Multitarea en tablet/celular: con una herramienta elegida, mantener el dedo quieto
  // 0,7 s sobre un mueble abre su menú igual (salvo dibujando croquis/huecos).
  if (e.pointerType === 'touch' && project.tool && !['sketch', 'hole', 'tape'].includes(project.tool) && !push && !project.exploded && activeTouchIds.size === 1) {
    const ev = { clientX: e.clientX, clientY: e.clientY }
    clearTimeout(longPressTimer)
    longPressTimer = setTimeout(() => {
      if (moveState?.active || rotateState || push || gizmoState) return
      longPressFired = true
      moveState = null
      if (controls) controls.enabled = true
      openContextMenu(ev)
    }, 700)
  }
  // Modo extrusión (tecla P), en dos pasos: el primer click SELECCIONA la cara (la
  // resalta, no cambia ninguna medida); un click posterior — en cualquier punto —
  // arranca el arrastre que extruye esa cara ya bloqueada. Evita extruir sin querer
  // el primer lado que se toque.
  if (project.tool === 'push' && !push && !project.exploded && e.button === 0) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    // Con cara ya seleccionada (paso 1 hecho), el siguiente click SIEMPRE arranca el
    // arrastre, caiga donde caiga — incluso sobre el marco de una abertura. El check
    // de marco solo aplica cuando todavía no hay selección pendiente.
    if (pushSelectedFace) {
      startPushFromSelection(e)
      return
    }
    // Sólido dibujado con el lápiz: arrastrar su cara de arriba/abajo cambia la altura;
    // arrastrar una cara lateral empuja esa arista del perfil (ancho / profundidad).
    const dsPushHit = raycaster.intersectObjects(drawnSolidMeshes, false)[0]
    if (dsPushHit) {
      const pieceAhead = raycaster.intersectObjects(pieceMeshes, false)[0]
      if (!pieceAhead || dsPushHit.distance <= pieceAhead.distance) { startDrawnSolidPush(dsPushHit); return }
    }
    const frameHit = raycaster.intersectObjects(envOpeningMeshes.filter((m) => m.userData.isOpeningFrame), false)[0]
    if (frameHit) { startOpeningPush(frameHit); return }
    const hit = raycaster.intersectObjects(pieceMeshes, false)[0]
    if (hit) selectPushFace(hit)
    else clearPushSelection()
    return
  }
  // Modo rotar (tecla Q), mismo esquema de dos pasos que Extruir: el primer click
  // elige el eje (cara clickeada → eje local más cercano); el siguiente, en
  // cualquier punto, arranca el arrastre sobre ese eje ya fijado.
  if (project.tool === 'rotate' && !rotateState && !project.exploded && e.button === 0) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    if (dsRotateState?.clickMode) { endDrawnSolidRotate(); return } // 2º clic: fija el giro
    if (rotateSelectedAxis) {
      startRotateFromSelection(e)
      return
    }
    // Figura dibujada: se agarra y se gira alrededor de su centro (vertical).
    const dsRotHit = raycaster.intersectObjects(drawnSolidMeshes, false)[0]
    if (dsRotHit) {
      const pieceAhead = raycaster.intersectObjects(pieceMeshes, false)[0]
      if (!pieceAhead || dsRotHit.distance <= pieceAhead.distance) { startDrawnSolidRotate(dsRotHit, e); return }
    }
    const hit = raycaster.intersectObjects(pieceMeshes, false)[0]
    // Apretar y arrastrar sobre un mueble = girarlo sobre el eje vertical (lo
    // normal en muebles), en un solo gesto. Antes el eje salía de la cara
    // tocada: tocando el frente el mueble se "volcaba" hacia adelante.
    // Mayús + clic: eje según la cara (X/Z), en dos pasos como antes.
    if (hit) {
      selectRotateAxis(hit, e.shiftKey ? null : 'y')
      if (!e.shiftKey && rotateSelectedAxis) startRotateFromSelection(e)
    } else clearRotateSelection()
    return
  }
  // Modo Mover (M), estilo SketchUp: se agarra el módulo desde CUALQUIER punto y
  // sigue al puntero (con el offset del punto de agarre preservado), snap a
  // aristas/ejes, sin clamp al ambiente. Vale también para paredes — además
  // conservan sus manijas de borde-medio (mover en 1 grado de libertad,
  // perpendicular al borde, para alinearlas con precisión).
  if (project.tool === 'move' && !project.exploded && e.button === 0) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    // 00) Flechas X/Y/Z del seleccionado: mueven SOLO en ese eje (la Y es la
    //     única forma de subir/bajar). Antes el módulo se agarraba primero —las
    //     flechas están dentro de él— y todo arrastre quedaba horizontal.
    if (gizmoGroup) {
      const ghit = raycaster.intersectObjects(gizmoGroup.children, false)[0]
      const front = ghit ? raycaster.intersectObjects(pieceMeshes, false)[0] : null
      const otherAhead = front && front.object.userData.moduleId !== project.selectedModuleId && front.distance < ghit.distance
      // Una esquina del mueble bajo el puntero gana sobre la zona de agarre de la
      // flecha (no sobre la punta): si no, en muebles chicos las flechas tapaban las
      // esquinas y no se podía agarrar desde ahí para pegar arista con arista.
      const selMod = ghit && !ghit.object.userData.gizmoCone && !project.selectedPieceId
        ? project.modules.find((m) => m.id === project.selectedModuleId) : null
      const cornerNear = selMod && nearestScreenPoint(moduleInferencePoints(selMod).filter((q) => q.kind === 'endpoint'), e.clientX, e.clientY,
        e.pointerType !== 'mouse' ? MOVE_GRAB_PX.touch : MOVE_GRAB_PX.mouse)
      // Pieza elegida bajo el puntero (p. ej. el separador, finito, que queda debajo de
      // la flecha Y): gana la pieza, salvo que se toque la punta de una flecha.
      const onSelPiece = ghit && !ghit.object.userData.gizmoCone && !!project.selectedPieceId && (
        (front?.object.userData.pieceId === project.selectedPieceId && front.object.userData.moduleId === project.selectedModuleId) ||
        selectedPieceCornerNear(e))
      if (ghit?.object.userData.gizmoAxis && !otherAhead && !cornerNear && !onSelPiece && startAxisDrag(ghit.object.userData.gizmoAxis)) return
    }
    // 0) Sólido dibujado (E1): con la herramienta Mover activa tiene prioridad
    //    de agarre sobre las manijas de pared. Se arrastra dentro del plano de
    //    su croquis (una pared-plano desliza a lo largo de la pared; un sólido
    //    en el piso desliza sobre el piso, por construcción del plano).
    const dsHit = raycaster.intersectObjects(drawnSolidMeshes, false)[0]
    if (dsHit) {
      const id = dsHit.object.userData.drawnSolidId
      const s = project.drawnSolids.find((x) => x.id === id)
      if (s) {
        if (s.locked) { project.lockNoticeSignal++; return }
        if (id !== project.selectedDrawnSolidId) { project.selectModule(null); project.selectDrawnSolid(id) }
        // Estilo SketchUp, en 3D: se agarra la esquina / punto medio de arista más
        // cercano al dedo y se arrastra en el plano de la cara tocada (también sube
        // y baja); cerca de una esquina o punto medio de un mueble u otra figura,
        // ese punto se engancha exacto ahí (altura incluida). Ver dsMove* abajo.
        const touch = e.pointerType !== 'mouse'
        const own = solidInferencePoints(s)
        // Se agarra de una esquina / punto medio o, si no hay uno cerca, del
        // punto de la arista más cercana: ese punto es el que se lleva al destino.
        const grabPx = touch ? MOVE_GRAB_PX.touch : MOVE_GRAB_PX.mouse
        const near = nearestScreenPoint(own, e.clientX, e.clientY, grabPx) || nearestScreenEdge(solidInferenceSegs(s), e.clientX, e.clientY, grabPx * 0.7)
        const anchor = near ? { x: near.x, y: near.y, z: near.z, kind: near.kind }
          : { x: dsHit.point.x * 1000, y: dsHit.point.y * 1000, z: dsHit.point.z * 1000, kind: null }
        const v = verticalGrabPlane(dsHit, anchor)
        const hp = new THREE.Plane(new THREE.Vector3(0, 1, 0), -anchor.y / 1000)
        const start = new THREE.Vector3()
        if (v || raycaster.ray.intersectPlane(hp, start)) {
          drawnSolidMoveState = {
            id, startOrigin: [...s.plane.origin], anchor, v, start: v ? null : start.clone(), touch,
            targets: moveSnapTargets([id]),
            segs: moveSnapSegs([id]),
            mesh: dsHit.object,
          }
          showMoveSnap(anchor, null)
          lockControlsForDrag()
        }
      }
      return
    }
    // 1) Manija de borde-medio de una pared, si la hay.
    if (moveHandleMeshes.length) {
      const hit = raycaster.intersectObjects(moveHandleMeshes, false)[0]
      if (hit) {
        const mod = project.modules.find((m) => m.id === project.selectedModuleId)
        if (mod && hit.object.userData.edgeMid) {
          const { a, b } = hit.object.userData.edgeMid
          moveEdgeState = {
            moduleId: mod.id,
            normal: edgeWorldNormal(mod.transform.rotation_y || 0, a, b),
            origX: mod.transform.x, origZ: mod.transform.z, y: mod.transform.y || 0,
            startPt: null
          }
          controls.enabled = false
        }
        return
      }
    }
    // 1a) Accesorio (heladera, cama, sillas…): se agarra desde cualquier punto.
    const accMoveHit = raycaster.intersectObjects(accessoryMeshes, false)[0]
    const modAhead = accMoveHit ? raycaster.intersectObjects(pieceMeshes, false)[0] : null
    const dpAhead = accMoveHit ? raycaster.intersectObjects(detachedPieceMeshes, false)[0] : null
    if (accMoveHit && (!modAhead || accMoveHit.distance <= modAhead.distance + 0.002) &&
        (!dpAhead || accMoveHit.distance <= dpAhead.distance + 0.002)) {
      const id = accMoveHit.object.userData.accessoryId
      const a = project.accessories.find((x) => x.id === id)
      if (a) {
        if (id !== project.selectedAccessoryId) project.selectAccessory(id)
        const gp = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(a.transform.y || 0) / 1000)
        const pt = new THREE.Vector3()
        if (raycaster.ray.intersectPlane(gp, pt)) {
          moveFreeState = {
            startPt: pt.clone(),
            accessoryId: id,
            y: a.transform.y || 0,
            v: verticalGrabPlane(accMoveHit, { x: accMoveHit.point.x * 1000, y: accMoveHit.point.y * 1000, z: accMoveHit.point.z * 1000 }),
            offX: a.transform.x - pt.x * 1000,
            offZ: a.transform.z - pt.z * 1000,
            group: groupDragFor('accessories', id), ox: a.transform.x, oz: a.transform.z
          }
          controls.enabled = false
        }
      }
      return
    }
    // 1b) Agarrar una pieza YA separada, mismo estilo que un módulo entero
    // pero sin snap contra otros módulos (es un objeto libre, como un accesorio).
    const dpMoveHit = raycaster.intersectObjects(detachedPieceMeshes, false)[0]
    if (dpMoveHit) {
      const id = dpMoveHit.object.userData.detachedPieceId
      const p = project.detachedPieces.find((x) => x.id === id)
      if (p) {
        if (id !== project.selectedDetachedPieceId) project.selectDetachedPiece(id)
        const gy = p.transform.y / 1000
        const gp = new THREE.Plane(new THREE.Vector3(0, 1, 0), -gy)
        const pt = new THREE.Vector3()
        if (raycaster.ray.intersectPlane(gp, pt)) {
          moveFreeState = {
            startPt: pt.clone(),
            detachedPieceId: id,
            y: p.transform.y,
            v: verticalGrabPlane(dpMoveHit, { x: dpMoveHit.point.x * 1000, y: dpMoveHit.point.y * 1000, z: dpMoveHit.point.z * 1000 }),
            offX: p.transform.x - pt.x * 1000,
            offZ: p.transform.z - pt.z * 1000,
            group: groupDragFor('detached', id), ox: p.transform.x, oz: p.transform.z
          }
          controls.enabled = false
        }
      }
      return
    }
    // 2) Agarrar el módulo entero desde el punto tocado — también las paredes
    // (antes solo dejaba mover una pared desde su manija de borde-medio,
    // 1 grado de libertad; ahora se puede agarrar desde cualquier punto de su
    // cuerpo igual que cualquier otro módulo, estilo SketchUp). La manija de
    // borde-medio (chequeo 1, arriba) sigue teniendo prioridad si el click cae
    // justo ahí.
    let modHit = raycaster.intersectObjects(pieceMeshes, false)[0]
    // Justo sobre la esquina del mueble elegido (el rayo puede pasar apenas por
    // afuera de la placa): se agarra igual desde esa esquina.
    // Esquina de la pieza elegida bajo el puntero: gana ella aunque el rayo toque la
    // pieza vecina que comparte esa arista.
    const pq = project.openModuleId && selectedPieceCornerNear(e)
    const selThrough = !pq && project.openModuleId && selectedPieceMesh() ? raycaster.intersectObject(selectedPieceMesh(), false)[0] : null
    if (selThrough) modHit = selThrough // la pieza elegida gana aunque haya otra delante (p. ej. la puerta)
    if (pq) modHit = { point: new THREE.Vector3(pq.x / 1000, pq.y / 1000, pq.z / 1000), object: selectedPieceMesh() }
    if (!modHit && project.selectedModuleId && !project.openModuleId) {
      const selMod = project.modules.find((m) => m.id === project.selectedModuleId)
      const q = selMod && nearestScreenPoint(moduleInferencePoints(selMod).filter((k) => k.kind === 'endpoint'), e.clientX, e.clientY,
        e.pointerType !== 'mouse' ? MOVE_GRAB_PX.touch : MOVE_GRAB_PX.mouse)
      if (q) modHit = { point: new THREE.Vector3(q.x / 1000, q.y / 1000, q.z / 1000), object: { userData: { moduleId: selMod.id } } }
    }
    if (modHit && modHit.object.userData.pieceId !== undefined && modHit.object.userData.moduleId === project.openModuleId) {
      startPieceFreeDrag(modHit, e)
      return
    }
    if (modHit) {
      const modId = modHit.object.userData.moduleId
      const mod = project.modules.find((m) => m.id === modId)
      if (mod) {
        if (mod.locked) { project.lockNoticeSignal++; return }
        if (modId !== project.selectedModuleId) project.selectModule(modId)
        // Punto de agarre (esquina / punto medio más cercano, o el punto tocado):
        // el arrastre se mide sobre un plano a SU altura, así ese punto queda
        // exactamente bajo el dedo/puntero todo el tiempo.
        const touch = e.pointerType !== 'mouse'
        const group = groupDragFor('modules', modId)
        const anchor = moveGrabAnchor(mod, modHit.point, e.clientX, e.clientY, touch)
        const gp = new THREE.Plane(new THREE.Vector3(0, 1, 0), -anchor.y / 1000)
        const pt = new THREE.Vector3()
        if (raycaster.ray.intersectPlane(gp, pt)) {
          moveFreeState = {
            startPt: pt.clone(),
            planeY: anchor.y / 1000,
            moduleId: modId,
            y: mod.transform.y || 0,
            // Cara lateral/frente: también sube y baja (las paredes no).
            v: mod.isWall ? null : verticalGrabPlane(modHit, anchor),
            offX: mod.transform.x - pt.x * 1000,
            offZ: mod.transform.z - pt.z * 1000,
            anchor,
            anchorOff: { x: anchor.x - mod.transform.x, z: anchor.z - mod.transform.z },
            targets: moveSnapTargets(group ? group.modules.map((g) => g.id) : [modId]),
            touch,
            group, ox: mod.transform.x, oz: mod.transform.z
          }
          showMoveSnap(anchor, null)
          controls.enabled = false
        }
      }
      return
    }
    // 3) Plano de referencia (C): la prioridad de agarre más baja. Se arrastra
    //    sobre el piso (plano y=0); guarda el offset del punto de agarre.
    const rpHit = refPlanMesh ? raycaster.intersectObject(refPlanMesh, false)[0] : null
    if (rpHit) {
      project.selectModule(null); project.selectDrawnSolid(null); project.selectRefPlan(true)
      const gp = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
      const grab = new THREE.Vector3()
      if (raycaster.ray.intersectPlane(gp, grab)) {
        const t = project.refPlan.transform || { x: 0, z: 0 }
        refPlanMoveState = { startX: t.x || 0, startZ: t.z || 0, grabMm: [grab.x * 1000, grab.z * 1000] }
        lockControlsForDrag()
      }
      return
    }
    // Tocó vacío en modo Mover: se deja pasar para deseleccionar en onPointerUp.
  }
  // Arrastrar una ventana/puerta ya seleccionada, dentro del plano de su pared
  if (!push && !project.exploded && e.button === 0 && !project.tool && project.selectedOpeningIndex !== null) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const hit = raycaster.intersectObjects(envOpeningMeshes, false)[0]
    if (hit && hit.object.userData.openingIndex === project.selectedOpeningIndex) {
      const env = project.current.environments?.[0]
      const opening = env?.openings[project.selectedOpeningIndex]
      if (env && opening) {
        const plane = wallPlaneFor(opening, env)
        const pt = new THREE.Vector3()
        if (raycaster.ray.intersectPlane(plane, pt)) {
          const wallMod = opening.wallModuleId ? project.modules.find((m) => m.id === opening.wallModuleId) : null
          const extent = wallRefExtent(opening.wallModuleId || opening.wall, env, project.modules)
          openingMoveState = {
            index: project.selectedOpeningIndex,
            plane,
            axis: wallMod ? wallModuleAxis(wallMod.transform) : (opening.wall === 'back' ? { x: 1, z: 0 } : { x: 0, z: 1 }),
            wallLen: extent.length,
            wallHeight: extent.height,
            active: false,
            start: pt.clone(),
            startX: opening.x,
            startSill: opening.sill || 0
          }
          controls.enabled = false
        }
      }
      return
    }
  }
  if (push || project.exploded || e.button !== 0 || (!project.selectedModuleId && !project.selectedDrawnSolidId && !project.selectedAccessoryId) || project.tool) return
  setPointerFromEvent(e)
  raycaster.setFromCamera(pointer, camera)
  // Mueble más cercano bajo el dedo/mouse. Si es OTRO mueble (no el
  // seleccionado) y está delante de las flechas, gana ese: no se arrastra nada
  // ahora y el toque lo selecciona (las flechas se dibujan siempre por encima, y
  // antes se agarraba la flecha del mueble de atrás y se movía el equivocado).
  const firstPiece = raycaster.intersectObjects(pieceMeshes, false)[0] || null
  const otherModuleAhead = (dist) => !!firstPiece &&
    firstPiece.object.userData.moduleId !== project.selectedModuleId && firstPiece.distance < dist
  // Prioridad: flechas del gizmo (mover por eje)
  if (gizmoGroup) {
    let ghit = raycaster.intersectObjects(gizmoGroup.children, false)[0]
    if (ghit && otherModuleAhead(ghit.distance)) ghit = null
    if (ghit && !ghit.object.userData.gizmoCone && project.selectedPieceId &&
      (firstPiece?.object.userData.pieceId === project.selectedPieceId || selectedPieceCornerNear(e))) ghit = null
    if (ghit?.object.userData.gizmoAxis && !project.selectedModuleId) {
      // Sólido dibujado: las flechas lo mueven a lo largo de X / Y / Z del mundo.
      const sol = project.drawnSolids.find((x) => x.id === project.selectedDrawnSolidId)
      if (sol) {
        gizmoState = {
          axis: ghit.object.userData.gizmoAxis.clone(),
          origin: gizmoGroup.position.clone(),
          solidId: sol.id,
          origOrigin: [...sol.plane.origin],
          group: groupDragFor('solids', sol.id),
          t0: null
        }
        controls.enabled = false
      }
      return
    }
    if (ghit?.object.userData.gizmoAxis && project.selectedPieceId) {
      const st = pieceAxisDragFor(ghit.object.userData.gizmoAxis, gizmoGroup.position.clone())
      if (st) { gizmoState = st; controls.enabled = false }
      return
    }
    if (ghit?.object.userData.gizmoAxis) {
      const mod = project.modules.find((m) => m.id === project.selectedModuleId)
      gizmoState = {
        axis: ghit.object.userData.gizmoAxis.clone(),
        origin: gizmoGroup.position.clone(),
        orig: { ...mod.transform },
        group: groupDragFor('modules', mod.id),
        t0: null
      }
      controls.enabled = false
      return
    }
  }
  // Accesorio bajo el puntero y más cerca que cualquier mueble: se agarra ese
  // (aunque esté seleccionado un mueble) y se arrastra después de 8 px.
  const accSelHit = raycaster.intersectObjects(accessoryMeshes, false)[0]
  const pieceUnder = accSelHit ? raycaster.intersectObjects(pieceMeshes, false)[0] : null
  const dpUnder = accSelHit ? raycaster.intersectObjects(detachedPieceMeshes, false)[0] : null
  if (accSelHit && (!pieceUnder || accSelHit.distance <= pieceUnder.distance + 0.002) &&
      (!dpUnder || accSelHit.distance <= dpUnder.distance + 0.002)) {
    const a = project.accessories.find((x) => x.id === accSelHit.object.userData.accessoryId)
    if (a) {
      if (a.id !== project.selectedAccessoryId) project.selectAccessory(a.id)
      moveState = {
        accessoryId: a.id,
        active: false,
        plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -accSelHit.point.y),
        start: accSelHit.point.clone(),
        orig: { ...a.transform },
        y: a.transform.y || 0,
        v: verticalGrabPlane(accSelHit, { x: accSelHit.point.x * 1000, y: accSelHit.point.y * 1000, z: accSelHit.point.z * 1000 }),
        group: groupDragFor('accessories', a.id)
      }
      return
    }
  }
  let hit = raycaster.intersectObjects(pieceMeshes, false)[0]
  const pq = project.openModuleId && selectedPieceCornerNear(e)
  const selThrough = !pq && project.openModuleId && selectedPieceMesh() ? raycaster.intersectObject(selectedPieceMesh(), false)[0] : null
  if (selThrough) hit = selThrough
  if (pq) {
    hit = { point: new THREE.Vector3(pq.x / 1000, pq.y / 1000, pq.z / 1000), object: selectedPieceMesh() }
  }
  if (hit && hit.object.userData.moduleId === project.openModuleId) {
    startPieceFreeDrag(hit, e)
    return
  }
  if (hit && hit.object.userData.moduleId === project.selectedModuleId) {
    const mod = project.modules.find((m) => m.id === hit.object.userData.moduleId)
    if (mod) {
      moveState = {
        moduleId: mod.id,
        active: false,
        plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -hit.point.y),
        start: hit.point.clone(),
        orig: { ...mod.transform },
        y: mod.transform.y || 0,
        v: verticalGrabPlane(hit, { x: hit.point.x * 1000, y: hit.point.y * 1000, z: hit.point.z * 1000 }),
        group: groupDragFor('modules', mod.id)
      }
    }
  }
}

// E2b: elige el corte cuyo wireframe está bajo el puntero (radio de línea
// generoso 0.18 solo durante este raycast). Si no pega nada, deselecciona el
// corte actual. Devuelve true sii hubo hit real. Requiere raycaster ya armado.
// Hueco con dueño bajo el puntero: se toca la superficie del hueco (sus
// paredes o su fondo, que son parte del objeto cortado) y se elige el hueco.
function hostedCutUnderPointer() {
  const hosted = project.cuts.filter((c) => c.targets?.length)
  if (!hosted.length) return null
  const hit = raycaster.intersectObjects([...pieceMeshes, ...envStructureMeshes, ...drawnSolidMeshes, ...detachedPieceMeshes], false)[0]
  if (!hit) return null
  const key = cutTargetKey(hit.object)
  const p = hit.point, E = 0.003
  for (const c of hosted) {
    if (!c.targets.includes(key)) continue
    const bb = cutWorldBBox(c.plane, c.profile, c.depth)
    if (p.x >= bb.min[0] - E && p.x <= bb.max[0] + E && p.y >= bb.min[1] - E && p.y <= bb.max[1] + E && p.z >= bb.min[2] - E && p.z <= bb.max[2] + E) {
      // Que el punto caiga DENTRO del perfil (no solo de la caja), medido en el plano del hueco.
      const b = planeBasis(c.plane.origin, c.plane.normal, c.plane.xAxis)
      const uv = worldToPlane([p.x * 1000, p.y * 1000, p.z * 1000], b)
      if (pointInPolygonOrNear(uv, c.profile, 3)) return c.id
    }
  }
  return null
}
function pointInPolygonOrNear([x, y], poly, tol) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    const dx = xj - xi, dy = yj - yi, L = dx * dx + dy * dy || 1
    const t = Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / L))
    if (Math.hypot(x - (xi + t * dx), y - (yi + t * dy)) <= tol) return true
  }
  return inside
}

function selectCutUnderPointer() {
  const hosted = hostedCutUnderPointer()
  if (hosted) {
    project.selectModule(null); project.selectDrawnSolid(null)
    project.selectCut(hosted)
    return true
  }
  const prevLT = raycaster.params.Line.threshold
  raycaster.params.Line.threshold = 0.18
  const cutHit = raycaster.intersectObjects(cutsGroup ? cutsGroup.children : [], false)[0]
  raycaster.params.Line.threshold = prevLT
  if (cutHit) {
    project.selectModule(null); project.selectDrawnSolid(null)
    project.selectCut(cutHit.object.userData.cutId)
    return true
  }
  if (project.selectedCutId) project.selectCut(null)
  return false
}

// Metro: cierra el trazo en curso (crea la guía o solo mide con Ctrl).
function finishGuideDraw(clientX, clientY, ctrlKey) {
    const st = guideDrawState
    const typedVal = st.typed ? parseFloat(st.typed.replace(',', '.')) : null
    const hasTyped = Number.isFinite(typedVal) && typedVal > 0
    const measureOnly = ctrlKey // mantener Ctrl al soltar = solo medí, no creo guía
    if (!measureOnly) {
      if (st.edge) {
        const og = offsetGuideFromEdge(st.edge.a, st.edge.b, st.cur, hasTyped ? typedVal : null)
        if (og && (og.offset > 0 || hasTyped)) project.addGuide({ type: 'line', origin: og.origin, direction: og.direction })
      } else if (st.axis) {
        const a = st.origin
        const b = [a[0] + st.axis.dir[0] * 1000, a[1] + st.axis.dir[1] * 1000, a[2] + st.axis.dir[2] * 1000]
        const og = offsetGuideFromEdge(a, b, st.cur, hasTyped ? typedVal : null)
        if (og && (og.offset > 0 || hasTyped)) project.addGuide({ type: 'line', origin: og.origin, direction: og.direction })
      } else if (st.infer) {
        const pt = hasTyped
          ? [st.origin[0] + st.infer.dir[0] * typedVal, st.origin[1] + st.infer.dir[1] * typedVal, st.origin[2] + st.infer.dir[2] * typedVal]
          : st.infer.point
        project.addGuide({ type: 'point', origin: pt })
      } else {
        const moved = Math.hypot(clientX - st.start.x, clientY - st.start.y)
        project.addGuide({ type: 'point', origin: moved > 6 ? st.cur : st.origin })
      }
    }
    guideDrawState = null
    clearTapeLabel()
    clearGuidePreview()
    clearTapeHover()
    controls.enabled = true
    unlockControlsForDrag()
}

function onPointerUp(e) {
  flushPendingMove(true)
  if (e.pointerType === 'mouse' && e.button === 2) {
    const quiet = rightDown && !rightDragged && Math.hypot(e.clientX - rightDown.x, e.clientY - rightDown.y) < 6
    rightDown = null
    if (quiet) contextMenuAt({ clientX: e.clientX, clientY: e.clientY, preventDefault() {} })
    return
  }
  if (aimState && !e.__aimed) {
    if (e.pointerType === 'touch') activeTouchIds.delete(e.pointerId)
    if (e.pointerId !== aimState.id) return
    cancelAim() // devuelve la cámara como estaba; el click de abajo la vuelve a bloquear si hace falta
    onPointerDown(aimedEvent(e, 'pointerdown'))
    onPointerUp(aimedEvent(e, 'pointerup'))
    return
  }
  if (e.pointerType === 'touch') activeTouchIds.delete(e.pointerId)
  cancelTouchGrab()
  clearMoveSnap() // marcadores de agarre/imán del arrastre
  if (marqueePending && e.pointerId === marqueePending.id) { clearTimeout(marqueePending.timer); marqueePending = null }
  if (marqueeState && e.pointerId === marqueeState.id) {
    const st = marqueeState
    marqueeState = null
    marquee.value = { visible: false, x: 0, y: 0, w: 0, h: 0 }
    controls.enabled = true
    // Dedo quieto en el vacío/piso y se suelta SIN arrastrar: no es un recuadro,
    // es el "mantener presionado" → menú contextual (bloquear/ocultar el piso…).
    if (st.active && e.pointerType === 'touch' && Math.hypot(st.x1 - st.x0, st.y1 - st.y0) < 12) {
      openContextMenu({ clientX: st.x0, clientY: st.y0 })
      return
    }
    if (st.active) { finishMarquee(st); return } // un clic sin arrastre sigue de largo: selección normal
  }
  if (tapeSwallowUp) { tapeSwallowUp = false; return }
  if (dsPushState) { endDrawnSolidPush(); return }
  if (dsRotateState) {
    // Clic sin arrastrar: queda girando con el mouse (clic-mover-clic, como
    // IngeTrazo) hasta el próximo clic o Enter; con un número tipeado, espera el Enter.
    const st = dsRotateState
    if (st.typed || (!st.clickMode && Math.hypot(e.clientX - st.downX, e.clientY - st.downY) < 5)) { st.clickMode = true; return }
    endDrawnSolidRotate(); return
  }
  clearTimeout(longPressTimer)
  clearTimeout(rulerLongPressTimer)
  if (longPressFired) {
    longPressFired = false
    return
  }
  if (sidePanState) {
    if ((e.buttons & 6) !== 6) {
      sidePanState = null
      controls.enabled = true
    }
    return
  }
  if (swallowPointerUp) { swallowPointerUp = false; return }
  if (pieceFreeState) {
    const st = pieceFreeState
    // Mover (M), estilo SketchUp: un clic quieto sobre la pieza ya elegida la levanta;
    // sigue al puntero sin apretar y el próximo clic la suelta (ver onPointerDown).
    if (!st.active && !st.sticky && st.wasSelected && project.tool === 'move' && e.pointerType === 'mouse') {
      st.sticky = true
      st.sx = -1e9 // ya no hace falta pasar el umbral
      return
    }
    if (st.sticky) return
    const was = st.active
    pieceFreeState = null
    clearMoveSnap()
    controls.enabled = true
    if (was) { project.snapshot?.(); reapplyCutsAfterDrag(); return }
  }
  if (gizmoState) {
    if (gizmoState.pieceName) project.snapshot?.()
    gizmoState = null
    controls.enabled = true
    reapplyCutsAfterDrag() // C1/C2
    return
  }
  if (moveEdgeState) {
    moveEdgeState = null
    clearGuide()
    controls.enabled = true
    reapplyCutsAfterDrag() // C1
    return
  }
  if (moveCornerState) {
    moveCornerState = null
    clearGuide()
    controls.enabled = true
    reapplyCutsAfterDrag() // C1
    return
  }
  if (moveFreeState) {
    moveFreeState = null
    clearGuide()
    clearMoveSnap()
    controls.enabled = true
    reapplyCutsAfterDrag() // C1
    return
  }
  if (refPlanMoveState) {
    const st = refPlanMoveState
    refPlanMoveState = null
    unlockControlsForDrag()
    if (st._x != null) project.setRefPlanTransform({ x: st._x, z: st._z })
    reapplyCutsAfterDrag() // C1
    return
  }
  if (drawnSolidMoveState) {
    const st = drawnSolidMoveState
    drawnSolidMoveState = null
    clearMoveSnap()
    unlockControlsForDrag()
    const s = project.drawnSolids.find((x) => x.id === st.id)
    if (s && st._pending) {
      project.updateDrawnSolid(st.id, {
        plane: { origin: st._pending.map(Math.round), normal: s.plane.normal, xAxis: s.plane.xAxis },
      })
    }
    reapplyCutsAfterDrag() // C1
    return
  }
  if (zoomDragState && e.pointerId === zoomDragState.id) {
    zoomDragState = null
    return
  }
  if (guideDrawState) {
    // Clic suelto (sin arrastre): el trazo queda "armado" (clic-mover-clic estilo
    // SketchUp / toque-toque en táctil); el próximo clic lo cierra en onPointerDown.
    if (!guideDrawState.sticky && Math.hypot(e.clientX - guideDrawState.start.x, e.clientY - guideDrawState.start.y) <= 6) {
      guideDrawState.sticky = true
      return
    }
    finishGuideDraw(e.clientX, e.clientY, e.ctrlKey)
    return
  }
  if (openingMoveState) {
    const wasMoving = openingMoveState.active
    openingMoveState = null
    controls.enabled = true
    reapplyCutsAfterDrag() // C1
    if (wasMoving) return
  }
  if (openingPushState) {
    openingPushState = null
    controls.enabled = true
    reapplyCutsAfterDrag() // C1
    return
  }
  if (moveState) {
    const wasMoving = moveState.active
    moveState = null
    clearGuide()
    controls.enabled = true
    reapplyCutsAfterDrag() // C1
    if (wasMoving) return
  }
  if (rotateState) {
    endRotate()
    return
  }
  if (push) {
    endPush()
    return
  }
  // El dibujo de croquis se maneja por click en onPointerDown; acá solo se
  // impide que el tap corto caiga en la selección de módulos. Incondicional,
  // igual que en E1 — la ruta aditiva no cambia.
  if (project.tool === 'sketch') return
  // C4: con la herramienta Hueco el pointerup es AUTOCONTENIDO — nunca cae en
  // la cascada de selección de accesorios/aberturas/piezas de más abajo (si no,
  // dibujar un hueco abría el RightPanel del módulo y el CutPanel no aparecía
  // nunca).
  if (project.tool === 'hole') {
    if (justConfirmedCut) { justConfirmedCut = false; return }
    if (sketchState) return
    if (!downPos || Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    selectCutUnderPointer()
    return
  }
  // Toque: el dedo tiembla más que el mouse; hasta 12 px sigue siendo un toque.
  if (!downPos || Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > (e.pointerType === 'touch' ? 12 : 6)) return
  if (project.tool === 'orbit' || project.tool === 'pan' || project.tool === 'zoom') return
  setPointerFromEvent(e)
  raycaster.setFromCamera(pointer, camera)
  // Ctrl+clic (o el modo "Seleccionar varios" en tablet/celular): suma o saca
  // del grupo el elemento más cercano (mueble, accesorio, pieza suelta o figura).
  if (!project.tool && (e.ctrlKey || e.metaKey || project.multiSelectMode)) {
    const cands = [
      ['modules', raycaster.intersectObjects(pieceMeshes, false)[0], 'moduleId'],
      ['accessories', raycaster.intersectObjects(accessoryMeshes, false)[0], 'accessoryId'],
      ['detached', raycaster.intersectObjects(detachedPieceMeshes, false)[0], 'detachedPieceId'],
      ['solids', raycaster.intersectObjects(drawnSolidMeshes, false)[0], 'drawnSolidId']
    ].filter((c) => c[1]).sort((a, b) => a[1].distance - b[1].distance)
    if (cands.length) {
      const [kind, hit, key] = cands[0]
      project.toggleInGroup(kind, hit.object.userData[key])
    }
    return // en el vacío no deselecciona: se sigue armando el grupo
  }
  // Sólido dibujado (E1): tap corto con la herramienta select lo elige.
  // Antes: tocar DENTRO de un hueco hecho en él elige el hueco (un clic, Supr y listo).
  if (!project.tool && hostedCutUnderPointer()) { selectCutUnderPointer(); return }
  if (!project.tool) {
    const dsHit = raycaster.intersectObjects(drawnSolidMeshes, false)[0]
    if (dsHit) {
      project.selectModule(null)
      project.selectDrawnSolid(dsHit.object.userData.drawnSolidId)
      return
    }
    if (project.selectedDrawnSolidId) project.selectDrawnSolid(null)
  }
  // Corte (E2b): tap corto con la herramienta select lo elige (wireframe -> azul).
  // Return solo si hubo hit real, para no tapar la selección de módulo/pieza de abajo.
  if (!project.tool && selectCutUnderPointer()) return
  // Herramienta regla: dos taps = una cota (con imán a esquinas)
  if (project.tool === 'ruler') {
    // Sin punto en curso, tocar la LÍNEA de una cota existente la selecciona
    // (abre el editor de medida) en vez de poner un punto nuevo.
    if (!rulerPoints.length) {
      const prevT = raycaster.params.Line.threshold
      raycaster.params.Line.threshold = screenScale(controls.target, 8)
      const rh = raycaster.intersectObjects(rulerPickables.filter((o) => o.isLine), false)[0]
      raycaster.params.Line.threshold = prevT
      if (rh) { selectMeasurement(rh.object.userData.rulerId); return }
    }
    if (selectedRulerId) deselectMeasurement()
    const pt = rulerPointFromRay()
    if (pt) addRulerPoint(pt)
    return
  }
  // Herramienta Mover (M): un tap que no agarró ningún tirador de esquina
  // (eso ya se resuelve en onPointerDown/moveCornerState) sirve para
  // elegir o cambiar el módulo seleccionado — sus 4 esquinas aparecen apenas
  // queda elegido.
  if (project.tool === 'move') {
    const hit = raycaster.intersectObjects(pieceMeshes, false)[0]
    const aHit = raycaster.intersectObjects(accessoryMeshes, false)[0]
    if (aHit && (!hit || aHit.distance <= hit.distance + 0.002)) project.selectAccessory(aHit.object.userData.accessoryId)
    else if (hit) project.selectModule(hit.object.userData.moduleId)
    return
  }
  // Herramienta Pintar (B2): con un material/color elegido en el mini-selector,
  // un tap sobre una pieza la pinta. Sin nada elegido, el tap no hace nada
  // (la línea de estado ya avisa "Elegí un material antes de pintar").
  if (project.tool === 'paint') {
    if (!project.activeMaterial) return
    const hit = raycaster.intersectObjects(pieceMeshes, false)[0]
    // Sólido dibujado con el lápiz: recibe el color (o el color de la placa elegida).
    const dsPaint = raycaster.intersectObjects(drawnSolidMeshes, false)[0]
    if (dsPaint && (!hit || dsPaint.distance <= hit.distance)) {
      const spec = project.activeMaterial
      const hex = spec.type === 'color' ? spec.hex
        : spec.type === 'material' ? (catalog.materialColors[spec.id] || null)
        : '#b0b0b0' // "Módulo" = volver al gris original
      if (hex) project.updateDrawnSolid(dsPaint.object.userData.drawnSolidId, { color: hex })
      return
    }
    if (hit && hit.object.userData.pieceName) {
      project.paintPiece(
        hit.object.userData.moduleId,
        hit.object.userData.pieceName,
        project.activeMaterial
      )
    }
    return
  }
  // Herramienta Sección (B3): un tap sobre una cara de una pieza planta el
  // plano de corte ahí — eje = normal de la cara más cercana a X/Y/Z mundial,
  // offset = coordenada del punto tocado en ese eje.
  if (project.tool === 'section') {
    const hit = raycaster.intersectObjects(pieceMeshes, false)[0]
    if (hit && hit.face) {
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
      const ax = Math.abs(n.x) >= Math.abs(n.y) && Math.abs(n.x) >= Math.abs(n.z) ? 'x'
        : Math.abs(n.y) >= Math.abs(n.z) ? 'y' : 'z'
      const offsetMm = hit.point[ax] * 1000
      project.setSectionFromFace(ax, offsetMm)
    }
    return
  }
  // Seleccionar una cota ya trazada (para poder borrarla con Supr)
  const rulerHit = raycaster.intersectObjects(rulerPickables, false)[0]
  if (rulerHit) {
    selectMeasurement(rulerHit.object.userData.rulerId)
    return
  }
  if (selectedRulerId) deselectMeasurement()
  // Accesorios (heladera, horno, cama…): se seleccionan si están MÁS CERCA que
  // el mueble tocado (antes ganaban siempre: un horno detrás de un mueble robaba
  // el toque, o al revés según el orden).
  const accHit = raycaster.intersectObjects(accessoryMeshes, false)[0]
  const pieceAhead = accHit ? raycaster.intersectObjects(pieceMeshes, false)[0] : null
  const dpHit = raycaster.intersectObjects(detachedPieceMeshes, false)[0]
  if (accHit && (!pieceAhead || accHit.distance <= pieceAhead.distance + 0.002) &&
      (!dpHit || accHit.distance <= dpHit.distance + 0.002)) {
    project.selectAccessory(accHit.object.userData.accessoryId)
    return
  }
  // Pieza suelta (separada de su módulo): se selecciona igual que un accesorio.
  if (dpHit) {
    project.selectDetachedPiece(dpHit.object.userData.detachedPieceId)
    return
  }
  // Ventanas y puertas del ambiente
  const openingHit = raycaster.intersectObjects(envOpeningMeshes, false)[0]
  if (openingHit) {
    project.selectOpening(openingHit.object.userData.openingIndex)
    return
  }
  if (project.selectedOpeningIndex !== null) project.deselectOpening()
  // Un solo raycast contra piezas + espacios vacíos: gana lo que esté MÁS
  // CERCA de la cámara (si se chequearan por separado, una pieza real como el
  // Fondo — que cubre casi toda la caja del mueble en la mayoría de los
  // templates — "ganaría" siempre aunque esté detrás de la malla invisible
  // del espacio que el usuario tocó, dejando la selección de espacio
  // inalcanzable en la práctica).
  const combinedHit = raycaster.intersectObjects([...pieceMeshes, ...spaceMeshes], false)[0]
  if (combinedHit && combinedHit.object.userData.pieceId !== undefined) {
    const { moduleId, pieceId } = combinedHit.object.userData
    if (e.shiftKey) {
      // Si el grupo está vacío y ya había una pieza distinta seleccionada,
      // sembrar el grupo con ella primero — si no, el primer Shift+click
      // nunca llega a 2 piezas (el caso de uso normal: click en A, luego
      // Shift+click en B, debería dar un grupo de 2, no de 1).
      if (!project.multiSelectedPieceIds.length && project.selectedPieceId && project.selectedPieceId !== pieceId) {
        project.toggleMultiSelect(project.selectedModuleId, project.selectedPieceId)
      }
      project.selectPiece(moduleId, pieceId)
      project.toggleMultiSelect(moduleId, pieceId)
    } else if (moduleId === project.openModuleId) {
      project.selectPiece(moduleId, pieceId)
      project.clearMultiSelect()
    } else {
      // Mueble agrupado: el clic lo elige entero (doble clic → sus piezas).
      project.selectModule(moduleId)
      project.clearMultiSelect()
    }
  } else if (combinedHit) {
    project.selectSpace(combinedHit.object.userData.moduleId, combinedHit.object.userData.path)
    project.clearMultiSelect()
  } else {
    // Nada de mueble bajo el puntero: gana lo que el rayo toca MÁS CERCA entre el
    // plano de referencia (C, va justo encima del piso) y el piso del ambiente
    // (panel "Piso"). Click sobre la imagen -> se selecciona la imagen; click en
    // piso descubierto -> el piso; nada -> se deselecciona todo.
    const floorHit = raycaster.intersectObjects(envStructureMeshes.filter((o) => o.userData.isFloor), false)[0]
    const rpHit = refPlanMesh ? raycaster.intersectObject(refPlanMesh, false)[0] : null
    const rpWins = rpHit && (!floorHit || rpHit.distance < floorHit.distance)
    if (rpWins) {
      project.selectModule(null)
      project.selectDrawnSolid(null)
      project.selectRefPlan(true)
    } else if (floorHit) {
      project.selectRefPlan(false)
      project.selectFloor()
    } else {
      project.selectModule(null)
      project.selectRefPlan(false)
    }
    project.clearMultiSelect()
  }
}

// --- Regla / cinta métrica (spec §7.4) con imán a esquinas y marcador visible ---
// Las cotas quedan trazadas hasta que el usuario las borra a propósito (Supr en
// pieza seleccionada, o "Eliminar cota" en el menú contextual / long-press 2s).
let rulerGroup = null
let rulerPoints = []
let rulerHover = null
let pendingDots = []
let rulerMeasurements = [] // {id, group, dots:[m,m], line, label}
let rulerPickables = [] // meshes/líneas raycastables para seleccionar una cota
let rulerCounter = 0
let rulerTyped = '' // largo tipeado (mm) con el 1er punto ya puesto
let rulerPreviewGroup = null // línea elástica + etiqueta del 2º punto (no raycasteable)
let selectedRulerId = null

// 8 esquinas world de la caja envolvente de un mesh, en orden por bits (x,y,z):
//   0:(-,-,-) 1:(+,-,-) 2:(+,+,-) 3:(-,+,-) 4:(-,-,+) 5:(+,-,+) 6:(+,+,+) 7:(-,+,+)
const _BOX_SIGNS = [
  [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
  [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]
]
const _BOX_EDGES_I = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7]
]
const _BOX_FACES_I = [
  [0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]
]

function boxCornersWorld(object) {
  const g = object.geometry
  if (!g) return null
  let hw, hh, hd, cx = 0, cy = 0, cz = 0
  if (g.parameters && g.parameters.width != null && g.parameters.height != null && g.parameters.depth != null) {
    hw = g.parameters.width / 2; hh = g.parameters.height / 2; hd = g.parameters.depth / 2
  } else {
    if (!g.boundingBox) g.computeBoundingBox()
    const bb = g.boundingBox
    if (!bb) return null
    hw = (bb.max.x - bb.min.x) / 2; hh = (bb.max.y - bb.min.y) / 2; hd = (bb.max.z - bb.min.z) / 2
    cx = (bb.max.x + bb.min.x) / 2; cy = (bb.max.y + bb.min.y) / 2; cz = (bb.max.z + bb.min.z) / 2
  }
  return _BOX_SIGNS.map(([sx, sy, sz]) =>
    object.localToWorld(new THREE.Vector3(cx + sx * hw, cy + sy * hh, cz + sz * hd)))
}

// { points, midpoints, edges } world (arrays [x,y,z]) para resolveSnap:
// 8 esquinas, 12 puntos medios de arista + 6 centros de cara, 12 aristas.
function snapCandidatesForHit(object) {
  const c = boxCornersWorld(object)
  if (!c) return null
  const points = c.map((p) => [p.x, p.y, p.z])
  const midpoints = []
  const edges = []
  for (const [i, j] of _BOX_EDGES_I) {
    const a = points[i], b = points[j]
    edges.push([a, b])
    midpoints.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
  }
  for (const f of _BOX_FACES_I) {
    let sx = 0, sy = 0, sz = 0
    for (const k of f) { sx += points[k][0]; sy += points[k][1]; sz += points[k][2] }
    midpoints.push([sx / 4, sy / 4, sz / 4])
  }
  // Centro del volumen (centro exacto de la pieza / pared / ambiente).
  midpoints.push([
    points.reduce((t, q) => t + q[0], 0) / 8,
    points.reduce((t, q) => t + q[1], 0) / 8,
    points.reduce((t, q) => t + q[2], 0) / 8
  ])
  return { points, midpoints, edges }
}

// Centro (metros, mundo) de la caja envolvente de un mesh.
function objectCenter(object) {
  const c = boxCornersWorld(object)
  if (!c) return null
  const v = new THREE.Vector3()
  c.forEach((p) => v.add(p))
  return v.multiplyScalar(1 / c.length)
}

// Eje mundial (0|1|2) de la normal de la cara golpeada, o null.
function hitFaceAxis(hit) {
  if (!hit || !hit.face) return null
  const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
  return dominantAxis([n.x, n.y, n.z])
}

// Punto world bajo el puntero, imantado a esquina / punto medio / centro / arista
// del mesh golpeado (pieza de mueble o estructura del ambiente). Sin golpe: plano
// horizontal de reserva a `fallbackPlaneY` metros. Radio del imán ≈ 12 px.
// opts (Metro): { centerSnap, centerObj, skipAxes } — además imanta cada eje al
// PLANO CENTRAL de la pieza (centerObj o la golpeada) a ≈10 px; el resultado se
// deja en lastCenterAxes. Todo se calcula sobre la geometría: no depende de la
// unidad (m / cm / mm).
function snapPointFromRay(fallbackPlaneY = 0, opts = null) {
  lastCenterAxes = []
  lastGuideSnap = null
  const hit = raycaster.intersectObjects([...pieceMeshes, ...envStructureMeshes], false)[0]
  // Guías: el cursor se pega a la guía más cercana (punto guía > cruce de guías > línea), salvo que
  // una pieza la tape. Es lo que permite dibujar "perfecto" apoyándose en las guías.
  if (project.guides.length && !opts?.noGuides) {
    const ro = raycaster.ray.origin, rd = raycaster.ray.direction
    const gs = snapToGuides(
      [ro.x * 1000, ro.y * 1000, ro.z * 1000], [rd.x, rd.y, rd.z], project.guides,
      (p) => screenScale(new THREE.Vector3(p[0] / 1000, p[1] / 1000, p[2] / 1000), 12) * 1000,
      { excludeId: opts?.excludeGuideId, maxS: hit ? hit.distance * 1000 + 20 : Infinity }
    )
    if (gs) { lastGuideSnap = gs; return new THREE.Vector3(gs.point[0] / 1000, gs.point[1] / 1000, gs.point[2] / 1000) }
  }
  const centerSnap = (pt, h, extraSkip) => {
    if (!opts?.centerSnap) return pt
    const obj = opts.centerObj || h?.object
    const ctr = obj && objectCenter(obj)
    if (!ctr) return pt
    const skip = [...(opts.skipAxes || []), ...extraSkip]
    if (h && h.object === obj) { const ax = hitFaceAxis(h); if (ax != null) skip.push(ax) }
    const r = snapToCenterPlanes([pt.x, pt.y, pt.z], [ctr.x, ctr.y, ctr.z], screenScale(pt, 10), skip)
    lastCenterAxes = r.axes
    return r.axes.length ? new THREE.Vector3(r.point[0], r.point[1], r.point[2]) : pt
  }
  if (hit) {
    const cands = snapCandidatesForHit(hit.object)
    if (cands) {
      const radius = screenScale(hit.point, 12)
      const snap = resolveSnap([hit.point.x, hit.point.y, hit.point.z], cands, { radius })
      if (snap.kind !== 'none') {
        const sv = new THREE.Vector3(snap.point[0], snap.point[1], snap.point[2])
        // Si el punto imantado es el CENTRO del volumen, se avisa como "centro XYZ".
        if (opts?.centerSnap) {
          const ctr = objectCenter(hit.object)
          if (ctr && ctr.distanceTo(sv) < 1e-6) lastCenterAxes = [0, 1, 2]
        }
        return sv
      }
    }
    return centerSnap(hit.point.clone(), hit, [])
  }
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -fallbackPlaneY)
  const v = new THREE.Vector3()
  // En el plano de reserva Y (la normal) no se toca: sacaría el punto del plano.
  if (raycaster.ray.intersectPlane(plane, v)) return centerSnap(v, null, [1])
  return null
}

// Opciones del imán al centro para el Metro (hereda pieza y ejes del trazo).
function tapeSnapOpts() {
  const st = guideDrawState
  return { centerSnap: true, centerObj: st?.centerObj, skipAxes: st?.skipAxes, excludeGuideId: st?.fromGuide }
}
function centerText() {
  return lastCenterAxes.length ? ` · centro ${lastCenterAxes.map((k) => 'XYZ'[k]).join('')}` : ''
}
// Aviso del imán activo (guía o centro) para las etiquetas del Metro.
const GUIDE_SNAP_TEXT = { line: 'en guía', point: 'punto guía', intersection: 'intersección de guías' }
function snapNote() {
  return lastGuideSnap ? ` · ${GUIDE_SNAP_TEXT[lastGuideSnap.kind]}` : centerText()
}

// Punto para la regla (spec §7.4): imán a esquinas/aristas, reserva al piso y=0.
function rulerPointFromRay() {
  return snapPointFromRay(0)
}

function updateRulerHover() {
  const pt = rulerPointFromRay()
  if (!rulerHover) {
    rulerHover = new THREE.Mesh(
      new THREE.SphereGeometry(1, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x2b7fc4, depthTest: false, transparent: true, opacity: 0.9 })
    )
    rulerHover.renderOrder = 999
    rulerHover.userData.scalable = true
    scene.add(rulerHover)
  }
  rulerHover.visible = !!pt
  if (pt) rulerHover.position.copy(pt)
}

function addRulerPoint(pt) {
  if (!rulerGroup) {
    rulerGroup = new THREE.Group()
    scene.add(rulerGroup)
  }
  rulerPoints.push(pt.clone())
  const dot = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), new THREE.MeshBasicMaterial({ color: 0x2b7fc4 }))
  dot.userData.scalable = true
  dot.position.copy(pt)
  rulerGroup.add(dot)
  pendingDots.push(dot)
  if (rulerPoints.length === 2) {
    const [a, b] = rulerPoints
    const id = `ruler-${++rulerCounter}`
    const mGroup = new THREE.Group()
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([a, b]),
      new THREE.LineDashedMaterial({ color: 0x2b7fc4, dashSize: 0.04, gapSize: 0.02 })
    )
    line.computeLineDistances()
    const el = document.createElement('div')
    el.className = 'ruler-label'
    el.textContent = `${Math.round(a.distanceTo(b) * 1000)} mm`
    const label = new CSS2DObject(el)
    label.position.copy(a.clone().add(b).multiplyScalar(0.5))
    const [dot1, dot2] = pendingDots
    mGroup.add(dot1, dot2, line, label)
    rulerGroup.add(mGroup)
    ;[dot1, dot2, line].forEach((o) => { o.userData.rulerId = id })
    rulerMeasurements.push({ id, group: mGroup, dots: [dot1, dot2], line, label })
    rulerPickables.push(dot1, dot2, line)
    rulerPoints = []
    pendingDots = []
    rulerTyped = ''
    clearRulerPreview()
  }
}

function rulerLengthMm(m) {
  return m.dots[0].position.distanceTo(m.dots[1].position) * 1000
}

function clearRulerPreview() {
  if (!rulerPreviewGroup) return
  scene.remove(rulerPreviewGroup)
  rulerPreviewGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); if (o.isCSS2DObject) o.element.remove() })
  rulerPreviewGroup = null
}

// Línea elástica desde el 1er punto hasta el puntero, con la distancia (o el
// largo tipeado) — el mismo comportamiento que el Metro / SketchUp.
function updateRulerPreview() {
  clearRulerPreview()
  if (rulerPoints.length !== 1 || !rulerHover || !rulerHover.visible) return
  const a = rulerPoints[0]
  const b = rulerHover.position.clone()
  rulerPreviewGroup = new THREE.Group()
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([a, b]),
    new THREE.LineDashedMaterial({ color: 0x2b7fc4, dashSize: 0.04, gapSize: 0.02, transparent: true, opacity: 0.7, depthTest: false })
  )
  line.computeLineDistances()
  line.renderOrder = 998
  const el = document.createElement('div')
  el.className = 'ruler-label'
  const typed = rulerTyped ? parseLengthMm(rulerTyped) : null
  el.textContent = `${Math.round(typed != null ? typed : a.distanceTo(b) * 1000)} mm${rulerTyped ? ' (tipeado)' : ''}`
  const label = new CSS2DObject(el)
  label.position.copy(a.clone().add(b).multiplyScalar(0.5))
  rulerPreviewGroup.add(line, label)
  scene.add(rulerPreviewGroup)
}

// Enter con un largo tipeado: el 2º punto queda a esa distancia EXACTA del 1º,
// en la dirección hacia donde apunta el puntero.
function finishRulerTyped() {
  const len = parseLengthMm(rulerTyped)
  const a = rulerPoints[0]
  if (!len || !a || !rulerHover) return
  const hp = rulerHover.position
  const r = resizeSegment([a.x * 1000, a.y * 1000, a.z * 1000], [hp.x * 1000, hp.y * 1000, hp.z * 1000], len, 'b')
  if (!r) return
  addRulerPoint(new THREE.Vector3(r.b[0] / 1000, r.b[1] / 1000, r.b[2] / 1000))
}

// Aplica el largo escrito en el editor a la cota seleccionada (mm / cm / m).
function applyRulerEdit() {
  const m = rulerMeasurements.find((r) => r.id === rulerEdit.value.id)
  if (!m) return
  const len = parseLengthMm(rulerEdit.value.value)
  if (!len) { rulerEdit.value.error = true; return }
  const [d1, d2] = m.dots
  const toMm = (v) => [v.x * 1000, v.y * 1000, v.z * 1000]
  const r = resizeSegment(toMm(d1.position), toMm(d2.position), len, rulerEdit.value.moveEnd)
  if (!r) { rulerEdit.value.error = true; return }
  d1.position.set(r.a[0] / 1000, r.a[1] / 1000, r.a[2] / 1000)
  d2.position.set(r.b[0] / 1000, r.b[1] / 1000, r.b[2] / 1000)
  m.line.geometry.dispose()
  m.line.geometry = new THREE.BufferGeometry().setFromPoints([d1.position, d2.position])
  m.line.computeLineDistances()
  m.label.position.copy(d1.position.clone().add(d2.position).multiplyScalar(0.5))
  m.label.element.textContent = `${Math.round(len)} mm`
  rulerEdit.value.value = String(Math.round(len))
  rulerEdit.value.error = false
}

function selectMeasurement(id) {
  if (selectedRulerId === id) return
  if (selectedRulerId) deselectMeasurement()
  project.selectModule(null) // exclusivo con selección de pieza/módulo (para que Supr no borre las dos cosas)
  selectedRulerId = id
  const m = rulerMeasurements.find((r) => r.id === id)
  if (!m) return
  m.dots.forEach((d) => d.material.color.set(0x1a1a1a))
  m.line.material.color.set(0x1a1a1a)
  m.label.element.classList.add('selected')
  rulerEdit.value = { visible: true, id, value: String(Math.round(rulerLengthMm(m))), moveEnd: 'b', error: false }
}

function deselectMeasurement() {
  if (!selectedRulerId) return
  const m = rulerMeasurements.find((r) => r.id === selectedRulerId)
  if (m) {
    m.dots.forEach((d) => d.material.color.set(0x2b7fc4))
    m.line.material.color.set(0x2b7fc4)
    m.label.element.classList.remove('selected')
  }
  selectedRulerId = null
  rulerEdit.value.visible = false
}

function deleteMeasurement(id) {
  const idx = rulerMeasurements.findIndex((r) => r.id === id)
  if (idx === -1) return
  const m = rulerMeasurements[idx]
  m.group.traverse((o) => {
    o.geometry?.dispose()
    o.material?.dispose?.()
    if (o.isCSS2DObject) o.element.remove()
  })
  rulerGroup.remove(m.group)
  rulerMeasurements.splice(idx, 1)
  rulerPickables = rulerPickables.filter((p) => p.userData.rulerId !== id)
  if (selectedRulerId === id) { selectedRulerId = null; rulerEdit.value.visible = false }
}

// Se llama al apagar la herramienta regla: solo saca el marcador de hover y el
// punto suelto en curso. Las cotas ya trazadas quedan (se borran a propósito).
function clearRulerHover() {
  if (rulerHover) {
    scene.remove(rulerHover)
    rulerHover.geometry.dispose()
    rulerHover.material.dispose()
    rulerHover = null
  }
  // Si quedó un solo punto puesto (sin completar el par), sacarlo también
  pendingDots.forEach((d) => {
    rulerGroup?.remove(d)
    d.geometry.dispose()
    d.material.dispose()
  })
  rulerPoints = []
  pendingDots = []
  rulerTyped = ''
  clearRulerPreview()
}

// Borra TODAS las cotas (solo al desmontar el visor / cambiar de proyecto)
function clearRuler() {
  clearRulerHover()
  if (rulerGroup) {
    rulerGroup.traverse((o) => {
      o.geometry?.dispose()
      o.material?.dispose?.()
      if (o.isCSS2DObject) o.element.remove()
    })
    scene.remove(rulerGroup)
    rulerGroup = null
  }
  rulerMeasurements = []
  rulerPickables = []
  selectedRulerId = null
  rulerEdit.value.visible = false
}

// Ejes locales width/height/depth del módulo (los 3, no solo el clickeado),
// rotados y expresados en coordenadas mundiales — para el push/pull en
// módulos rotados (ej. pared izquierda/derecha, rotation_y=90°): sus ejes
// locales dejan de coincidir con los cardinales del mundo, así que no se
// puede asumir X mundial→width, Z mundial→depth a ciegas. rotation_x se
// compone primero, rotation_y después (mismo orden en que Three.js las
// aplica sobre el mesh — rotation_z no se usa en este proyecto).
function pushLocalAxes(mod) {
  const rx = ((mod.transform.rotation_x || 0) * Math.PI) / 180
  const ry = ((mod.transform.rotation_y || 0) * Math.PI) / 180
  const worldX = new THREE.Vector3(1, 0, 0)
  const worldY = new THREE.Vector3(0, 1, 0)
  const rotate = (v) => v.applyAxisAngle(worldX, rx).applyAxisAngle(worldY, ry)
  return {
    x: rotate(new THREE.Vector3(1, 0, 0)),
    y: rotate(new THREE.Vector3(0, 1, 0)),
    z: rotate(new THREE.Vector3(0, 0, 1))
  }
}

// Arranca el push/pull sobre la cara golpeada por el rayo: recalcula la dimensión
// paramétrica del módulo (ancho/alto/profundidad) según el eje de esa cara.
// Usado por el doble-click clásico (spec §7.3); el modo "P" en dos pasos usa
// selectPushFace()/startPushFromSelection() en vez de esta función directamente.
function startPush(hit, e) {
  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
  normal.set(Math.round(normal.x), Math.round(normal.y), Math.round(normal.z))
  const moduleId = hit.object.userData.moduleId
  const mod = project.modules.find((m) => m.id === moduleId)
  if (!mod) return
  // closestParam (no axisFromNormal a ciegas): un módulo rotado (ej. pared
  // izquierda/derecha, rotation_y=90°) tiene sus ejes width/height/depth
  // desalineados de los cardinales del mundo — hay que proyectar la normal
  // sobre los ejes REALES del módulo, no asumir X→width/Z→depth siempre.
  const { param } = closestParam(normal, pushLocalAxes(mod))

  project.selectModule(moduleId)
  push = {
    moduleId,
    param,
    isWall: !!mod.isWall,
    startValue: mod.parameters[param],
    origin: hit.point.clone(),
    dir: normal.clone(),
    lastApplied: mod.parameters[param],
    startPointer: { x: e.clientX, y: e.clientY },
    ...pushScreenSetup(hit.point, normal)
  }
  pushing.value = true
  controls.enabled = false

  pushArrow = new THREE.ArrowHelper(normal, hit.point, 0.3, axisColorFromNormal(normal), 0.08, 0.04)
  scene.add(pushArrow)
  updateDimLabel(e, push.startValue)
}

// Paso 1 del modo "P": resalta la cara golpeada sin empezar a extruir todavía.
function selectPushFace(hit) {
  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
  normal.set(Math.round(normal.x), Math.round(normal.y), Math.round(normal.z))
  const moduleId = hit.object.userData.moduleId
  const mod = project.modules.find((m) => m.id === moduleId)
  if (!mod) return
  const { param } = closestParam(normal, pushLocalAxes(mod))
  clearPushSelection()
  pushSelectedFace = {
    moduleId, param, isWall: !!mod.isWall, origin: hit.point.clone(), dir: normal.clone(), startValue: mod.parameters[param]
  }
  project.selectModule(moduleId)
  pushArrow = new THREE.ArrowHelper(normal, hit.point, 0.3, axisColorFromNormal(normal), 0.08, 0.04)
  scene.add(pushArrow)
}

// Descarta la cara seleccionada (sin haber arrancado el arrastre todavía).
function clearPushSelection() {
  if (pushArrow) {
    scene.remove(pushArrow)
    pushArrow.dispose()
    pushArrow = null
  }
  pushSelectedFace = null
}

// Construye el anillo del transportador en el plano perpendicular a `normal`,
// centrado en `center` — mismo estilo visual que la flecha de Extruir (pushArrow).
function buildRotateRing(center, normal) {
  const radius = 0.4
  const up = Math.abs(normal.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  const refDir = up.clone().sub(normal.clone().multiplyScalar(up.dot(normal))).normalize()
  const perpDir = normal.clone().cross(refDir).normalize()
  const points = []
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2
    points.push(
      center.clone()
        .add(refDir.clone().multiplyScalar(Math.cos(a) * radius))
        .add(perpDir.clone().multiplyScalar(Math.sin(a) * radius))
    )
  }
  const geo = new THREE.BufferGeometry().setFromPoints(points)
  const mat = new THREE.LineBasicMaterial({ color: 0x2b7fc4, depthTest: false, transparent: true, opacity: 0.85 })
  const line = new THREE.LineLoop(geo, mat)
  line.renderOrder = 999
  return { line, refDir }
}

// Los 3 ejes locales de rotación del módulo, ya compuestos con su rotación
// actual (orden Euler XYZ de THREE: Rx·Ry·Rz) y expresados en coordenadas
// mundiales — necesarios porque `rotation_y`/`rotation_z` dejan de apuntar a
// los cardinales del mundo en cuanto hay una rotación previa en otro eje.
function worldRotationAxes(mod) {
  const rx = ((mod.transform.rotation_x || 0) * Math.PI) / 180
  const ry = ((mod.transform.rotation_y || 0) * Math.PI) / 180
  const worldX = new THREE.Vector3(1, 0, 0)
  const worldY = new THREE.Vector3(0, 1, 0)
  return {
    x: worldX.clone(),
    y: worldY.clone().applyAxisAngle(worldX, rx),
    z: new THREE.Vector3(0, 0, 1).applyAxisAngle(worldY, ry).applyAxisAngle(worldX, rx)
  }
}

// Paso 1 del modo "Q": la cara clickeada determina el eje de rotación (el más
// alineado con la normal clickeada, entre los 3 ejes mundiales ya compuestos
// con la rotación actual del módulo) y dibuja el transportador — no rota nada
// todavía.
function selectRotateAxis(hit, forceAxis = null) {
  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
  const moduleId = hit.object.userData.moduleId
  const mod = project.modules.find((m) => m.id === moduleId)
  if (!mod || mod.locked) { if (mod?.locked) project.lockNoticeSignal++; return }
  const axes = worldRotationAxes(mod)
  // Paredes: solo giran en planta (Y).
  const axis = forceAxis || (mod.isWall ? 'y' : closestAxisKey(normal, axes))
  clearRotateSelection()
  project.selectModule(moduleId)
  const center = new THREE.Vector3(
    (mod.transform.x + mod.parameters.width / 2) / 1000,
    (mod.transform.y + mod.parameters.height / 2) / 1000,
    (mod.transform.z + mod.parameters.depth / 2) / 1000
  )
  const planeNormal = axes[axis].clone()
  const { line, refDir } = buildRotateRing(center, planeNormal)
  scene.add(line)
  rotateRing = line
  rotateSelectedAxis = {
    moduleId, axis, center, normal: planeNormal, refDir,
    startDeg: mod.transform[`rotation_${axis}`] || 0
  }
}

// Descarta el eje seleccionado (sin haber arrancado el arrastre todavía).
function clearRotateSelection() {
  if (rotateRing) {
    scene.remove(rotateRing)
    rotateRing.geometry.dispose()
    rotateRing.material.dispose()
    rotateRing = null
  }
  rotateSelectedAxis = null
}

// Paso 2 del modo "Q": arranca el arrastre sobre el eje ya elegido en el paso 1.
function startRotateFromSelection(e) {
  const s = rotateSelectedAxis
  setPointerFromEvent(e)
  raycaster.setFromCamera(pointer, camera)
  const startAngle = angleOnPlane(s.center, s.normal, s.refDir, raycaster.ray) ?? 0
  // Cámara casi de canto al plano de giro (ej. vista de frente girando en Y):
  // el ángulo sobre el aro se vuelve inestable; ahí se gira con el
  // desplazamiento horizontal del puntero (0,5° por px).
  const viewDir = new THREE.Vector3()
  camera.getWorldDirection(viewDir)
  const edgeOn = Math.abs(viewDir.dot(s.normal)) < 0.5
  rotateState = { ...s, startAngle, lastApplied: s.startDeg, edgeOn, startClientX: e.clientX }
  rotating.value = true
  controls.enabled = false
  rotateRing.material.color.set(0x2b7fc4)
  updateDimLabel(e, s.startDeg, '°')
}

// Termina el arrastre — el último valor aplicado con setRotationSelected queda
// (sin rollback), mismo comportamiento que endPush() al soltar/cancelar.
function endRotate() {
  const rotatedId = rotateState?.moduleId
  clearRotateSelection()
  rotateState = null
  // Al soltar: que no quede metido en un vecino ni en una pared.
  if (rotatedId) project.settleModule(rotatedId)
  rotating.value = false
  controls.enabled = true
  reapplyCutsAfterDrag() // C1 (cubre también el teardown por Escape)
}

// Color del eje dominante de una normal — pinta la flecha de Extruir según el
// eje que se está empujando (rojo X, azul Y, verde Z), estilo SketchUp.
function axisColorFromNormal(n) {
  const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z)
  if (ax >= ay && ax >= az) return 0xd1352b
  if (ay >= ax && ay >= az) return 0x2b6fd1
  return 0x2e8b3d
}

// Paso 2 del modo "P": arranca el arrastre sobre la cara ya seleccionada en el paso 1.
function startPushFromSelection(e) {
  const f = pushSelectedFace
  project.selectModule(f.moduleId)
  push = {
    moduleId: f.moduleId,
    param: f.param,
    isWall: f.isWall,
    startValue: f.startValue,
    origin: f.origin,
    dir: f.dir,
    lastApplied: f.startValue,
    startPointer: { x: e.clientX, y: e.clientY },
    ...pushScreenSetup(f.origin, f.dir)
  }
  pushing.value = true
  controls.enabled = false
  pushArrow?.setColor(axisColorFromNormal(f.dir))
  updateDimLabel(e, push.startValue)
}

// --- Doble click: selecciona el módulo COMPLETO; si ya estaba seleccionado → push/pull ---
function onDblClick(e) {
  if (project.tool === 'zoom') { zoomExtents(); return }
  // E1 (item D): doble-click cierra el perfil de línea y pasa a extrudir.
  // Los dos clicks sintéticos del doble-click ya empujaron 1-2 vértices casi
  // coincidentes en onPointerDown; se descartan antes de cerrar.
  // I3: también con la herramienta Hueco — el cuerpo del bloque ya contemplaba
  // sketchState.hole pero la guarda seguía en 'sketch', así que el doble-click
  // para cerrar el perfil simplemente no existía en modo Hueco.
  if ((project.tool === 'sketch' || project.tool === 'hole') && sketchState && sketchState.phase === 'draw' &&
      sketchState.mode === 'line') {
    const v = sketchState.verts
    while (v.length >= 2) {
      const [ax, az] = v[v.length - 1]
      const [bx, bz] = v[v.length - 2]
      if (Math.hypot(ax - bx, az - bz) < 2) v.pop()
      else break
    }
    if (v.length < 3) return
    sketchState.phase = sketchState.hole ? 'depth' : 'extrude'
    sketchState.pendingProfile = v.slice()
    sketchState.height = 0
    sketchState.typed = ''
    redrawSketchPreview()
    return
  }
  if (project.exploded || (project.tool && project.tool !== 'move')) return
  setPointerFromEvent(e)
  raycaster.setFromCamera(pointer, camera)
  const hit = raycaster.intersectObjects(pieceMeshes, false)[0]
  if (!hit) {
    project.closeModule()
    return
  }
  // Doble clic: desagrupa el mueble y elige la pieza tocada (como entrar a un grupo).
  const { moduleId, pieceId } = hit.object.userData
  if (pieceId === undefined) return
  project.selectPiece(moduleId, pieceId)
  project.clearMultiSelect()
}

function onPointerMove(e) {
  snapFree = !!e.altKey
  if (aimState && !e.__aimed) {
    if (e.pointerId !== aimState.id) return
    updateAimCursor(e)
    onPointerMove(aimedEvent(e, 'pointermove'))
    return
  }
  if (touchGrab && e.pointerId === touchGrab.id && Math.hypot(e.clientX - touchGrab.x, e.clientY - touchGrab.y) > 10) {
    cancelTouchGrab() // el dedo se movió antes de agarrar: es un giro de cámara
  }
  if (marqueePending && e.pointerId === marqueePending.id &&
      Math.hypot(e.clientX - marqueePending.x0, e.clientY - marqueePending.y0) > 10) {
    clearTimeout(marqueePending.timer) // el dedo se movió: es un giro de cámara, no un recuadro
    marqueePending = null
  }
  if (marqueeState && e.pointerId === marqueeState.id) {
    marqueeState.x1 = e.clientX
    marqueeState.y1 = e.clientY
    if (!marqueeState.active && Math.hypot(e.clientX - marqueeState.x0, e.clientY - marqueeState.y0) > 6) {
      marqueeState.active = true
      controls.enabled = false
    }
    if (marqueeState.active) { updateMarqueeBox(); return }
  }
  if (downPos && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 8) {
    clearTimeout(longPressTimer)
    clearTimeout(rulerLongPressTimer)
  }
  // Mover con el mouse, sin apretar: muestra qué punto se va a agarrar.
  if (project.tool === 'move' && !moveFreeState && !pieceFreeState && e.pointerType === 'mouse' && !e.buttons) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const h = raycaster.intersectObjects(pieceMeshes, false)[0]
    const m = h && project.modules.find((x) => x.id === h.object.userData.moduleId)
    // Mueble desagrupado: la esquina de la pieza (la elegida primero) que se va a agarrar.
    const pc = project.openModuleId && (selectedPieceCornerNear(e) ||
      (m?.id === project.openModuleId && nearestScreenPoint(pieceWorldCorners(h.object), e.clientX, e.clientY, MOVE_GRAB_PX.mouse)))
    if (project.openModuleId && (pc || m?.id === project.openModuleId)) {
      if (pc) showMoveSnap(pc, null); else clearMoveSnap()
    } else if (m && !m.locked) {
      const a = moveGrabAnchor(m, h.point, e.clientX, e.clientY, false)
      if (a.kind) showMoveSnap(a, null); else clearMoveSnap()
    } else clearMoveSnap()
  }
  // Detección del combo en cada movimiento (no solo en pointerdown): al
  // apretar un segundo botón del mouse mientras el primero ya está abajo, el
  // navegador no siempre dispara un pointerdown nuevo, pero "buttons" sí
  // refleja bien el estado combinado en cada pointermove — por eso el combo
  // se activa acá de forma perezosa en cuanto se detectan los dos botones.
  if ((e.buttons & 6) === 6) {
    if (!sidePanState) {
      sidePanState = { x: e.clientX }
      controls.enabled = false
    } else {
      sidePan(e.clientX - sidePanState.x)
      sidePanState.x = e.clientX
    }
    return
  } else if (sidePanState) {
    sidePanState = null
    controls.enabled = true
    return
  }
  if (zoomDragState && e.pointerId === zoomDragState.id) {
    applyZoomDolly(e.clientY - zoomDragState.lastY)
    zoomDragState.lastY = e.clientY
    return
  }
  if ((project.tool === 'sketch' || project.tool === 'hole') && sketchState) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    if (sketchState.phase === 'depth') {
      if (project.holeThrough) {
        sketchState.depth = 'through'
      } else {
        // profundidad = proyección del puntero sobre -normal desde el centroide del perfil
        const b = sketchState.basis
        const n = new THREE.Vector3(...b.normal)
        const cUV = sketchState.pendingProfile
          .reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0])
          .map((x) => x / sketchState.pendingProfile.length)
        const cW = planeToWorld(cUV, b)
        const c = new THREE.Vector3(cW[0] / 1000, cW[1] / 1000, cW[2] / 1000)
        const closest = new THREE.Vector3()
        raycaster.ray.distanceSqToSegment(c, c.clone().add(n.clone().multiplyScalar(-100)), null, closest)
        sketchState.depth = Math.max(1, Math.round(closest.sub(c).dot(n.clone().multiplyScalar(-1)) * 1000 / settings.pushStep) * settings.pushStep)
        // Llegando a la cara de atrás del objeto, se imanta: queda pasante justo.
        if (sketchState.host) {
          const thick = hostThicknessMm(sketchState.hostObj?.parent ? sketchState.hostObj : meshForTargetKey(sketchState.host), b)
          if (thick && (sketchState.depth > thick || Math.abs(sketchState.depth - thick) < Math.min(screenScale(c, 8) * 1000, thick * 0.1))) sketchState.depth = thick
        }
      }
      redrawSketchPreview()
      return
    }
    if (sketchState.phase === 'extrude') {
      // altura = proyección del punto bajo el puntero sobre la normal, desde el
      // centroide del perfil. Distancia mínima ray↔recta normal vía Ray.distanceSqToSegment.
      const b = sketchState.basis
      const n = new THREE.Vector3(...b.normal)
      const cUV = sketchState.pendingProfile
        .reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0])
        .map((x) => x / sketchState.pendingProfile.length)
      const cW = planeToWorld(cUV, b)
      const c = new THREE.Vector3(cW[0] / 1000, cW[1] / 1000, cW[2] / 1000)
      const closest = new THREE.Vector3()
      // Dibujado sobre la cara de algo: también se puede EMPUJAR hacia adentro
      // (como el Empujar/Tirar de IngeTrazo) — eso hace un hueco solo en ese
      // objeto; llegando a la cara de atrás se imanta y queda pasante.
      const lo = sketchState.host ? -100 : 0
      raycaster.ray.distanceSqToSegment(c.clone().addScaledVector(n, lo), c.clone().addScaledVector(n, 100), null, closest)
      let h = Math.round(closest.sub(c).dot(n) * 1000 / settings.pushStep) * settings.pushStep
      if (sketchState.host && h < 0) {
        const b0 = sketchState.basis
        const thick = hostThicknessMm(sketchState.hostObj?.parent ? sketchState.hostObj : meshForTargetKey(sketchState.host), b0)
        if (thick) {
          // Imán al fondo solo bien cerca (nunca más de un 10 % del espesor): con
          // tableros finos el imán de 14 px se comía todo el recorrido.
          const tol = Math.min(screenScale(c, 8) * 1000, thick * 0.1)
          if (-h > thick || Math.abs(-h - thick) < tol) h = -thick
        }
        sketchState.hostThick = thick
      }
      sketchState.height = sketchState.host ? (Math.abs(h) < 1 ? 1 : h) : Math.max(1, h)
      redrawSketchPreview()
      return
    }
    const snap = sketchPointUV()
    let uv = snap ? snap.uv : null
    let lockKey = null
    const shapeRim = (sketchState.mode === 'circle' || sketchState.mode === 'polygon') && sketchState.verts.length === 1
    if (uv && sketchState.verts.length && (sketchState.mode === 'line' || shapeRim)) {
      const from = shapeRim ? sketchState.verts[0] : sketchState.verts[sketchState.verts.length - 1]
      const forced = sketchState.lockKey
      const lockLen = sketchState.typed ? parseFloat(sketchState.typed.replace(',', '.')) : null
      const r = axisLock(from, uv, sketchAxes(), { forcedKey: forced, tolDeg: 3, lockLen: Number.isFinite(lockLen) ? lockLen : null })
      uv = r.uv; lockKey = r.key
    }
    sketchState._curUV = uv
    sketchState._lockKey = lockKey
    redrawSketchPreview(uv, snap ? snap.kind : null, lockKey)
    return
  }
  // E1 (item A): feedback ANTES del primer click — con la herramienta croquis
  // armada pero sin trazo iniciado, muestra solo el glifo de snap (imantado a
  // grilla) sobre el plano bajo el puntero.
  if ((project.tool === 'sketch' || project.tool === 'hole') && !sketchState && !project.exploded) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const pl = sketchPlaneUnderPointer()
    if (!pl) { clearSketchHover(); return }
    const b = planeBasis(pl.origin, pl.normal, pl.xAxis)
    const o = new THREE.Vector3(b.origin[0] / 1000, b.origin[1] / 1000, b.origin[2] / 1000)
    const n = new THREE.Vector3(...b.normal)
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, o)
    const v = new THREE.Vector3()
    if (!raycaster.ray.intersectPlane(plane, v)) { clearSketchHover(); return }
    const rawUV = worldToPlane([v.x * 1000, v.y * 1000, v.z * 1000], b)
    const g = project.sketchGrid
    const hoverCands = { points: [], midpoints: [], edges: [] }
    addGuideSketchCandidates(hoverCands, b)
    const snap = snapPoint(rawUV, hoverCands, { gridMm: g.mm, gridOn: g.on, radiusMm: screenScale(v, SKETCH_TOL_PX) * 1000 }, b)
    if (sketchHoverGroup) {
      scene.remove(sketchHoverGroup)
      sketchHoverGroup.traverse((oo) => { oo.geometry?.dispose(); oo.material?.dispose?.() })
    }
    sketchHoverGroup = new THREE.Group()
    const w = planeToWorld(snap.uv, b)
    const mk = makeSnapMarker(snap.kind)
    mk.position.set(w[0] / 1000, w[1] / 1000, w[2] / 1000)
    sketchHoverGroup.add(mk)
    scene.add(sketchHoverGroup)
    return
  }
  // Metro: hover ANTES del primer click — glifo de snap en el punto imantado
  // (espeja el hover del croquis).
  if (project.tool === 'tape' && !guideDrawState && !project.exploded) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const sp = snapPointFromRay(0, { centerSnap: true })
    clearTapeHover()
    if (sp) {
      tapeHoverGroup = new THREE.Group()
      const gs = lastGuideSnap
      const centered = lastCenterAxes.length > 0
      const mk = makeSnapMarker(gs ? (gs.kind === 'line' ? 'edge' : 'endpoint') : centered ? 'midpoint' : 'endpoint')
      mk.position.copy(sp)
      tapeHoverGroup.add(mk)
      const note = gs ? snapNote() : centered ? centerText() : ''
      if (note) {
        const le = document.createElement('div')
        le.className = 'ruler-label'
        le.textContent = note.replace(' · ', '')
        const lab = new CSS2DObject(le)
        lab.position.copy(sp)
        tapeHoverGroup.add(lab)
      }
      scene.add(tapeHoverGroup)
    }
    return
  }
  if (guideDrawState) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    // Imán a esquinas/aristas de piezas y ambiente (P3); reserva: plano
    // horizontal a la altura del origen (comportamiento previo).
    const sp = snapPointFromRay(guideDrawState.origin[1] / 1000, tapeSnapOpts())
    if (sp) guideDrawState.cur = [sp.x * 1000, sp.y * 1000, sp.z * 1000]
    const st = guideDrawState
    const [ox, oy, oz] = st.origin
    const [cx, cy, cz] = st.cur
    const typedNum = st.typed ? parseFloat(st.typed.replace(',', '.')) : null
    const typedVal = Number.isFinite(typedNum) ? typedNum : null
    if (!tapeLabel) {
      const le = document.createElement('div')
      le.className = 'ruler-label'
      tapeLabel = new CSS2DObject(le)
      scene.add(tapeLabel)
    }
    clearGuidePreview()
    // Dibuja una recta a trazos infinita (±20 m) para el resultado `og`, en el
    // color pasado. Devuelve el punto donde anclar la etiqueta (en metros).
    const drawInfiniteDashed = (og, colorHex) => {
      guidePreviewGroup = new THREE.Group()
      const L = 20
      const o3 = [og.origin[0] / 1000, og.origin[1] / 1000, og.origin[2] / 1000]
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(o3[0] - og.direction[0] * L, o3[1] - og.direction[1] * L, o3[2] - og.direction[2] * L),
        new THREE.Vector3(o3[0] + og.direction[0] * L, o3[1] + og.direction[1] * L, o3[2] + og.direction[2] * L),
      ])
      const line = new THREE.Line(g, new THREE.LineDashedMaterial({ color: colorHex, dashSize: 0.05, gapSize: 0.035, transparent: true, opacity: 0.9, depthWrite: false }))
      line.computeLineDistances()
      guidePreviewGroup.add(line)
      scene.add(guidePreviewGroup)
      return new THREE.Vector3(o3[0], o3[1], o3[2])
    }
    let measureMm = 0
    let labelPos = new THREE.Vector3((ox + cx) / 2000, (oy + cy) / 2000, (oz + cz) / 2000)
    if (st.edge) {
      // modo 'edge': guía paralela a la arista al offset perpendicular (magenta).
      const og = offsetGuideFromEdge(st.edge.a, st.edge.b, st.cur, typedVal)
      st.preview = og
      if (og) labelPos = drawInfiniteDashed(og, AXIS_COLORS.parallel)
      measureMm = og ? og.offset : 0
    } else if (st.axis) {
      // modo 'axis': el eje enganchado como si fuera una arista por el origen.
      const a = st.origin
      const b = [a[0] + st.axis.dir[0] * 1000, a[1] + st.axis.dir[1] * 1000, a[2] + st.axis.dir[2] * 1000]
      const og = offsetGuideFromEdge(a, b, st.cur, typedVal)
      st.preview = og
      if (og) labelPos = drawInfiniteDashed(og, AXIS_COLORS[st.axis.key])
      measureMm = og ? og.offset : 0
    } else {
      // modo 'infer': imán de dirección a un eje mundial (±8°).
      const inf = snapDirToAxis(st.origin, st.cur, 8)
      st.infer = inf || null
      if (inf) {
        const cs = inf.point
        guidePreviewGroup = new THREE.Group()
        const g = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(ox / 1000, oy / 1000, oz / 1000),
          new THREE.Vector3(cs[0] / 1000, cs[1] / 1000, cs[2] / 1000),
        ])
        const line = new THREE.Line(g, new THREE.LineDashedMaterial({ color: AXIS_COLORS[inf.axis], dashSize: 0.05, gapSize: 0.035, transparent: true, opacity: 0.9, depthWrite: false }))
        line.computeLineDistances()
        guidePreviewGroup.add(line)
        scene.add(guidePreviewGroup)
        measureMm = Math.round(Math.hypot(cs[0] - ox, cs[1] - oy, cs[2] - oz))
        labelPos = new THREE.Vector3((ox + cs[0]) / 2000, (oy + cs[1]) / 2000, (oz + cs[2]) / 2000)
      } else {
        // Sin imán: sin preview a trazos; etiqueta = distancia 3-D real.
        measureMm = Math.round(Math.hypot(cx - ox, cy - oy, cz - oz))
      }
    }
    tapeLabel.element.textContent = `${measureMm} mm${snapNote()}`
    tapeLabel.position.copy(labelPos)
    tapeLabel.visible = true
    // Cuadro de medición (VCB) tipo SketchUp: distancia en vivo + lo tipeado.
    tapeBox.value = { measure: measureMm, note: snapNote(), typeable: !!(st.edge || st.axis || st.infer) }
    return
  }
  if (project.tool === 'ruler') {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    updateRulerHover()
    updateRulerPreview()
    return
  }
  if (moveEdgeState) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const gp = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(moveEdgeState.y / 1000))
    const pt = new THREE.Vector3()
    if (raycaster.ray.intersectPlane(gp, pt)) {
      if (!moveEdgeState.startPt) moveEdgeState.startPt = { x: pt.x * 1000, z: pt.z * 1000 }
      const dx = pt.x * 1000 - moveEdgeState.startPt.x
      const dz = pt.z * 1000 - moveEdgeState.startPt.z
      const along = dx * moveEdgeState.normal.x + dz * moveEdgeState.normal.z
      let x = moveEdgeState.origX + moveEdgeState.normal.x * along
      let z = moveEdgeState.origZ + moveEdgeState.normal.z * along
      const A = project.modules.find((m) => m.id === moveEdgeState.moduleId)
      const otherWalls = project.modules.filter((m) => m.isWall && m.id !== A.id)
      if (otherWalls.length) {
        const movingWorld = worldFootprint({ ...A, transform: { ...A.transform, x, z } })
        const corr = wallEdgeFlushSnap(movingWorld, otherWalls.map(worldFootprint), wallSnapMm(A))
        if (corr) { x += corr.dx; z += corr.dz }
      }
      updateWallGuide(A, x, z)
      project.moveModule(moveEdgeState.moduleId, x, moveEdgeState.y, z)
    }
    return
  }
  if (refPlanMoveState) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const gp = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
    const cur = new THREE.Vector3()
    if (raycaster.ray.intersectPlane(gp, cur)) {
      refPlanMoveState._x = Math.round(refPlanMoveState.startX + (cur.x * 1000 - refPlanMoveState.grabMm[0]))
      refPlanMoveState._z = Math.round(refPlanMoveState.startZ + (cur.z * 1000 - refPlanMoveState.grabMm[1]))
      if (refPlanMesh && project.refPlan?.calib) {
        const c = project.refPlan.calib
        const [cxMm, czMm] = pixelToWorld(c.imgW / 2, c.imgH / 2, c)
        refPlanMesh.position.set((cxMm + refPlanMoveState._x) / 1000, 0.002 + (project.refPlan.transform?.y || 0) / 1000, (czMm + refPlanMoveState._z) / 1000)
      }
    }
    return
  }
  if (dsPushState) { moveDrawnSolidPush(e); return }
  if (dsRotateState) { moveDrawnSolidRotate(e); return }
  if (drawnSolidMoveState) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const st = drawnSolidMoveState
    // Desplazamiento crudo del punto agarrado: en el plano de la cara (con
    // inferencia de eje) o, agarrado de arriba/abajo, en el horizontal.
    let d = null
    if (st.v) d = vplaneDelta(st.v)
    else {
      const dd = dragDelta(st.anchor.y / 1000, st.start)
      if (dd) d = { dx: dd.dx * 1000, dy: 0, dz: dd.dz * 1000 }
    }
    if (d) {
      let ax = st.anchor.x + d.dx, ay = st.anchor.y + d.dy, az = st.anchor.z + d.dz
      // Imán punto a punto en 3D: si el punto agarrado cae (en pantalla) cerca de
      // una esquina o punto medio de un mueble u otra figura, va exacto ahí.
      // Si no hay esquina ni punto medio cerca, "en arista": cualquier punto de
      // una arista (también las de atrás de un mueble), como en IngeTrazo.
      // El imán se mide desde el PUNTERO (como IngeTrazo), no desde el punto
      // crudo: con el eje fijado por inferencia ese punto se aparta del puntero
      // y las aristas de atrás no se podían alcanzar.
      const sp = { x: e.clientX, y: e.clientY }
      const rPx = st.touch ? MOVE_POINT_SNAP_PX.touch : MOVE_POINT_SNAP_PX.mouse
      // Gana la esquina/punto medio salvo que una arista quede claramente más
      // cerca del puntero (con un punto medio de otra arista cerca en pantalla).
      const ptHit = sp ? nearestScreenPoint(st.targets, sp.x, sp.y, rPx) : null
      const edHit = sp ? nearestScreenEdge(st.segs, sp.x, sp.y, rPx * 0.75) : null
      const hit = ptHit && edHit ? (edHit.d + 6 < ptHit.d ? edHit : ptHit) : (ptHit || edHit)
      if (hit) { ax = hit.x; ay = hit.y; az = hit.z }
      else if (e.shiftKey && project.sketchGrid.on) {
        // Grilla del croquis solo con Shift (si no, libre al mm).
        const g = project.sketchGrid.mm
        ax = Math.round(ax / g) * g; az = Math.round(az / g) * g
      }
      const newOrigin = [st.startOrigin[0] + ax - st.anchor.x, st.startOrigin[1] + ay - st.anchor.y, st.startOrigin[2] + az - st.anchor.z]
      showMoveSnap({ ...st.anchor, x: ax, y: ay, z: az }, hit)
      st._pending = newOrigin
      // Re-buscar la malla por id: al agarrar un sólido no seleccionado, el
      // watch(selectedDrawnSolidId) reconstruye drawnSolidsGroup en el próximo
      // tick y la referencia cacheada quedaría muerta.
      const mesh = drawnSolidMeshes.find((m) => m.userData.drawnSolidId === st.id)
      if (mesh) mesh.position.set(newOrigin[0] / 1000, newOrigin[1] / 1000, newOrigin[2] / 1000)
    }
    return
  }
  if (moveFreeState) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    // Cara lateral/frente agarrada: plano de esa cara (también sube y baja);
    // si no, plano horizontal a la altura del punto de agarre.
    const vd = moveFreeState.v ? vplaneDelta(moveFreeState.v) : null
    const dd = vd ? { dx: vd.dx / 1000, dz: vd.dz / 1000 }
      : moveFreeState.startPt ? dragDelta(moveFreeState.planeY ?? moveFreeState.y / 1000, moveFreeState.startPt) : null
    const rawY = vd ? Math.max(0, moveFreeState.y + vd.dy) : moveFreeState.y
    if (dd) {
      let x = moveFreeState.ox + dd.dx * 1000
      let z = moveFreeState.oz + dd.dz * 1000
      // Grupo: todos se desplazan lo mismo que el elemento agarrado; el imán
      // (punto a punto, o arista/pared) lo decide el mueble agarrado.
      if (moveFreeState.group) {
        let gdx = x - moveFreeState.ox, gdz = z - moveFreeState.oz
        const st = moveFreeState
        const ps = st.moduleId && st.anchor ? pointSnap(st, st.anchor.x + gdx, st.anchor.z + gdz) : null
        if (ps) { gdx = ps.x - st.anchor.x; gdz = ps.z - st.anchor.z }
        else if (st.moduleId) ({ dx: gdx, dz: gdz } = snapGroupDelta(st.group, st.moduleId, gdx, gdz))
        const gy = vd && st.moduleId ? snapHeight(st.group.modules.map((g) => g.id), project.modules.find((m) => m.id === st.moduleId)?.parameters.height || 0, rawY, st.y, st.touch) : st.y
        project.moveGroupBy(st.group, gdx, gy - st.y, gdz)
        if (st.anchor) showMoveSnap({ ...st.anchor, x: st.anchor.x + gdx, z: st.anchor.z + gdz }, ps)
        return
      }
      if (moveFreeState.detachedPieceId) {
        project.moveDetachedPiece(moveFreeState.detachedPieceId, x, rawY < pxToMm(MOVE_POINT_SNAP_PX.mouse) ? 0 : Math.round(rawY), z)
        return
      }
      if (moveFreeState.accessoryId) {
        const sa = snapAccessory(moveFreeState.accessoryId, x, z)
        project.moveAccessory(moveFreeState.accessoryId, sa.x, rawY < pxToMm(MOVE_POINT_SNAP_PX.mouse) ? 0 : Math.round(rawY), sa.z)
        return
      }
      const A = project.modules.find((m) => m.id === moveFreeState.moduleId)
      const st = moveFreeState
      // Altura: con imán (piso, sobre otro, alineado) y sin atravesar al de abajo/arriba.
      let y = vd && A ? snapHeight([A.id], A.parameters.height, rawY, st.y, st.touch) : st.y
      const settleY = (x, z) => (vd && A ? stopVertical(A, x, z, y, A.transform.y || 0) : y)
      // 1) Imán punto a punto (esquina sobre esquina, estilo SketchUp).
      const ps = A && st.anchor ? pointSnap(st, x + st.anchorOff.x, z + st.anchorOff.z) : null
      if (A && ps) {
        x = ps.x - st.anchorOff.x
        z = ps.z - st.anchorOff.z
        clearGuide()
        y = settleY(x, z)
        if (!A.isWall) ({ x, z } = resolveOverlaps(project.modules, A.id, A.parameters, x, z, y, A.transform.rotation_y || 0))
        project.moveModule(A.id, x, y, z)
        showMoveSnap({ ...st.anchor, x: A.transform.x + st.anchorOff.x, y: st.anchor.y + (A.transform.y || 0) - st.y, z: A.transform.z + st.anchorOff.z }, ps)
        return
      }
      // 2) Sin punto cerca: imán de aristas de vecinos y al ras de paredes (de siempre).
      if (A) {
        const s = snapModule(moveFreeState.moduleId, x, z)
        x = s.x; z = s.z
        const walls = project.modules.filter((m) => m.isWall && m.id !== A.id)
        if (walls.length) {
          const movingWorld = worldFootprint({ ...A, transform: { ...A.transform, x, z } })
          const corr = wallEdgeFlushSnap(movingWorld, walls.map(worldFootprint), wallSnapMm(A))
          if (corr) { x += corr.dx; z += corr.dz }
          updateWallGuide(A, x, z)
        }
        y = settleY(x, z)
        if (!A.isWall) ({ x, z } = resolveOverlaps(project.modules, A.id, A.parameters, x, z, y, A.transform.rotation_y || 0))
      }
      project.moveModule(moveFreeState.moduleId, x, y, z)
      if (A && st.anchor) showMoveSnap({ ...st.anchor, x: A.transform.x + st.anchorOff.x, y: st.anchor.y + (A.transform.y || 0) - st.y, z: A.transform.z + st.anchorOff.z }, null)
    }
    return
  }
  if (moveCornerState) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(moveCornerState.y / 1000))
    const pt = new THREE.Vector3()
    if (raycaster.ray.intersectPlane(groundPlane, pt)) {
      const snapped = screenSnapTarget(moveCornerState.candidates, pt.x * 1000, pt.z * 1000, e.clientX, e.clientY)
      let { x, z } = moveByCorner(moveCornerState.dims, moveCornerState.rotationY, moveCornerState.corner, snapped.x, snapped.z)
      const A = project.modules.find((m) => m.id === moveCornerState.moduleId)
      if (A) {
        const walls = project.modules.filter((m) => m.isWall && m.id !== A.id)
        if (walls.length) {
          const movingWorld = worldFootprint({ ...A, transform: { ...A.transform, x, z } })
          const corr = wallEdgeFlushSnap(movingWorld, walls.map(worldFootprint), wallSnapMm(A))
          if (corr) { x += corr.dx; z += corr.dz }
          updateWallGuide(A, x, z)
        }
        if (!A.isWall) ({ x, z } = resolveOverlaps(project.modules, A.id, A.parameters, x, z, moveCornerState.y, A.transform.rotation_y || 0))
      }
      project.moveModule(moveCornerState.moduleId, x, moveCornerState.y, z)
    }
    return
  }
  if (pieceFreeState) {
    const st = pieceFreeState
    if (!st.active && Math.hypot(e.clientX - st.sx, e.clientY - st.sy) < 5) return
    st.active = true
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const pt = new THREE.Vector3()
    if (!raycaster.ray.intersectPlane(st.plane, pt)) return
    let dx = (pt.x - st.start.x) * 1000, dy = st.vertical ? (pt.y - st.start.y) * 1000 : 0, dz = (pt.z - st.start.z) * 1000
    if (st.vertical) {
      // Inferencia de eje (como SketchUp): casi vertical → solo sube/baja; casi de costado → no cambia la altura.
      const lat = Math.hypot(dx, dz)
      if (lat < Math.abs(dy) * 0.35) { dx = 0; dz = 0 } else if (Math.abs(dy) < lat * 0.35) dy = 0
    }
    // Imán: la esquina agarrada se pega a la esquina que tenga cerca en pantalla (en 3D:
    // también la altura); si no, se alinea al ras con las aristas cercanas en cada eje.
    let target = null
    if (!snapFree && st.targets.length) {
      const sp = mmToClient(st.anchor.x + dx, st.anchor.y + dy, st.anchor.z + dz)
      if (sp && st.anchorIsCorner) {
        target = nearestScreenPoint(st.targets, sp.x, sp.y, st.touch ? MOVE_POINT_SNAP_PX.touch : MOVE_POINT_SNAP_PX.mouse, st.vertical ? null : st.anchor.y)
      }
      if (target) { dx = target.x - st.anchor.x; dz = target.z - st.anchor.z; if (st.vertical) dy = target.y - st.anchor.y }
      else {
        const thr = pxToMm(st.touch ? 14 : 8)
        const r = { x: st.anchor.x + dx, y: st.anchor.y + dy, z: st.anchor.z + dz }
        const best = { x: null, y: null, z: null }
        for (const t of [...st.targets, st.anchor]) {
          for (const a of st.vertical ? ['x', 'y', 'z'] : ['x', 'z']) {
            if (Math.abs(t[a] - r[a]) < thr && (best[a] === null || Math.abs(t[a] - r[a]) < Math.abs(best[a] - r[a]))) best[a] = t[a]
          }
        }
        if (best.x !== null) dx = best.x - st.anchor.x
        if (best.y !== null) dy = best.y - st.anchor.y
        if (best.z !== null) dz = best.z - st.anchor.z
      }
    }
    dragPieceBy(st, { x: dx, y: dy, z: dz })
    showMoveSnap({ x: st.anchor.x + dx, y: st.anchor.y + dy, z: st.anchor.z + dz }, target)
    return
  }
  if (gizmoState) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const t = axisParamAtRay(gizmoState.origin, gizmoState.axis, raycaster.ray)
    if (gizmoState.t0 === null) {
      gizmoState.t0 = t
      return
    }
    if (gizmoState.solidId) {
      let d = (t - gizmoState.t0) * 1000
      const g = project.sketchGrid
      d = g.on && e.shiftKey ? Math.round(d / g.mm) * g.mm : Math.round(d) // grilla solo con Shift
      const sol = project.drawnSolids.find((x) => x.id === gizmoState.solidId)
      if (sol && gizmoState.group) {
        const ax = gizmoState.axis
        project.moveGroupBy(gizmoState.group, ax.x * d, ax.y * d, ax.z * d)
      } else if (sol) {
        const ax = gizmoState.axis
        const origin = gizmoState.origOrigin.map((v, k) => v + [ax.x, ax.y, ax.z][k] * d)
        project.updateDrawnSolid(sol.id, { plane: { ...sol.plane, origin } })
      }
      return
    }
    const d = gizmoState.axis.clone().multiplyScalar((t - gizmoState.t0) * 1000)
    if (gizmoState.pieceName) {
      dragPieceBy(gizmoState, d)
      return
    }
    if (gizmoState.group) {
      const o = gizmoState.orig
      project.moveGroupBy(gizmoState.group, d.x, Math.max(d.y, -(o.y || 0)), d.z)
      return
    }
    let nx = gizmoState.orig.x + d.x
    let ny = gizmoState.orig.y + d.y
    let nz = gizmoState.orig.z + d.z
    if (gizmoState.axis.y === 0) {
      const s = snapModule(project.selectedModuleId, nx, nz)
      nx = s.x
      nz = s.z
      ny = gizmoState.orig.y
    } else {
      nx = gizmoState.orig.x
      nz = gizmoState.orig.z
      if (Math.abs(ny) < SNAP_MM) ny = 0
    }
    project.moveModule(project.selectedModuleId, nx, Math.max(ny, 0), nz)
    return
  }
  if (openingMoveState) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const pt = new THREE.Vector3()
    if (raycaster.ray.intersectPlane(openingMoveState.plane, pt)) {
      const M = 0.001
      const st = openingMoveState
      const dAlong = ((pt.x - st.start.x) * st.axis.x + (pt.z - st.start.z) * st.axis.z) / M
      const dVert = (pt.y - st.start.y) / M
      st.active = true
      const env = project.current.environments[0]
      const opening = env.openings[st.index]
      let newX = Math.max(0, Math.min(st.startX + dAlong, st.wallLen - opening.width))
      let newSill = opening.type === 'window'
        ? Math.max(0, Math.min(st.startSill + dVert, st.wallHeight - opening.height))
        : 0
      project.updateOpening(st.index, { x: Math.round(newX), sill: Math.round(newSill) })
    }
    return
  }
  if (openingPushState) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const pt = new THREE.Vector3()
    if (raycaster.ray.intersectPlane(openingPushState.plane, pt)) {
      const M = 0.001
      const st = openingPushState
      const dAlong = ((pt.x - st.start.x) * st.axis.x + (pt.z - st.start.z) * st.axis.z) / M
      const dVert = (pt.y - st.start.y) / M
      const env = project.current.environments[0]
      const opening = env.openings[st.index]
      let newWidth = st.startWidth, newX = st.startX, newHeight = st.startHeight, newSill = st.startSill
      if (st.edge === 'right') {
        newWidth = Math.max(200, snapMm(st.startWidth + dAlong))
      } else if (st.edge === 'left') {
        newWidth = Math.max(200, snapMm(st.startWidth - dAlong))
        newX = st.startX + (st.startWidth - newWidth)
      } else if (st.edge === 'top') {
        newHeight = Math.max(200, snapMm(st.startHeight + dVert))
      } else {
        newHeight = Math.max(200, snapMm(st.startHeight - dVert))
        newSill = Math.max(0, st.startSill - (newHeight - st.startHeight))
      }
      newX = Math.max(0, Math.min(newX, st.wallLen - newWidth))
      newSill = opening.type === 'window' ? Math.max(0, Math.min(newSill, st.wallHeight - newHeight)) : 0
      project.updateOpening(st.index, {
        width: Math.round(newWidth), height: Math.round(newHeight),
        x: Math.round(newX), sill: Math.round(newSill)
      })
    }
    return
  }
  if (moveState) {
    // Con el dedo hace falta correrse más para empezar a arrastrar: al tocar un
    // mueble para elegirlo, el dedo se mueve unos píxeles y antes ya lo corría
    // (y el imán lo pegaba contra el de al lado).
    if (!moveState.active && downPos && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > (e.pointerType === 'touch' ? TOUCH_DRAG_PX : 8)) {
      moveState.active = true
      controls.enabled = false
    }
    if (moveState.active) {
      setPointerFromEvent(e)
      raycaster.setFromCamera(pointer, camera)
      // Cara lateral/frente agarrada: también sube y baja (ver verticalGrabPlane).
      const vd = moveState.v ? vplaneDelta(moveState.v) : null
      const dd = vd ? { dx: vd.dx / 1000, dz: vd.dz / 1000 } : dragDelta(moveState.start.y, moveState.start)
      const rawY = vd ? Math.max(0, (moveState.y || 0) + vd.dy) : moveState.y || 0
      if (dd) {
        const nx = moveState.orig.x + dd.dx * 1000
        const nz = moveState.orig.z + dd.dz * 1000
        const st = moveState
        if (st.group) {
          let gdx = nx - st.orig.x, gdz = nz - st.orig.z
          const ps = st.anchor ? pointSnap(st, st.anchor.x + gdx, st.anchor.z + gdz) : null
          if (ps) { gdx = ps.x - st.anchor.x; gdz = ps.z - st.anchor.z }
          else if (st.moduleId) ({ dx: gdx, dz: gdz } = snapGroupDelta(st.group, st.moduleId, gdx, gdz))
          const gy = vd && st.moduleId ? snapHeight(st.group.modules.map((g) => g.id), project.modules.find((m) => m.id === st.moduleId)?.parameters.height || 0, rawY, st.y, st.touch) : st.y
        project.moveGroupBy(st.group, gdx, gy - st.y, gdz)
          if (st.anchor) showMoveSnap({ ...st.anchor, x: st.anchor.x + gdx, z: st.anchor.z + gdz }, ps)
          return
        }
        if (st.accessoryId) {
          const sa = snapAccessory(st.accessoryId, nx, nz)
          project.moveAccessory(st.accessoryId, sa.x, vd ? (rawY < pxToMm(MOVE_POINT_SNAP_PX.touch) ? 0 : Math.round(rawY)) : st.orig.y || 0, sa.z)
          return
        }
        const A = project.modules.find((m) => m.id === st.moduleId)
        const ps = A && st.anchor ? pointSnap(st, nx + st.anchorOff.x, nz + st.anchorOff.z) : null
        if (A && vd) {
          // Arrastre en el plano de la cara: altura con imán y sin atravesar a otro.
          let { x, z } = ps ? { x: ps.x - st.anchorOff.x, z: ps.z - st.anchorOff.z } : snapModule(st.moduleId, nx, nz)
          clearGuide()
          const y = stopVertical(A, x, z, snapHeight([A.id], A.parameters.height, rawY, st.y, !!st.touch), A.transform.y || 0)
          if (!A.isWall) ({ x, z } = resolveOverlaps(project.modules, A.id, A.parameters, x, z, y, A.transform.rotation_y || 0))
          project.moveModule(A.id, x, y, z)
        } else if (A && ps) {
          let x = ps.x - st.anchorOff.x, z = ps.z - st.anchorOff.z
          clearGuide()
          if (!A.isWall) ({ x, z } = resolveOverlaps(project.modules, A.id, A.parameters, x, z, A.transform.y || 0, A.transform.rotation_y || 0))
          project.moveModule(A.id, x, A.transform.y || 0, z)
        } else {
          const snapped = snapModule(st.moduleId, nx, nz)
          project.moveModule(st.moduleId, snapped.x, snapped.y, snapped.z)
        }
        if (A && st.anchor) showMoveSnap({ ...st.anchor, x: A.transform.x + st.anchorOff.x, y: st.anchor.y + (A.transform.y || 0) - st.y, z: A.transform.z + st.anchorOff.z }, ps)
      }
      return
    }
  }
  if (rotateState) {
    setPointerFromEvent(e)
    raycaster.setFromCamera(pointer, camera)
    const angle = rotateState.edgeOn
      ? rotateState.startAngle + (e.clientX - rotateState.startClientX) * 0.5 * (rotateState.normal.y >= 0 ? 1 : -1)
      : angleOnPlane(rotateState.center, rotateState.normal, rotateState.refDir, raycaster.ray)
    if (angle === null) return
    const delta = settings.rotateStep > 0 && !e.shiftKey ? snapDeg(angle - rotateState.startAngle, settings.rotateStep) : angle - rotateState.startAngle
    const newDeg = ((rotateState.startDeg + delta) % 360 + 360) % 360
    const rounded = Math.round(newDeg * 10) / 10
    updateDimLabel(e, rounded, '°')
    if (rounded !== rotateState.lastApplied) {
      rotateState.lastApplied = rounded
      project.setRotationSelected(rotateState.axis, rounded, { settle: false })
    }
    return
  }
  if (!push) return
  const dxPx = e.clientX - push.startPointer.x
  const dyPx = e.clientY - push.startPointer.y
  const mm = pixelsAlongAxis({ x: dxPx, y: dyPx }, push.axisDirPx) * push.mmPerPixel
  const [min, max] = paramLimits(push.isWall, push.param)
  const newVal = Math.min(Math.max(snapMm(push.startValue + mm, e.shiftKey && project.sketchGrid.on ? project.sketchGrid.mm : settings.pushStep), min), max)
  updateDimLabel(e, newVal)
  if (newVal !== push.lastApplied) {
    push.lastApplied = newVal
    const mod = project.modules.find((m) => m.id === push.moduleId)
    // Ancla el extremo OPUESTO al que se arrastra: se calcula su posición real
    // en el mundo antes y después del cambio de medida (misma fórmula que
    // ubica las piezas, pieceWorldPosition en GeometryEngine.js) y se corrige
    // transform.x/y/z para que esa posición no se mueva ni un mm — en vez de
    // asumir a ciegas "el módulo crece siempre desde su esquina de origen"
    // (rompía con piezas `single` como una pared: su geometría es una caja
    // centrada en el módulo, así que estirar el ancho corría AMBOS extremos
    // por igual en vez de anclar el opuesto al arrastrado — bug reportado:
    // la pared "se estira/achica completa" en vez de un solo lado).
    if (mod) {
      const oldW = mod.parameters.width
      const oldH = mod.parameters.height
      const oldD = mod.parameters.depth
      const axes = pushLocalAxes(mod)
      const localAxis = { width: axes.x, height: axes.y, depth: axes.z }[push.param]
      const alignment = push.dir.x * localAxis.x + push.dir.y * localAxis.y + push.dir.z * localAxis.z
      const pulledFar = alignment > 0 // se agarró el extremo +local (crece libre); el ancla es el extremo 0
      const anchorLocal = (w, h, d) => ({
        width: { cx: pulledFar ? 0 : w, cy: 0, cz: 0 },
        height: { cx: 0, cy: pulledFar ? 0 : h, cz: 0 },
        depth: { cx: 0, cy: 0, cz: pulledFar ? 0 : d }
      }[push.param])
      const before = pieceWorldPosition({
        ...anchorLocal(oldW, oldH, oldD), width: oldW, depth: oldD, transform: mod.transform
      })
      // Regeneración en vivo (<100ms según spec §18.1)
      project.updateSelectedParams({ [push.param]: newVal })
      const newW = push.param === 'width' ? newVal : oldW
      const newH = push.param === 'height' ? newVal : oldH
      const newD = push.param === 'depth' ? newVal : oldD
      const after = pieceWorldPosition({
        ...anchorLocal(newW, newH, newD), width: newW, depth: newD, transform: mod.transform
      })
      project.moveModule(
        mod.id,
        mod.transform.x + (before.x - after.x),
        mod.transform.y + (before.y - after.y),
        mod.transform.z + (before.z - after.z)
      )
    } else {
      project.updateSelectedParams({ [push.param]: newVal })
    }
    updatePushGuide()
  }
}

// Guía verde de la cara que se está empujando (width/depth): el contorno de esa
// cara, del alto del módulo, siempre visible — para saber hasta dónde va desde
// cualquier ángulo de cámara.
function updatePushGuide() {
  if (!push || (push.param !== 'width' && push.param !== 'depth')) return
  const mod = project.modules.find((m) => m.id === push.moduleId)
  if (!mod) return
  const dims = { width: mod.parameters.width, depth: mod.parameters.depth }
  const rot = mod.transform.rotation_y || 0
  let p1, p2
  if (push.param === 'width') {
    const cx = push.dir.x < 0 ? 0 : dims.width
    p1 = cornerWorldPosition(mod.transform.x, mod.transform.z, dims, rot, { cx, cz: 0 })
    p2 = cornerWorldPosition(mod.transform.x, mod.transform.z, dims, rot, { cx, cz: dims.depth })
  } else {
    const cz = push.dir.z < 0 ? 0 : dims.depth
    p1 = cornerWorldPosition(mod.transform.x, mod.transform.z, dims, rot, { cx: 0, cz })
    p2 = cornerWorldPosition(mod.transform.x, mod.transform.z, dims, rot, { cx: dims.width, cz })
  }
  drawGuideRect(p1, p2, mod.parameters.height || 700, true)
}

function endPush() {
  if (pushArrow) {
    scene.remove(pushArrow)
    pushArrow.dispose()
    pushArrow = null
  }
  clearGuide()
  push = null
  pushSelectedFace = null
  pushing.value = false
  controls.enabled = true
  reapplyCutsAfterDrag() // C1 (cubre también el teardown por Escape)
}

// --- Herramientas de sólidos (port de IngeTrazo, engine/solidTools.js) ---
const solidToolNotice = ref('')
async function runSolidTool(op, ids) {
  solidToolNotice.value = 'Calculando…'
  try {
    const w = await loadManifold()
    const solids = ids.map((id) => project.drawnSolids.find((s) => s.id === id)).filter(Boolean)
    const res = runSolidOp(w, op, solids.map(solidWorldMesh))
    project.applySolidResult(op, solids.map((s) => s.id), res)
    solidToolNotice.value = ''
  } catch (e) {
    solidToolNotice.value = e instanceof SolidError ? e.message : `No se pudo: ${e.message || e}`
    setTimeout(() => { solidToolNotice.value = '' }, 4000)
  }
}

// --- Empujar un sólido dibujado con el lápiz ---
function startDrawnSolidPush(hit) {
  const id = hit.object.userData.drawnSolidId
  const s = project.drawnSolids.find((x) => x.id === id)
  if (!s || !hit.face || s.mesh) return // forma libre: sin empujar por ahora
  project.selectModule(null)
  project.selectDrawnSolid(id)
  const basis = planeBasis(s.plane.origin, s.plane.normal, s.plane.xAxis)
  const n = new THREE.Vector3(...basis.normal)
  const fn = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
  const alongN = fn.dot(n)
  const st = {
    id, startPoint: hit.point.clone(), t0: null,
    orig: { height: s.height, origin: [...s.plane.origin], profile: s.profile.map((p) => [...p]) },
  }
  if (Math.abs(alongN) > 0.9) {
    // Cara de arriba (+normal) o de abajo (-normal): cambia la altura.
    st.mode = 'height'
    st.top = alongN > 0
    st.axisDir = n.clone().multiplyScalar(alongN > 0 ? 1 : -1)
  } else {
    // Cara lateral: es una arista del perfil. Se ubica el punto tocado en el plano
    // del croquis (deshaciendo el giro del sólido) para hallar la arista.
    const w = [hit.point.x * 1000 - s.plane.origin[0], hit.point.y * 1000 - s.plane.origin[1], hit.point.z * 1000 - s.plane.origin[2]]
    const uw = w[0] * basis.xAxis[0] + w[1] * basis.xAxis[1] + w[2] * basis.xAxis[2]
    const vw = w[0] * basis.yAxis[0] + w[1] * basis.yAxis[1] + w[2] * basis.yAxis[2]
    const th = -((s.rotationDeg || 0) * Math.PI) / 180
    const uv = [uw * Math.cos(th) - vw * Math.sin(th), uw * Math.sin(th) + vw * Math.cos(th)]
    const edge = nearestProfileEdge(s.profile, uv)
    if (!edge) return
    // Normal saliente de la arista en el mundo (aplicando el giro del sólido).
    const rt = ((s.rotationDeg || 0) * Math.PI) / 180
    const nu = edge.normal[0] * Math.cos(rt) - edge.normal[1] * Math.sin(rt)
    const nv = edge.normal[0] * Math.sin(rt) + edge.normal[1] * Math.cos(rt)
    st.mode = 'edge'
    st.edgeIndex = edge.index
    st.axisDir = new THREE.Vector3(...basis.xAxis).multiplyScalar(nu).add(new THREE.Vector3(...basis.yAxis).multiplyScalar(nv)).normalize()
  }
  dsPushState = st
  lockControlsForDrag()
  pushing.value = true
}

function moveDrawnSolidPush(e) {
  const st = dsPushState
  setPointerFromEvent(e)
  raycaster.setFromCamera(pointer, camera)
  const t = axisParamAtRay(st.startPoint, st.axisDir, raycaster.ray)
  if (st.t0 === null) { st.t0 = t; return }
  let d = (t - st.t0) * 1000
  // Libre al paso elegido (1 mm por defecto); la grilla del croquis solo con Mayús.
  const g = project.sketchGrid
  const step = e.shiftKey && g.on ? g.mm : settings.pushStep
  d = Math.round(d / step) * step
  const s = project.drawnSolids.find((x) => x.id === st.id)
  if (!s) return
  if (st.mode === 'height') {
    // Cara de arriba empujada MÁS ALLÁ de la cara donde está apoyada (como en
    // IngeTrazo): la figura se vuelve un hueco en ese objeto, solo en ese.
    // Llegando a la cara de atrás se imanta y queda pasante.
    const raw = st.orig.height + d
    if (st.top && raw < 0) {
      if (st.host === undefined) {
        const plane = { origin: st.orig.origin, normal: s.plane.normal, xAxis: s.plane.xAxis }
        st.host = s.host || cutTargetKey(hostUnderPlane(plane, { userData: { drawnSolidId: st.id } }, cutFromDrawnSolid(s).profile)) || null
        st.thick = st.host ? hostThicknessMm(meshForTargetKey(st.host), plane) : null
      }
      if (st.host) {
        let depth = -raw
        const tolMm = Math.min(screenScale(st.startPoint, 8) * 1000, (st.thick || 0) * 0.1)
        if (st.thick && (depth > st.thick || Math.abs(depth - st.thick) < tolMm)) depth = st.thick
        st.carve = Math.max(1, Math.round(depth))
        if (s.height !== 1) project.updateDrawnSolid(st.id, { height: 1 })
        drawCarvePreview(s, st.carve)
        const through = st.thick && st.carve >= st.thick - 0.5
        updateDimLabel(e, through ? `hueco pasante ${st.carve}` : `hueco ${st.carve}`)
        return
      }
    }
    st.carve = 0
    clearCarvePreview()
    const h = Math.max(1, Math.round(raw))
    if (st.top) {
      project.updateDrawnSolid(st.id, { height: h })
    } else {
      // Cara de abajo: el sólido crece hacia atrás, así que el origen retrocede.
      const b = planeBasis(s.plane.origin, s.plane.normal, s.plane.xAxis)
      const grow = h - st.orig.height
      const origin = st.orig.origin.map((v, k) => v - b.normal[k] * grow)
      project.updateDrawnSolid(st.id, { height: h, plane: { ...s.plane, origin } })
    }
    updateDimLabel(e, h)
  } else {
    project.updateDrawnSolid(st.id, { profile: pushProfileEdge(st.orig.profile, st.edgeIndex, d) })
    updateDimLabel(e, `${d >= 0 ? '+' : ''}${d}`)
  }
}

// --- Rotar una figura dibujada ---
// Gira sobre el eje vertical que pasa por su centro: se agarra, se arrastra
// alrededor (de a settings.rotateStep grados; con Mayús, libre) y se suelta.
// Tipeando un número + Enter durante el arrastre gira exactamente esos grados.
function startDrawnSolidRotate(hit, e) {
  const id = hit.object.userData.drawnSolidId
  const s = project.drawnSolids.find((x) => x.id === id)
  if (!s) return
  if (s.locked) { project.lockNoticeSignal++; return }
  project.selectModule(null)
  project.selectDrawnSolid(id)
  const c = solidCenterWorld(s) // mm
  const center = new THREE.Vector3(c[0] / 1000, hit.point.y, c[2] / 1000)
  const a0 = rayAngleAround(center)
  if (a0 === null) return
  dsRotateState = { id, center, cMm: c, a0, rot0: s.rotationDeg || 0, origin0: [...s.plane.origin], typed: '', last: 0, downX: e.clientX, downY: e.clientY, clickMode: false }
  lockControlsForDrag()
  updateDimLabel(e, 0, '°')
}
function rayAngleAround(center) {
  const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -center.y)
  const v = new THREE.Vector3()
  if (!raycaster.ray.intersectPlane(pl, v)) return null
  return Math.atan2(-(v.z - center.z), v.x - center.x) // mismo sentido que rotation.y
}
function applyDrawnSolidRotate(deg) {
  const st = dsRotateState
  const s = project.drawnSolids.find((x) => x.id === st.id)
  if (!s) return
  const t = (deg * Math.PI) / 180, cs = Math.cos(t), sn = Math.sin(t)
  const dx = st.origin0[0] - st.cMm[0], dz = st.origin0[2] - st.cMm[2]
  const origin = [st.cMm[0] + dx * cs + dz * sn, st.origin0[1], st.cMm[2] - dx * sn + dz * cs]
  project.updateDrawnSolid(st.id, { rotationDeg: Math.round((st.rot0 + deg) * 10) / 10, plane: { ...s.plane, origin } })
  st.last = deg
}
function moveDrawnSolidRotate(e) {
  const st = dsRotateState
  if (st.typed) return
  setPointerFromEvent(e)
  raycaster.setFromCamera(pointer, camera)
  const a = rayAngleAround(st.center)
  if (a === null) return
  let deg = ((a - st.a0) * 180) / Math.PI
  deg = ((deg + 540) % 360) - 180
  deg = settings.rotateStep > 0 && !e.shiftKey ? Math.round(deg / settings.rotateStep) * settings.rotateStep : Math.round(deg * 10) / 10
  if (deg !== st.last) applyDrawnSolidRotate(deg)
  updateDimLabel(e, deg, '°')
}
function endDrawnSolidRotate() {
  dsRotateState = null
  unlockControlsForDrag()
  flushFigureDrag()
  reapplyCutsAfterDrag()
  if (dimLabel.value) dimLabel.value.textContent = ''
}
function cancelDrawnSolidRotate() {
  const st = dsRotateState
  const s = project.drawnSolids.find((x) => x.id === st.id)
  if (s) project.updateDrawnSolid(st.id, { rotationDeg: st.rot0, plane: { ...s.plane, origin: st.origin0 } })
  endDrawnSolidRotate()
}

// Fantasma rojo del hueco mientras se empuja una figura hacia adentro.
let carvePreview = null
function clearCarvePreview() {
  if (!carvePreview) return
  scene.remove(carvePreview)
  carvePreview.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
  carvePreview = null
}
function drawCarvePreview(s, depthMm) {
  clearCarvePreview()
  const partial = cutFromDrawnSolid(s)
  const { positions, indices } = cutPrism(partial.plane, partial.profile, depthMm)
  if (!positions.length) return
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setIndex(indices)
  carvePreview = new THREE.Group()
  carvePreview.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xd11a2a, transparent: true, opacity: 0.3, depthWrite: false, depthTest: false })))
  carvePreview.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0xd11a2a, depthTest: false })))
  carvePreview.renderOrder = 10
  scene.add(carvePreview)
}

function endDrawnSolidPush() {
  const st = dsPushState
  clearCarvePreview()
  if (st?.carve && st.host) {
    // La figura pasa a ser el hueco: el corte lleva su forma exacta y la figura
    // queda escondida mientras el hueco exista (borrar el hueco la devuelve).
    const s = project.drawnSolids.find((x) => x.id === st.id)
    if (s) {
      project.updateDrawnSolid(st.id, { height: st.orig.height })
      const partial = cutFromDrawnSolid(s)
      const depth = st.thick && st.carve >= st.thick - 0.5 ? Math.round(st.thick + 2) : st.carve
      const cutId = project.addCut({ ...partial, depth, targets: [st.host], sourceDrawnSolidId: st.id })
      project.selectDrawnSolid(null)
      project.selectCut(cutId)
      project.snapshot?.()
    }
  }
  dsPushState = null
  pushing.value = false
  unlockControlsForDrag()
  flushFigureDrag()
  reapplyCutsAfterDrag()
}

function cancelDrawnSolidPush() {
  const st = dsPushState
  if (!st) return
  const s = project.drawnSolids.find((x) => x.id === st.id)
  if (s) project.updateDrawnSolid(st.id, { height: st.orig.height, profile: st.orig.profile, plane: { ...s.plane, origin: st.orig.origin } })
  st.carve = 0
  endDrawnSolidPush()
}

function updateDimLabel(e, value, unit = 'mm') {
  const rect = container.value.getBoundingClientRect()
  dimLabel.value.style.left = `${e.clientX - rect.left + 14}px`
  dimLabel.value.style.top = `${e.clientY - rect.top - 10}px`
  dimLabel.value.textContent = unit === '°' ? `${value}°` : `${value} ${unit}`
}

// Colores de la escena según el tema (claro / oscuro, ver styles/theme.css).
const SCENE_THEMES = {
  light: { skyTop: '#dbe7f0', skyHorizon: '#f7f9fb', fog: 0xf3f6f9, ground: 0xeeeeee, gridMajor: 0xb4b8bd, gridMinor: 0xd2d6da },
  dark: { skyTop: '#0e1116', skyHorizon: '#232831', fog: 0x1b1f25, ground: 0x24282e, gridMajor: 0x4a5058, gridMinor: 0x353a40 },
  // Interfaz Pro: grafito con el centro más claro, como un CAD.
  pro: { skyTop: '#262b31', skyHorizon: '#3d4550', fog: 0x2f353c, ground: 0x2b3036, gridMajor: 0x56606b, gridMinor: 0x3c434b },
  proLight: { skyTop: '#cfd6de', skyHorizon: '#f2f4f6', fog: 0xeceff2, ground: 0xe3e7eb, gridMajor: 0xaab2bb, gridMinor: 0xcfd5dc }
}
const isDarkTheme = () => document.documentElement.dataset.theme === 'dark'
const sceneThemeKey = () => (document.documentElement.dataset.ui === 'pro' ? (isDarkTheme() ? 'pro' : 'proLight') : isDarkTheme() ? 'dark' : 'light')
const skyTextures = {}
function makeSkyTexture() {
  const key = sceneThemeKey()
  if (skyTextures[key]) return skyTextures[key]
  const t = SCENE_THEMES[key]
  const c = document.createElement('canvas')
  c.width = 2; c.height = 256
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 0, 256)
  g.addColorStop(0, t.skyTop)   // arriba
  g.addColorStop(1, t.skyHorizon)   // horizonte
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 2, 256)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  skyTextures[key] = tex
  return tex
}
let groundMatRef = null
let themeObserver = null
// --- Calidad del 3D ---------------------------------------------------------
// Todo se calcula en el dispositivo (no en el servidor) y solo cuando la escena
// cambia (en reposo no se redibuja). 'basic' = como siempre; 'good' = reflejos
// suaves del ambiente + sombras + tono fílmico, con las luces bajadas para no
// sobreexponer (el error del modo realista viejo); 'high' = sombras más nítidas
// y resolución completa.
function resolveQuality() {
  const q = settings.quality3d
  if (q !== 'auto') return q
  const coarse = window.matchMedia?.('(pointer: coarse)').matches
  const lowMem = (navigator.deviceMemory || 8) <= 4
  return coarse || lowMem ? 'basic' : 'good'
}
function applyQuality() {
  if (!renderer || !scene || !dirLight) return
  if (project.realisticRender && REALISTIC_RENDER_ENABLED) return
  const q = resolveQuality()
  const rich = q !== 'basic'
  const maxRatio = q === 'high' ? 2 : q === 'good' ? 1.75 : 1.5
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxRatio))
  if (container.value) renderer.setSize(container.value.clientWidth, container.value.clientHeight)
  renderer.shadowMap.enabled = rich
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = rich ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping
  renderer.toneMappingExposure = rich ? 1.05 : 1
  if (rich && !qualityEnvRT) {
    const pmrem = new THREE.PMREMGenerator(renderer)
    const roomEnv = new RoomEnvironment()
    qualityEnvRT = pmrem.fromScene(roomEnv, 0.04)
    pmrem.dispose()
    roomEnv.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
  }
  scene.environment = rich ? qualityEnvRT.texture : null
  scene.environmentIntensity = 0.55
  hemiLight.intensity = rich ? 0.45 : 0.9
  ambientLight.intensity = rich ? 0.12 : 0.5
  dirLight.intensity = rich ? 1.7 : 0.9
  fillLight.intensity = rich ? 0.3 : 0.35
  dirLight.castShadow = rich
  const size = q === 'high' ? 2048 : 1024
  if (dirLight.shadow.mapSize.x !== size) {
    dirLight.shadow.mapSize.set(size, size)
    dirLight.shadow.map?.dispose()
    dirLight.shadow.map = null
  }
  dirLight.shadow.bias = -0.0008
  dirLight.shadow.normalBias = 0.02
  dirLight.shadow.radius = 3
  if (shadowCatcher) shadowCatcher.visible = rich
  if (!rich) dirLight.position.set(-4, 6, 3) // básica: la luz de siempre
  fitShadowCamera()
  markViewerActive()
}
// La "cámara" de la sombra abarca justo lo que hay en la escena (más nítida que una fija enorme).
function fitShadowCamera() {
  if (!dirLight?.castShadow || !modulesGroup) return
  const box = new THREE.Box3()
  for (const g of [modulesGroup, accessoriesGroup, detachedPiecesGroup, envGroup]) if (g) box.expandByObject(g)
  if (box.isEmpty()) box.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1))
  const c = box.getCenter(new THREE.Vector3())
  const r = Math.max(1.5, box.getSize(new THREE.Vector3()).length() / 2 + 0.5)
  dirLight.target.position.copy(c)
  // Luz casi cenital (como la de un techo): sombras cortas bajo y detrás de los
  // muebles, sin manchas largas que salgan del ambiente.
  dirLight.position.set(c.x - 1.6, c.y + 9, c.z + 3.2)
  // Con ambiente, las sombras caen en su piso real; el atrapa-sombras es para el vacío.
  if (shadowCatcher) shadowCatcher.visible = !!dirLight.castShadow && !project.current.environments?.length
  const cam = dirLight.shadow.camera
  cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r
  cam.near = 0.1; cam.far = 30
  cam.updateProjectionMatrix()
}

// Cambia cielo, niebla, piso y grilla al tema actual (claro/oscuro).
function applySceneTheme() {
  if (!scene) return
  const t = SCENE_THEMES[sceneThemeKey()]
  scene.background = makeSkyTexture()
  if (scene.fog) scene.fog.color.setHex(t.fog)
  groundMatRef?.color.setHex(t.ground)
  if (grid) {
    scene.remove(grid)
    grid.geometry.dispose()
    grid.material.dispose()
    grid = new THREE.GridHelper(16, 160, t.gridMajor, t.gridMinor)
    grid.material.transparent = true
    grid.material.opacity = 0.9
    scene.add(grid)
  }
}

// Modo realista: arma/desarma sombras+reflejos+AO detrás de un EffectComposer.
// `container.value` (no `el`, que es local al closure de onMounted) es el
// contenedor DOM real accesible desde funciones de módulo — mismo patrón que
// el resto de las funciones de este archivo (ver animateCameraTo, onDragOver, etc).
function setupRealisticPipeline() {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer)
    const roomEnv = new RoomEnvironment()
    envRT = pmrem.fromScene(roomEnv, 0.04)
    pmrem.dispose()
    // fromScene() ya horneó el cubemap/PMREM en envRT.texture — la escena
    // temporal de RoomEnvironment (varias mallas box/plane) no hace falta más.
    // El ejemplo oficial de three.js no la dispone (asume un RoomEnvironment
    // armado una sola vez al iniciar la app); acá se arma en cada toggle del
    // modo realista, así que sin este dispose cada ciclo prender/apagar dejaba
    // geometrías/materiales huérfanos (confirmado en vivo con renderer.info).
    roomEnv.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
    scene.environment = envRT.texture

    composer = new EffectComposer(renderer)
    composer.addPass(new RenderPass(scene, camera))
    aoCamera = camera.clone()
    aoCamera.near = 0.05
    aoCamera.far = 50
    aoCamera.updateProjectionMatrix()
    gtaoPass = new GTAOPass(scene, aoCamera, container.value.clientWidth, container.value.clientHeight)
    // GTAOPass, con sus parámetros default (radius/distanceExponent/thickness/scale
    // de fábrica), calcula oclusión total (ao=0, no una gradación) en esquinas
    // cóncavas pared-pared — reproducido en vivo (Step 8): un cuadrado
    // completamente negro y de borde duro en cada esquina de 90°, insensible a
    // radius/scale/distanceExponent (probados en vivo: 0.25→0.1 y scale→0.1 no
    // lo atenúan, confirmando que es un ao=0 duro, no una oclusión gradual mal
    // calibrada) y también insensible al near/far de aoCamera de arriba. Bajar
    // blendIntensity (mezcla lineal hacia blanco antes del multiply-blend final,
    // ver GTAOBlendShader) es lo único que lo suaviza: con 0.5 el peor caso queda
    // en gris medio (oclusión de contacto creíble) en vez de negro puro, sin
    // perder AO visible en el resto de la escena.
    // Causa raíz más probable (no arreglable localmente): el renderer usa
    // logarithmicDepthBuffer, y GTAOPass arma su depthTexture con
    // MeshNormalMaterial (que sí incluye los chunks de log-depth), pero
    // GTAOShader la linealiza con perspectiveDepthToViewZ() — fórmula de
    // perspectiva estándar, no logarítmica. blendIntensity=0.5 es la
    // calibración pragmática de este síntoma, no un diagnóstico cerrado: si
    // aparecen artefactos de AO en otra escena/GPU, esta es la explicación a
    // revisar primero.
    gtaoPass.blendIntensity = 0.5
    composer.addPass(gtaoPass)
    composer.addPass(new OutputPass())
  } catch (err) {
    // Fallback: sombras + tone mapping son mucho más baratos/compatibles que
    // el post-procesado de AO — si esto falla (WebGL viejo, sin soporte de
    // render targets múltiples), seguir sin el paso de AO en vez de romper
    // el visor entero.
    console.warn('[modo realista] no se pudo armar el pipeline de AO/reflejos', err)
    composer = null
    gtaoPass = null
  }
}

function teardownRealisticPipeline() {
  envRT?.dispose() // dispone el render target completo (textura + framebuffer), no solo la textura
  envRT = null
  scene.environment = null
  // EffectComposer.dispose() SOLO libera sus 2 render targets propios y el
  // copyPass interno — NO dispone los passes agregados con addPass() (gotcha
  // conocido de three.js). GTAOPass en particular reserva 3 WebGLRenderTargets
  // + 2 texturas de ruido + varios ShaderMaterial propios; sin este loop quedan
  // huérfanos en cada ciclo prender/apagar (confirmado en vivo con
  // renderer.info.memory: geometries/textures no volvían al valor base tras
  // apagar sin este fix). RenderPass no tiene dispose() (no reserva recursos
  // propios); OutputPass sí.
  gtaoPass?.gtaoMaterial?.dispose()
  gtaoPass?.blendMaterial?.dispose()
  composer?.passes.forEach((pass) => pass.dispose?.())
  composer?.dispose()
  composer = null
  gtaoPass = null
  aoCamera = null
}

// Arma el pipeline de calidad para UNA captura del Estudio de render.
// A diferencia del toggle desactivado, corrige la exposición: en vez de
// sumar el HDRI crudo encima de las luces ya calibradas para el editor
// (esa suma fue la causa de la sobreexposición reportada), escala el
// aporte del entorno con scene.environmentIntensity (three.js >= r163,
// confirmado disponible en la versión instalada) sin tocar las luces
// base. El valor de partida (0.35) es una calibración empírica de punto
// de partida — igual criterio que blendIntensity del AO más abajo: el
// implementador la ajusta en vivo contra la escena de prueba hasta que
// la imagen generada NO esté sobreexpuesta comparada con una captura de
// referencia del visor normal (criterio de aceptación de este task, ver
// spec §6 — no es un detalle cosmético).
function setupRenderStudioPipeline() {
  try {
    if (!window.__RS_SKIP_PMREM) {
      const pmrem = new THREE.PMREMGenerator(renderer)
      const roomEnv = new RoomEnvironment()
      renderStudioEnvRT = pmrem.fromScene(roomEnv, 0.04)
      pmrem.dispose()
      roomEnv.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
      if (!window.__RS_SKIP_ENV) {
        scene.environment = renderStudioEnvRT.texture
        scene.environmentIntensity = 0.35
      }
    }

    renderStudioComposer = new EffectComposer(renderer)
    renderStudioComposer.addPass(new RenderPass(scene, camera))
    renderStudioAoCamera = camera.clone()
    renderStudioAoCamera.near = 0.05
    renderStudioAoCamera.far = 50
    renderStudioAoCamera.updateProjectionMatrix()
    const size = renderer.getSize(new THREE.Vector2())
    renderStudioGtaoPass = new GTAOPass(scene, renderStudioAoCamera, size.x, size.y)
    // blendIntensity=0.5: mismo valor y misma causa (esquinas cóncavas con
    // ao=0 duro) que se calibró y verificó contra el fuente de three.js en
    // el toggle anterior — se reutiliza el hallazgo, no se recalibra de cero.
    renderStudioGtaoPass.blendIntensity = 0.5
    if (!window.__RS_SKIP_GTAO && !window.__RS_ONLY_RENDERPASS) renderStudioComposer.addPass(renderStudioGtaoPass)
    if (!window.__RS_ONLY_RENDERPASS) renderStudioComposer.addPass(new OutputPass())
  } catch (err) {
    console.warn('[estudio de render] no se pudo armar el pipeline de AO/reflejos', err)
    renderStudioComposer = null
    renderStudioGtaoPass = null
  }
}

function teardownRenderStudioPipeline() {
  renderStudioEnvRT?.dispose()
  renderStudioEnvRT = null
  scene.environment = null
  scene.environmentIntensity = 1
  // Mismo gap de la librería three.js ya documentado en el toggle anterior:
  // GTAOPass.dispose() no libera estos dos ShaderMaterial propios.
  renderStudioGtaoPass?.gtaoMaterial?.dispose()
  renderStudioGtaoPass?.blendMaterial?.dispose()
  renderStudioComposer?.passes.forEach((pass) => pass.dispose?.())
  renderStudioComposer?.dispose()
  renderStudioComposer = null
  renderStudioGtaoPass = null
  renderStudioAoCamera = null
}

// Arma el THREE.Material real para una pieza durante la captura, a
// partir del descriptor puro de renderMaterials.js. pieceId/moduleId
// vienen de mesh.userData (ver línea ~417, ya existente); el material_id
// real de la pieza se busca en project.modules (no en el objeto liviano
// que arma toRenderObjects(), que no lo expone) — mismo patrón de
// búsqueda que ya usa project.paintPiece().
function renderStudioMaterialFor(mesh, materialOverrides) {
  const pieceId = mesh.userData?.pieceId
  const moduleId = mesh.userData?.moduleId
  const mod = project.modules.find((m) => m.id === moduleId)
  const piece = mod?.pieces?.find((p) => p.id === pieceId)
  const overrideCode = materialOverrides?.[pieceId]
  const materialId = overrideCode || piece?.material_id
  const spec = renderMaterialSpecFor(materialId)
  // Pieza con color libre (sin material de catálogo, spec §3.3): lisa,
  // con el mismo color que ya muestra en el editor.
  const fallbackColor = mesh.material?.color ? mesh.material.color.clone() : new THREE.Color(0xcccccc)

  if (!spec) {
    return new THREE.MeshStandardMaterial({ color: fallbackColor, roughness: 0.7 })
  }
  if (spec.kind === 'glass') {
    return new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: spec.roughness, transmission: spec.transmission, ior: spec.ior, thickness: 0.01
    })
  }
  if (spec.kind === 'mirror') {
    return new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: spec.roughness, metalness: spec.metalness })
  }
  // kind === 'grain': textura real, tileada según el tamaño real de la pieza.
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
  const bb = mesh.geometry.boundingBox
  const sizeM = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z]
  const [repeatX, repeatY] = tileRepeatFor(spec, sizeM)
  return new THREE.MeshStandardMaterial({
    map: getTexture(spec.textureUrl, repeatX, repeatY), color: 0xffffff, roughness: spec.roughness
  })
}

const RENDER_STUDIO_RESOLUTIONS = {
  square: { w: 1600, h: 1600 },
  wide: { w: 1920, h: 1080 },
}

// Genera UNA imagen de alta calidad del diseño tal como está la cámara
// del visor, y restaura el visor exactamente a como estaba (spec §2.1,
// pasos 1-8). Sincrónico: no hay animación ni loop propio.
function renderStudioCapture(opts = {}) {
  if (!renderer || !scene || !camera) return null
  const aspect = opts.aspect || 'actual'
  const background = opts.background || 'room'
  const lightIntensity = opts.lightIntensity ?? 1
  const lightAngleDeg = opts.lightAngleDeg ?? 0
  const materialOverrides = opts.materialOverrides || {}

  const prevSize = renderer.getSize(new THREE.Vector2())
  const prevAspect = camera.aspect
  const prevBackground = scene.background
  const prevFog = scene.fog
  const prevDirIntensity = dirLight.intensity
  const prevDirPos = dirLight.position.clone()
  const prevEnvVisible = envStructureMeshes.map((m) => m.visible)
  const prevMaterials = new Map()

  try {
    setupRenderStudioPipeline()

    let w = prevSize.x
    let h = prevSize.y
    if (aspect !== 'actual' && RENDER_STUDIO_RESOLUTIONS[aspect]) {
      w = RENDER_STUDIO_RESOLUTIONS[aspect].w
      h = RENDER_STUDIO_RESOLUTIONS[aspect].h
    } else {
      // "Actual": el mismo aspecto de pantalla, pero al doble de píxeles
      // (ver nota de calibración de resolución más abajo).
      w = prevSize.x * 2
      h = prevSize.y * 2
    }
    renderer.setSize(w, h, false)
    renderStudioComposer?.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()

    if (background === 'studio') {
      for (const m of envStructureMeshes) m.visible = false
      scene.background = new THREE.Color(0xe8e8e8)
      scene.fog = null
    }

    dirLight.intensity = prevDirIntensity * lightIntensity
    // lightAngleDeg es un OFFSET relativo a la dirección original de la luz, no un
    // ángulo absoluto — con 0 (default) tiene que preservar la posición original.
    // Calibración en vivo (Step 6): la fórmula original (ángulo absoluto desde el eje
    // X) reasignaba la luz a una dirección totalmente distinta incluso con
    // lightAngleDeg=0 (posición real (-4,6,3) → (5,6,0)), dejando las paredes que
    // antes recibían luz directa solo con ambiente/hemisférica — confirmado en vivo
    // como la causa de la subexposición severa (paredes en ~20-30/255 contra ~180/255
    // de la captura normal). Con el offset relativo al ángulo base, lightAngleDeg=0
    // reproduce EXACTAMENTE la posición original.
    const rad = (lightAngleDeg * Math.PI) / 180
    const radius = Math.hypot(prevDirPos.x, prevDirPos.z)
    const baseAngle = Math.atan2(prevDirPos.z, prevDirPos.x)
    dirLight.position.set(Math.cos(baseAngle + rad) * radius, prevDirPos.y, Math.sin(baseAngle + rad) * radius)

    for (const mesh of pieceMeshes) {
      prevMaterials.set(mesh, mesh.material)
      mesh.material = renderStudioMaterialFor(mesh, materialOverrides)
    }

    if (renderStudioComposer) renderStudioComposer.render()
    else renderer.render(scene, camera)
    return renderer.domElement.toDataURL('image/png')
  } finally {
    for (const [mesh, mat] of prevMaterials) {
      mesh.material.dispose()
      mesh.material = mat
    }
    for (let i = 0; i < envStructureMeshes.length; i++) envStructureMeshes[i].visible = prevEnvVisible[i]
    scene.background = prevBackground
    scene.fog = prevFog
    dirLight.intensity = prevDirIntensity
    dirLight.position.copy(prevDirPos)
    camera.aspect = prevAspect
    camera.updateProjectionMatrix()
    renderer.setSize(prevSize.x, prevSize.y, false)
    teardownRenderStudioPipeline()
  }
}

// Foto renderizada (RenderPhotoModal.vue, motor de trazado de luz en el navegador):
// copia de lo que se ve —muebles, ambiente, accesorios y sólidos dibujados— sin
// ayudas (líneas, cotas, grilla, tornillos, selección), con materiales físicos: la
// textura real del material de catálogo (renderMaterials.js) o el color/textura que
// tiene en el editor. La copia es independiente: el visor sigue igual mientras se
// calcula. -> { scene, camera, textures } (textures: las que hay que esperar cargadas).
function photoMaterialFor(mesh, isPiece) {
  const textures = []
  const src = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
  const mod = isPiece ? project.modules.find((m) => m.id === mesh.userData?.moduleId) : null
  const piece = mod?.pieces?.find((p) => p.id === mesh.userData?.pieceId)
  if (piece?.glass) {
    return { mat: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transmission: 0.95, ior: 1.5, thickness: 0.004 }), textures }
  }
  const custom = piece && (piece.custom_color || mod.parameters?.custom_color || mod.parameters?.custom_texture)
  // Solo vidrio/espejo salen del catálogo de render; la madera/melamina lleva la textura
  // que la placa tenga cargada en la cuenta (la misma del editor) o su color liso.
  const spec0 = isPiece && !custom && piece.type !== 'handle' ? renderMaterialSpecFor(piece.material_id) : null
  const spec = spec0?.kind === 'mirror' ? spec0 : null
  if (spec?.kind === 'mirror') return { mat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.02, metalness: 1 }), textures }
  const mat = new THREE.MeshPhysicalMaterial({
    color: src?.color ? src.color.clone() : new THREE.Color(0xcccccc),
    roughness: Number.isFinite(src?.roughness) ? Math.max(0.25, src.roughness) : 0.6,
    metalness: Number.isFinite(src?.metalness) ? src.metalness : 0,
    // Melamina: una laca muy suave, como la placa real.
    clearcoat: isPiece ? 0.15 : 0,
    clearcoatRoughness: 0.4,
    side: src?.side ?? THREE.FrontSide
  })
  if (piece?.type === 'handle') { mat.metalness = 0.85; mat.roughness = 0.3 }
  if (src?.map) mat.map = src.map
  if (src?.transparent && src.opacity < 1 && !isPiece) { mat.transparent = true; mat.opacity = src.opacity }
  if (mat.map) textures.push(mat.map)
  return { mat, textures }
}

function buildPhotoScene({ room = true } = {}) {
  const pieceSet = new Set(pieceMeshes)
  const textures = []
  const out = new THREE.Scene()
  const copy = (o) => {
    const isPiece = pieceSet.has(o)
    // Pieza oculta solo por el modo Transparente: en la foto se ve igual.
    if (!o.visible && !(isPiece && o.userData?._srcVisible === false)) return null
    if (o.isLine || o.isPoints || o.isSprite || o.isCSS2DObject || o.userData?.decal) return null
    if (o.isMesh && !isPiece) {
      const m = Array.isArray(o.material) ? o.material[0] : o.material
      // Resaltados, fantasmas y marcas semitransparentes: no van en la foto.
      if (!m || m.isShadowMaterial || (m.transparent && m.opacity < 0.35) || m.wireframe) return null
    }
    const c = o.clone(false)
    c.visible = true
    if (o.isMesh) {
      const { mat, textures: t } = photoMaterialFor(o, isPiece)
      c.material = mat
      textures.push(...t)
    }
    for (const ch of o.children) {
      const cc = copy(ch)
      if (cc) c.add(cc)
    }
    return c
  }
  for (const g of [modulesGroup, accessoriesGroup, detachedPiecesGroup, drawnSolidsGroup, room ? envGroup : null]) {
    if (!g) continue
    g.updateMatrixWorld(true)
    const c = copy(g)
    if (c) out.add(c)
  }
  const cam = camera.clone()
  return { scene: out, camera: cam, textures: [...new Set(textures)], hasRoom: room && !!envGroup?.children.length }
}

onMounted(() => {
  viewerDisposed = false // si el viewer se re-monta, applyCuts() debe volver a correr
  const el = container.value
  scene = new THREE.Scene()
  scene.background = makeSkyTexture()
  scene.fog = new THREE.Fog(0xf3f6f9, 14, 90)

  // near/far bien separados del rango real de zoom (ver controls.min/maxDistance
  // más abajo) para que ninguno de los dos actúe como "tope" antes que los
  // controles. El ratio far/near es enorme (2×10^7:1) porque hace falta poder
  // pegar la cámara bien de cerca Y alejarla mucho sin toparse — sin
  // logarithmicDepthBuffer (activado en el renderer, abajo) esto z-fightearía
  // el piso y cualquier superficie a distancia media; con log-depth el ratio
  // deja de importar.
  camera = new THREE.PerspectiveCamera(50, el.clientWidth / el.clientHeight, 0.001, 20000)
  camera.position.set(2.2, 1.8, 2.6)

  renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true })
  renderer.localClippingEnabled = true
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(el.clientWidth, el.clientHeight)
  el.appendChild(renderer.domElement)

  labelRenderer = new CSS2DRenderer()
  labelRenderer.setSize(el.clientWidth, el.clientHeight)
  labelRenderer.domElement.style.position = 'absolute'
  labelRenderer.domElement.style.top = '0'
  labelRenderer.domElement.style.pointerEvents = 'none'
  el.appendChild(labelRenderer.domElement)
  if (project.planView) labelRenderer.domElement.style.visibility = 'hidden'

  controls = new OrbitControls(camera, renderer.domElement)
  controls.target.set(0.6, 0.5, 0.3)
  // Velocidades y suavizado (inercia) salen de ⚙ Configuración → Cámara
  // (stores/settings.js), por dispositivo. Antes eran fijos (damping 0.1 +
  // rotateSpeed 0.4) y en PC el giro se sentía en "cámara lenta". El damping de
  // OrbitControls aplica `dampingFactor` del movimiento pendiente por cuadro:
  // factor bajo = mucha inercia. controls.update() corre cada frame en animate().
  applyCameraSettings()
  // Zoom hacia el punto bajo el cursor (como SketchUp) en vez de hacia el
  // centro de órbita — si no, girar la rueda mirando una esquina lejos del
  // target no acerca esa esquina, se siente "topado" mucho antes de lo
  // esperado. min/maxDistance bien lejos del rango de uso real (una habitación
  // mide unos pocos metros) para que la rueda nunca se sienta "topada": antes
  // (0.006/500, pegado al near/far de la cámara) llegar a cualquiera de los
  // dos extremos frenaba en seco la rueda de scroll.
  controls.zoomToCursor = true
  controls.minDistance = 0.001
  controls.maxDistance = 10000
  controls.screenSpacePanning = true
  // Click izquierdo queda libre para seleccionar/mover piezas y módulos (nunca
  // orbita la cámara); orbitar 360° se hace con el click del scroll (rueda del
  // mouse); el zoom con giro de la rueda sigue igual (no depende de mouseButtons,
  // funciona siempre). Click derecho mantiene el pan. En touch no cambia nada.
  controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN }
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
  controls.addEventListener('change', updateCameraDir)
  controls.addEventListener('start', () => { zoomTween?.kill(); zoomTween = null }) // orbitar/pan corta el zoom en curso
  updateCameraDir()

  // Iluminación: hemisférica + principal + relleno para ver colores y paredes
  // (las intensidades las ajusta applyQuality según la calidad del 3D).
  hemiLight = new THREE.HemisphereLight(0xffffff, 0xdad6cd, 0.9)
  scene.add(hemiLight)
  ambientLight = new THREE.AmbientLight(0xffffff, 0.5)
  scene.add(ambientLight)
  dirLight = new THREE.DirectionalLight(0xffffff, 0.9)
  dirLight.position.set(-4, 6, 3)
  scene.add(dirLight)
  scene.add(dirLight.target)
  fillLight = new THREE.DirectionalLight(0xffffff, 0.35)
  fillLight.position.set(4, 3, -3)
  scene.add(fillLight)

  watch(() => project.realisticRender, (rawOn) => {
    // Kill switch temporal: el toggle en vivo sobreexpone la escena (el HDRI
    // sintético se suma a las luces planas ya ajustadas para el editor, sin
    // que ninguna se haya bajado para compensar) y es lento (sombras + AO en
    // cada frame). Se reemplaza por un módulo de render aparte (cámara +
    // materiales + captura, sin el límite de 60fps del editor en vivo);
    // hasta que esté, este watcher nunca activa el pipeline, sin importar el
    // valor guardado en el store/localStorage de sesiones anteriores.
    const on = rawOn && REALISTIC_RENDER_ENABLED
    renderer.shadowMap.enabled = on
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = on ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping
    renderer.toneMappingExposure = 1
    dirLight.castShadow = on
    if (on) {
      dirLight.shadow.mapSize.set(2048, 2048)
      dirLight.shadow.camera.left = -6
      dirLight.shadow.camera.right = 6
      dirLight.shadow.camera.top = 6
      dirLight.shadow.camera.bottom = -6
      dirLight.shadow.camera.near = 0.5
      dirLight.shadow.camera.far = 20
      dirLight.shadow.bias = -0.0015
      setupRealisticPipeline()
    } else {
      teardownRealisticPipeline()
      applyQuality() // el modo realista viejo está apagado: manda la calidad elegida
    }
  }, { immediate: true })
  // Sombras sobre el "piso" fuera del ambiente (el suelo base es MeshBasic y no las recibe).
  shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.18 }))
  shadowCatcher.rotation.x = -Math.PI / 2
  shadowCatcher.position.y = 0.0005
  shadowCatcher.receiveShadow = true
  shadowCatcher.visible = false
  scene.add(shadowCatcher)
  applyQuality()
  watch(() => settings.quality3d, applyQuality)
  const groundMat = new THREE.MeshBasicMaterial({ color: 0xeeeeee })
  groundMatRef = groundMat
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), groundMat)
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.001
  ground.renderOrder = -1
  scene.add(ground)
  grid = new THREE.GridHelper(16, 160, 0xb4b8bd, 0xd2d6da)
  grid.material.transparent = true
  grid.material.opacity = 0.9
  scene.add(grid)

  // Ejes R/G/B desde el origen (estilo SketchUp): +X rojo, +Z verde, +Y azul
  // sólidos; −X y −Z punteados. El −Y quedaría bajo el piso, no se dibuja.
  const AX = { x: 0xd1352b, z: 0x2e8b3d, y: 0x2b6fd1 }
  const axLen = 8
  function axisLine(from, to, color, dashed) {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to])
    const mat = dashed
      ? new THREE.LineDashedMaterial({ color, dashSize: 0.06, gapSize: 0.04, depthWrite: false, transparent: true, opacity: 0.9 })
      : new THREE.LineBasicMaterial({ color, depthWrite: false, transparent: true, opacity: 0.95 })
    const line = new THREE.Line(geo, mat)
    if (dashed) line.computeLineDistances()
    line.renderOrder = 5
    return line
  }
  const axesGroup = new THREE.Group()
  const O = new THREE.Vector3(0, 0.001, 0)
  axesGroup.add(axisLine(O, new THREE.Vector3(axLen, 0.001, 0), AX.x, false))
  axesGroup.add(axisLine(O, new THREE.Vector3(-axLen, 0.001, 0), AX.x, true))
  axesGroup.add(axisLine(O, new THREE.Vector3(0, 0.001, axLen), AX.z, false))
  axesGroup.add(axisLine(O, new THREE.Vector3(0, 0.001, -axLen), AX.z, true))
  axesGroup.add(axisLine(O, new THREE.Vector3(0, axLen, 0), AX.y, false))
  scene.add(axesGroup)
  applySceneTheme()
  themeObserver = new MutationObserver(applySceneTheme)
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-ui'] })

  rebuildScene()

  renderer.domElement.addEventListener('wheel', onWheelZoom, { capture: true, passive: false })
  renderer.domElement.addEventListener('pointerdown', onPointerDown)
  renderer.domElement.addEventListener('pointerup', onPointerUp)
  renderer.domElement.addEventListener('pointermove', queuePointerMove)
  window.addEventListener('pointermove', onChordMove)
  renderer.domElement.addEventListener('pointercancel', onMarqueePointerCancel)
  renderer.domElement.addEventListener('dblclick', onDblClick)
  renderer.domElement.addEventListener('contextmenu', onContextMenu)
  // Gestos táctiles (Task 9): se enganchan APARTE de los handlers de arriba, en
  // el mismo domElement. Solo actúan sobre eventos `pointerType === 'touch'` y
  // solo agregan lo que falta (doble-tap, 2 dedos = órbita+zoom, 3 dedos = pan,
  // swipe de borde derecho = bandeja); el gesto de 1 dedo lo siguen manejando
  // onPointerDown/Move/Up + el long-press existente sin cambios.
  gestures = useViewerGestures({
    domElement: renderer.domElement,
    controls,
    THREE,
    // true mientras un arrastre restringido de 1 dedo tiene tomada la cámara
    // (mover módulo/esquina/borde, gizmo, rotar, extruir, mover/empujar abertura).
    // Esos handlers ya ponen controls.enabled=false; el composable no debe
    // re-habilitar controls ni tocar controls.touches encima de ellos.
    toolBusy: () => !!(marqueeState || moveState || moveCornerState || moveEdgeState || moveFreeState || drawnSolidMoveState || dsPushState || dsRotateState || refPlanMoveState || gizmoState || pieceFreeState ||
      rotateState || push || openingMoveState || openingPushState || zoomDragState || guideDrawState || sketchState),
    pickAt,
    onDoubleTapObject: (hit) => (project.tool === 'zoom' ? zoomExtents() : zoomToObject(hit.object)),
    onDoubleTapEmpty: () => zoomExtents(),
    onTrayEdgeSwipe: () => project.openPanel('library'),
    onPan: (dx, dy) => panScreen(dx, dy),
    doubleTapEnabled: () => !PRECISE_TOOLS.includes(project.tool)
  })
  window.addEventListener('pointerdown', onGlobalPointerDown, true)
  window.addEventListener('keydown', onGlobalKeyDown)
  window.addEventListener('keyup', onGlobalKeyUp)
  el.addEventListener('dragover', onDragOver)
  el.addEventListener('drop', onDrop)
  el.addEventListener('dragleave', onDragLeave)
  window.addEventListener('dragend', removeDragGhost)

  const _rulerScaleWP = new THREE.Vector3()
  const _scaleScalable = (o) => {
    if (o.userData?.scalable) o.scale.setScalar(screenScale(o.getWorldPosition(_rulerScaleWP)))
  }
  // Rendimiento: antes se dibujaba la escena (y el GTAO en modo realista) 60
  // veces por segundo aunque no pasara nada. Ahora se dibuja a pleno mientras
  // hay actividad — cámara moviéndose (controls.update() emite 'change', incluida
  // la inercia), mouse/teclado/táctil, cambios en los stores, texturas que
  // terminan de cargar, animaciones gsap — y hasta ACTIVE_MS después. Quieto,
  // un cuadro cada IDLE_FRAME_MS como red de seguridad (ej. un corte asíncrono
  // que termina solo): nunca queda algo sin actualizar más de un segundo.
  const ACTIVE_MS = 1500
  const IDLE_FRAME_MS = 1000
  let lastActivity = performance.now()
  let lastRender = 0
  markViewerActive = () => { lastActivity = performance.now() }
  const gsapBusy = () => gsap.globalTimeline.getChildren(true, true, false).some((t) => t.isActive())
  const activityEvents = ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'keyup', 'touchstart', 'touchmove', 'touchend']
  for (const ev of activityEvents) window.addEventListener(ev, markViewerActive, { capture: true, passive: true })
  controls.addEventListener('change', markViewerActive)
  controls.addEventListener('start', markViewerActive)
  controls.addEventListener('end', markViewerActive)
  const unsubProject = project.$subscribe(markViewerActive, { detached: true })
  const unsubCatalog = catalog.$subscribe(markViewerActive, { detached: true })
  const loadingManager = THREE.DefaultLoadingManager
  const prevOnLoad = loadingManager.onLoad
  const prevOnProgress = loadingManager.onProgress
  loadingManager.onLoad = (...a) => { prevOnLoad?.(...a); markViewerActive() }
  loadingManager.onProgress = (...a) => { prevOnProgress?.(...a); markViewerActive() }
  stopActivityTracking = () => {
    for (const ev of activityEvents) window.removeEventListener(ev, markViewerActive, { capture: true })
    unsubProject()
    unsubCatalog()
    loadingManager.onLoad = prevOnLoad
    loadingManager.onProgress = prevOnProgress
    markViewerActive = () => {}
  }

  const animate = () => {
    animationId = requestAnimationFrame(animate)
    controls.update()
    const now = performance.now()
    if (gsapBusy()) lastActivity = now
    if (now - lastActivity > ACTIVE_MS && now - lastRender < IDLE_FRAME_MS) return
    lastRender = now
    updateMoveHandleScale()
    // Marcadores de regla/metro a tamaño constante en pantalla (P2).
    if (rulerHover?.visible) rulerHover.scale.setScalar(screenScale(rulerHover.position))
    if (rulerGroup) rulerGroup.traverse(_scaleScalable)
    if (sketchPreviewGroup) sketchPreviewGroup.traverse(_scaleScalable)
    if (sketchHoverGroup) sketchHoverGroup.traverse(_scaleScalable)
    if (tapeHoverGroup) tapeHoverGroup.traverse(_scaleScalable)
    if (moveSnapGroup) moveSnapGroup.traverse(_scaleScalable)
    // aoCamera solo difiere en near/far (ver comentario junto a su declaración);
    // fov/aspect ya están sincronizados (creación + resize), acá solo hace falta
    // seguir la posición/rotación real de la cámara cuadro a cuadro.
    if (aoCamera) { aoCamera.position.copy(camera.position); aoCamera.quaternion.copy(camera.quaternion); aoCamera.updateMatrixWorld() }
    if (composer && project.realisticRender) composer.render()
    else renderer.render(scene, camera)
    labelRenderer.render(scene, camera)
  }
  animate()

  // Solo en desarrollo: para probar arrastres táctiles desde la consola.
  if (import.meta.env.DEV) window.__kubViewer = { mmToClient, moduleInferencePoints, solidInferencePoints, dsMove: () => drawnSolidMoveState, dsPush: () => dsPushState, hostProbe: (pl, ex, pr) => cutTargetKey(hostUnderPlane(pl, ex, pr)), shelfSupports: () => { const out = []; scene.traverse((o) => { if (shelfSupportGeos && o.geometry === shelfSupportGeos.tab) { const v = new THREE.Vector3(); o.getWorldPosition(v); out.push(v.toArray().map((n) => Math.round(n * 1000))) } }); return out }, hostedCutAt: (x, y) => { setPointerFromEvent({ clientX: x, clientY: y }); raycaster.setFromCamera(pointer, camera); const h = raycaster.intersectObjects(drawnSolidMeshes, false)[0]; return { cut: hostedCutUnderPointer(), key: h && cutTargetKey(h.object), p: h && h.point.toArray().map((v) => Math.round(v * 1000)) } } }
  resizeObserver = new ResizeObserver(() => {
    markViewerActive()
    camera.aspect = el.clientWidth / el.clientHeight
    camera.updateProjectionMatrix()
    renderer.setSize(el.clientWidth, el.clientHeight)
    labelRenderer.setSize(el.clientWidth, el.clientHeight)
    composer?.setSize(el.clientWidth, el.clientHeight)
    if (aoCamera) { aoCamera.aspect = camera.aspect; aoCamera.updateProjectionMatrix() }
  })
  resizeObserver.observe(el)

  // El proyecto pudo cargarse antes de montar el visor: arrancar de frente igual.
  if (project.modules.length) requestAnimationFrame(() => frontView())

  registerViewer({
    frontView,
    // Herramientas de sólidos desde la barra lateral (ProToolbar).
    solidTool: (op, ids) => runSolidTool(op, ids),
    renderStudioCapture,
    buildPhotoScene,
    __debug: { scene, envStructureMeshes, dirLight, renderer, camera, pieceMeshes },
    // Exportar para SketchUp (.dae): los grupos tal como se ven (ver ColladaExporter.js).
    exportGroups: () => ({ modules: modulesGroup, detached: detachedPiecesGroup, accessories: accessoriesGroup }),
    capture: () => {
      if (aoCamera) { aoCamera.position.copy(camera.position); aoCamera.quaternion.copy(camera.quaternion); aoCamera.updateMatrixWorld() }
      if (composer && project.realisticRender) composer.render()
      else renderer.render(scene, camera)
      return renderer.domElement.toDataURL('image/png')
    },
    animateCameraTo,
    zoomExtents,
    zoomToObject,
    cameraDir,
    getCameraDistance,
    getTarget
  })
})

// Arrastrando una figura (Empujar, Rotar, Mover) solo cambian las figuras:
// reconstruir TODA la escena por cada mm hacía que el arrastre se trabara.
// Al soltar se hace una reconstrucción completa (ver los end* de cada uno).
let figureDragRev = false
watch(() => project.rev, () => {
  if (dsPushState || dsRotateState || drawnSolidMoveState) { figureDragRev = true; rebuildDrawnSolids(); return }
  // Arrastrando / girando muebles: solo se reubican los grupos 3D de cada
  // módulo (posición + giro), sin regenerar geometrías ni materiales. Antes
  // cada pointermove reconstruía TODA la escena y el mueble iba "atrasado".
  if (moduleDragActive()) { moduleDragRev = true; fastSyncModuleTransforms(); return }
  rebuildScene()
})
function flushFigureDrag() { if (figureDragRev) { figureDragRev = false; rebuildScene() } }
watch(() => project.tool, () => { if (!moveFreeState) clearMoveSnap(); if (project.selectedPieceId) rebuildGizmo() })
// Vista 2D encima: las etiquetas del 3D (CSS2D, con z-index propio por
// profundidad) se veían por arriba del plano. Se ocultan mientras dura.
watch(() => project.planView, (on) => { if (labelRenderer) labelRenderer.domElement.style.visibility = on ? 'hidden' : '' }, { immediate: true })
// Al abrir un proyecto: después de reconstruir la escena, encuadrarlo de frente.
watch(() => project.viewResetSignal, () => requestAnimationFrame(() => frontView()), { flush: 'post' })
watch(() => settings.camera, applyCameraSettings, { deep: true })
watch(() => settings.showScrews, rebuildScene)
watch(() => catalog.materials, rebuildScene)
watch(() => catalog.boardTextures, rebuildScene)
watch(() => project.tool, (t) => {
  if (t === 'hole') ensureCSG()
  if (t && t !== 'hole') project.selectCut(null)
  if (t === 'sketch' || t === 'hole') project.selectDrawnSolid(null) // M6
  // El inspector del plano de referencia (C) solo tiene sentido con select o
  // Mover (que lo agarra y arrastra). Cualquier otra herramienta lo deselecciona.
  if (t && t !== 'move') project.selectRefPlan(false)
  if (t !== 'sketch' && t !== 'hole' && sketchState) sketchClear()
  // I2: cambiar Croquis <-> Hueco a mitad de un trazo dejaba sketchState.hole
  // con el valor viejo → se creaba un SÓLIDO con Hueco encendido (o al revés).
  else if (sketchState && sketchState.hole !== (t === 'hole')) sketchClear()
  if (t !== 'sketch' && t !== 'hole') clearSketchHover() // E1 (item A): sin trazo activo sketchClear() no corre
  if (t !== 'ruler') clearRulerHover()
  if (t !== 'push') clearPushSelection()
  if (t !== 'rotate') clearRotateSelection()
  if (t !== 'tape') { project.selectGuide(null); clearTapeLabel(); clearGuidePreview(); clearTapeHover() }
  updateMoveHandles()
  // Órbita/Pan/Zoom como herramientas modales (B1): reconfiguran el botón
  // izquierdo del mouse y el arrastre de 1 dedo en touch. Al salir de
  // cualquiera de las tres (elegir otra herramienta, Esc) el `else` de abajo
  // restaura el default de Etapa 1 — corre en cada cambio, no solo al entrar.
  if (!controls || !renderer) return
  if (t === 'orbit') {
    controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE
    controls.touches.ONE = THREE.TOUCH.ROTATE
  } else if (t === 'pan') {
    controls.mouseButtons.LEFT = THREE.MOUSE.PAN
    controls.touches.ONE = THREE.TOUCH.PAN
  } else if (t === 'zoom') {
    controls.mouseButtons.LEFT = THREE.MOUSE.DOLLY
    // Touch no tiene un modo de dolly de 1 dedo nativo: lo maneja
    // zoomDragState a mano (ver onPointerDown/Move/Up). touches.ONE queda en
    // null (no-op de OrbitControls para 1 dedo) en vez de ROTATE, y ya NO se
    // deshabilita controls.enabled (ver onPointerDown más abajo) — así
    // OrbitControls sigue registrando el primer dedo y, si baja un 2º,
    // engancha el pellizco de 2 dedos con normalidad en vez de perderlo.
    controls.touches.ONE = null
  } else {
    controls.mouseButtons.LEFT = null
    controls.touches.ONE = THREE.TOUCH.ROTATE
  }
  renderer.domElement.style.cursor = cursorForTool(t)
})
watch(() => project.section, applySectionClipping, { deep: true })
watch(() => project.selectedModuleId, updateMoveHandles)
watch(() => project.selectedModuleId, updateSpaceMeshes)
watch(() => project.selectedPieceId, () => { updateSpaceMeshes(); rebuildGizmo() })
watch(() => project.selectedSpace, updateSpaceHighlight, { deep: true })
watch(() => project.guides, rebuildGuides, { deep: true })
watch(() => project.selectedGuideId, rebuildGuides)
watch(() => project.selectedDrawnSolidId, () => { rebuildDrawnSolids(); rebuildGizmo() })
watch(() => project.selectedCutId, rebuildCuts)
watch(() => project.refPlan, () => { rebuildRefPlan() }, { deep: true })
watch(() => project.selectedRefPlan, () => {
  if (refPlanBorder) refPlanBorder.visible = !!project.selectedRefPlan
})
watch(() => project.exploded, (val) => {
  animateExplode(explodeState, val ? 1 : 0, applyExplode)
})

onBeforeUnmount(() => {
  viewerDisposed = true // M9: corta cualquier applyCuts() que esté esperando un await
  registerViewer(null)
  themeObserver?.disconnect()
  drawnSolidMoveState = null
  refPlanMoveState = null
  clearRuler()
  clearTapeLabel()
  clearGuidePreview()
  clearTapeHover()
  if (tapeVCB) { tapeVCB.remove(); tapeVCB = null }
  sketchClear()
  clearSketchHover() // E1 (item A): explícito, aunque sketchClear() ya lo llama
  if (cutsGroup) { scene?.remove(cutsGroup); cutsGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() }); cutsGroup = null }
  for (const m of [...pieceMeshes, ...envStructureMeshes, ...drawnSolidMeshes, ...detachedPieceMeshes]) m.userData?._srcGeo?.dispose()
  for (const b of cutBrushCache.values()) b.geometry?.dispose()
  cutBrushCache.clear()
  for (const g of cutGeoCache.values()) g.dispose()
  cutGeoCache.clear()
  gestures?.dispose()
  gestures = null
  cancelAnimationFrame(animationId)
  stopActivityTracking()
  renderer?.domElement.removeEventListener('pointerdown', onPointerDown)
  renderer?.domElement.removeEventListener('pointerup', onPointerUp)
  renderer?.domElement.removeEventListener('pointermove', queuePointerMove)
  renderer?.domElement.removeEventListener('dblclick', onDblClick)
  renderer?.domElement.removeEventListener('contextmenu', onContextMenu)
  window.removeEventListener('pointermove', onChordMove)
  window.removeEventListener('pointerdown', onGlobalPointerDown, true)
  window.removeEventListener('keydown', onGlobalKeyDown)
  window.removeEventListener('keyup', onGlobalKeyUp)
  container.value?.removeEventListener('dragover', onDragOver)
  container.value?.removeEventListener('drop', onDrop)
  container.value?.removeEventListener('dragleave', onDragLeave)
  window.removeEventListener('dragend', removeDragGhost)
  removeDragGhost()
  clearTimeout(longPressTimer)
  clearTimeout(rulerLongPressTimer)
  resizeObserver?.disconnect()
  controls?.removeEventListener('change', updateCameraDir)
  controls?.dispose()
  teardownRealisticPipeline()
  renderer?.dispose()
  labelRenderer?.domElement.remove()
  // Plano de referencia (C): liberar GPU y resetear caches para que otro
  // proyecto recargue su propio raster de Dexie.
  if (refPlanGroup) {
    scene?.remove(refPlanGroup)
    refPlanGroup.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.() })
    refPlanGroup = null
    refPlanMesh = null
    refPlanBorder = null
  }
  refPlanTexture?.dispose?.()
  refPlanTexture = null
  refPlanDataURL = null
})
</script>

<style scoped>
.marquee {
  position: absolute; z-index: 25; pointer-events: none;
  border: 1.5px solid #2b7fc4; background: rgba(43, 127, 196, 0.12); border-radius: 2px;
}
.group-chip {
  position: absolute; top: 10px; left: 50%; transform: translateX(-50%); z-index: 26;
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: center;
  max-width: calc(100% - 24px); padding: 6px 8px 6px 14px; border-radius: 999px;
  background: rgba(43, 127, 196, 0.95); color: #fff; font-size: 0.8rem; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.2);
}
.group-chip span { opacity: 0.85; font-size: 0.72rem; }
.group-chip button {
  border: none; border-radius: 999px; padding: 5px 12px; cursor: pointer;
  background: rgba(255, 255, 255, 0.2); color: #fff; font-weight: 600;
}
.group-chip button:hover { background: rgba(255, 255, 255, 0.32); }
@media (max-width: 600px) { .group-chip span { display: none; } }
.lock-notice {
  position: absolute; bottom: 70px; left: 50%; transform: translateX(-50%); z-index: 27; pointer-events: none;
  padding: 8px 14px; border-radius: 999px; background: rgba(28, 28, 30, 0.88); color: #fff; font-size: 0.8rem;
  max-width: calc(100% - 24px); text-align: center;
}
.three-container { position: relative; width: 100%; height: 100%; touch-action: none; }
.dim-label {
  position: absolute; z-index: 10; pointer-events: none;
  background: var(--su-accent); color: white; font-size: 0.8rem; font-weight: 600;
  padding: 3px 8px; border-radius: 6px; white-space: nowrap;
}
.aim-layer { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 12; overflow: visible; }
.aim-ring { fill: none; stroke: #fff; stroke-width: 3; }
.aim-cross { stroke: #fff; stroke-width: 3; stroke-linecap: round; }
.aim-dot { fill: var(--su-accent, #2b7fc4); }
.aim-tether { stroke: #fff; stroke-width: 2; stroke-dasharray: 3 4; opacity: 0.7; }
/* Contorno oscuro debajo del blanco: se ve sobre piso claro y fondo oscuro. */
.aim-layer { filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.9)) drop-shadow(0 0 2px rgba(0, 0, 0, 0.6)); }
.ctx-menu {
  position: fixed; z-index: 1000; display: flex; flex-direction: column; min-width: 180px;
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 10px;
  overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain;
  box-shadow: var(--su-shadow-float);
}
.ctx-menu button {
  flex-shrink: 0; text-align: left; padding: 6px 12px; min-height: 32px;
  background: none; border: none; border-bottom: 1px solid var(--su-border);
  color: var(--su-text); font-size: 0.8rem; cursor: pointer; white-space: nowrap;
}
/* Con el dedo, un poco más alto para no errarle (igual entra: se acomoda y scrollea). */
@media (pointer: coarse) {
  .ctx-menu button { min-height: 38px; padding: 8px 12px; }
}
.ctx-menu button:last-child { border-bottom: none; }
.ctx-menu button:hover { background: var(--su-accent-soft); }
</style>

<style>
.piece-label {
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px;
  color: var(--su-text); font-size: 11px; padding: 2px 7px; white-space: nowrap;
  opacity: 0; transition: opacity 0.2s;
}
.ruler-label {
  background: var(--su-panel); color: var(--su-text); font-size: 11px; font-weight: 700;
  border: 1px solid var(--su-border);
  padding: 2px 7px; border-radius: 6px; white-space: nowrap;
}
.ruler-edit {
  position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%);
  z-index: var(--su-z-overlay, 20);
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: center;
  max-width: calc(100% - 32px);
  padding: 6px 10px; background: var(--su-panel); border: 1px solid var(--su-border);
  border-radius: var(--su-radius, 8px); box-shadow: var(--su-shadow-float);
  color: var(--su-text); font-size: 0.8rem;
}
.ruler-edit .re-title { font-weight: 700; }
.ruler-edit .re-input { width: 150px; padding: 4px 8px; border: 1px solid var(--su-border); border-radius: 6px; background: var(--su-panel); color: var(--su-text); font-size: 0.85rem; }
.ruler-edit .re-input.err { border-color: #c0392b; outline: 1px solid #c0392b; }
.ruler-edit .re-btn, .ruler-edit .re-sel { padding: 4px 10px; border: 1px solid var(--su-border); border-radius: 6px; background: var(--su-panel-2); color: var(--su-text); font-size: 0.8rem; cursor: pointer; }
.ruler-label.selected { background: var(--su-panel); outline: 2px solid var(--su-accent); }
/* Metro: cuadro de medición (VCB). En el <style> no-scoped porque el div se crea
   en JS (document.createElement) y no lleva el atributo data-v del scope. */
.tape-vcb {
  /* abajo a la izquierda: la esquina inferior derecha la ocupa el NavCube/zoom.
     Coincide con el ancla de SketchOptionsBar/SectionPanel, que no conviven con
     la herramienta Metro. */
  position: absolute; left: calc(var(--su-rail-w) + 8px); bottom: 12px; z-index: var(--su-z-overlay);
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap; max-width: calc(100% - 24px);
  padding: 6px 10px; font-size: 0.8rem; font-variant-numeric: tabular-nums;
  background: var(--su-panel); border: 1px solid var(--su-border-strong);
  border-radius: var(--su-radius); box-shadow: var(--su-shadow-float); color: var(--su-text);
}
.tape-vcb .tv-lbl { font-weight: 700; }
.tape-vcb .tv-input { width: 92px; height: 32px; padding: 0 8px; border: 1px solid var(--su-accent); border-radius: 6px; background: var(--su-bg);
  color: var(--su-text); font-size: 15px; font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
.tape-vcb .tv-input:disabled { border-color: var(--su-border); opacity: .8; }
.tape-vcb .tv-ok { height: 32px; padding: 0 12px; border: 0; border-radius: 6px; background: var(--su-accent); color: #fff; font-weight: 700; cursor: pointer; }
.tape-vcb .tv-note { color: var(--su-text-dim); font-size: 0.75rem; }
.accessory-label {
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px;
  color: var(--su-text); font-size: 11px; font-weight: 600; padding: 2px 8px; white-space: nowrap;
}
.gizmo-axis-label {
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 50%;
  font-size: 13px; font-weight: 800; width: 20px; height: 20px;
  display: flex; align-items: center; justify-content: center; pointer-events: none;
}
.solid-notice { position: absolute; left: 50%; bottom: 84px; transform: translateX(-50%); z-index: 30; padding: 8px 14px;
  border-radius: 8px; background: var(--su-panel, #fff); color: var(--su-text, #222); border: 1px solid var(--su-border-strong, #ccc);
  box-shadow: var(--su-shadow-float, 0 4px 14px rgba(0,0,0,.18)); font-size: 13px; pointer-events: none; }
</style>
