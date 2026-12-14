import { shapeSolid } from '../engine/shapes.js'
import { ensureCCW } from '../engine/sketchGeometry.js'
import { defineStore } from 'pinia'
import axios from 'axios'
import { useAuthStore } from './auth'
import { useCatalogStore, maveqEquivalent } from './catalog'
import { generateModule, bandingRuleFor, ALL_SIDES } from '../engine/ModuleTemplate.js'
import { pieceWorldPosition } from '../engine/GeometryEngine.js'
import { getTemplate } from '../engine/templates.js'
import { getAccessory } from '../engine/accessories.js'
import { planRoom } from '../engine/RoomPlanner.js'
import { splitPlinth, KITCHEN } from '../engine/KitchenPlanner.js'
import { DEFAULT_CLEARANCES } from '../engine/AssemblyRules.js'
import { centerInEnvironment, settleOnPlinths, blockByWalls, resolveOverlaps, boundaryWallTransform, cornerWorldPosition, moveByCorner, wallModulePlacement, besidePlacement, resizeFromEdge } from '../engine/Placement.js'
import { toggleAllDoorFronts } from '../engine/Fronts.js'
import { normalizeDoor, pathKey, pruneSpaceDoors, convertGeneralDoors } from '../engine/SpaceDoors.js'
import { migrateModules } from '../engine/migrate.js'
import { applyCornerRadiusToOverrides } from '../engine/PieceShape.js'
import { removeOpeningsForModule, wallRefExtent } from '../engine/WallOpenings.js'
import { shelvesToTree, splitAt, removeSplit, updateRatio } from '../engine/SpaceTree.js'
import { paintEntryFor, applyPiecePaint } from '../engine/paint.js'
import { drawnSolidPieces } from '../engine/drawnPieces.js'
import { meshToDrawnSolid, RESULT_NAMES } from '../engine/solidTools.js'
import { DEFAULT_PARAMETERS, AUTO_BINDINGS, resolveParameters, bindingValue } from '../engine/Parameters.js'
import { polygonToWalls, roomPolygonToWalls, ensureClockwise, polygonArea } from '../engine/planImport.js'
import { deleteRefPlan } from '../db/refPlan.js'

let moduleCounter = 0
let saveChain = Promise.resolve()
let drawnSolidCounter = 0
let cutCounter = 0
let detachedPieceCounter = 0
const GAP_MM = 50
// Qué frentes generales tiene un mueble: 'doors' (puertas batientes), 'drawers' o null.
const frontKindOf = (structure) => {
  const t = structure?.compartment?.type
  return t === 'doors' || t === 'drawers' ? t : null
}

