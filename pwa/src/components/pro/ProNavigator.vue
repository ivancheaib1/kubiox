<!-- Interfaz Pro: Navegador del proyecto (árbol a la izquierda). Parámetros,
     paredes, muebles con sus piezas, accesorios, piezas sueltas y sólidos
     dibujados. Clic = seleccionar; ojo = ocultar en el 3D (sigue en cortes y
     presupuesto); candado = bloquear. -->
<template>
  <aside class="pro-nav" aria-label="Navegador del proyecto">
    <div class="pn-head">
      <span>NAVEGADOR</span>
      <span class="pn-count">{{ project.modules.filter((m) => !m.isWall).length }} muebles</span>
    </div>
    <div class="pn-list" role="tree">
      <div v-for="n in rows" :key="n.key" class="pn-row" :class="{ sel: n.selected, dim: n.hidden }" role="treeitem"
        :aria-expanded="n.group ? !!open[n.key] : undefined" :style="{ paddingLeft: `${6 + n.depth * 14}px` }">
        <button class="pn-caret" :class="{ invisible: !n.group }" :aria-label="open[n.key] ? 'Cerrar' : 'Abrir'" tabindex="-1" @click="toggle(n.key)">{{ open[n.key] ? '▾' : '▸' }}</button>
        <button class="pn-main" :title="n.title || n.label" @click="n.pick ? n.pick() : toggle(n.key)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" :style="{ stroke: n.color }" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="PRO_ICONS[n.icon]" /></svg>
          <span class="pn-label">{{ n.label }}</span>
          <span v-if="n.meta" class="pn-meta">{{ n.meta }}</span>
        </button>
        <button v-if="n.kind" class="pn-ico" :aria-label="n.hidden ? 'Mostrar' : 'Ocultar'" :title="n.hidden ? 'Mostrar en el 3D' : 'Ocultar en el 3D'" @click="project.toggleHidden(n.kind, n.id)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path :d="PRO_ICONS[n.hidden ? 'eyeOff' : 'eye']" /></svg>
        </button>
        <button v-if="n.kind" class="pn-ico" :class="{ on: n.locked }" :aria-label="n.locked ? 'Desbloquear' : 'Bloquear'" :title="n.locked ? 'Desbloquear' : 'Bloquear'" @click="project.toggleLock(n.kind, n.id)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path :d="PRO_ICONS[n.locked ? 'lock' : 'unlock']" /></svg>
        </button>
      </div>
    </div>
  </aside>
</template>

<script setup>
import { reactive, computed, watch } from 'vue'
import { useProjectStore } from '../../stores/project'
import { PRO_ICONS } from './proIcons.js'
import { MODULE_TEMPLATES } from '../../engine/templates.js'

const emit = defineEmits(['action'])
const project = useProjectStore()
const open = reactive({ proj: true, amb: false, mue: true, acc: true, det: true, sol: true })

// Al elegir una pieza en el 3D, se abre su mueble en el árbol.
watch(() => project.selectedPieceId, () => { if (project.selectedModuleId) open[`m:${project.selectedModuleId}`] = true })
function toggle(key) { open[key] = !open[key] }

const BLUE = 'var(--pro-ico-blue)', FOLDER = 'var(--pro-folder)', DIM = 'var(--pro-dim)'
const ICON_BY_CAT = { 'Cocina superior': 'wall', 'Cocina torres': 'tall', Placares: 'wardrobe', 'Zócalos': 'plinth', Cajoneros: 'drawers', 'Islas de cocina': 'island' }
const NO_TREE = new Set(['handle', 'slide_rail'])
const CAT_BY_TEMPLATE = Object.fromEntries(MODULE_TEMPLATES.map((t) => [t.id, t.category]))

