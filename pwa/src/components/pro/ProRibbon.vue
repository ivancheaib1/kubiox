<!-- Interfaz Pro: barra de menús de texto (como IngeTrazo / SketchUp): Archivo,
     Edición, Diseño, Herramientas… Cada menú se despliega ENCIMA del visor (no
     empuja nada, así el 3D no salta al abrir/cerrar). Ítems con ícono chico,
     nombre y atajo; los que tienen ▸ abren un submenú. Con un menú abierto,
     pasar el mouse por otro lo abre (como en un programa de escritorio).
     Cada ítem llama a una función que ya existe en el editor; lo que abre un
     modal de DesignerView sale como evento `action` (export, importPlan,
     importModel, measure, design, crm, sendOrder, params, interf, export3d, csv). -->
<template>
  <div class="pro-ribbon">
    <div class="pr-tabs">
      <div class="pr-left"><slot name="left" /></div>
      <div ref="menubar" class="pr-tablist" role="menubar" aria-label="Menús">
        <button v-for="m in MENUS" :key="m.id" role="menuitem" class="pr-tab" :class="{ on: open === m.id }"
          aria-haspopup="menu" :aria-expanded="open === m.id" @click="toggleMenu(m.id, $event.currentTarget)"
          @pointerenter="open && open !== m.id && toggleMenu(m.id, $event.currentTarget)">{{ m.label }}</button>
      </div>
      <div class="pr-right"><slot name="right" /></div>
    </div>
    <div v-if="open" ref="drop" class="pr-drop" role="menu" :aria-label="MENUS.find((m) => m.id === open)?.label"
      :style="{ left: dropPos.x + 'px', top: dropPos.y + 'px' }">
      <template v-for="(g, gi) in groups" :key="g.label">
        <div v-if="gi" class="pr-dsep" role="separator"></div>
        <button v-for="b in g.buttons" :key="b.label" class="pr-item" role="menuitem" :class="{ on: b.on, open: sub?.label === b.label }"
          :disabled="b.disabled" :title="b.title || ''" :aria-haspopup="b.sub ? 'menu' : undefined"
          @click="pick(b, $event.currentTarget)" @pointerenter="hoverItem(b, $event.currentTarget)">
          <span class="pr-ico" aria-hidden="true">
            <svg v-if="b.icon" width="16" height="16" viewBox="0 0 24 24" fill="none" :style="{ stroke: b.color || 'currentColor' }" stroke-width="1.8"
              stroke-linecap="round" stroke-linejoin="round"><path :d="PRO_ICONS[b.icon]" /></svg>
          </span>
          <span class="pr-lbl">{{ b.label }}</span>
          <span v-if="b.on && !b.icon" class="pr-check" aria-hidden="true">✓</span>
          <span class="pr-key">{{ b.sub ? '▸' : (b.key || '') }}</span>
        </button>
      </template>
    </div>
    <div v-if="open && sub" class="pr-drop pr-sub" role="menu" :aria-label="sub.label" :style="{ left: sub.x + 'px', top: sub.y + 'px' }">
      <button v-for="b in sub.items" :key="b.label" class="pr-item" role="menuitem" :class="{ on: b.on }" :disabled="b.disabled" :title="b.title || ''"
        @click="pick(b)">
        <span class="pr-ico" aria-hidden="true">
          <svg v-if="b.icon" width="16" height="16" viewBox="0 0 24 24" fill="none" :style="{ stroke: b.color || 'currentColor' }" stroke-width="1.8"
            stroke-linecap="round" stroke-linejoin="round"><path :d="PRO_ICONS[b.icon]" /></svg>
          <template v-else-if="b.on">✓</template>
        </span>
        <span class="pr-lbl">{{ b.label }}</span>
        <span class="pr-key">{{ b.key || '' }}</span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useProjectStore } from '../../stores/project'