// Estado del proyecto actual (árbol JSON según spec §4.2).
export const useProjectStore = defineStore('project', {
  state: () => ({
    current: {
      version: '1.0',
      metadata: { name: 'Proyecto sin título', units: 'mm' },
      config: {
        default_thickness: 18,
        default_material_id: 'MV-1002', // MDP Blanco Tx 18mm (MAVEQ)
        clearances: { ...DEFAULT_CLEARANCES }
      },
      environments: [],
      standalone_modules: [],
      standalone_pieces: [],
      accessories: [], // heladera, cocina, vajilla, etc.: {id, catalogId, name, icon, dimensions, transform}
      extras: [], // ferretería agregada a mano: {id, code, name, unit, qty}
      guides: [], // Metro (B4): líneas y puntos guía
      refPlan: null, // { visible, opacity, calib } | null — sub-proyecto C (el raster vive en Dexie kv)
      roofView: { show: true }, // techo/cielorraso (D): visibilidad manual del roofGroup — arranca visible
      drawnSolids: [], // sólidos dibujados (E1): { id, name, plane:{origin,normal,xAxis}, profile:[[u,v]], height, color }
      cuts: [], // cortes CSG sustractivos (E2b — herramienta Hueco)
      detachedPieces: [], // piezas separadas de su módulo (Separar pieza): { id, ...piece, transform:{x,y,z,rotation_y} }
      sketchGrid: { mm: 100, on: true },
      sketchMode: 'line', // 'line' | 'rect' | 'circle' | 'polygon' | 'arc'
      sketchShape: { circleSegments: 24, polygonSides: 6 } // E2a: círculo/polígono
    },
    selectedModuleId: null,
    selectedPieceId: null,
    // Mueble "desagrupado" (doble clic o clic derecho → Desagrupar): mientras está
    // abierto, un clic elige SUS piezas y las flechas las mueven de a una. Cerrado,
    // el mueble es un solo bloque: el clic lo elige entero y se arrastra entero.
    openModuleId: null,
    selectedAccessoryId: null,
    selectedOpeningIndex: null,
    selectedSpace: null, // {moduleId, path} — espacio vacío elegido con la herramienta de divisores
    selectedFloor: false, // piso del ambiente elegido (panel "Piso")
    selectedRefPlan: false, // plano de referencia (C) elegido (panel propio, se mueve/escala/borra)
    selectedDrawnSolidId: null, // E1: sólido dibujado elegido (se borra con Supr)
    selectedDetachedPieceId: null, // pieza separada de su módulo (se borra con Supr)
    selectedCutId: null, // E2b: corte elegido (lista + wireframe, se borra con Supr)
    holeThrough: false, // E2b (por defecto se arrastra a mano; pasante al llegar al fondo): herramienta Hueco — corte pasante (preferencia de sesión)
    holeDepth: 100, // E2b: herramienta Hueco — profundidad ciega en mm (preferencia de sesión)
    selectedGuideId: null, // Metro (B4): guía elegida (lista + resaltado 3D, se borra con Supr)
    exploded: false,
    explodeTarget: null,
    viewMode: 'solid', // 'solid' | 'wire'
    planView: false, // vista 2D del plano (true) o 3D
    transparentScope: 'all', // 'all' | 'module' | 'piece' — a qué aplica el modo alambre
    tool: null, // null='select' | 'orbit' | 'pan' | 'zoom' | 'move' | 'rotate' | 'push' | 'ruler' (medir) | 'tape' | 'paint' | 'section' | 'sketch'
    activeMaterial: null, // Pintar (B2): { type:'material', id } | { type:'color', hex } | { type:'module' } | null
    section: null, // Plano de sección (B3): { axis, offset, flipped, active } | null
    showToolbox: true,
    // Biblioteca/BOM/Corte/Ambiente/Presupuesto: cada uno es una ventana
    // flotante independiente (FloatingPanel, ver EditorTray.vue) — se pueden
    // tener varias abiertas a la vez, por eso es un mapa de booleanos y no
    // un solo trayOpen/traySection.
    openPanels: { library: false, bom: false, cut: false, env: false, budget: false },
    clashIds: [], // chequeo de interferencias: muebles/accesorios que se chocan (se ven en rojo)
    libraryRequest: null, // biblioteca flotante: { cat, n } — se abre en esa categoría
    gallery: null, // Interfaz Pro: biblioteca desplegada debajo de la cinta { cat, n } (null = cerrada)
    saveRequest: 0, // lo sube el botón "Guardar" del presupuesto (DesignerView guarda al toque)
    railExpanded: false,     // solo relevante en anchos < 768px
    navCubeVisible: true,
    focusShapeSignal: 0, // se incrementa cada vez que se pide "enfocar Forma" (tecla C)
    viewResetSignal: 0, // se incrementa al abrir un proyecto: el visor lo encuadra de frente
    multiSelectedPieceIds: [], // [{moduleId, pieceId}] — grupo de Shift+click, independiente de selectedPieceId
    // Selección por recuadro (arrastre en vacío / toque largo): varios elementos
    // que se mueven y borran juntos. Ids por tipo.
    groupSelection: { modules: [], solids: [], accessories: [], detached: [], floor: false },
    // "Seleccionar varios" (tablet/celular): cada toque suma o saca del grupo, como Ctrl+clic.
    multiSelectMode: false,
    lockNoticeSignal: 0, // se incrementa cuando se intenta mover/editar algo bloqueado (aviso en el visor)
    history: [],
    histIndex: -1,
    skipSnapshot: false, // deshacer/rehacer: la próxima foto del autoguardado se saltea
    restoring: false,
    openFronts: {}, // `${moduleId}|${pieceName}` → true (puertas/cajones abiertos)
    allOpen: false,
    openScope: 'all', // 'all' | 'selected' — alcance del botón "Abrir/Cerrar" puertas
    rev: 0, // bump para que el visor regenere la escena
    dirty: false,
    // Preferencia de sesión/dispositivo, NO del proyecto — no se serializa,
    // no viaja en guardado/exportado/undo-redo (ver spec). Restaurada de
    // localStorage al arrancar, mismo patrón que accessToken en auth.js.
    realisticRender: localStorage.getItem('kubiox_realistic_render') === '1',
  }),
  getters: {
    groupLocked: (s) => {
      const g = s.groupSelection
      const lists = [['modules', s.current.standalone_modules], ['accessories', s.current.accessories || []],
        ['detached', s.current.detachedPieces || []], ['solids', s.current.drawnSolids || []]]
      const items = lists.flatMap(([k, list]) => g[k].map((id) => list.find((x) => x.id === id)).filter(Boolean))
      if (g.floor && s.current.environments?.[0]) items.push(s.current.environments[0])
      return items.length > 0 && items.every((x) => x.locked)
    },
    groupCount: (s) => {
      const g = s.groupSelection
      return g.modules.length + g.solids.length + g.accessories.length + g.detached.length + (g.floor ? 1 : 0)
    },
    modules: (s) => s.current.standalone_modules,
    // Largo INTERNO de una pared del ambiente (lo que se mide adentro, sin las
    // esquinas): en el ambiente dibujado, el lado del contorno; en el
    // rectangular, el largo o el ancho. Otra pared cualquiera: su ancho.
    wallInnerLength: (s) => (m) => {
      const env = s.current.environments?.[0]
      const i = env?.room_drawn && /^poly:\d+$/.test(m?.boundaryWall || '') ? +m.boundaryWall.slice(5) : -1
      const P = env?.floor_polygon
      if (i >= 0 && P?.[i]) {
        const a = P[i], b = P[(i + 1) % P.length]
        return Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))
      }
      if (env && m?.boundaryWall === 'back') return env.dimensions.length
      if (env && (m?.boundaryWall === 'left' || m?.boundaryWall === 'right')) return env.dimensions.width
      return m?.parameters?.width
    },
    selectedModule: (s) => s.current.standalone_modules.find((m) => m.id === s.selectedModuleId) || null,
    accessories: (s) => s.current.accessories || [],
    guides: (s) => s.current.guides || [],
    refPlan: (s) => s.current.refPlan || null,
    canUndo: (s) => s.histIndex > 0,
    canRedo: (s) => s.histIndex < s.history.length - 1,
    roofView: (s) => s.current.roofView || { show: true },
    drawnSolids: (s) => s.current.drawnSolids || [],
    cuts: (s) => s.current.cuts || [],
    detachedPieces: (s) => s.current.detachedPieces || [],
    // Módulos para el despiece/exportación: los muebles + módulos sintéticos de
    // solo lectura con las piezas separadas (Separar pieza) y las figuras del
    // lápiz marcadas "Usar como pieza".
    bomModules() {
      const out = [...this.modules]
      if (this.detachedPieces.length) {
        out.push({ id: 'piezas-sueltas', isWall: false, parameters: { thickness: 0 }, structure: { single: true }, pieces: this.detachedPieces })
      }
      const drawn = drawnSolidPieces(this.drawnSolids)
      if (drawn.length) {
        out.push({ id: 'piezas-dibujadas', name: 'Piezas dibujadas', isWall: false, parameters: { thickness: 0 }, structure: { single: true }, pieces: drawn })
      }
      return out
    },
    sketchGrid: (s) => s.current.sketchGrid || { mm: 100, on: true },
    sketchMode: (s) => s.current.sketchMode || 'line',
    sketchShape: (s) => s.current.sketchShape || { circleSegments: 24, polygonSides: 6 },
    // Módulos afectados por el botón "Abrir/Cerrar" según el alcance elegido.
    openScopeModules(s) {
      if (s.openScope === 'selected' && s.selectedModuleId) {
        return s.current.standalone_modules.filter((m) => m.id === s.selectedModuleId)
      }
      return s.current.standalone_modules
    },
    // ¿Están abiertas TODAS las puertas/frentes del alcance actual?
    frontsOpenInScope(s) {
      const mods = s.openScope === 'selected' && s.selectedModuleId
        ? s.current.standalone_modules.filter((m) => m.id === s.selectedModuleId)
        : s.current.standalone_modules
      const keys = []
      for (const m of mods) {
        for (const p of m.pieces) {
          if (p.type === 'door' || p.type === 'drawer_front') keys.push(`${m.id}|${p.name}`)
        }
      }
      return keys.length > 0 && keys.every((k) => s.openFronts[k])
    },
    canUseRealisticRender: (s) => {
      const auth = useAuthStore()
      const REALISTIC_RENDER_PLANS = ['carpintero', 'carpinteria_pro']
      return auth.user?.role === 'admin' || REALISTIC_RENDER_PLANS.includes(auth.planCode)
    },
    // Estudio de render (spec render-studio-design.md §4): mismo criterio
    // de plan que canUseRealisticRender — se duplica en vez de renombrar
    // ese getter para no tocar código ya probado del toggle desactivado
    // (EditorRail.vue/DesignerView.vue lo siguen usando); Task 5 de este
    // plan lo elimina cuando el toggle viejo se borra del todo.
    canUseRenderStudio: (s) => {
      const auth = useAuthStore()
      const RENDER_STUDIO_PLANS = ['carpintero', 'carpinteria_pro']
      return auth.user?.role === 'admin' || RENDER_STUDIO_PLANS.includes(auth.planCode)
    },
    // Medición de ambiente con cámara/RA (mismo criterio de plan que el render realista).
    canUseArMeasure: (s) => {
      const auth = useAuthStore()
      const AR_MEASURE_PLANS = ['carpintero', 'carpinteria_pro']
      return auth.user?.role === 'admin' || AR_MEASURE_PLANS.includes(auth.planCode)
    },
  },
  actions: {
    cantosMap() {
      const catalog = useCatalogStore()
      return Object.fromEntries(catalog.cantos.map((c) => [c.id, c]))
    },
    setRealisticRender(on) {
      this.realisticRender = on
      try { localStorage.setItem('kubiox_realistic_render', on ? '1' : '0') } catch {}
    },
    // Accesorios: cajas simples con medidas reales (heladera, vajilla, etc.),
    // sin BOM ni piezas de corte — solo referencia visual de espacio.
    addAccessory(item, position) {
      this.current.accessories ||= []
      const env = this.current.environments?.[0]
      let transform
      if (position) {
        transform = { x: position.x, y: position.y || 0, z: position.z, rotation_y: 0 }
      } else if (env) {
        const { x, y, z } = centerInEnvironment(this.modules, item.defaults, env)
        transform = { x, y, z, rotation_y: 0 }
      } else {
        // Al lado de lo que ya hay (muebles y accesorios), no encima del primer mueble.
        const nextX = [...this.modules.filter((m) => !m.isWall).map((m) => m.transform.x + m.parameters.width),
          ...this.accessories.map((o) => o.transform.x + o.dimensions.width)].reduce((x, v) => Math.max(x, v), 0)
        transform = { x: nextX > 0 ? nextX + GAP_MM : 0, y: 0, z: 0, rotation_y: 0 }
      }
      const acc = {
        id: `acc-${++moduleCounter}`,
        catalogId: item.id,
        name: item.name,
        icon: item.icon,
        dimensions: { ...item.defaults },
        transform
      }
      this.current.accessories.push(acc)
      this.selectedAccessoryId = acc.id
      this.selectedModuleId = null
      this.selectedPieceId = null
      this.selectedOpeningIndex = null
      this.selectedFloor = false
      this.selectedDetachedPieceId = null
      this.rev++
      this.dirty = true
      return acc
    },
    // Accesorios (heladera, cama, sillas…): mover, girar y cambiar medidas.
    moveAccessory(id, x, y, z) {
      const a = this.accessories.find((o) => o.id === id)
      if (!a) return
      if (a.locked) { this.lockNoticeSignal++; return }
      Object.assign(a.transform, { x: Math.round(x), y: Math.round(Math.max(0, y)), z: Math.round(z) })
      this.rev++
      this.dirty = true
    },
    rotateAccessory(id, deg = 90) {
      const a = this.accessories.find((o) => o.id === id)
      if (!a) return
      if (a.locked) { this.lockNoticeSignal++; return }
      a.transform.rotation_y = (((a.transform.rotation_y || 0) + deg) % 360 + 360) % 360
      this.rev++
      this.dirty = true
    },
    setAccessoryRotation(id, deg) {
      const a = this.accessories.find((o) => o.id === id)
      if (!a) return
      if (a.locked) { this.lockNoticeSignal++; return }
      a.transform.rotation_y = ((Math.round(deg) % 360) + 360) % 360
      this.rev++
      this.dirty = true
    },
    updateAccessory(id, partial) {
      const a = this.accessories.find((o) => o.id === id)
      if (!a) return
      if (partial.name !== undefined) a.name = String(partial.name).trim() || a.name
      this.rev++
      this.dirty = true
    },
    // Copia al lado (mismas medidas, giro y modelo importado si lo tiene).
    duplicateAccessory(id) {
      const a = this.accessories.find((o) => o.id === id)
      if (!a) return null
      const copy = JSON.parse(JSON.stringify(a))
      copy.id = `acc-${++moduleCounter}`
      copy.locked = false
      copy.transform.x += a.dimensions.width + 50
      this.current.accessories.push(copy)
      this.selectAccessory(copy.id)
      this.dirty = true
      return copy
    },
    resizeAccessory(id, partial) {
      const a = this.accessories.find((o) => o.id === id)
      if (!a) return
      if (a.locked) { this.lockNoticeSignal++; return }
      for (const [k, v] of Object.entries(partial)) if (v > 0) a.dimensions[k] = Math.min(6000, Math.round(v))
      this.rev++
      this.dirty = true
    },
    selectAccessory(id) {
      if (!id || !this.groupSelection.accessories.includes(id)) this.clearGroupSelection()
      this.selectedAccessoryId = id
      this.selectedModuleId = null
      this.selectedPieceId = null
      this.selectedOpeningIndex = null
      this.selectedSpace = null
      this.selectedFloor = false
      this.selectedRefPlan = false
      this.selectedDetachedPieceId = null
      this.rev++
    },
    selectOpening(index) {
      this.selectedOpeningIndex = index
      this.selectedModuleId = null
      this.selectedPieceId = null
      this.selectedAccessoryId = null
      this.selectedSpace = null
      this.selectedFloor = false
      this.selectedDetachedPieceId = null
      this.rev++
    },
    selectFloor() {
      this.selectedFloor = true
      this.selectedModuleId = null
      this.selectedPieceId = null
      this.selectedAccessoryId = null
      this.selectedOpeningIndex = null
      this.selectedSpace = null
      this.selectedDetachedPieceId = null
      // FloorPanel se muestra solo (v-if="selectedFloor"), acoplado a la derecha —
      // no depende de la bandeja/popup (ver DesignerView.vue).
      this.rev++
    },
    updateFloor(partial) {
      const env = this.current.environments[0]
      if (!env) return
      env.floor = { opacity: 100, ...(env.floor || {}), ...partial }
      this.rev++
      this.dirty = true
    },
    deselectOpening() {
      this.selectedOpeningIndex = null
      this.rev++
    },
    selectSpace(moduleId, path) {
      this.selectedSpace = { moduleId, path }
      this.selectedModuleId = moduleId
      this.selectedPieceId = null
      this.selectedAccessoryId = null
      this.selectedOpeningIndex = null
      this.selectedFloor = false
      this.selectedDetachedPieceId = null
      this.rev++
    },
    deselectSpace() {
      this.selectedSpace = null
      this.rev++
    },
    splitSelectedSpace(orientation) {
      if (!this.selectedSpace) return
      const { moduleId, path } = this.selectedSpace
      const m = this.modules.find((mm) => mm.id === moduleId)
      if (!m) return
      if (!m.structure.space_tree) {
        m.structure.space_tree = shelvesToTree(m.structure.shelves || 0)
      }
      m.structure.space_tree = splitAt(m.structure.space_tree, path, orientation)
      m.structure.space_doors = pruneSpaceDoors(m.structure.space_doors, m.structure.space_tree) // el espacio dividido ya no es hoja
      this.selectedSpace = null
      this.regenerate(m)
    },
    // Puerta de un espacio (hoja del árbol). cfg = configuración parcial; kind 'none' o null la
    // quita. Materializa el space_tree si el mueble todavía usaba "Cantidad de estantes".
    // Montaje de los frentes en TODOS los muebles del proyecto: puertas, cajones o
    // ambos. front = { mount, overlay, gap }. También queda como el de los muebles
    // que se agreguen después. Los bloqueados no se tocan. Devuelve cuántos cambió.
    applyFrontMountAll(front, scope = 'all') {
      const kinds = scope === 'all' ? ['doors', 'drawers'] : [scope]
      const clean = { mount: front.mount === 'outside' ? 'outside' : 'inside', overlay: front.overlay || 'half' }
      if (front.gap != null && Number.isFinite(+front.gap)) clean.gap = +front.gap
      let changed = 0
      for (const m of this.modules) {
        if (m.isWall || m.locked) continue
        let touched = false
        const kind = frontKindOf(m.structure)
        if (kinds.includes(kind)) {
          m.structure.front = { ...(m.structure.front || {}), ...clean }
          // Esquinero (en L o diamante): su montaje propio sigue al elegido.
          if (m.structure.corner) m.structure.corner = { ...m.structure.corner, door_mount: clean.mount }
          touched = true
        }
        // Puertas por espacio (batientes): mismo montaje.
        if (kinds.includes('doors') && m.structure.space_doors) {
          const map = {}
          for (const [k, d] of Object.entries(m.structure.space_doors)) {
            map[k] = d && d.kind === 'hinged' ? normalizeDoor({ ...d, mount: clean.mount }) : d
            if (d && d.kind === 'hinged' && d.mount !== clean.mount) touched = true
          }
          m.structure.space_doors = map
        }
        if (touched) { this.regenerate(m); changed++ }
      }
      this.current.config ||= { default_thickness: 18, default_material_id: 'MEL-BLA-18', clearances: { ...DEFAULT_CLEARANCES } }
      const fd = { ...(this.current.config.front_defaults || {}) }
      for (const k of kinds) fd[k] = { ...(fd[k] || {}), ...clean } // conserva el tirador elegido para todos
      this.current.config.front_defaults = fd
      this.rev++
      this.dirty = true
      this.snapshot()
      return changed
    },
    // Tirador para todo el proyecto: en las puertas, en los cajones o en ambos
    // (también en los muebles que se agreguen después). Devuelve cuántos cambió.
    applyHandleAll(handle, scope = 'all') {
      const kinds = scope === 'all' ? ['doors', 'drawers'] : [scope]
      const clean = JSON.parse(JSON.stringify(handle || { type: 'none' }))
      let changed = 0
      for (const m of this.modules) {
        if (m.isWall || m.locked) continue
        if (!kinds.includes(frontKindOf(m.structure))) continue
        m.structure.front = { ...(m.structure.front || {}), handle: { ...clean } }
        this.regenerate(m)
        changed++
      }
      this.current.config ||= { default_thickness: 18, default_material_id: 'MEL-BLA-18', clearances: { ...DEFAULT_CLEARANCES } }
      const fd = { ...(this.current.config.front_defaults || {}) }
      for (const k of kinds) fd[k] = { ...(fd[k] || {}), handle: { ...clean } }
      this.current.config.front_defaults = fd
      this.rev++
      this.dirty = true
      this.snapshot()
      return changed
    },
    setSpaceDoor(moduleId, path, cfg) {
      const m = this.modules.find((mm) => mm.id === moduleId)
      if (!m) return
      const key = pathKey(path)
      const prev = m.structure.space_doors?.[key]
      if (!cfg || cfg.kind === 'none') {
        const rest = { ...(m.structure.space_doors || {}) }
        delete rest[key]
        m.structure.space_doors = Object.keys(rest).length ? rest : undefined
      } else {
        if (!m.structure.space_tree) m.structure.space_tree = shelvesToTree(m.structure.shelves || 0)
        m.structure.space_doors = { ...(m.structure.space_doors || {}), [key]: normalizeDoor({ ...(prev || {}), ...cfg }) }
      }
      this.regenerate(m)
    },
    // Pasa de puertas/cajones generales del mueble a puertas por espacio (acción explícita). Las
    // puertas generales se CONVIERTEN a su puerta por espacio equivalente (mismo aspecto), para
    // editarlas con todas las opciones; los cajones generales se quitan (no tienen equivalente).
    useSpaceDoors(moduleId) {
      const m = this.modules.find((mm) => mm.id === moduleId)
      if (!m) return
      const conv = convertGeneralDoors(m.structure, this.current.config?.clearances, m.parameters?.thickness || 18)
      m.structure.compartment = { type: 'open', count: 0 }
      m.structure.space_tree = conv ? conv.tree : (m.structure.space_tree || shelvesToTree(m.structure.shelves || 0))
      if (conv) m.structure.space_doors = { ...(m.structure.space_doors || {}), [pathKey(conv.path)]: conv.cfg }
      this.regenerate(m)
    },
    updateSpaceSplitRatio(moduleId, path, ratio) {
      const m = this.modules.find((mm) => mm.id === moduleId)
      if (!m?.structure.space_tree) return
      m.structure.space_tree = updateRatio(m.structure.space_tree, path, ratio)
      this.regenerate(m)
    },
    removeSpaceSplit(moduleId, path) {
      const m = this.modules.find((mm) => mm.id === moduleId)
      if (!m?.structure.space_tree) return
      const next = removeSplit(m.structure.space_tree, path)
      // Árbol vacío = mueble sin ninguna subdivisión propia: se quita del todo
      // para que vuelva a ser controlable con el campo simple "Cantidad de
      // estantes" (el panel deshabilita ese control si space_tree existe).
      m.structure.space_tree = next.split === null ? undefined : next
      m.structure.space_doors = pruneSpaceDoors(m.structure.space_doors, m.structure.space_tree)
      this.selectedPieceId = null
      this.selectedDetachedPieceId = null
      this.regenerate(m)
    },
    removeAccessory(id) {
      if (this.accessories.find((a) => a.id === id)?.locked) { this.lockNoticeSignal++; return }
      this.current.accessories = (this.current.accessories || []).filter((a) => a.id !== id)
      if (this.selectedAccessoryId === id) this.selectedAccessoryId = null
      this.rev++
      this.dirty = true
    },
    // position (opcional): {x, y, z} en mm, ya calculado (ej. arrastrado y soltado
    // en el visor). Sin position, se apila automáticamente a la derecha del último.
    addModule(templateOrId, position) {
      let template = typeof templateOrId === 'string' ? getTemplate(templateOrId) : templateOrId
      this.current.config ||= { default_thickness: 18, default_material_id: 'MEL-BLA-18', clearances: { ...DEFAULT_CLEARANCES } }
      // Mueble nuevo: placa de MAVEQ (si el proyecto tenía una genérica vieja, su equivalente).
      this.current.config.default_material_id = maveqEquivalent(this.current.config.default_material_id)
      const parameters = { ...template.defaults, material_id: this.current.config.default_material_id }
      // Tapacanto y fondos por defecto del proyecto (copiados de la cuenta al crearlo).
      const md = this.current.config.module_defaults
      if (md && !template.isWall && !template.isAccessory && !template.structure?.single) {
        const st = JSON.parse(JSON.stringify(template.structure || {}))
        // El fondo de los cajones es siempre la placa del mueble: no se toma de la cuenta.
        for (const [k, v] of Object.entries(md)) if (v !== null && v !== undefined && !k.startsWith('drawer_bottom')) st[k] = JSON.parse(JSON.stringify(v))
        template = { ...template, structure: st }
      }
      // Montaje de puertas/cajones elegido para todo el proyecto (applyFrontMountAll).
      const fd = this.current.config.front_defaults
      const fType = frontKindOf(template.structure)
      if (fd?.[fType]) template = { ...template, structure: { ...template.structure, front: { ...(template.structure.front || {}), ...fd[fType] } } }
      let transform
      const env = this.current.environments?.[0]
      // Alacena / mueble colgado: siempre a 1450mm del piso, también al soltarla
      // arrastrada (antes tomaba la altura de lo que hubiera debajo del puntero).
      const wallHung = template.structure?.mount === 'wall' && !template.isWall
      if (position) {
        const y = wallHung ? wallModulePlacement(this.modules, parameters, env).y : (position.y || 0)
        transform = { x: position.x, y, z: position.z, rotation_y: 0 }
      } else if (wallHung) {
        transform = wallModulePlacement(this.modules, parameters, env)
      } else if (env) {
        // Alta por click (sin arrastrar): si ya hay un ambiente creado, entra
        // al centro de la habitación en vez de apilarse afuera de cualquier
        // manera — el arrastre sigue soltando exactamente donde se suelta.
        // Si el centro ya está ocupado, se apila arriba (y > 0) en vez de
        // quedar superpuesto con lo que ya hay.
        const { x, y, z } = centerInEnvironment(this.modules, parameters, env)
        transform = { x, y, z, rotation_y: 0 }
      } else {
        const nextX = this.modules.reduce((x, m) => Math.max(x, m.transform.x + m.parameters.width), 0)
        transform = { x: nextX > 0 ? nextX + GAP_MM : 0, y: 0, z: 0, rotation_y: 0 }
      }
      const { pieces, compartments } = generateModule(template, parameters, this.current.config.clearances, this.cantosMap())
      const module = {
        id: `mod-${++moduleCounter}`,
        template_id: template.id,
        // "Agregar Pared" es el label del botón de biblioteca, no un nombre de
        // instancia — la pared creada se llama simplemente "Pared".
        name: template.isWall ? 'Pared' : template.name,
        structure: { ...JSON.parse(JSON.stringify(template.structure)), fronts_v2: true, backs_v2: true, drawers_v2: true, gaps_v2: true, legs_v2: true, backs_v3: true },
        transform,
        parameters,
        pieces,
        compartments,
        isWall: !!template.isWall
      }
      this.current.standalone_modules.push(module)
      // Nunca queda metido en otro mueble (abajo o arriba): se corre hasta quedar al ras.
      if (!module.isWall) this.settleModule(module.id, { bump: false })
      this.selectedModuleId = module.id
      this.selectedFloor = false
      this.rev++
      this.dirty = true
      return module
    },
    regenerate(module) {
      const hadSelectedPiece = module.pieces?.some((p) => p.id === this.selectedPieceId)
      const selName = hadSelectedPiece
        ? module.pieces.find((p) => p.id === this.selectedPieceId).name
        : null
      const result = generateModule(
        { structure: module.structure },
        module.parameters,
        this.current.config.clearances,
        this.cantosMap()
      )
      module.pieces = result.pieces
      applyPiecePaint(module.pieces, module.piece_paint)
      module.compartments = result.compartments
      // Mantener seleccionada la misma pieza (por nombre) tras regenerar —
      // pero SOLO si pertenecía a este módulo antes de regenerar. Si no
      // pertenecía (ej. selección múltiple aplicando a varios módulos a la
      // vez, ver applyCornerRadiusToMultiSelection), no tocar
      // selectedPieceId: puede seguir apuntando a una pieza de OTRO módulo
      // que no cambió, y pisarlo acá la desseleccionaría sin motivo.
      if (hadSelectedPiece) {
        this.selectedPieceId = selName ? result.pieces.find((p) => p.name === selName)?.id || null : null
      }
      this.rev++
      this.dirty = true
    },
    // Proyecto nuevo: toma la configuración de la cuenta (Materiales y precios).
    // Los precios no se copian: el presupuesto los lee de la cuenta en vivo.
    applyAccountDefaults(d) {
      if (!d) return
      const cfg = this.current.config
      if (d.material_id) cfg.default_material_id = maveqEquivalent(d.material_id)
      cfg.pricing ||= { currency: 'Gs', boards: {}, canto: {}, edging_per_m: 0 }
      cfg.pricing.currency = d.currency || cfg.pricing.currency
      cfg.pricing.margin = { mode: 'factor', factor: 2.5, percent: 100, ...(d.margin || {}) }
      cfg.module_defaults = {
        banding_all: d.banding_all || null,
        back_material_id: d.back_material_id || null,
        back_thickness: d.back_thickness || null
      }
    },
    // Diseñá con IA (engine/RoomPlanner.js / KitchenPlanner.js): arma un ambiente nuevo con las
    // medidas del plan (paredes incluidas) y ubica sus módulos y electrodomésticos.
    // Reemplaza lo que había en el proyecto (la ventana lo confirma antes).
    applyKitchenPlan(plan) {
      const room = plan.spec.room
      this.current.standalone_modules = []
      this.current.accessories = []
      this.current.environments = []
      this.createEnvironment()
      const env = this.current.environments[0]
      Object.assign(env.dimensions, { length: room.length, width: room.width, height: room.height })
      this.current.standalone_modules = this.current.standalone_modules.filter((m) => !m.boundaryWall)
      for (const key of ['back', 'left', 'right']) this.createBoundaryWallModule(key)
      // Zócalo: en tramos del largo máximo de la placa elegida (no de un tirón).
      const mat = useCatalogStore().materials.find((x) => x.code === this.current.config?.default_material_id)
      const boardLen = Math.max(+mat?.board_w || 0, +mat?.board_h || 0) || KITCHEN.BOARD_LEN
      const items = plan.modules.flatMap((it) => it.plinth ? splitPlinth(it, room, boardLen) : [it])
      for (const it of items) {
        const m = this.addModule(it.template_id, { x: it.transform.x, y: it.transform.y, z: it.transform.z })
        m.transform.rotation_y = it.transform.rotation_y || 0
        Object.assign(m.parameters, it.params || {})
        if (it.structure) Object.assign(m.structure, JSON.parse(JSON.stringify(it.structure)))
        if (it.name) m.name = it.name
        this.regenerate(m)
      }
      for (const a of plan.accessories) {
        const acc = this.addAccessory(getAccessory(a.catalog_id), a.transform)
        if (a.dimensions) acc.dimensions = { ...a.dimensions }
        acc.transform.rotation_y = a.transform.rotation_y || 0
      }
      this.selectedModuleId = null
      this.selectedAccessoryId = null
      this.rev++
      this.dirty = true
      this.viewResetSignal++
    },
    // Importar 3D (SketchUp, .obj…): dónde va lo importado. Sin ambiente, a la
    // derecha de lo que ya hay; con ambiente, en el origen de la habitación.
    importOrigin() {
      if (this.current.environments?.[0]) return { x: 0, z: 0 }
      const nextX = [...this.modules.map((m) => m.transform.x + m.parameters.width),
        ...this.accessories.map((a) => a.transform.x + a.dimensions.width)].reduce((x, v) => Math.max(x, v), 0)
      return { x: nextX > 0 ? nextX + GAP_MM : 0, z: 0 }
    },
    // Placas del modelo importado → piezas sueltas (entran a la lista de cortes,
    // al plano de corte y al presupuesto). boards: salida de extractBoards().
    // materialFor(espesor) → código de placa del catálogo.
    addImportedPieces(boards, { origin, materialFor }) {
      this.current.detachedPieces ||= []
      const ids = []
      for (const b of boards) {
        const id = `dp-${++detachedPieceCounter}`
        const [a, bb, t] = b.dims
        this.current.detachedPieces.push({
          id,
          name: b.name,
          type: 'panel',
          dimensions: { width: a, height: bb, depth: t },
          material_id: materialFor(t),
          box: { sx: b.sizes.sx, sy: b.sizes.sy, sz: b.sizes.sz, ry: 0 },
          grain_direction: 'vertical',
          edge_banding: [],
          banding_thickness: 0,
          machining: [],
          imported: true,
          transform: { x: origin.x + b.center.x, y: b.center.y, z: origin.z + b.center.z, rotation_y: b.rotY || 0 }
        })
        ids.push(id)
      }
      this.rev++
      this.dirty = true
      return ids
    },
    // Modelo importado como decoración: un accesorio con su .glb (ver modelStore.js).
    addModelAccessory({ assetId, name, sizeMm, position }) {
      const acc = this.addAccessory({
        id: 'modelo', name, icon: '📦',
        defaults: { width: sizeMm.w, height: sizeMm.h, depth: sizeMm.d }
      }, position)
      acc.model = { asset_id: assetId, size: { ...sizeMm } }
      this.rev++
      return acc
    },
    addCustomPiece() {
      this.addModule({
        id: 'pieza_suelta', name: 'Pieza suelta', category: 'Custom',
        defaults: { width: 600, height: 400, depth: 18, thickness: 18 },
        structure: { single: true, back: 'none', shelves: 0, compartment: { type: 'open', count: 0 } }
      })
    },
    moveModule(id, x, y, z) {
      const m = this.modules.find((mm) => mm.id === id)
      if (!m) return
      if (m.locked) { this.lockNoticeSignal++; return }
      // Las paredes son sólidas: el mueble frena al ras, no las atraviesa.
      if (!m.isWall) {
        const walls = this.modules.filter((w) => w.isWall && w.id !== m.id)
        ;({ x, z } = blockByWalls(walls, m.parameters, m.transform.rotation_y || 0, Math.max(y, 0), m.transform, { x, z }))
        // Sobre un zócalo: apoya en su borde superior, no lo atraviesa.
        y = settleOnPlinths(this.modules, m, x, z, y)
      }
      const old = [m.transform.x, m.transform.y, m.transform.z]
      m.transform.x = Math.round(x)
      m.transform.y = Math.round(Math.max(y, 0))
      m.transform.z = Math.round(z)
      // Los huecos hechos en sus piezas viajan con el mueble.
      this.shiftHostedCuts((k) => k.startsWith(`pc:${m.id}:`), m.transform.x - old[0], m.transform.y - old[1], m.transform.z - old[2])
      this.rev++
      this.dirty = true
    },
    // Corre (y opcionalmente gira sobre Y alrededor de `pivot`) los huecos cuyo
    // dueño cumple `match` (claves de cut.targets: 'ds:<id>', 'pc:<mod>:<path>'…).
    shiftHostedCuts(match, dx, dy, dz, rotY = 0, pivot = null) {
      if (!dx && !dy && !dz && !rotY) return
      const c = Math.cos(rotY), sn = Math.sin(rotY)
      const rot = (v, isPoint) => {
        if (!rotY) return v
        const px = isPoint ? v[0] - pivot[0] : v[0], pz = isPoint ? v[2] - pivot[2] : v[2]
        const x = px * c + pz * sn, z = -px * sn + pz * c
        return isPoint ? [x + pivot[0], v[1], z + pivot[2]] : [x, v[1], z]
      }
      for (const cut of this.current.cuts || []) {
        if (!cut.targets?.some(match)) continue
        const o = rot(cut.plane.origin, true)
        cut.plane = { ...cut.plane, origin: [o[0] + dx, o[1] + dy, o[2] + dz], normal: rot(cut.plane.normal, false), xAxis: rot(cut.plane.xAxis, false) }
      }
    },
    rotateSelected(axis, deltaDeg) {
      const m = this.selectedModule
      if (!m) return
      const key = `rotation_${axis}`
      this.setRotationSelected(axis, ((m.transform[key] || 0) + deltaDeg) % 360)
    },
    // settle: acomodar al final (no queda metido en vecinos/paredes). El giro
    // con el mouse lo pide recién al soltar (si no, el mueble saltaría en cada
    // grado del arrastre).
    setRotationSelected(axis, deg, { settle = true } = {}) {
      const m = this.selectedModule
      if (!m) return
      if (m.locked) { this.lockNoticeSignal++; return }
      if (m.isWall && axis !== 'y') return
      const key = `rotation_${axis}`
      const next = ((Math.round(deg * 10) / 10) % 360 + 360) % 360
      const prev = m.transform[key] || 0
      m.transform[key] = next
      // Los huecos hechos en sus piezas giran con el mueble (alrededor de su centro).
      if (axis === 'y' && next !== prev) {
        const t = m.transform, p = m.parameters
        const pivot = [t.x + p.width / 2, (t.y || 0) + p.height / 2, t.z + p.depth / 2]
        this.shiftHostedCuts((k) => k.startsWith(`pc:${m.id}:`), 0, 0, 0, ((next - prev) * Math.PI) / 180, pivot)
      }
      if (settle) this.settleModule(m.id, { bump: false })
      this.rev++
      this.dirty = true
    },
    // Saca al mueble de cualquier vecino o pared con el que se superponga
    // (después de girarlo o cambiarle la medida): se corre lo mínimo hasta quedar al ras.
    settleModule(id, { bump = true } = {}) {
      const m = this.modules.find((mm) => mm.id === id)
      if (!m || m.isWall || m.locked) return
      const t = m.transform
      const r = resolveOverlaps(this.modules, m.id, m.parameters, t.x, t.z, t.y || 0, t.rotation_y || 0)
      if (Math.abs(r.x - t.x) < 0.5 && Math.abs(r.z - t.z) < 0.5) return
      const dx = Math.round(r.x) - t.x, dz = Math.round(r.z) - t.z
      t.x += dx
      t.z += dz
      this.shiftHostedCuts((k) => k.startsWith(`pc:${m.id}:`), dx, 0, dz)
      if (bump) { this.rev++; this.dirty = true }
    },
    setActiveMaterial(spec) {
      this.activeMaterial = spec || null
    },
    // Pintar (B2): aplica un material del catálogo o un color libre a UNA
    // pieza. Se guarda en module.piece_paint (por nombre de pieza) para que
    // sobreviva a regenerate() — que reconstruye module.pieces desde cero en
    // cada edición del módulo — y al guardar/recargar. spec { type:'module' }
    // (o null) borra el override: la pieza vuelve a su material del template.
    // Las entradas huérfanas (piezas que ya no existen tras un cambio de
    // estructura) se conservan a propósito, igual que structure.removed: se
    // re-aplican si una pieza con ese nombre vuelve a aparecer.
    paintPiece(moduleId, pieceName, spec) {
      const m = this.modules.find((x) => x.id === moduleId)
      if (!m) return
      // Los tiradores (type 'handle') se excluyen de toda resolución de color en
      // GeometryEngine, así que pintarlos no se vería — se ignora para no dejar
      // entradas muertas en piece_paint.
      const target = m.pieces?.find((p) => p.name === pieceName)
      if (target && target.type === 'handle') return
      const entry = paintEntryFor(spec)
      if (entry) {
        m.piece_paint ||= {}
        m.piece_paint[pieceName] = entry
      } else if (m.piece_paint) {
        delete m.piece_paint[pieceName]
      }
      this.regenerate(m)
    },
    // Plano de sección (B3): crear o actualizar el plano desde una cara seleccionada.
    setSectionFromFace(axis, offset) {
      this.section = { axis, offset: Math.round(offset), flipped: false, active: true }
    },
    // Plano de sección: actualizar campos parciales (ej. offset del slider, flip del toggle).
    updateSection(partial) {
      if (!this.section) return
      this.section = { ...this.section, ...partial }
    },
    // Plano de sección: limpiar/desactivar.
    clearSection() {
      this.section = null
    },
    // Metro (B4): agregar una guía (línea o punto).
    addGuide(guide) {
      this.current.guides ||= []
      const g = { id: 'g-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7), ...guide }
      this.current.guides.push(g)
      this.rev++
      this.dirty = true
      return g
    },
    // Metro (B4): elegir una guía (lista + resaltado 3D). Sin rev/dirty: es
    // solo estado de UI, no cambia el proyecto.
    selectGuide(id) {
      this.selectedGuideId = id
    },
    // Metro (B4): eliminar una guía por id.
    removeGuide(id) {
      if (!this.current.guides) return
      this.current.guides = this.current.guides.filter((g) => g.id !== id)
      if (this.selectedGuideId === id) this.selectedGuideId = null
      this.rev++
      this.dirty = true
    },
    // Metro (B4): limpiar todas las guías.
    clearGuides() {
      this.current.guides = []
      this.selectedGuideId = null
      this.rev++
      this.dirty = true
    },
    // Sub-proyecto C: plano de referencia (calcar muros). El raster vive en
    // Dexie (kv); acá solo la config de vista.
    setRefPlanView(partial) {
      this.current.refPlan ||= { visible: true, opacity: 0.3, calib: null, transform: { x: 0, y: 0, z: 0, scale: 1 } }
      // Proyectos legados: el refPlan existía sin transform.
      this.current.refPlan.transform ||= { x: 0, y: 0, z: 0, scale: 1 }
      if ('visible' in partial) this.current.refPlan.visible = partial.visible
      if ('opacity' in partial) this.current.refPlan.opacity = partial.opacity
      if ('calib' in partial) this.current.refPlan.calib = partial.calib
      this.rev++
      this.dirty = true
    },
    // Plano de referencia (C): posición (mm) y escala del quad, independiente de
    // la calibración. Riden en current.refPlan.transform -> serialize() los guarda.
    setRefPlanTransform(partial) {
      if (!this.current.refPlan) return
      this.current.refPlan.transform = { x: 0, y: 0, z: 0, scale: 1, ...this.current.refPlan.transform, ...partial }
      this.rev++
      this.dirty = true
    },
    selectRefPlan(v) {
      this.selectedRefPlan = !!v
    },
    clearRefPlan() {
      this.current.refPlan = null
      this.selectedRefPlan = false
      // El raster vive en Dexie (kv); borrarlo también (fire-and-forget).
      deleteRefPlan('current').catch(() => {})
      this.rev++
      this.dirty = true
    },
    // Sub-proyecto C: reemplaza las paredes de borde del ambiente por las
    // aristas del contorno calcado. Las paredes isWall agregadas a mano desde
    // la biblioteca (sin boundaryWall) se conservan. Módulos apoyados en una
    // pared que se va quedan sueltos (boundaryWall = null), NO se borran.
    applyTracedEnvironment(pointsMm, heightMm, thicknessMm, { inside = false } = {}) {
      const walls = inside ? roomPolygonToWalls(pointsMm, heightMm, thicknessMm) : polygonToWalls(pointsMm, heightMm, thicknessMm)
      if (walls.length < 3) return
      this.current.config ||= { default_thickness: 18, default_material_id: 'MEL-BLA-18', clearances: { ...DEFAULT_CLEARANCES } }
      // ambiente mínimo si no hay
      this.current.environments ||= []
      if (!this.current.environments[0]) {
        this.current.environments[0] = {
          id: 'env-1', name: 'Ambiente',
          dimensions: { length: 0, width: 0, height: heightMm },
          walls: { back: false, left: false, right: false },
          colors: { wall: '#f0f1f2', floor: '#e7e8ea' },
          floor: { opacity: 100 },
          openings: [],
          walls_migrated: true
        }
      }
      const env = this.current.environments[0]
      // Forzar el estado "paredes ya migradas" también en un ambiente legado
      // pre-existente: si no, EnvironmentPanel seguiría ofreciendo "Convertir
      // paredes a módulos" y superpondría paredes de borde sobre las calcadas.
      env.walls_migrated = true
      env.walls = { back: false, left: false, right: false }
      // sacar las paredes de borde actuales (mismas que borra removeEnvironment)
      const removedKeys = new Set(
        this.current.standalone_modules.filter((m) => m.isWall && m.boundaryWall).map((m) => m.boundaryWall)
      )
      this.current.standalone_modules = this.current.standalone_modules.filter((m) => !(m.isWall && m.boundaryWall))
      // crear una pared por arista
      const template = getTemplate('pared_simple')
      walls.forEach((w, i) => {
        const parameters = {
          width: Math.round(w.length),
          height: w.height,
          depth: w.thickness,
          thickness: w.thickness,
          material_id: this.current.config.default_material_id,
          custom_color: env.colors?.wall || null
        }
        const { pieces, compartments } = generateModule(template, parameters, this.current.config.clearances, this.cantosMap())
        this.current.standalone_modules.push({
          id: `mod-${++moduleCounter}`,
          template_id: template.id,
          name: `Pared ${i + 1}`,
          structure: { ...JSON.parse(JSON.stringify(template.structure)), fronts_v2: true, backs_v2: true, drawers_v2: true, gaps_v2: true, legs_v2: true, backs_v3: true },
          // transform.{x,z} es la ESQUINA de un extremo, pero el render centra el
          // módulo en (transform + half-dims) y rota ahí — así que se ancla el
          // centro del módulo al punto medio de la arista (igual que boundaryWallTransform).
          transform: {
            x: Math.round(w.cx - w.length / 2),
            y: 0,
            z: Math.round(w.cz - w.thickness / 2),
            rotation_y: w.rotationYDeg
          },
          parameters,
          pieces,
          compartments,
          isWall: true,
          boundaryWall: `poly:${i}`
        })
      })
      // Nota: floor_polygon queda en orden ensureClockwise empezando por el 1er
      // vértice de entrada; las paredes usan el orden canónico (min-lex) de
      // polygonToWalls. Nadie consume floor_polygon todavía; si un re-calcado
      // futuro necesita zippear vértice i <-> pared i, canonicalizar acá también.
      env.floor_polygon = ensureClockwise(pointsMm).map((p) => [Math.round(p[0]), Math.round(p[1])])
      const xs = pointsMm.map((pt) => pt[0])
      const zs = pointsMm.map((pt) => pt[1])
      env.dimensions.length = Math.round(Math.max(...xs) - Math.min(...xs))
      env.dimensions.width = Math.round(Math.max(...zs) - Math.min(...zs))
      env.dimensions.height = heightMm
      // boundaryWall colgado -> suelto
      for (const m of this.current.standalone_modules) {
        if (m.boundaryWall && removedKeys.has(m.boundaryWall) && !m.isWall) m.boundaryWall = null
      }
      this.rev++
      this.dirty = true
    },
    // Plano 2D → "Dibujar ambiente": puntos del contorno interior (mm). Reemplaza
    // las paredes del borde por las dibujadas. El ambiente queda con su esquina
    // en 0,0 (ahí va el piso del 3D): lo demás se corre lo mismo, así nada cambia
    // de lugar respecto de las paredes nuevas.
    drawRoom(points, { height, thickness = 150 } = {}) {
      if (!points || points.length < 3) return
      const env0 = this.current.environments?.[0]
      if (env0?.locked) { this.lockNoticeSignal++; return }
      const minX = Math.min(...points.map((p) => p[0]))
      const minZ = Math.min(...points.map((p) => p[1]))
      const pts = ensureClockwise(points.map(([x, z]) => [Math.round(x - minX), Math.round(z - minZ)]))
      const shift = (t) => { if (t) { t.x = Math.round(t.x - minX); t.z = Math.round(t.z - minZ) } }
      for (const m of this.modules) if (!(m.isWall && m.boundaryWall)) shift(m.transform)
      for (const a of this.accessories) shift(a.transform)
      for (const d of this.detachedPieces) shift(d.transform)
      const h = Math.round(height || env0?.dimensions?.height || 2600)
      this.applyTracedEnvironment(pts, h, Math.round(Math.max(50, Math.min(400, thickness))), { inside: true })
      const env = this.current.environments[0]
      const wallIds = new Set(this.modules.filter((m) => m.isWall).map((m) => m.id))
      env.openings = (env.openings || []).filter((o) => o.wallModuleId && wallIds.has(o.wallModuleId))
      env.room_drawn = true // pared i = lado i del contorno (floor_polygon)
      this.selectedOpeningIndex = null
      if (this.selectedModuleId && !this.modules.some((m) => m.id === this.selectedModuleId)) this.selectedModuleId = null
      this.rev++
      this.dirty = true
    },
    // Ambiente dibujado: cambia el largo INTERNO del lado i. Se corre la pared
    // de ese extremo (y lo que está más allá en esa dirección) hacia +x/+z, así
    // el ambiente sigue a escuadra y la esquina 0,0 no se mueve.
    setRoomEdge(i, length) {
      const env = this.current.environments?.[0]
      const P0 = env?.room_drawn ? env.floor_polygon : null
      if (!P0?.[i]) return false
      if (env.locked) { this.lockNoticeSignal++; return false }
      const n = P0.length
      const a = P0[i], b = P0[(i + 1) % n]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (l < 1) return false
      const d = { x: (b[0] - a[0]) / l, z: (b[1] - a[1]) / l }
      const delta = Math.round(Math.max(100, Math.min(30000, length))) - l
      const proj = (p) => p[0] * d.x + p[1] * d.z
      const fwd = d.x + d.z >= 0
      const lim = fwd ? proj(b) - 1 : proj(a) + 1
      const sh = fwd ? delta : -delta
      const P = P0.map((p) => ((fwd ? proj(p) >= lim : proj(p) <= lim)
        ? [Math.round(p[0] + d.x * sh), Math.round(p[1] + d.z * sh)] : [...p]))
      // Lo que se corre tiene que seguir quedando más allá de lo que no se corre
      // (si no, el contorno se cruza), sin lados de menos de 10 cm ni dado vuelta.
      const movedIdx = P0.map((p) => (fwd ? proj(p) >= lim : proj(p) <= lim))
      const pm = P.filter((_, j) => movedIdx[j]).map(proj), ps = P.filter((_, j) => !movedIdx[j]).map(proj)
      const apart = !ps.length || (fwd ? Math.min(...pm) - Math.max(...ps) : Math.min(...ps) - Math.max(...pm)) >= 99
      const ok = apart && P.every((p, j) => { const q = P[(j + 1) % n]; return Math.hypot(q[0] - p[0], q[1] - p[1]) >= 100 }) &&
        Math.sign(polygonArea(P)) === Math.sign(polygonArea(P0))
      if (!ok) return false
      return this._syncDrawnWalls(P)
    },
    // Reubica las paredes del ambiente dibujado (mismos módulos, mismos ids: las
    // aberturas y la selección siguen) para el contorno P. thick: {i: espesor}.
    _syncDrawnWalls(P, thick = {}) {
      const env = this.current.environments?.[0]
      const byIdx = new Map(this.modules.filter((m) => m.isWall && /^poly:\d+$/.test(m.boundaryWall || '')).map((m) => [+m.boundaryWall.slice(5), m]))
      if (byIdx.size !== P.length || ![...P.keys()].every((i) => byIdx.has(i))) return false
      const specs = roomPolygonToWalls(P, 0, P.map((_, i) => thick[i] ?? byIdx.get(i).parameters.depth))
      specs.forEach((w, i) => {
        const m = byIdx.get(i)
        Object.assign(m.parameters, { width: Math.round(w.length), depth: w.thickness, thickness: w.thickness })
        Object.assign(m.transform, { x: Math.round(w.cx - w.length / 2), z: Math.round(w.cz - w.thickness / 2), rotation_y: w.rotationYDeg })
        this.regenerate(m)
      })
      env.floor_polygon = P.map((p) => [...p])
      env.dimensions.length = Math.round(Math.max(...P.map((p) => p[0])) - Math.min(...P.map((p) => p[0])))
      env.dimensions.width = Math.round(Math.max(...P.map((p) => p[1])) - Math.min(...P.map((p) => p[1])))
      for (const o of env.openings || []) {
        const m = this.modules.find((mm) => mm.id === o.wallModuleId)
        if (!m || !byIdx.has(+String(m.boundaryWall).slice(5))) continue
        const len = this.wallInnerLength(m)
        o.width = Math.min(o.width, len)
        o.x = Math.max(0, Math.min(o.x, len - o.width))
      }
      this.rev++
      this.dirty = true
      return true
    },
    // Panel de la pared: el largo que se escribe es el interno.
    setWallInnerLength(id, length) {
      const m = this.modules.find((mm) => mm.id === id)
      if (!m) return
      const env = this.current.environments?.[0]
      if (env?.room_drawn && /^poly:\d+$/.test(m.boundaryWall || '')) return this.setRoomEdge(+m.boundaryWall.slice(5), length)
      if (env && m.boundaryWall === 'back') return this.resizeRoom({ length })
      if (env && (m.boundaryWall === 'left' || m.boundaryWall === 'right')) return this.resizeRoom({ width: length })
      return this.updateSelectedParams({ width: length })
    },
    setTool(tool) {
      // Alias de compatibilidad (spec B1): 'select' es el nombre "oficial" del
      // string-union del spec, pero el sentinel interno sigue siendo null — así
      // no hay que tocar los sitios que ya comparan project.tool === null /
      // !project.tool en ThreeViewer.vue y el rail. 'measure' es el nombre
      // nuevo para medir; internamente se sigue guardando 'ruler' (deprecated,
      // mismo motivo: no romper los sitios que ya comparan contra 'ruler').
      let t = (tool === 'select' || tool == null) ? null : tool
      if (t === 'measure') t = 'ruler'
      this.tool = this.tool === t ? null : t
      if (this.tool) this.multiSelectMode = false // otra herramienta: se sale de "Seleccionar varios"
    },
    // Figura geométrica precargada (engine/shapes.js): un sólido del lápiz ya hecho,
    // en el piso al lado de lo que hay (o donde se soltó).
    addShape(shape, position) {
      let at = position
      if (!at) {
        const ends = [
          ...this.modules.filter((m) => !m.isWall).map((m) => m.transform.x + m.parameters.width),
          ...(this.current.accessories || []).map((o) => o.transform.x + o.dimensions.width),
          ...(this.current.drawnSolids || []).map((d) => (d.plane?.origin?.[0] || 0) + Math.max(0, ...(d.profile || []).map((q) => q[0])))
        ]
        const nextX = ends.reduce((x, v) => Math.max(x, v), 0)
        at = { x: nextX > 0 ? nextX + GAP_MM : 0, y: 0, z: 0 }
      }
      const sol = shapeSolid(shape, at)
      const id = this.addDrawnSolid({ ...sol, profile: ensureCCW(sol.profile) })
      this.selectModule(null)
      this.selectDrawnSolid(id)
      this.snapshot?.()
      return id
    },
    addDrawnSolid(partial) {
      const n = ++drawnSolidCounter
      const id = partial.id || `sol-${n}`
      const name = partial.name || `Sólido ${n}`
      this.current.drawnSolids ||= []
      this.current.drawnSolids.push({ color: '#b0b0b0', rotationDeg: 0, ...partial, id, name })
      this.rev++
      this.dirty = true
      return id
    },
    // Datos de pieza de una figura del lápiz (nombre, placa, cantidad, cantos).
    setDrawnSolidPiece(id, partial) {
      const sol = (this.current.drawnSolids || []).find((s) => s.id === id)
      if (!sol) return
      sol.piece = { ...(sol.piece || {}), ...partial }
      this.rev++
      this.dirty = true
    },
    updateDrawnSolid(id, partial) {
      const sol = (this.current.drawnSolids || []).find((s) => s.id === id)
      if (!sol) return
      if (sol.locked) {
        // Bloqueada: no se mueve ni cambia de forma (sí nombre/color/opacidad).
        const { plane, profile, height, rotationDeg, cornerRadius, ...rest } = partial
        if ([plane, profile, height, rotationDeg, cornerRadius].some((v) => v !== undefined)) this.lockNoticeSignal++
        partial = rest
        if (!Object.keys(partial).length) return
      }
      const o0 = [...sol.plane.origin], r0 = sol.rotationDeg || 0
      Object.assign(sol, partial)
      // Los huecos hechos en este sólido viajan (y giran) con él.
      const o1 = sol.plane.origin, r1 = sol.rotationDeg || 0
      this.shiftHostedCuts((k) => k === `ds:${id}`, o1[0] - o0[0], o1[1] - o0[1], o1[2] - o0[2], ((r1 - r0) * Math.PI) / 180, o0)
      this.rev++
      this.dirty = true
    },
    // Duplica el sólido (copia profunda) desplazado 100 mm sobre su eje X y lo selecciona.
    duplicateDrawnSolid(id) {
      const sol = (this.current.drawnSolids || []).find((s) => s.id === id)
      if (!sol) return null
      const copy = JSON.parse(JSON.stringify(sol))
      delete copy.id
      const ax = sol.plane.xAxis || [1, 0, 0]
      copy.plane.origin = sol.plane.origin.map((v, k) => v + 100 * ax[k])
      copy.name = `${sol.name} copia`
      const newId = this.addDrawnSolid(copy)
      this.selectedDrawnSolidId = newId
      return newId
    },
    // Herramientas de sólidos (engine/solidTools.js, port de IngeTrazo): pone los
    // resultados ya calculados como sólidos de forma libre y saca los de entrada
    // que la operación consume. Un solo paso de deshacer. -> ids creados
    applySolidResult(op, inputIds, { removed, results }) {
      const inputs = inputIds.map((id) => this.drawnSolids.find((s) => s.id === id))
      if (inputs.some((s) => !s) || inputs.some((s) => s.locked)) { this.lockNoticeSignal++; return [] }
      const created = results.map((r, k) => {
        const src = inputs[r.from] || inputs[0]
        return this.addDrawnSolid({
          ...meshToDrawnSolid(r),
          color: src.color, opacity: src.opacity,
          name: results.length > 1 ? `${RESULT_NAMES[op]} ${k + 1}` : RESULT_NAMES[op]
        })
      })
      const gone = new Set(removed.map((i) => inputIds[i]))
      this.current.drawnSolids = this.current.drawnSolids.filter((s) => !gone.has(s.id))
      this.clearGroupSelection()
      if (created.length > 1) this.setGroupSelection({ solids: created })
      else { this.selectModule(null); this.selectDrawnSolid(created[0] || null) }
      this.rev++
      this.dirty = true
      this.snapshot()
      return created
    },
    removeDrawnSolid(id) {
      if (this.drawnSolids.find((x) => x.id === id)?.locked) { this.lockNoticeSignal++; return }
      this.current.drawnSolids = (this.current.drawnSolids || []).filter((s) => s.id !== id)
      if (this.selectedDrawnSolidId === id) this.selectedDrawnSolidId = null
      // Sus huecos (los hechos en él y el que él mismo generó) se van con él.
      this.current.cuts = (this.current.cuts || []).filter((c) => c.sourceDrawnSolidId !== id && !c.targets?.includes(`ds:${id}`))
      this.rev++
      this.dirty = true
    },
    selectDrawnSolid(id) {
      this.selectedDrawnSolidId = id
    },
    addCut(partial) {
      const n = ++cutCounter
      const id = partial.id || `cut-${n}`
      const name = partial.name || `Hueco ${n}`
      this.current.cuts ||= []
      this.current.cuts.push({ ...partial, id, name })
      this.rev++
      this.dirty = true
      return id
    },
    updateCut(id, partial) {
      const c = (this.current.cuts || []).find((x) => x.id === id)
      if (!c) return
      Object.assign(c, partial)
      this.rev++
      this.dirty = true
    },
    removeCut(id) {
      // Un hueco hecho con una figura (empujándola o con "Hacer abertura"): la
      // figura ya ES el hueco, así que se borra junto con él (Ctrl+Z la devuelve).
      const src = (this.current.cuts || []).find((x) => x.id === id)?.sourceDrawnSolidId
      if (src) this.current.drawnSolids = (this.current.drawnSolids || []).filter((s) => s.id !== src)
      this.current.cuts = (this.current.cuts || []).filter((x) => x.id !== id)
      if (this.selectedCutId === id) this.selectedCutId = null
      this.rev++
      this.dirty = true
    },
    // Borrar todos los cortes de una: N × removeCut() serían N rev++ y por lo
    // tanto N rebuildScene + N pasadas de CSG.
    clearCuts() {
      if (!(this.current.cuts || []).length) return
      this.current.cuts = []
      this.selectedCutId = null
      this.rev++
      this.dirty = true
    },
    selectCut(id) {
      this.selectedCutId = id
    },
    setHoleOpts(partial) {
      if ('through' in partial) this.holeThrough = !!partial.through
      if ('depth' in partial) this.holeDepth = Math.max(1, Math.round(+partial.depth) || 1)
    },
    setSketchGrid(partial) {
      this.current.sketchGrid = { ...this.sketchGrid, ...partial }
      this.dirty = true
    },
    setSketchMode(mode) {
      this.current.sketchMode = mode
    },
    setSketchShape(partial) {
      const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.round(n) || lo))
      const cur = this.current.sketchShape || { circleSegments: 24, polygonSides: 6 }
      const next = { ...cur, ...partial }
      this.current.sketchShape = {
        circleSegments: clamp(next.circleSegments, 3, 96),
        polygonSides: clamp(next.polygonSides, 3, 24),
      }
      this.dirty = true
    },
    toggleToolbox() {
      this.showToolbox = !this.showToolbox
    },
    // Abre la biblioteca en una categoría (null = todas): botones Bajo/Alacena/… de la cinta.
    openLibrary(cat) {
      this.libraryRequest = { cat: cat || null, n: (this.libraryRequest?.n || 0) + 1 }
      this.openPanels.library = true
    },
    // Interfaz Pro: abre la biblioteca debajo de la cinta en una categoría (null = la
    // primera). Tocar de nuevo el mismo botón la cierra.
    openGallery(cat) {
      if (this.gallery && this.gallery.cat === (cat || null)) { this.gallery = null; return }
      this.gallery = { cat: cat || null, n: (this.gallery?.n || 0) + 1 }
    },
    closeGallery() {
      this.gallery = null
    },
    togglePanel(key) {
      this.openPanels[key] = !this.openPanels[key]
    },
    openPanel(key) {
      this.openPanels[key] = true
    },
    closePanel(key) {
      this.openPanels[key] = false
    },
    toggleRail(v) {
      this.railExpanded = v === undefined ? !this.railExpanded : !!v
    },
    toggleNavCube(v) {
      this.navCubeVisible = v === undefined ? !this.navCubeVisible : !!v
    },
    focusShape() {
      this.focusShapeSignal++
    },
    // Abrir/cerrar un frente. Un cajón a medio abrir se termina de abrir (100%):
    // "Abrir" siempre lo deja abierto del todo; recién abierto del todo, cierra.
    toggleFront(moduleId, pieceName) {
      const key = `${moduleId}|${pieceName}`
      const v = this.openFronts[key]
      const full = v === true || v === 1
      if (full) delete this.openFronts[key]
      else this.openFronts[key] = true
      // Al cerrar un cajón se cierra también su cubertero (lo tapa su frente).
      if (full && /^Frente cajón /.test(pieceName)) delete this.openFronts[`${moduleId}|${pieceName.replace('Frente', 'Cubertero')}`]
      this.rev++
    },
    // Todos los cajones del mueble: si alguno no está abierto del todo, abre
    // todos al 100%; si ya estaban todos abiertos, los cierra (con sus cuberteros).
    toggleAllDrawers(moduleId, open = null) {
      const mod = this.modules.find((m) => m.id === moduleId)
      const names = mod?.pieces.filter((p) => p.type === 'drawer_front').map((p) => p.name) || []
      if (!names.length) return
      const allFull = names.every((n) => { const v = this.openFronts[`${moduleId}|${n}`]; return v === true || v === 1 })
      const doOpen = open ?? !allFull
      for (const n of names) {
        if (doOpen) this.openFronts[`${moduleId}|${n}`] = true
        else {
          delete this.openFronts[`${moduleId}|${n}`]
          delete this.openFronts[`${moduleId}|${n.replace('Frente', 'Cubertero')}`]
        }
      }
      this.rev++
    },
    // Apertura parcial (0..1) de un cajón o de su cubertero; 0 lo cierra.
    setFrontOpen(moduleId, pieceName, fraction) {
      const key = `${moduleId}|${pieceName}`
      const f = Math.min(1, Math.max(0, Number(fraction) || 0))
      if (f <= 0) delete this.openFronts[key]
      else this.openFronts[key] = f
      this.rev++
    },
    // Resultado de "Medir con cámara": crea el ambiente si todavía no existe y le pone las medidas.
    applyMeasuredDimensions(dimensions) {
      if (!this.current.environments?.[0]) this.createEnvironment()
      this.updateEnvironment({ dimensions })
    },
    setOpenScope(scope) {
      this.openScope = scope
    },
    setAllOpen(open) {
      this.allOpen = open
      // Solo toca las puertas/frentes de los módulos del alcance elegido;
      // el estado de los demás módulos se conserva.
      const map = { ...this.openFronts }
      for (const m of this.openScopeModules) {
        for (const p of m.pieces) {
          if (p.type !== 'door' && p.type !== 'drawer_front') continue
          const k = `${m.id}|${p.name}`
          if (open) map[k] = true
          else delete map[k]
        }
      }
      this.openFronts = map
      this.rev++
    },
    toggleAllFronts(moduleId) {
      const mod = this.modules.find((m) => m.id === moduleId)
      const doorNames = mod?.pieces.filter((p) => p.type === 'door').map((p) => p.name) || []
      if (!doorNames.length) return
      this.openFronts = toggleAllDoorFronts(this.openFronts, moduleId, doorNames)
      this.rev++
    },
    setPlanView(on) {
      this.planView = !!on
    },
    // Plano 2D: estira el mueble desde un lado. edge 'right' deja quieto el lado
    // izquierdo (x local 0) y 'left' el derecho; el mueble girado se mueve para que
    // el lado fijo no se corra.
    resizeModuleWidth(id, width, edge = 'right') {
      const m = this.modules.find((mm) => mm.id === id)
      if (!m || m.isWall) return
      if (m.locked) { this.lockNoticeSignal++; return }
      width = Math.round(Math.max(100, Math.min(4000, width)))
      if (width === m.parameters.width) return
      const t = resizeFromEdge(m.transform, m.parameters, width, edge)
      m.parameters.width = width
      m.transform.x = Math.round(t.x * 10) / 10
      m.transform.z = Math.round(t.z * 10) / 10
      this.regenerate(m)
    },
    // Plano 2D: largo/ancho del ambiente. Las paredes del borde (módulos) se
    // reubican con la medida nueva y las aberturas quedan dentro de su pared.
    resizeRoom({ length, width }) {
      const env = this.current.environments?.[0]
      if (!env) return
      if (env.locked) { this.lockNoticeSignal++; return }
      if (length) env.dimensions.length = Math.round(Math.max(500, Math.min(20000, length)))
      if (width) env.dimensions.width = Math.round(Math.max(500, Math.min(20000, width)))
      for (const m of this.modules) {
        if (!m.isWall || !['back', 'left', 'right'].includes(m.boundaryWall)) continue
        const t = boundaryWallTransform(m.boundaryWall, env.dimensions)
        Object.assign(m.transform, { x: t.x, z: t.z, rotation_y: t.rotation_y })
        if (m.parameters.width !== t.width) { m.parameters.width = t.width; this.regenerate(m) }
      }
      for (const o of env.openings || []) {
        const len = wallRefExtent(o.wallModuleId || o.wall, env, this.modules).length
        o.width = Math.min(o.width, len)
        o.x = Math.max(0, Math.min(o.x, len - o.width))
      }
      this.rev++
      this.dirty = true
    },
    setViewMode(mode) {
      this.viewMode = mode
      this.rev++
    },
    setTransparentScope(scope) {
      this.transparentScope = scope
      this.rev++
    },
    requestSave() {
      this.saveRequest++
    },
    updatePricing(partial) {
      const cfg = this.current.config
      cfg.pricing ||= { currency: 'Gs', boards: {}, canto: {}, edging_per_m: 0 }
      cfg.pricing.margin ||= { mode: 'factor', factor: 2.5, percent: 100 }
      if (partial.currency) cfg.pricing.currency = partial.currency
      if (partial.boards) Object.assign(cfg.pricing.boards, partial.boards)
      if (partial.canto) Object.assign(cfg.pricing.canto, partial.canto)
      if (partial.edging_per_m !== undefined) cfg.pricing.edging_per_m = partial.edging_per_m
      if (partial.edging) cfg.pricing.edging = { ...(cfg.pricing.edging || {}), ...partial.edging }
      if (partial.margin) Object.assign(cfg.pricing.margin, partial.margin)
      if (partial.hardware) {
        cfg.pricing.hardware ||= {}
        Object.assign(cfg.pricing.hardware, partial.hardware)
      }
      if (partial.sale) {
        cfg.pricing.sale ||= {}
        Object.assign(cfg.pricing.sale, partial.sale)
      }
      this.dirty = true
    },
    // Historial para deshacer/rehacer (Ctrl+Z / Ctrl+Y)
    snapshot() {
      if (this.restoring) return
      if (this.skipSnapshot) { this.skipSnapshot = false; return }
      const snap = JSON.stringify(this.serialize())
      if (this.history[this.histIndex] === snap) return
      this.history = this.history.slice(0, this.histIndex + 1)
      this.history.push(snap)
      if (this.history.length > 30) this.history.shift()
      this.histIndex = this.history.length - 1
    },
    undo() {
      if (this.histIndex > 0) this._restoreHistory(--this.histIndex)
    },
    redo() {
      if (this.histIndex < this.history.length - 1) this._restoreHistory(++this.histIndex)
    },
    _restoreHistory(index) {
      this.restoring = true
      this.loadProject(JSON.parse(this.history[index]), { migrate: false })
      this.restoring = false
      // El autoguardado que dispara este cambio NO debe sacar una foto nueva: si lo
      // hace, corta el historial y "Rehacer" deja de funcionar.
      this.skipSnapshot = true
    },
    // Duplica el módulo TAL CUAL está (medidas, estructura, cantos, pintura, piezas)
    // al lado del original. No se regenera con el motor: se copian sus piezas con
    // ids nuevos, así la copia es idéntica a lo que se ve aunque el motor cambie.
    // También copia qué puertas/cajones estaban abiertos.
    duplicateModule(id) {
      const m = this.modules.find((x) => x.id === id)
      if (!m) return
      const copy = JSON.parse(JSON.stringify(m))
      copy.id = `mod-${++moduleCounter}`
      copy.locked = false // la copia nace desbloqueada para poder acomodarla
      // Pegada al costado (derecho, o izquierdo si ahí hay otro mueble).
      copy.transform = besidePlacement(m, this.modules)
      const stamp = Date.now().toString(36)
      copy.pieces = (copy.pieces || []).map((p, i) => ({
        ...p, id: `p-${stamp}-d${i}-${Math.random().toString(36).slice(2, 8)}`
      }))
      for (const [key, frac] of Object.entries(this.openFronts)) {
        if (key.startsWith(`${m.id}|`)) this.openFronts[`${copy.id}|${key.slice(m.id.length + 1)}`] = frac
      }
      this.current.standalone_modules.push(copy)
      this.selectedModuleId = copy.id
      this.selectedPieceId = null
      this.selectedDetachedPieceId = null
      this.rev++
      this.dirty = true
    },
    removeSelectedPiece() {
      const m = this.selectedModule
      const p = m?.pieces.find((x) => x.id === this.selectedPieceId)
      if (!p) return
      if (m.locked || this.isPieceLocked(m, p.name)) { this.lockNoticeSignal++; return }
      if (p.space_path) {
        this.removeSpaceSplit(m.id, p.space_path)
        return
      }
      // Una puerta o frente de cajón se va con su tirador (y la puerta, con los
      // agujeros de sus bisagras en el lateral: el motor no los genera si no está).
      const gone = [p.name]
      if (p.type === 'door' || p.type === 'drawer_front') {
        const handle = m.pieces.find((x) => x.type === 'handle' && x.name === `Tirador ${p.name}`)
        if (handle) gone.push(handle.name)
      }
      m.structure.removed = [...new Set([...(m.structure.removed || []), ...gone])]
      this.selectedPieceId = null
      this.selectedDetachedPieceId = null
      this.regenerate(m)
      this.snapshot()
    },
    separatePiece(moduleId, pieceId) {
      const mod = this.modules.find((m) => m.id === moduleId)
      const piece = mod?.pieces.find((p) => p.id === pieceId)
      if (!mod || !piece) return null
      if (mod.locked || this.isPieceLocked(mod, piece.name)) { this.lockNoticeSignal++; return null }
      // Limitación conocida: pieceWorldPosition() solo contempla rotation_y —
      // si el módulo está rotado en X/Z (rotateSelected('x'/'z', ...)), la
      // posición/orientación de la pieza separada va a salir mal. Misma
      // limitación que ya tiene el push/pull de paredes (ver PushPullTool.js).
      // No se corrige acá: está fuera del alcance de esta feature y requeriría
      // tocar pieceWorldPosition(), que el spec pide no tocar.
      const world = pieceWorldPosition({
        cx: piece.box.cx, cy: piece.box.cy, cz: piece.box.cz,
        width: mod.parameters.width, depth: mod.parameters.depth,
        transform: mod.transform,
      })
      this.current.detachedPieces ||= []
      const id = `dp-${++detachedPieceCounter}`
      this.current.detachedPieces.push({
        ...JSON.parse(JSON.stringify(piece)),
        id,
        transform: { x: world.x, y: world.y, z: world.z, rotation_y: mod.transform.rotation_y || 0 },
      })
      mod.structure.removed = [...(mod.structure.removed || []), piece.name]
      if (this.selectedPieceId === pieceId) this.selectedPieceId = null
      this.regenerate(mod)
      this.selectDetachedPiece(id)
      this.dirty = true
      return id
    },
    selectDetachedPiece(id) {
      if (!id || !this.groupSelection.detached.includes(id)) this.clearGroupSelection()
      this.selectedModuleId = null
      this.selectedPieceId = null
      this.selectedAccessoryId = null
      this.selectedDrawnSolidId = null
      this.selectedOpeningIndex = null
      this.selectedSpace = null
      this.selectedFloor = false
      this.selectedRefPlan = false
      this.selectedCutId = null
      this.selectedDetachedPieceId = id
      this.rev++
    },
    removeDetachedPiece(id) {
      if (this.detachedPieces.find((p) => p.id === id)?.locked) { this.lockNoticeSignal++; return }
      this.current.detachedPieces = (this.current.detachedPieces || []).filter((p) => p.id !== id)
      if (this.selectedDetachedPieceId === id) this.selectedDetachedPieceId = null
      this.rev++
      this.dirty = true
    },
    setDetachedRotation(id, deg) {
      const p = (this.current.detachedPieces || []).find((d) => d.id === id)
      if (!p) return
      if (p.locked) { this.lockNoticeSignal++; return }
      p.transform.rotation_y = (((Math.round(deg * 10) / 10) % 360) + 360) % 360
      this.rev++
      this.dirty = true
    },
    moveDetachedPiece(id, x, y, z) {
      const p = (this.current.detachedPieces || []).find((d) => d.id === id)
      if (!p) return
      if (p.locked) { this.lockNoticeSignal++; return }
      p.transform.x = x
      p.transform.y = y
      p.transform.z = z
      this.rev++
      this.dirty = true
    },
    updateSelectedParams(partial) {
      const m = this.selectedModule
      if (!m) return
      if (m.locked) {
        // Bloqueado: no cambian sus medidas (sí material/color/textura).
        const { width, height, depth, thickness, ...rest } = partial
        if ([width, height, depth, thickness].some((v) => v !== undefined)) this.lockNoticeSignal++
        partial = rest
        if (!Object.keys(partial).length) return
      }
      // Paredes del ambiente: el largo es el interno (mueve el ambiente) y el
      // espesor de las dibujadas crece hacia afuera (la medida de adentro no cambia).
      const env = this.current.environments?.[0]
      const polyIdx = env?.room_drawn && /^poly:\d+$/.test(m.boundaryWall || '') ? +m.boundaryWall.slice(5) : -1
      if (m.isWall && (polyIdx >= 0 || ['back', 'left', 'right'].includes(m.boundaryWall)) && ('width' in partial || ('depth' in partial && polyIdx >= 0))) {
        const { width, depth, thickness, ...rest } = partial
        if (width !== undefined) this.setWallInnerLength(m.id, width)
        if (depth !== undefined && polyIdx >= 0) this._syncDrawnWalls(env.floor_polygon, { [polyIdx]: Math.max(50, Math.min(400, depth)) })
        else if (depth !== undefined) rest.depth = depth
        partial = rest
        if (!Object.keys(partial).length) return
      }
      // Mueble girado: al cambiar ancho/profundidad, la esquina trasera izquierda
      // (la que va contra la pared) queda quieta. La posición se guarda como la
      // esquina sin girar + giro alrededor del centro, y sin esto el mueble
      // crecía hacia los dos lados y se despegaba de la pared.
      const rot = m.transform.rotation_y || 0
      const anchor = ('width' in partial || 'depth' in partial) && rot % 360 !== 0 && !m.isWall
      const before = anchor ? cornerWorldPosition(m.transform.x, m.transform.z, m.parameters, rot, { cx: 0, cz: 0 }) : null
      Object.assign(m.parameters, partial)
      if (before) {
        const t = moveByCorner(m.parameters, rot, { cx: 0, cz: 0 }, before.x, before.z)
        m.transform.x = Math.round(t.x * 10) / 10
        m.transform.z = Math.round(t.z * 10) / 10
      }
      this.regenerate(m)
    },
    // Panel de la pieza → "Aplicar este canto a…": scope 'fronts' (puertas y
    // frentes de cajón), 'doors' o 'drawers' en todos los muebles del proyecto;
    // 'module' a todo el mueble seleccionado. Se guarda como regla (sobrevive a
    // regenerar) y se borran los cantos a mano de las piezas que cubre; después
    // cada pieza se puede volver a ajustar sola.
    applyBandingScope(scope, cfg) {
      const rule = { canto_id: cfg.canto_id, thickness: cfg.thickness, color: cfg.color, name: cfg.name, profile: cfg.profile || 'flat' }
      const types = scope === 'doors' ? ['door'] : scope === 'drawers' ? ['drawer_front'] : ['door', 'drawer_front']
      const targets = scope === 'module' ? [this.selectedModule].filter(Boolean) : this.modules.filter((m) => !m.isWall)
      for (const m of targets) {
        if (m.locked) continue
        const st = m.structure
        const covers = scope === 'module'
          ? (p) => !!bandingRuleFor(p, { banding_all: {} }) || p.type === 'door' || p.type === 'drawer_front'
          : (p) => types.includes(p.type) && !p.glass
        if (scope !== 'module' && !m.pieces?.some(covers)) continue
        const overrides = { ...(st.banding_overrides || {}) }
        for (const p of m.pieces || []) if (covers(p)) delete overrides[p.name]
        st.banding_overrides = overrides
        if (scope === 'module') Object.assign(st, { banding_all: rule, banding_doors: null, banding_drawer_fronts: null })
        else {
          // sides_mode 'long'/'short': cada puerta/cajón usa SUS lados largos/cortos.
          const sided = { ...rule, sides: cfg.sides?.length ? [...cfg.sides] : [...ALL_SIDES], ...(cfg.sides_mode && cfg.sides_mode !== 'custom' ? { sides_mode: cfg.sides_mode } : {}) }
          if (types.includes('door')) st.banding_doors = sided
          if (types.includes('drawer_front')) st.banding_drawer_fronts = sided
        }
        this.regenerate(m)
      }
      this.rev++
      this.dirty = true
    },
    updateSelectedStructure(partial) {
      const m = this.selectedModule
      if (!m) return
      const { compartment, ...rest } = partial
      Object.assign(m.structure, rest)
      if (compartment) m.structure.compartment = { ...m.structure.compartment, ...compartment }
      this.regenerate(m)
    },
    removeSelected() {
      const idx = this.modules.findIndex((m) => m.id === this.selectedModuleId)
      if (idx < 0) return
      if (this.modules[idx].locked) { this.lockNoticeSignal++; return }
      const removedId = this.modules[idx].id
      this.current.standalone_modules.splice(idx, 1)
      const env = this.current.environments?.[0]
      if (env) {
        const kept = this.selectedOpeningIndex !== null ? env.openings[this.selectedOpeningIndex] : null
        env.openings = removeOpeningsForModule(env.openings || [], removedId)
        this.selectedOpeningIndex = kept && env.openings.includes(kept) ? env.openings.indexOf(kept) : null
      }
      this.selectedModuleId = null
      this.rev++
      this.dirty = true
    },
    selectModule(id) {
      // Tocar un elemento del grupo lo deja como principal sin soltar el grupo;
      // tocar cualquier otra cosa (o el vacío) suelta el grupo.
      if (!id || !this.groupSelection.modules.includes(id)) this.clearGroupSelection()
      if (id !== this.openModuleId) this.openModuleId = null
      this.selectedModuleId = id
      this.selectedPieceId = null
      this.selectedAccessoryId = null
      this.selectedOpeningIndex = null
      this.selectedSpace = null
      this.selectedFloor = false
      this.selectedRefPlan = false
      this.selectedDetachedPieceId = null
      this.rev++
    },
    selectPiece(moduleId, pieceId) {
      // Elegir una pieza (doble clic, navegador, panel) desagrupa su mueble.
      this.openModuleId = pieceId ? moduleId : null
      this.selectedModuleId = moduleId
      this.selectedPieceId = pieceId
      this.selectedAccessoryId = null
      this.selectedOpeningIndex = null
      this.selectedSpace = null
      this.selectedFloor = false
      this.selectedRefPlan = false
      this.selectedDetachedPieceId = null
      this.rev++
    },
    // Desagrupar (abrir) el mueble para elegir y mover sus piezas, o volver a agruparlo.
    openModule(id) {
      this.openModuleId = id || null
      if (id) { this.selectedModuleId = id; this.selectedPieceId = null }
      this.rev++
    },
    closeModule() {
      if (!this.openModuleId) return
      const id = this.openModuleId
      this.openModuleId = null
      if (this.selectedModuleId === id) this.selectedPieceId = null
      this.clearMultiSelect?.()
      this.rev++
    },
    toggleMultiSelect(moduleId, pieceId) {
      const idx = this.multiSelectedPieceIds.findIndex(
        (t) => t.moduleId === moduleId && t.pieceId === pieceId
      )
      if (idx >= 0) this.multiSelectedPieceIds.splice(idx, 1)
      else this.multiSelectedPieceIds.push({ moduleId, pieceId })
      this.rev++
    },
    // --- Bloqueo (candado): lo bloqueado no se mueve, rota, estira ni borra ---
    // kind: 'modules' | 'accessories' | 'detached' | 'solids' | 'floor'
    lockTarget(kind, id) {
      if (kind === 'floor') return this.current.environments?.[0] || null
      const list = { modules: this.modules, accessories: this.accessories, detached: this.detachedPieces, solids: this.drawnSolids }[kind]
      return list?.find((x) => x.id === id) || null
    },
    setLocked(kind, id, locked) {
      const t = this.lockTarget(kind, id)
      if (!t) return
      t.locked = !!locked
      this.rev++
      this.dirty = true
    },
    setClashIds(ids) {
      this.clashIds = [...new Set(ids)]
      this.rev++
    },
    // --- Parámetros del proyecto (engine/Parameters.js) ---
    ensureParameters() {
      if (!Array.isArray(this.current.parameters)) this.current.parameters = DEFAULT_PARAMETERS.map((q) => ({ ...q }))
      return this.current.parameters
    },
    // Recalcula los parámetros y rehace los muebles vinculados. Devuelve cuántos cambiaron.
    applyParameters() {
      const { values } = resolveParameters(this.current.parameters || [])
      let changed = 0
      for (const m of this.modules) {
        const b = m.param_bindings
        if (!b || m.locked) continue
        let regen = false, moved = false
        for (const [field, expr] of Object.entries(b)) {
          const v = bindingValue(expr, values)
          if (v == null) continue
          if (field === 'y') {
            if ((m.transform.y || 0) !== Math.max(0, v)) { m.transform.y = Math.max(0, v); moved = true }
          } else if (v > 0 && m.parameters[field] !== v) {
            m.parameters[field] = v
            regen = true
          }
        }
        if (regen) this.regenerate(m)
        if (regen || moved) changed++
      }
      this.rev++
      this.dirty = true
      return changed
    },
    updateParameter(index, patch) {
      const list = this.ensureParameters()
      const q = list[index]
      if (!q) return 0
      const oldName = q.name
      Object.assign(q, patch)
      // Renombrar: los vínculos de los muebles siguen al nuevo nombre.
      if (patch.name && patch.name !== oldName) {
        const re = new RegExp(`\\b${oldName}\\b`, 'g')
        for (const m of this.modules) {
          for (const [f, e] of Object.entries(m.param_bindings || {})) m.param_bindings[f] = e.replace(re, patch.name)
        }
        for (const o of list) if (o !== q) o.expr = String(o.expr).replace(re, patch.name)
      }
      const n = this.applyParameters()
      this.snapshot()
      return n
    },
    addParameter() {
      const list = this.ensureParameters()
      let i = list.length + 1
      while (list.some((q) => q.name === `param_${i}`)) i++
      list.push({ name: `param_${i}`, expr: '0', note: '' })
      this.dirty = true
    },
    removeParameter(index) {
      const list = this.ensureParameters()
      const [q] = list.splice(index, 1)
      if (q) for (const m of this.modules) {
        for (const [f, e] of Object.entries(m.param_bindings || {})) if (e === q.name) delete m.param_bindings[f]
      }
      this.dirty = true
      this.rev++
    },
    // Vincula (o desvincula con expr vacío) un campo de uno o más muebles a un parámetro/fórmula.
    bindParameter(moduleIds, field, expr) {
      for (const id of moduleIds) {
        const m = this.modules.find((x) => x.id === id)
        if (!m) continue
        m.param_bindings = { ...(m.param_bindings || {}) }
        if (expr) m.param_bindings[field] = expr
        else delete m.param_bindings[field]
      }
      const n = this.applyParameters()
      this.snapshot()
      return n
    },
    // Vincula cada mueble según su tipo (bajos → alto_bajo/prof_bajo, alacenas → …).
    autoBindParameters() {
      this.ensureParameters()
      const names = new Set(this.current.parameters.map((q) => q.name))
      let bound = 0
      for (const m of this.modules) {
        if (m.isWall || m.locked) continue
        let cat = null
        try { cat = getTemplate(m.template_id).category } catch { /* plantilla vieja o propia */ }
        const rule = { ...AUTO_BINDINGS['*'], ...(AUTO_BINDINGS[cat] || {}) }
        const b = { ...(m.param_bindings || {}) }
        let any = false
        for (const [f, n] of Object.entries(rule)) if (names.has(n) && !b[f]) { b[f] = n; any = true }
        if (any) { m.param_bindings = b; bound++ }
      }
      this.applyParameters()
      this.snapshot()
      return bound
    },
    // Ocultar / mostrar en el 3D (Navegador de la Interfaz Pro). Sigue en la lista de
    // cortes y el presupuesto: solo no se dibuja.
    toggleHidden(kind, id) {
      const t = this.lockTarget(kind, id)
      if (!t) return
      t.hidden = !t.hidden
      this.rev++
      this.dirty = true
    },
    toggleLock(kind, id) {
      const t = this.lockTarget(kind, id)
      if (t) this.setLocked(kind, id, !t.locked)
    },
    // Bloquea/desbloquea todo lo seleccionado con el recuadro.
    setGroupLocked(locked) {
      const g = this.groupSelection
      for (const kind of ['modules', 'accessories', 'detached', 'solids']) {
        for (const id of g[kind]) { const t = this.lockTarget(kind, id); if (t) t.locked = !!locked }
      }
      if (g.floor && this.current.environments?.[0]) this.current.environments[0].locked = !!locked
      this.rev++
      this.dirty = true
    },
    // Candado por pieza (lista de Piezas): la pieza no se puede eliminar ni separar.
    isPieceLocked(mod, name) {
      return !!mod?.structure?.locked_pieces?.includes(name)
    },
    togglePieceLock(moduleId, name) {
      const m = this.modules.find((x) => x.id === moduleId)
      if (!m) return
      const set = new Set(m.structure.locked_pieces || [])
      if (set.has(name)) set.delete(name)
      else set.add(name)
      m.structure.locked_pieces = [...set]
      this.rev++
      this.dirty = true
    },
    // --- Selección por recuadro ---
    setGroupSelection(sel, additive = false) {
      const prev = additive ? this.groupSelection : { modules: [], solids: [], accessories: [], detached: [], floor: false }
      const merge = (a, b) => [...new Set([...(a || []), ...(b || [])])]
      const g = {
        modules: merge(prev.modules, sel.modules),
        solids: merge(prev.solids, sel.solids),
        accessories: merge(prev.accessories, sel.accessories),
        detached: merge(prev.detached, sel.detached),
        floor: !!(prev.floor || sel.floor)
      }
      const count = g.modules.length + g.solids.length + g.accessories.length + g.detached.length + (g.floor ? 1 : 0)
      // Un solo elemento: selección normal de ese elemento.
      if (count <= 1) {
        this.groupSelection = { modules: [], solids: [], accessories: [], detached: [], floor: false }
        if (g.modules[0]) this.selectModule(g.modules[0])
        else if (g.accessories[0]) this.selectAccessory(g.accessories[0])
        else if (g.detached[0]) this.selectDetachedPiece(g.detached[0])
        else if (g.solids[0]) { this.selectModule(null); this.selectDrawnSolid(g.solids[0]) }
        else if (g.floor) this.selectFloor()
        else this.selectModule(null)
        return
      }
      this.selectedPieceId = null
      this.selectedAccessoryId = null
      this.selectedDetachedPieceId = null
      // Sin muebles en el grupo, la primera figura lleva las flechas para moverlo.
      this.selectedDrawnSolidId = g.modules.length ? null : (g.solids[0] || null)
      this.selectedOpeningIndex = null
      this.selectedSpace = null
      this.selectedFloor = false
      this.groupSelection = g
      // El primer mueble queda como principal: panel de propiedades y flechas.
      this.selectedModuleId = g.modules[0] || null
      this.rev++
    },
    // Ctrl+clic / modo "Seleccionar varios": suma o saca un elemento del grupo.
    // Si todavía no hay grupo, arranca con lo que ya estaba seleccionado.
    toggleInGroup(kind, id) {
      const g = JSON.parse(JSON.stringify(this.groupSelection))
      if (this.groupCount === 0) {
        if (this.selectedModuleId) g.modules.push(this.selectedModuleId)
        else if (this.selectedAccessoryId) g.accessories.push(this.selectedAccessoryId)
        else if (this.selectedDetachedPieceId) g.detached.push(this.selectedDetachedPieceId)
        else if (this.selectedDrawnSolidId) g.solids.push(this.selectedDrawnSolidId)
      }
      const list = g[kind]
      const i = list.indexOf(id)
      if (i >= 0) list.splice(i, 1)
      else list.push(id)
      this.setGroupSelection(g)
    },
    setMultiSelectMode(on) {
      this.multiSelectMode = !!on
      this.rev++
    },
    clearGroupSelection() {
      const g = this.groupSelection
      if (!(g.modules.length || g.solids.length || g.accessories.length || g.detached.length || g.floor)) return
      this.groupSelection = { modules: [], solids: [], accessories: [], detached: [], floor: false }
      this.rev++
    },
    // Posiciones de partida del grupo (al empezar a arrastrar).
    groupSnapshot() {
      const g = this.groupSelection
      return {
        modules: g.modules.map((id) => this.modules.find((m) => m.id === id)).filter(Boolean)
          .map((m) => ({ id: m.id, x: m.transform.x, y: m.transform.y || 0, z: m.transform.z })),
        accessories: g.accessories.map((id) => this.accessories.find((a) => a.id === id)).filter(Boolean)
          .map((a) => ({ id: a.id, x: a.transform.x, y: a.transform.y || 0, z: a.transform.z })),
        detached: g.detached.map((id) => this.detachedPieces.find((p) => p.id === id)).filter(Boolean)
          .map((p) => ({ id: p.id, x: p.transform.x, y: p.transform.y || 0, z: p.transform.z })),
        solids: g.solids.map((id) => this.drawnSolids.find((s) => s.id === id)).filter(Boolean)
          .map((s) => ({ id: s.id, origin: [...s.plane.origin] }))
      }
    },
    // Mueve todo el grupo (dx,dy,dz en mm) respecto de la foto de partida.
    moveGroupBy(snap, dx, dy, dz) {
      // Paredes sólidas: el grupo entero frena cuando el primero llega a una pared
      // (las paredes que van en el grupo se mueven con él, no frenan).
      const inGroup = new Set(snap.modules.map((o) => o.id))
      const walls = this.modules.filter((w) => w.isWall && !inGroup.has(w.id))
      for (const o of snap.modules) {
        const m = this.modules.find((mm) => mm.id === o.id)
        if (!m || m.locked || m.isWall) continue
        const r = blockByWalls(walls, m.parameters, m.transform.rotation_y || 0, Math.max(o.y + dy, 0), m.transform, { x: o.x + dx, z: o.z + dz })
        const ax = r.x - o.x, az = r.z - o.z
        if (Math.abs(ax) < Math.abs(dx)) dx = ax
        if (Math.abs(az) < Math.abs(dz)) dz = az
      }
      for (const o of snap.modules) {
        const m = this.modules.find((mm) => mm.id === o.id)
        if (!m || m.locked) continue
        m.transform.x = Math.round(o.x + dx)
        m.transform.y = Math.round(Math.max(o.y + dy, 0))
        m.transform.z = Math.round(o.z + dz)
      }
      for (const o of snap.accessories) {
        const a = this.accessories.find((x) => x.id === o.id)
        if (a && !a.locked) Object.assign(a.transform, { x: Math.round(o.x + dx), y: Math.round(Math.max(o.y + dy, 0)), z: Math.round(o.z + dz) })
      }
      for (const o of snap.detached) {
        const p = this.detachedPieces.find((x) => x.id === o.id)
        if (p && !p.locked) Object.assign(p.transform, { x: Math.round(o.x + dx), y: Math.round(Math.max(o.y + dy, 0)), z: Math.round(o.z + dz) })
      }
      for (const o of snap.solids) {
        const s = this.drawnSolids.find((x) => x.id === o.id)
        if (s && !s.locked) s.plane = { ...s.plane, origin: [Math.round(o.origin[0] + dx), Math.round(o.origin[1] + dy), Math.round(o.origin[2] + dz)] }
      }
      this.rev++
      this.dirty = true
    },
    // Borra todos los elementos del grupo.
    removeGroup() {
      const g = this.groupSelection
      const lockedIds = new Set([
        ...this.modules.filter((m) => m.locked).map((m) => m.id),
        ...this.accessories.filter((a) => a.locked).map((a) => a.id),
        ...this.detachedPieces.filter((p) => p.locked).map((p) => p.id),
        ...this.drawnSolids.filter((x) => x.locked).map((x) => x.id)
      ])
      if ([...g.modules, ...g.accessories, ...g.detached, ...g.solids].some((id) => lockedIds.has(id))) this.lockNoticeSignal++
      const mods = new Set(g.modules.filter((id) => !lockedIds.has(id)))
      g.accessories = g.accessories.filter((id) => !lockedIds.has(id))
      g.detached = g.detached.filter((id) => !lockedIds.has(id))
      g.solids = g.solids.filter((id) => !lockedIds.has(id))
      this.current.standalone_modules = this.current.standalone_modules.filter((m) => !mods.has(m.id))
      // Mismo limpieza que removeSelected: las aberturas atadas a esos módulos.
      const env = this.current.environments?.[0]
      if (env) {
        for (const id of mods) env.openings = removeOpeningsForModule(env.openings || [], id)
        this.selectedOpeningIndex = null
      }
      this.current.accessories = (this.current.accessories || []).filter((a) => !g.accessories.includes(a.id))
      this.current.detachedPieces = (this.current.detachedPieces || []).filter((p) => !g.detached.includes(p.id))
      this.current.drawnSolids = (this.current.drawnSolids || []).filter((s) => !g.solids.includes(s.id))
      this.groupSelection = { modules: [], solids: [], accessories: [], detached: [], floor: false }
      this.selectedModuleId = null
      this.selectedPieceId = null
      this.rev++
      this.dirty = true
    },
    clearMultiSelect() {
      if (!this.multiSelectedPieceIds.length) return
      this.multiSelectedPieceIds = []
      this.rev++
    },
    // Selección múltiple (Fase 5): aplica el mismo % de una esquina a todas
    // las piezas del grupo, que pueden pertenecer a distintos módulos (varios
    // paneles en fila para un mostrador curvo). Resuelve moduleId/pieceId →
    // nombre de pieza ANTES de escribir nada, porque regenerate() reasigna
    // los ids de las piezas del módulo que toca — aplicar y recién después
    // resolver por id se rompería a mitad de camino. Al final vuelve a
    // resolver los ids del grupo por nombre para que la selección visual
    // siga apuntando a las piezas correctas tras la regeneración.
    applyCornerRadiusToMultiSelection(cornerKey, value) {
      const targets = this.multiSelectedPieceIds
        .map(({ moduleId, pieceId }) => {
          const mod = this.modules.find((m) => m.id === moduleId)
          const piece = mod?.pieces.find((p) => p.id === pieceId)
          return piece ? { mod, pieceName: piece.name } : null
        })
        .filter(Boolean)
      if (!targets.length) return

      const byModule = new Map()
      for (const { mod, pieceName } of targets) {
        if (!byModule.has(mod)) byModule.set(mod, [])
        byModule.get(mod).push(pieceName)
      }
      for (const [mod, pieceNames] of byModule) {
        const overrides = applyCornerRadiusToOverrides(
          mod.structure.shape_overrides || {},
          pieceNames,
          cornerKey,
          value
        )
        Object.assign(mod.structure, { shape_overrides: overrides })
        this.regenerate(mod)
      }

      this.multiSelectedPieceIds = targets
        .map(({ mod, pieceName }) => ({
          moduleId: mod.id,
          pieceId: mod.pieces.find((p) => p.name === pieceName)?.id
        }))
        .filter((t) => t.pieceId)
    },
    addExtra(item, qty) {
      this.current.extras.push({
        id: `extra-${Date.now()}`,
        code: item.code,
        name: item.name,
        unit: item.unit || 'unidad',
        qty: Math.max(1, Math.round(qty))
      })
      this.rev++
      this.dirty = true
    },
    updateExtraQty(id, qty) {
      const extra = this.current.extras.find((e) => e.id === id)
      if (!extra) return
      extra.qty = Math.max(1, Math.round(qty))
      this.rev++
      this.dirty = true
    },
    removeExtra(id) {
      this.current.extras = this.current.extras.filter((e) => e.id !== id)
      this.rev++
      this.dirty = true
    },
    // Borra los precios de venta manuales por ítem (sino quedan pisando el
    // cálculo automático del margen y el total final no cierra).
    resetManualPrices() {
      const cfg = this.current.config
      if (cfg.pricing) cfg.pricing.sale = {}
      this.dirty = true
    },
    // Excluye/incluye una fila del presupuesto (corte, ferretería, canto) sin
    // borrar la pieza del diseño 3D — solo evita que se pida/exporte ese ítem.
    toggleBomExclusion(key) {
      const cfg = this.current.config
      cfg.excluded_bom_keys ||= []
      const idx = cfg.excluded_bom_keys.indexOf(key)
      if (idx >= 0) cfg.excluded_bom_keys.splice(idx, 1)
      else cfg.excluded_bom_keys.push(key)
      this.rev++
      this.dirty = true
    },
    toggleExploded() {
      // Con un módulo seleccionado explota solo ese; sin selección, todos
      if (!this.exploded) this.explodeTarget = this.selectedModuleId
      this.exploded = !this.exploded
    },
    createEnvironment() {
      // Las paredes de borde se recrean desde cero: si quedaban de un ambiente
      // anterior (doble click en "Crear ambiente", plano 2D…) se duplicaban.
      this.current.standalone_modules = this.current.standalone_modules.filter((m) => !(m.isWall && m.boundaryWall))
      this.current.environments = [{
        id: 'env-1', name: 'Ambiente',
        dimensions: { length: 4000, width: 3000, height: 2600 },
        walls: { back: true, left: true, right: true },
        colors: { wall: '#f0f1f2', floor: '#e7e8ea' },
        floor: { opacity: 100 },
        openings: [],
        walls_migrated: true
      }]
      for (const key of ['back', 'left', 'right']) {
        this.createBoundaryWallModule(key)
      }
      this.rev++
      this.dirty = true
      // Ambiente nuevo: el visor lo encuadra de frente (cara frontal, todo el
      // ambiente a la vista), no en el rincón donde había quedado la cámara.
      this.viewResetSignal++
    },
    createBoundaryWallModule(wallKey) {
      const env = this.current.environments?.[0]
      if (!env) return null
      const template = getTemplate('pared_simple')
      const { x, y, z, rotation_y, width, height, depth } = boundaryWallTransform(wallKey, env.dimensions)
      this.current.config ||= { default_thickness: 18, default_material_id: 'MEL-BLA-18', clearances: { ...DEFAULT_CLEARANCES } }
      const parameters = {
        width, height, depth, thickness: depth,
        material_id: this.current.config.default_material_id,
        custom_color: env.colors?.wall || null
      }
      const { pieces, compartments } = generateModule(template, parameters, this.current.config.clearances, this.cantosMap())
      const module = {
        id: `mod-${++moduleCounter}`,
        template_id: template.id,
        name: { back: 'Pared fondo', left: 'Pared izquierda', right: 'Pared derecha' }[wallKey],
        structure: { ...JSON.parse(JSON.stringify(template.structure)), fronts_v2: true, backs_v2: true, drawers_v2: true, gaps_v2: true, legs_v2: true, backs_v3: true },
        transform: { x, y, z, rotation_y },
        parameters,
        pieces,
        compartments,
        isWall: true,
        boundaryWall: wallKey
      }
      this.current.standalone_modules.push(module)
      return module
    },
    // Convierte SOLO la pared `wallKey` a módulo. Idempotente (no duplica si ya
    // existe). Migra las aberturas de esa pared a wallModuleId. walls_migrated
    // pasa a ser derivado: true sii todas las paredes presentes ya son módulo.
    convertWallToModule(wallKey) {
      const env = this.current.environments?.[0]
      if (!env || !env.walls?.[wallKey]) return null
      if (this.current.standalone_modules.some((m) => m.boundaryWall === wallKey)) return null
      const mod = this.createBoundaryWallModule(wallKey)
      if (mod) {
        ;(env.openings || []).forEach((o) => {
          if (!o.wallModuleId && o.wall === wallKey) { o.wallModuleId = mod.id; o.wall = null }
        })
      }
      env.walls_migrated = ['back', 'left', 'right'].every(
        (k) => !env.walls?.[k] || this.current.standalone_modules.some((m) => m.boundaryWall === k)
      )
      this.rev++
      this.dirty = true
      return mod
    },
    convertWallsToModules() {
      const env = this.current.environments?.[0]
      if (!env || env.walls_migrated) return
      for (const key of ['back', 'left', 'right']) this.convertWallToModule(key)
    },
    removeEnvironment() {
      // Los módulos-pared del borde (creados por la conversión) se van con el
      // ambiente: si no, quedan huérfanos y al recrear el ambiente se duplican.
      // Las paredes agregadas a mano desde la biblioteca (sin boundaryWall) quedan.
      const boundaryIds = this.current.standalone_modules.filter((m) => m.boundaryWall).map((m) => m.id)
      this.current.standalone_modules = this.current.standalone_modules.filter((m) => !m.boundaryWall)
      if (boundaryIds.length && this.selectedModuleId && boundaryIds.includes(this.selectedModuleId)) {
        this.selectedModuleId = null
      }
      // No hace falta borrar aberturas: environments = [] se lleva el array openings entero.
      this.current.environments = []
      this.selectedFloor = false
      this.rev++
      this.dirty = true
    },
    updateEnvironment({ dimensions, walls, colors }) {
      if (dimensions && this.current.environments?.[0]?.locked) {
        this.lockNoticeSignal++ // ambiente bloqueado: la medida no cambia
        dimensions = undefined
      }
      const env = this.current.environments[0]
      if (!env) return
      if (dimensions) Object.assign(env.dimensions, dimensions)
      if (walls) Object.assign(env.walls, walls)
      if (colors) env.colors = { ...env.colors, ...colors }
      this.rev++
      this.dirty = true
    },
    updateOpening(index, partial) {
      const opening = this.current.environments[0]?.openings[index]
      if (!opening) return
      Object.assign(opening, partial)
      this.rev++
      this.dirty = true
    },
    addOpening(opening) {
      this.current.environments[0]?.openings.push(opening)
      this.rev++
      this.dirty = true
    },
    // Biblioteca → Aberturas: puerta/ventana en la pared elegida (at.wallRef), o en
    // la pared seleccionada, o en la del fondo; centrada si no se dice dónde.
    addOpeningItem(item, at = {}) {
      if (!this.current.environments?.[0]) this.createEnvironment()
      const env = this.current.environments[0]
      env.openings ||= []
      const sel = this.selectedModule
      const wallMods = this.modules.filter((m) => m.isWall)
      let ref = at.wallRef || (sel?.isWall ? sel.id : null)
      if (!ref) ref = (wallMods.find((m) => m.boundaryWall === 'back') || wallMods[0])?.id || 'back'
      const isMod = wallMods.some((m) => m.id === ref)
      const ext = wallRefExtent(ref, env, this.modules)
      const o = JSON.parse(JSON.stringify(item.opening))
      o.width = Math.min(o.width, ext.length)
      o.height = Math.min(o.height, ext.height)
      o.sill = Math.max(0, Math.min(o.sill || 0, ext.height - o.height))
      const x = at.x != null ? at.x - o.width / 2 : (ext.length - o.width) / 2
      o.x = Math.round(Math.max(0, Math.min(x, ext.length - o.width)))
      o.name = item.name
      o.wall = isMod ? null : ref
      o.wallModuleId = isMod ? ref : null
      env.openings.push(o)
      this.selectOpening(env.openings.length - 1)
      this.dirty = true
      return o
    },
    removeOpening(index) {
      this.current.environments[0]?.openings.splice(index, 1)
      if (this.selectedOpeningIndex === index) this.selectedOpeningIndex = null
      else if (this.selectedOpeningIndex > index) this.selectedOpeningIndex--
      this.rev++
      this.dirty = true
    },
    updateCeiling(partial) {
      const env = this.current.environments?.[0]
      if (!env) return
      env.ceiling ||= { enabled: false, offsetMm: 0, opacity: 100, color: '#e8e8e8' }
      Object.assign(env.ceiling, partial)
      this.rev++
      this.dirty = true
    },
    setRoof(roof) {
      const env = this.current.environments?.[0]
      if (!env) return
      env.roof = roof
      this.rev++
      this.dirty = true
    },
    setRoofView({ show }) {
      this.current.roofView = { show: !!show }
      this.rev++
      this.dirty = true
    },
    setName(name) {
      this.current.metadata.name = name
      this.dirty = true
    },
    // Cliente asignado al proyecto (uuid de app/models/client.py, o null si
    // ninguno) — se guarda junto al resto del proyecto, no hace falta un save
    // aparte: el próximo saveToCloud() (manual o autosave) lo sube.
    setClientId(clientId) {
      this.current.metadata.client_id = clientId || null
      this.dirty = true
    },
    // Observaciones que se imprimen en el PDF/Excel exportado (por proyecto)
    setExportNotes(notes) {
      this.current.metadata.export_notes = notes || ''
      this.dirty = true
    },
    // Árbol completo serializable (spec §4.2)
    serialize() {
      return JSON.parse(JSON.stringify({ ...this.current, standalone_modules: this.modules }))
    },
    // migrate (por defecto sí): completa campos nuevos y regenera las piezas con el motor actual
    // para que los proyectos viejos puedan usar todas las opciones nuevas. Deshacer/rehacer lo
    // saltea: restaura fielmente un estado que ya pasó por la migración.
    loadProject(tree, { migrate = true } = {}) {
      this.current = tree
      // Abrir un proyecto (no deshacer/rehacer, que pasan migrate:false) → vista de frente.
      if (migrate) this.viewResetSignal++
      this.groupSelection = { modules: [], solids: [], accessories: [], detached: [], floor: false }
      this.current.standalone_modules ||= []
      this.current.accessories ||= []
      this.current.extras ||= []
      this.current.config ||= { default_thickness: 18, default_material_id: 'MEL-BLA-18', clearances: { ...DEFAULT_CLEARANCES } }
      if (migrate) migrateModules(this.current.standalone_modules, this.current.config.clearances, this.cantosMap())
      this.current.config.pricing ||= { currency: 'Gs', boards: {}, canto: {}, edging_per_m: 0, margin: { mode: 'factor', factor: 2.5, percent: 100 } }
      const maxNum = this.current.standalone_modules
        .map((m) => parseInt(String(m.id).replace('mod-', ''), 10) || 0)
        .reduce((a, b) => Math.max(a, b), 0)
      moduleCounter = Math.max(moduleCounter, maxNum)
      const maxSol = (this.current.drawnSolids || [])
        .map((s) => parseInt(String(s.id).replace('sol-', ''), 10) || 0)
        .reduce((a, b) => Math.max(a, b), 0)
      drawnSolidCounter = Math.max(drawnSolidCounter, maxSol)
      const maxCut = (this.current.cuts || [])
        .map((c) => parseInt(String(c.id).replace('cut-', ''), 10) || 0)
        .reduce((a, b) => Math.max(a, b), 0)
      cutCounter = Math.max(cutCounter, maxCut)
      const maxDetached = (this.current.detachedPieces || [])
        .map((d) => parseInt(String(d.id).replace('dp-', ''), 10) || 0)
        .reduce((a, b) => Math.max(a, b), 0)
      detachedPieceCounter = Math.max(detachedPieceCounter, maxDetached)
      this.selectedModuleId = null
      this.selectedPieceId = null
      this.multiSelectedPieceIds = []
      // Selecciones que apuntan a ids del árbol viejo: si no se limpian, el
      // inspector del corte/sólido queda abierto sobre un id inexistente.
      this.selectedCutId = null
      this.selectedDrawnSolidId = null
      this.selectedDetachedPieceId = null
      this.rev++
      this.dirty = false
      // Proyecto creado por una IA (POST /ai/projects/kitchen): trae la receta y se
      // arma acá, con el motor de siempre. Queda como cambio sin guardar → se sube.
      const pending = this.current.pending_design_spec || this.current.pending_kitchen_spec
      if (migrate && pending) {
        const spec = this.current.pending_kitchen_spec ? { type: 'kitchen', ...pending } : pending
        delete this.current.pending_design_spec
        delete this.current.pending_kitchen_spec
        const name = this.current.metadata?.name
        this.applyKitchenPlan(planRoom(spec))
        if (name) this.current.metadata.name = name
      }
    },
    // Si el catálogo (tapacantos propios) terminó de cargar DESPUÉS de abrir el
    // proyecto, se regeneran las piezas para que tomen esos cantos.
    refreshPiecesFromCatalog() {
      migrateModules(this.current.standalone_modules, this.current.config.clearances, this.cantosMap())
      this.rev++
    },
    // Un guardado a la vez (en orden): dos guardados simultáneos de un proyecto
    // nuevo crearían dos proyectos en la nube (dos POST sin remote_id).
    saveToCloud() {
      saveChain = saveChain.catch(() => {}).then(() => this._saveToCloud())
      return saveChain
    },
    async _saveToCloud() {
      const auth = useAuthStore()
      const headers = { Authorization: `Bearer ${auth.accessToken}` }
      const tree = this.serialize()
      const payload = { name: this.current.metadata.name, data: tree, client_id: this.current.metadata.client_id || null }
      if (this.current.metadata.remote_id) {
        await axios.put(`/api/v1/projects/${this.current.metadata.remote_id}`, payload, { headers })
      } else {
        const { data } = await axios.post('/api/v1/projects/', payload, { headers })
        this.current.metadata.remote_id = data.id
      }
      this.dirty = false
    },
    async loadFromCloud(projectId) {
      const auth = useAuthStore()
      const { data } = await axios.get(`/api/v1/projects/${projectId}`, {
        headers: { Authorization: `Bearer ${auth.accessToken}` }
      })
      const tree = data.data
      tree.metadata ||= {}
      tree.metadata.remote_id = data.id
      tree.metadata.name = data.name
      tree.metadata.client_id = data.client_id || null
      this.loadProject(tree)
    }
  }
})
