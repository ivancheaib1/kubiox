<!-- Barra de módulos de arriba (Interfaz Pro), como las barras de íconos de
     SketchUp: un ícono chico por categoría (Bajos, Alacenas, Torres…). Al tocarlo
     se despliegan directo los muebles ya hechos de esa categoría, con su
     miniatura; un toque lo agrega al proyecto (se ubica solo) o se arrastra al 3D.
     Mismos datos que la Biblioteca: catálogo, módulos propios, aberturas y
     accesorios. Las configuraciones de cada módulo no cambian. -->
<template>
  <div ref="root" class="pmb" role="toolbar" aria-label="Módulos">
    <button class="pmb-ico" :class="{ on: navOn }" :aria-pressed="navOn"
      :title="navOn ? 'Volver a las propiedades' : 'Mostrar el navegador (en la bandeja)'" aria-label="Navegador"
      @click="settings.setProTrayTab(navOn ? 'props' : 'nav')">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="PRO_ICONS.tree" /></svg>
    </button>
    <span class="pmb-sep" aria-hidden="true"></span>
    <button v-for="c in tree" :key="c.category" class="pmb-ico pmb-cat" :class="{ on: open === c.category }"
      :title="`${c.label} (${c.count})`" :aria-label="c.label" :aria-expanded="open === c.category"
      @click="toggle(c.category, $event)">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="PRO_ICONS[iconOf(c.category)]" /></svg>
      <span class="pmb-lbl">{{ SHORT[c.category] || c.label }}</span>
    </button>
    <span class="pmb-sep" aria-hidden="true"></span>
    <button class="pmb-ico" title="Biblioteca completa (buscar)" aria-label="Biblioteca completa" @click="open = null; project.openGallery(null)">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="PRO_ICONS.library" /></svg>
    </button>

    <div v-if="open" class="pmb-pop" :class="{ dragging }" :style="{ left: popPos.x + 'px', top: popPos.y + 'px' }" role="menu" :aria-label="current?.label">
      <div class="pmb-pop-head">{{ current?.label }}</div>
      <div class="pmb-grid">
        <button v-for="t in items" :key="t.id" class="pmb-item" role="menuitem" :title="`${t.name} — tocá para agregarlo o arrastralo al 3D`"
          draggable="true" @click="add(t)" @dragstart="onDragStart($event, t)" @dragend="onDragEnd">
          <TemplateThumb :template="t" class="pmb-thumb" />
          <span class="pmb-name">{{ t.name }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useCatalogStore } from '../../stores/catalog'
import { useProjectStore } from '../../stores/project'
import { useSettingsStore } from '../../stores/settings'
import { draggingTemplateId } from '../../stores/dragState'
import { ACCESSORIES } from '../../engine/accessories.js'
import { libraryTree } from '../../engine/libraryGroups.js'
import { OPENING_ITEMS } from '../../engine/openingsCatalog.js'
import { SHAPES } from '../../engine/shapes.js'
import { PRO_ICONS } from './proIcons.js'
import TemplateThumb from '../ui/TemplateThumb.vue'

const catalog = useCatalogStore()
const project = useProjectStore()
const settings = useSettingsStore()
const navOn = computed(() => settings.proTray && settings.proTrayTab === 'nav')
// Color por categoría: cocina en azules/verdes, dormitorio/living en cálidos, estructura en gris.
const COLORS = {
  'Cocina inferior': 'var(--pro-ico-blue)', 'Cocina superior': 'var(--pro-ico-teal)', 'Cocina torres': 'var(--pro-ico-purple)',
  'Islas de cocina': 'var(--pro-ico-green)', Cajoneros: 'var(--pro-ico-orange)', Placares: 'var(--pro-ico-yellow)',
  Puertas: 'var(--pro-folder)', Dormitorio: 'var(--pro-ico-pink)', Living: 'var(--pro-ico-red)', Oficina: 'var(--pro-ico-blue)',
  Mesas: 'var(--pro-ico-orange)', 'Zócalos': 'var(--pro-dim)', Estructura: 'var(--pro-dim)', Aberturas: 'var(--pro-ico-teal)',
  Accesorios: 'var(--pro-ico-green)', Custom: 'var(--pro-ico-yellow)'
}
void COLORS // los íconos van en un solo color (menos ruido); el activo, en el color de acento
// Nombre corto debajo de cada ícono: se entiende sin pasar el mouse.
const SHORT = {
  'Cocina inferior': 'Bajos', 'Cocina superior': 'Alacenas', 'Cocina torres': 'Torres', 'Islas de cocina': 'Islas',
  Cajoneros: 'Cajoneros', Placares: 'Placares', Puertas: 'Puertas', Dormitorio: 'Dormitorio', Living: 'Living',
  Oficina: 'Escritorios', Mesas: 'Mesas', 'Zócalos': 'Zócalos', Estructura: 'Paredes', Aberturas: 'Aberturas',
  Accesorios: 'Accesorios', Figuras: 'Figuras', Custom: 'Míos'
}
const ICONS = {
  'Cocina inferior': 'cabinet', 'Cocina superior': 'wall', 'Cocina torres': 'tall', 'Islas de cocina': 'island',
  Cajoneros: 'drawers', Placares: 'wardrobe', Puertas: 'door', Dormitorio: 'bed', Living: 'sofa', Oficina: 'desk',
  Mesas: 'table', 'Zócalos': 'plinth', Estructura: 'wallTool', Aberturas: 'window', Accesorios: 'accessory', Figuras: 'cube', Custom: 'star'
}
const iconOf = (c) => ICONS[c] || 'library'