import { useSettingsStore } from '../../stores/settings'
import { getViewerApi } from '../viewer/viewerApi.js'
import { PRO_ICONS } from './proIcons.js'
import { shortcutLabel } from './toolHelp.js'
import { OPS, OP_LABELS } from '../../engine/solidTools.js'
import { useTutorialBox } from '../../composables/useTutorialBox'

const emit = defineEmits(['action'])
const props = defineProps({ canInstall: Boolean, crm: Boolean })
const project = useProjectStore()
const settings = useSettingsStore()
const tutorial = useTutorialBox()

const MENUS = [
  { id: 'archivo', label: 'Archivo' }, { id: 'edicion', label: 'Edición' }, { id: 'diseno', label: 'Diseño' },
  { id: 'herramientas', label: 'Herramientas' }, { id: 'ambiente', label: 'Ambiente' }, { id: 'piezas', label: 'Piezas' },
  { id: 'mecanizado', label: 'Mecanizado' }, { id: 'ver', label: 'Ver' }, { id: 'exportar', label: 'Exportar' }, { id: 'ayuda', label: 'Ayuda' }
]

// --- Abrir / cerrar ---
const open = ref(null)
const dropPos = ref({ x: 0, y: 0 })
const sub = ref(null) // { label, items, x, y }
const menubar = ref(null)
const drop = ref(null)
function toggleMenu(id, el) {
  sub.value = null
  if (open.value === id) { open.value = null; return }
  const r = el.getBoundingClientRect()
  dropPos.value = { x: Math.max(4, Math.min(r.left, window.innerWidth - 270)), y: r.bottom }
  open.value = id
}
function close() { open.value = null; sub.value = null }
function hoverItem(b, el) {
  if (!b.sub) { sub.value = null; return }
  const r = el.getBoundingClientRect()
  const W = 230
  const x = r.right + W > window.innerWidth ? r.left - W : r.right
  sub.value = { label: b.label, items: b.sub, x: Math.max(4, x), y: Math.max(4, Math.min(r.top - 4, window.innerHeight - 40 - b.sub.length * 30)) }
}
function pick(b, el) {
  if (b.disabled) return
  if (b.sub) { hoverItem(b, el); return } // con el dedo: tocar abre el submenú
  close()
  b.run()
}
function onDocDown(e) {
  if (!open.value) return
  if (menubar.value?.contains(e.target) || e.target.closest?.('.pr-drop')) return
  close()
}
function onKey(e) { if (e.key === 'Escape' && open.value) { e.stopPropagation(); close() } }
onMounted(() => { document.addEventListener('pointerdown', onDocDown, true); window.addEventListener('keydown', onKey, true) })
onBeforeUnmount(() => { document.removeEventListener('pointerdown', onDocDown, true); window.removeEventListener('keydown', onKey, true) })

// --- Ítems ---
const BLUE = 'var(--pro-ico-blue)', YELLOW = 'var(--pro-ico-yellow)', RED = 'var(--pro-ico-red)', GREEN = 'var(--pro-ico-green)'
const CATS = ['Cocina inferior', 'Cocina superior', 'Cocina torres', 'Islas de cocina', 'Cajoneros', 'Placares', 'Dormitorio', 'Living', 'Oficina', 'Mesas', 'Puertas', 'Zócalos', 'Accesorios']
const key = (id) => shortcutLabel(settings.shortcuts, id)
const tool = (id, label, icon, extra = {}) => ({ label, icon, key: key(id || 'select'), on: project.tool === id, run: () => project.setTool(project.tool === id && id ? null : id), ...extra })
const draw = (mode, label, icon) => ({
  label, icon, key: mode === 'line' ? key('draw:line') : '', on: project.tool === 'sketch' && project.sketchMode === mode,
  run: () => { if (project.tool !== 'sketch') project.setTool('sketch'); project.setSketchMode(mode) }
})
const act = (label, icon, fn, extra = {}) => ({ label, icon, run: fn, ...extra })
const radio = (label, on, fn, extra = {}) => ({ label, on, run: fn, ...extra })
const lib = (label, icon, cat) => act(label, icon, () => project.openGallery(cat), { color: BLUE, title: `${label}: elegilo en la biblioteca` })
const panel = (label, icon, k) => act(label, icon, () => project.togglePanel(k), { on: !!project.openPanels[k] })
const ev = (label, icon, name, extra = {}) => act(label, icon, () => emit('action', name), extra)
const hasModule = computed(() => !!project.selectedModuleId)
const anySelected = computed(() => !!(project.selectedModuleId || project.selectedDrawnSolidId || project.selectedAccessoryId ||
  project.selectedDetachedPieceId || project.selectedCutId || project.selectedOpeningIndex !== null || project.selectedGuideId))