const rows = computed(() => {
  const R = []
  const walls = project.modules.filter((m) => m.isWall)
  const furniture = project.modules.filter((m) => !m.isWall)
  const pushGroup = (key, depth, label, icon, meta) => R.push({ key, depth, label, icon, meta, color: FOLDER, group: true })
  R.push({ key: 'proj', depth: 0, label: project.current.metadata.name || 'Proyecto', icon: 'project', color: BLUE, group: true })
  if (!open.proj) return R
  R.push({ key: 'par', depth: 1, label: 'Parámetros', icon: 'params', color: 'var(--pro-ico-yellow)', meta: 'fx', pick: () => emit('action', 'params') })
  pushGroup('amb', 1, 'Ambiente', 'folder', walls.length ? String(walls.length) : '')
  if (open.amb) {
    R.push({ key: 'floor', depth: 2, label: 'Piso y medidas', icon: 'room', color: BLUE, pick: () => project.togglePanel('env') })
    for (const w of walls) R.push(item('modules', w, 2, 'wallTool', `${Math.round(w.parameters.width)}`))
  }
  pushGroup('mue', 1, 'Muebles', 'folder', String(furniture.length))
  if (open.mue) {
    for (const m of furniture) {
      const key = `m:${m.id}`
      const it = item('modules', m, 2, ICON_BY_CAT[CAT_BY_TEMPLATE[m.template_id]] || (m.structure?.compartment?.type === 'drawers' ? 'drawers' : 'cabinet'), `${Math.round(m.parameters.width)}`)
      it.key = key
      it.group = true
      R.push(it)
      if (open[key]) {
        for (const p of m.pieces || []) {
          if (NO_TREE.has(p.type)) continue
          R.push({
            key: `p:${p.id}`, depth: 3, label: p.name, icon: 'piece', color: DIM,
            meta: `${Math.round(p.dimensions.width)}×${Math.round(p.dimensions.height)}`,
            selected: project.selectedPieceId === p.id,
            pick: () => project.selectPiece(m.id, p.id)
          })
        }
      }
    }
  }
  if (project.accessories.length) {
    pushGroup('acc', 1, 'Accesorios', 'folder', String(project.accessories.length))
    if (open.acc) for (const a of project.accessories) R.push(item('accessories', a, 2, 'accessory', ''))
  }
  if (project.detachedPieces.length) {
    pushGroup('det', 1, 'Piezas sueltas', 'folder', String(project.detachedPieces.length))
    if (open.det) for (const p of project.detachedPieces) R.push(item('detached', p, 2, 'piece', `${Math.round(p.dimensions.width)}×${Math.round(p.dimensions.height)}`))
  }
  if (project.drawnSolids.length) {
    pushGroup('sol', 1, 'Sólidos dibujados', 'folder', String(project.drawnSolids.length))
    if (open.sol) for (const s of project.drawnSolids) R.push(item('solids', s, 2, 'sketch', ''))
  }
  return R
})

function item(kind, el, depth, icon, meta) {
  const selected = kind === 'modules' ? project.selectedModuleId === el.id && !project.selectedPieceId
    : kind === 'accessories' ? project.selectedAccessoryId === el.id
    : kind === 'detached' ? project.selectedDetachedPieceId === el.id
    : project.selectedDrawnSolidId === el.id
  const pick = kind === 'modules' ? () => project.selectModule(el.id)
    : kind === 'accessories' ? () => project.selectAccessory(el.id)
    : kind === 'detached' ? () => project.selectDetachedPiece(el.id)
    : () => project.selectDrawnSolid(el.id)
  return { key: `${kind}:${el.id}`, kind, id: el.id, depth, label: el.name || 'Sin nombre', icon, meta, color: BLUE, selected, hidden: !!el.hidden, locked: !!el.locked, pick }
}
</script>

<style scoped>
.pro-nav { display: flex; flex-direction: column; width: 260px; min-width: 0; height: 100%; box-sizing: border-box;
  background: var(--pro-nav, var(--su-panel)); border-right: 1px solid var(--su-border); user-select: none; -webkit-user-select: none; }
.pn-head { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px 6px; font-size: 10px; font-weight: 700; letter-spacing: .1em; color: var(--su-text-faint); }
.pn-count { font-weight: 500; letter-spacing: 0; }
.pn-list { flex: 1; overflow: auto; padding: 0 4px 12px; }
.pn-row { display: flex; align-items: center; gap: 2px; min-height: 26px; border-radius: 4px; padding-right: 4px; }
.pn-row:hover { background: var(--su-panel-2); }
.pn-row.sel { background: var(--su-accent-soft); }
.pn-row.dim .pn-label { opacity: .45; }
.pn-caret { width: 16px; flex: none; background: none; border: 0; color: var(--su-text-faint); font-size: 11px; cursor: pointer; padding: 0; }
.pn-caret.invisible { visibility: hidden; }
.pn-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; background: none; border: 0; color: var(--su-text); font-size: 12.5px; text-align: left; cursor: pointer; padding: 4px 2px; }
.pn-row.sel .pn-main { color: var(--su-text); font-weight: 600; }
.pn-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pn-meta { font-family: ui-monospace, 'JetBrains Mono', monospace; font-size: 10.5px; color: var(--su-text-faint); }
.pn-ico { width: 22px; height: 22px; flex: none; display: flex; align-items: center; justify-content: center; background: none; border: 0; border-radius: 4px; color: var(--su-text-faint); cursor: pointer; opacity: 0; }
.pn-row:hover .pn-ico, .pn-row.sel .pn-ico, .pn-ico.on, .pn-row.dim .pn-ico:first-of-type { opacity: 1; }
.pn-ico:hover { background: var(--su-panel); color: var(--su-text); }
.pn-ico.on { color: var(--su-accent); }
@media (pointer: coarse) { .pn-ico { opacity: 1; width: 30px; height: 30px; } .pn-row { min-height: 34px; } }
</style>