const all = computed(() => [...catalog.templates, ...OPENING_ITEMS, ...ACCESSORIES.map((a) => ({ ...a, category: 'Accesorios', isAccessory: true })), ...SHAPES])
const tree = computed(() => libraryTree(all.value))
const open = ref(null)
const popPos = ref({ x: 0, y: 0 })
const root = ref(null)
const current = computed(() => tree.value.find((c) => c.category === open.value))
const items = computed(() => (current.value?.subs || []).flatMap((s) => s.items))

function toggle(cat, e) {
  if (open.value === cat) { open.value = null; return }
  open.value = cat
  // El desplegable sale debajo del ícono (fijo en pantalla: la barra corre de
  // costado y lo recortaría), sin pasarse del borde derecho.
  const b = e.currentTarget.getBoundingClientRect()
  popPos.value = { x: Math.max(4, Math.min(b.left, window.innerWidth - 376)), y: b.bottom + 2 }
}
function add(t) {
  if (t.isOpening) project.addOpeningItem(t)
  else if (t.isAccessory) project.addAccessory(t)
  else if (t.isShape) project.addShape(t)
  else project.addModule(t)
  project.snapshot()
  open.value = null
}
const dragging = ref(false)
function onDragStart(e, t) {
  draggingTemplateId.value = t.id
  e.dataTransfer.effectAllowed = 'copy'
  e.dataTransfer.setData('text/plain', t.id)
  requestAnimationFrame(() => { dragging.value = true })
}
function onDragEnd() {
  draggingTemplateId.value = null
  dragging.value = false
  open.value = null
}
// Se cierra tocando afuera o con Esc.
const onDown = (e) => { if (open.value && root.value && !root.value.contains(e.target)) open.value = null }
const onKey = (e) => { if (e.key === 'Escape') open.value = null }
onMounted(() => { window.addEventListener('pointerdown', onDown, true); window.addEventListener('keydown', onKey) })
onBeforeUnmount(() => { window.removeEventListener('pointerdown', onDown, true); window.removeEventListener('keydown', onKey) })
</script>

<style scoped>
.pmb { position: relative; display: flex; align-items: center; gap: 2px; padding: 2px 6px; min-height: 44px; box-sizing: border-box;
  background: var(--pro-ribbon, var(--su-panel)); border-bottom: 1px solid var(--su-border); overflow-x: auto; overflow-y: visible; }
.pmb-ico { flex: none; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center; padding: 0;
  background: none; border: 1px solid transparent; border-radius: 5px; color: var(--su-text); cursor: pointer; }
.pmb-ico:hover { background: var(--su-panel-2); border-color: var(--su-border-strong); }
.pmb-ico.on { background: var(--su-accent-soft); border-color: var(--su-accent); color: var(--su-accent); }
.pmb-ico:focus-visible { outline: 2px solid var(--su-accent); outline-offset: 1px; }
.pmb-sep { flex: none; width: 1px; height: 22px; margin: 0 4px; background: var(--su-border); }
.pmb-cat { width: auto; min-width: 52px; height: 42px; flex-direction: column; gap: 1px; padding: 2px 5px; color: var(--su-text-dim); }
.pmb-cat:hover { color: var(--su-text); }
.pmb-cat.on { color: var(--su-accent); }
.pmb-lbl { font-size: 10px; font-weight: 600; line-height: 1.1; white-space: nowrap; letter-spacing: .01em; }
.pmb-pop { position: fixed; z-index: 75; width: 368px; max-height: min(60vh, 420px); overflow: auto;
  background: var(--su-panel); border: 1px solid var(--su-border-strong); border-radius: 8px; box-shadow: var(--su-shadow-float); padding: 6px; }
.pmb-pop.dragging { opacity: .25; pointer-events: none; }
.pmb-pop-head { font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--su-text-dim); padding: 2px 4px 6px; }
.pmb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 4px; }
.pmb-item { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 4px 2px; background: none;
  border: 1px solid transparent; border-radius: 6px; color: var(--su-text); cursor: pointer; }
.pmb-item:hover { background: var(--su-panel-2); border-color: var(--su-border-strong); }
.pmb-item:active { transform: scale(.97); }
.pmb-thumb { width: 52px; height: 44px; }
.pmb-name { font-size: 10.5px; line-height: 1.15; text-align: center; max-height: 2.3em; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
@media (pointer: coarse) { .pmb-ico { width: 46px; height: 46px; } .pmb-cat { width: auto; height: 48px; } .pmb { min-height: 52px; } }
</style>