const erase = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
const solids = computed(() => project.groupSelection.solids)
function transparent(scope) {
  const already = project.viewMode === 'wire' && project.transparentScope === scope
  project.setTransparentScope(scope)
  project.setViewMode(already ? 'solid' : 'wire')
}
function openFronts(scope) {
  if (project.openScope !== scope) { project.setOpenScope(scope); project.setAllOpen(true) } else project.setAllOpen(!project.frontsOpenInScope)
}

const groups = computed(() => {
  const T = {
    archivo: [
      { label: 'Proyecto', buttons: [ev('Nuevo proyecto…', 'project', 'newProject', { color: BLUE, key: 'Ctrl+N' }), ev('Abrir proyecto…', 'folder', 'route:/proyectos', { key: 'Ctrl+O' }),
        ev('Mis proyectos', 'folder', 'route:/proyectos')] },
      { label: 'Guardar', buttons: [ev('Guardar', 'save', 'save', { key: 'Ctrl+S' }), ev('Guardar como…', 'save', 'saveAs', { key: 'Ctrl+Mayús+S' }),
        ev('Cliente del proyecto…', 'users', 'client')] },
      { label: 'Importar', buttons: [ev('Importar plano…', 'plan', 'importPlan'), ev('Importar modelo 3D (.skp, .glb, .obj)…', 'model', 'importModel'), ev('Medir con cámara…', 'camera', 'measure')] },
      { label: 'Compartir', buttons: [ev('PDF / Excel…', 'pdf', 'export'), ev('Enviar pedido al proveedor…', 'send', 'sendOrder', { color: GREEN }), ...(props.crm ? [ev('CRM…', 'crm', 'crm')] : [])] },
      { label: 'Cuenta', buttons: [ev('Clientes', 'users', 'route:/clientes'), ev('Materiales y precios', 'budget', 'route:/precios')] },
      { label: 'Borrar', buttons: [ev('Eliminar proyecto…', 'trash', 'deleteProject', { color: RED, title: 'Borrar este proyecto de tu cuenta' })] }
    ],
    edicion: [
      { label: 'Historial', buttons: [act('Deshacer', 'undo', () => project.undo(), { disabled: !project.canUndo, key: key('undo') }),
        act('Rehacer', 'redo', () => project.redo(), { disabled: !project.canRedo, key: key('redo') })] },
      { label: 'Elegidos', buttons: [act('Seleccionar varios', 'multi', () => { project.setTool(null); project.setMultiSelectMode(!project.multiSelectMode) }, { on: project.multiSelectMode, key: 'Ctrl+clic' }),
        act('Duplicar', 'copy', () => (project.selectedModuleId ? project.duplicateModule(project.selectedModuleId) : project.duplicateDrawnSolid(project.selectedDrawnSolidId)),
          { disabled: !project.selectedModuleId && !project.selectedDrawnSolidId }),
        act('Borrar', 'eraser', erase, { disabled: !anySelected.value, key: key('erase'), color: RED })] },
      { label: 'Guías', buttons: [act('Borrar las guías del Metro', 'trash', () => project.clearGuides(), { disabled: !project.guides.length })] }
    ],
    diseno: [
      { label: 'Crear', buttons: [lib('Biblioteca completa…', 'library', null), lib('Bajo mesada', 'cabinet', 'Cocina inferior'), lib('Alacena', 'wall', 'Cocina superior'),
        lib('Torre', 'tall', 'Cocina torres'), lib('Placard', 'wardrobe', 'Placares'), lib('Zócalo', 'plinth', 'Zócalos'),
        { label: 'Más categorías', icon: 'library', sub: CATS.map((c) => ({ label: c, run: () => project.openGallery(c) })) }] },
      { label: 'Frentes', buttons: [act(project.frontsOpenInScope ? 'Cerrar puertas y cajones' : 'Abrir puertas y cajones', 'door', () => project.setAllOpen(!project.frontsOpenInScope)),
        act('Vista explotada', 'explode', () => project.toggleExploded(), { on: project.exploded })] },
      { label: 'Configurar', buttons: [ev('Parámetros del proyecto…', 'fx', 'params', { color: YELLOW, title: 'Alto de bajos, profundidades…' }),
        ev('Interferencias', 'interf', 'interf', { color: RED, title: 'Muebles y piezas que se chocan' })] },
      { label: 'Insertar', buttons: [lib('Accesorio', 'accessory', 'Accesorios'), act('Pieza suelta', 'piece', () => project.addCustomPiece(), { color: BLUE })] }
    ],
    herramientas: [
      { label: 'Selección', buttons: [tool(null, 'Seleccionar', 'select'), act('Borrar', 'eraser', erase, { disabled: !anySelected.value, key: key('erase'), color: RED }), tool('paint', 'Pintar', 'paint')] },
      { label: 'Edición', buttons: [tool('move', 'Mover', 'move'), tool('rotate', 'Rotar', 'rotate'), tool('push', 'Empujar / Tirar', 'pushpull')] },
      { label: 'Dibujo', buttons: [{ label: 'Dibujo', icon: 'line', sub: [draw('line', 'Línea', 'line'), draw('rect', 'Rectángulo', 'rect'), draw('circle', 'Círculo', 'circle'),
        draw('arc', 'Arco', 'arc'), draw('polygon', 'Polígono', 'polygon')] }] },
      { label: 'Construcción', buttons: [tool('tape', 'Metro', 'tape'), tool('ruler', 'Cota', 'ruler'), tool('hole', 'Hueco', 'hole'), tool('section', 'Plano de sección', 'section')] },
      { label: 'Sólidos', buttons: [{ label: 'Herramientas de sólidos', icon: 'union', sub: OPS.map((op) => act(OP_LABELS[op], null, () => getViewerApi()?.solidTool?.(op, [...solids.value]), {
        disabled: solids.value.length < 2 || ((op === 'subtract' || op === 'trim' || op === 'split') && solids.value.length !== 2),
        title: 'Elegí dos o más sólidos con Seleccionar varios'
      })) }] },
      { label: 'Cancelar', buttons: [act('Cancelar herramienta', null, () => project.setTool(null), { key: 'Esc', disabled: !project.tool })] }
    ],
    ambiente: [
      { label: 'Ambiente', buttons: [panel('Medidas del ambiente', 'room', 'env'), lib('Pared', 'wallTool', 'Estructura'), ev('Medir con cámara…', 'camera', 'measure')] },
      { label: 'Aberturas', buttons: [tool('hole', 'Hueco', 'hole'), draw('rect', 'Dibujar figura', 'rect')] }
    ],
    piezas: [
      { label: 'Crear', buttons: [act('Pieza suelta', 'piece', () => project.addCustomPiece(), { color: BLUE }), draw('rect', 'Dibujar sólido', 'rect')] },
      { label: 'Modificar', buttons: [act('Separar pieza', 'separate', () => project.separatePiece(project.selectedModuleId, project.selectedPieceId), { disabled: !project.selectedPieceId, title: 'Elegí una pieza de un mueble' })] },
      { label: 'Listas', buttons: [panel('Lista de cortes', 'cutlist', 'cut'), panel('Materiales', 'bom', 'bom'), panel('Presupuesto', 'budget', 'budget')] }
    ],
    mecanizado: [
      { label: 'Perforar', buttons: [act('Bisagras', 'hinge', () => emit('action', 'hinges'), { title: 'Se configuran en el panel del mueble' }), tool('hole', 'Hueco', 'hole')] },
      { label: 'Archivos', buttons: [ev('CSV para CNC', 'csv', 'csv'), ev('Enviar pedido al proveedor…', 'send', 'sendOrder', { color: GREEN })] }
    ],
    ver: [
      { label: 'Cámara', buttons: [tool('orbit', 'Órbita', 'orbit'), tool('pan', 'Desplazar', 'pan'), tool('zoom', 'Zoom', 'zoom'),
        act('Encuadrar todo', 'fit', () => getViewerApi()?.zoomExtents?.(), { key: key('zoomExtents') }), act('De frente', 'front', () => getViewerApi()?.frontView?.({ animate: true }))] },
      { label: 'Paneles', buttons: [act('Bandeja de propiedades', 'controls', () => settings.setProTray(!settings.proTray), { on: settings.proTray }),
        act('Navegador', 'tree', () => (settings.proTray && settings.proTrayTab === 'nav' ? settings.setProTrayTab('props') : settings.setProTrayTab('nav')), { on: settings.proTray && settings.proTrayTab === 'nav' }),
        act('Controles en pantalla', 'controls', () => settings.setControls({ open: !settings.controls.open }), { on: settings.controls.open })] },
      { label: 'Mostrar', buttons: [act('Tornillos', 'screw', () => settings.setShowScrews(!settings.showScrews), { on: settings.showScrews }),
        act('Techo', 'roof', () => project.setRoofView({ show: !project.roofView.show }), { on: project.roofView.show }),
        act('Plano de referencia', 'refplan', () => project.setRefPlanView({ visible: !project.refPlan.visible }), { disabled: !project.refPlan, on: !!project.refPlan?.visible }),
        { label: 'Transparente', icon: 'wire', sub: [['all', 'Todo'], ['module', 'Solo el mueble elegido'], ['piece', 'Solo la pieza elegida']].map(([v, l]) =>
          radio(l, project.viewMode === 'wire' && project.transparentScope === v, () => transparent(v),
            { disabled: (v === 'module' && !project.selectedModuleId) || (v === 'piece' && !project.selectedPieceId) })) },
        { label: 'Puertas y cajones', icon: 'door', sub: [
          radio(project.openScope === 'all' && project.frontsOpenInScope ? 'Cerrar todos' : 'Abrir todos', false, () => openFronts('all')),
          radio(project.openScope === 'selected' && project.frontsOpenInScope ? 'Cerrar el elegido' : 'Abrir el elegido', false, () => openFronts('selected'), { disabled: !project.selectedModuleId })] }] },
      { label: 'Apariencia', buttons: [
        { label: 'Tema', icon: 'sun', sub: [['light', 'Claro'], ['dark', 'Oscuro'], ['auto', 'Automático']].map(([t, l]) => radio(l, settings.theme === t, () => settings.setTheme(t))) },
        { label: 'Calidad 3D', icon: 'quality', sub: [['auto', 'Automática'], ['basic', 'Básica'], ['good', 'Buena'], ['high', 'Alta']].map(([q, l]) => radio(l, settings.quality3d === q, () => settings.setQuality3d(q))) },
        ev('Foto render…', 'camera', 'renderPhoto', { color: YELLOW })] }
    ],
    exportar: [
      { label: 'Documentos', buttons: [ev('PDF / Excel…', 'pdf', 'export'), ev('CSV para CNC', 'csv', 'csv'), panel('Presupuesto', 'budget', 'budget')] },
      { label: 'Imagen', buttons: [ev('Foto render…', 'camera', 'renderPhoto', { color: YELLOW })] },
      { label: 'Modelo 3D', buttons: [ev('STEP', 'cube', 'export3d:step', { color: BLUE }), ev('3MF', 'cube', 'export3d:3mf', { color: BLUE }), ev('STL', 'cube', 'export3d:stl', { color: BLUE }), ev('SketchUp…', 'model', 'export')] },
      { label: 'Enviar', buttons: [ev('Proveedor…', 'send', 'sendOrder', { color: GREEN }), ...(props.crm ? [ev('CRM…', 'crm', 'crm')] : [])] }
    ],
    ayuda: [
      { label: 'Aprender', buttons: [act('Tutoriales en video', 'play', () => tutorial.toggle(), { on: tutorial.visible.value, color: RED })] },
      { label: 'App', buttons: [ev('Configuración…', 'gear', 'settings'), ...(props.canInstall ? [ev('Instalar la app', 'download', 'install')] : [])] }
    ]
  }
  return T[open.value] || []
})
</script>

<style scoped>
.pro-ribbon { position: relative; z-index: 60; background: var(--pro-ribbon, var(--su-panel)); border-bottom: 1px solid var(--su-border); user-select: none; -webkit-user-select: none; }
.pr-tabs { display: flex; align-items: center; gap: 8px; padding: 0 8px; min-height: 36px; background: var(--pro-tabs, var(--su-panel-2)); }
.pr-left, .pr-right { display: flex; align-items: center; gap: 6px; flex: none; }
.pr-right { margin-left: auto; }
.pr-tablist { display: flex; align-self: stretch; align-items: center; gap: 0; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.pr-tab { background: none; border: 0; border-radius: 4px; color: var(--su-text); font-size: 13px; font-weight: 500; padding: 5px 9px; cursor: pointer; white-space: nowrap; }
.pr-tab:hover { background: var(--su-panel); }
.pr-tab.on { background: var(--su-accent); color: #fff; }
/* Menú desplegado: flota sobre el visor (fixed), no cambia el alto de nada. */
.pr-drop { position: fixed; z-index: 80; min-width: 250px; max-height: calc(100vh - 60px); overflow-y: auto; padding: 4px 0;
  background: var(--su-panel); border: 1px solid var(--su-border-strong); border-radius: 4px; box-shadow: var(--su-shadow-float); }
.pr-sub { min-width: 220px; }
.pr-dsep { height: 1px; margin: 4px 0; background: var(--su-border); }
.pr-item { display: grid; grid-template-columns: 22px 1fr auto; align-items: center; gap: 6px; width: 100%; padding: 4px 14px 4px 8px; min-height: 26px;
  background: none; border: 0; color: var(--su-text); font-size: 13px; text-align: left; cursor: pointer; position: relative; }
.pr-item:hover:not(:disabled), .pr-item.open { background: var(--su-accent); color: #fff; }
.pr-item:hover:not(:disabled) svg, .pr-item.open svg { stroke: #fff !important; }
.pr-item:disabled { opacity: .4; cursor: default; }
.pr-item.on .pr-ico { background: var(--su-accent-soft); outline: 1px solid var(--su-accent); border-radius: 3px; height: 20px; }
.pr-ico { display: flex; align-items: center; justify-content: center; width: 22px; font-size: 12px; }
.pr-lbl { white-space: nowrap; }
.pr-key { color: var(--su-text-dim); font-size: 12px; padding-left: 18px; white-space: nowrap; }
.pr-item:hover:not(:disabled) .pr-key, .pr-item.open .pr-key { color: #fff; }
.pr-check { position: absolute; left: 12px; font-size: 12px; }
@media (pointer: coarse) { .pr-item { min-height: 38px; font-size: 14px; } .pr-tab { padding: 8px 11px; font-size: 14px; } }
</style>
