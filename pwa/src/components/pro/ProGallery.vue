<!-- Interfaz Pro: biblioteca desplegable debajo de la cinta. A la izquierda las
     categorías; arriba las subcategorías; abajo los dibujos de cada módulo o
     accesorio. Clic = se agrega; arrastrar = se suelta donde se quiere en el 3D.
     Se abre desde Biblioteca / Bajo / Alacena / … de la cinta (project.gallery). -->
<template>
  <div v-if="project.gallery" class="pg" :class="{ dragging }" role="dialog" aria-label="Biblioteca">
    <nav class="pg-cats" aria-label="Categorías">
      <button v-for="c in tree" :key="c.category" class="pg-cat" :class="{ on: c.category === cat }" @click="pickCat(c.category)">
        <span class="pg-dot" :style="{ background: colorOf(c.category) }" aria-hidden="true"></span>
        <span class="pg-cat-name">{{ c.label }}</span>
        <span class="pg-cat-n">{{ c.count }}</span>
      </button>
    </nav>
    <div class="pg-main">
      <div class="pg-top">
        <div class="pg-subs" role="tablist" aria-label="Subcategorías">
          <button v-if="current && current.subs.length > 1" role="tab" class="pg-sub" :class="{ on: !sub }" :aria-selected="!sub" @click="sub = null">Todos</button>
          <button v-for="s in current?.subs || []" v-show="current.subs.length > 1" :key="s.name" role="tab" class="pg-sub" :class="{ on: sub === s.name }"
            :aria-selected="sub === s.name" @click="sub = s.name">{{ s.name }} <span>{{ s.items.length }}</span></button>
        </div>
        <input v-model="search" class="pg-search" type="search" placeholder="Buscar en toda la biblioteca…" aria-label="Buscar" />
        <button class="pg-close" aria-label="Cerrar biblioteca" @click="close">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div class="pg-body">
        <section v-for="g in shown" :key="g.name" class="pg-sec">
          <h4 v-if="shown.length > 1 || search" class="pg-sec-title">{{ g.name }}</h4>
          <div class="pg-grid">
            <button v-if="g.first && cat !== 'Accesorios' && cat !== 'Aberturas' && !search" class="pg-card pg-new" @click="addPiece">
              <span class="pg-thumb plus" aria-hidden="true">＋</span>
              <span class="pg-name">Pieza suelta</span><span class="pg-dims">Medidas libres</span>
            </button>
            <button v-for="t in g.items" :key="t.id" class="pg-card" draggable="true"
              :title="`${t.name} — ${t.defaults.width}×${t.defaults.height}×${t.defaults.depth} mm. Clic para agregar o arrastralo al 3D.`"
              @click="add(t)" @dragstart="onDragStart($event, t)" @dragend="onDragEnd">
              <span class="pg-thumb"><TemplateThumb :template="t" /></span>
              <span class="pg-name">{{ t.name }}</span>
              <span class="pg-dims">{{ t.defaults.width }}×{{ t.defaults.height }}×{{ t.defaults.depth }}</span>
            </button>
          </div>
        </section>
        <p v-if="!shown.length" class="pg-empty">No hay nada con “{{ search }}”.</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { SHAPES } from '../../engine/shapes.js'
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useCatalogStore } from '../../stores/catalog'
import { useProjectStore } from '../../stores/project'
import { draggingTemplateId } from '../../stores/dragState'
import { ACCESSORIES } from '../../engine/accessories.js'
import { libraryTree } from '../../engine/libraryGroups.js'
import { OPENING_ITEMS } from '../../engine/openingsCatalog.js'
import TemplateThumb from '../ui/TemplateThumb.vue'

const catalog = useCatalogStore()
const project = useProjectStore()

const items = computed(() => [...catalog.templates, ...OPENING_ITEMS, ...ACCESSORIES.map((a) => ({ ...a, category: 'Accesorios', isAccessory: true })), ...SHAPES])
const tree = computed(() => libraryTree(items.value))
const cat = ref(null)
const sub = ref(null)
const search = ref('')
const dragging = ref(false)

// Abrir en la categoría pedida (botón Bajo → Cocina inferior); "Biblioteca" = la primera.
watch(() => project.gallery?.n, () => {
  if (!project.gallery) return
  cat.value = project.gallery.cat || cat.value || tree.value[0]?.category
  sub.value = null
  search.value = ''
}, { immediate: true })
function pickCat(c) { cat.value = c; sub.value = null; search.value = '' }

const current = computed(() => tree.value.find((c) => c.category === cat.value) || tree.value[0])
const shown = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (q) {
    const hits = items.value.filter((t) => `${t.name} ${t.category}`.toLowerCase().includes(q))
    return hits.length ? [{ name: `${hits.length} resultado${hits.length === 1 ? '' : 's'}`, items: hits }] : []
  }
  const subs = current.value?.subs || []
  const list = sub.value ? subs.filter((s) => s.name === sub.value) : subs
  return list.map((s, i) => ({ ...s, first: i === 0 }))
})

function close() { project.closeGallery() }
const onKey = (e) => { if (e.key === 'Escape' && project.gallery) close() }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
function add(t) {
  if (t.isOpening) project.addOpeningItem(t)
  else if (t.isAccessory) project.addAccessory(t)
  else if (t.isShape) project.addShape(t)
  else project.addModule(t)
  close()
}
function addPiece() {
  project.addCustomPiece()
  close()
}
// Arrastrar al 3D (mismo mecanismo que la biblioteca clásica): mientras se arrastra
// la galería se vuelve transparente al mouse para poder soltar en el visor de abajo.
function onDragStart(e, t) {
  draggingTemplateId.value = t.id
  e.dataTransfer.effectAllowed = 'copy'
  e.dataTransfer.setData('text/plain', t.id)
  requestAnimationFrame(() => { dragging.value = true })
}
function onDragEnd() {
  draggingTemplateId.value = null
  dragging.value = false
  close()
}

const COLORS = {
  'Cocina inferior': '#f59e0b', 'Cocina superior': '#ea580c', 'Cocina torres': '#dc2626', Dormitorio: '#8b5cf6',
  Living: '#06b6d4', Oficina: '#3b82f6', Placares: '#ec4899', Cajoneros: '#0d9488', Puertas: '#0ea5e9', Mesas: '#65a30d',
  'Islas de cocina': '#b45309', 'Zócalos': '#a8a29e', Estructura: '#a8a29e', Aberturas: '#78716c', Accesorios: '#22c55e', Custom: '#a855f7'
}
const colorOf = (c) => COLORS[c] || '#4c9be8'
</script>

<style scoped>
.pg { position: absolute; left: 0; right: 0; top: 0; z-index: calc(var(--su-z-tray) + 2); display: flex; height: min(440px, 62%);
  background: var(--su-panel); border-bottom: 1px solid var(--su-border-strong); box-shadow: 0 14px 30px rgba(0, 0, 0, .45); }
.pg.dragging { opacity: .15; pointer-events: none; }
.pg-cats { flex: 0 0 200px; overflow-y: auto; padding: 8px 6px; background: var(--pro-nav, var(--su-panel-2)); border-right: 1px solid var(--su-border); }
.pg-cat { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 32px; padding: 0 10px; background: none; border: 0; border-radius: 5px; color: var(--su-text); font-size: 12.5px; text-align: left; cursor: pointer; }
.pg-cat:hover { background: var(--su-panel-2); }
.pg-cat.on { background: var(--su-accent-soft); font-weight: 600; }
.pg-dot { width: 8px; height: 8px; border-radius: 2px; flex: none; }
.pg-cat-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pg-cat-n { font-size: 11px; color: var(--su-text-faint); }
.pg-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.pg-top { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-bottom: 1px solid var(--su-border); }
.pg-subs { flex: 1; min-width: 0; display: flex; gap: 6px; overflow-x: auto; }
.pg-sub { flex: none; padding: 6px 12px; background: var(--su-panel-2); border: 1px solid var(--su-border); border-radius: 999px; color: var(--su-text); font-size: 12px; cursor: pointer; white-space: nowrap; }
.pg-sub span { color: var(--su-text-faint); margin-left: 2px; }
.pg-sub.on { background: var(--su-accent-soft); border-color: var(--su-accent); }
.pg-search { width: 220px; height: 32px; padding: 0 10px; background: var(--su-bg); border: 1px solid var(--su-border-strong); border-radius: 6px; color: var(--su-text); font-size: 12.5px; }
.pg-close { display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; flex: none; background: none; border: 1px solid transparent; border-radius: 6px; color: var(--su-text-dim); cursor: pointer; }
.pg-close:hover { background: var(--su-panel-2); color: var(--su-text); }
.pg-body { flex: 1; overflow-y: auto; padding: 10px 12px 14px; }
.pg-sec + .pg-sec { margin-top: 12px; }
.pg-sec-title { margin: 0 0 8px; font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--su-text-faint); }
.pg-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(124px, 1fr)); gap: 8px; }
.pg-card { display: flex; flex-direction: column; align-items: stretch; gap: 4px; padding: 6px; background: var(--su-panel-2); border: 1px solid var(--su-border); border-radius: 8px; color: var(--su-text); text-align: left; cursor: pointer; }
.pg-card:hover { border-color: var(--su-accent); background: var(--su-accent-soft); }
.pg-thumb { display: flex; align-items: center; justify-content: center; height: 86px; background: var(--su-bg); border-radius: 5px; overflow: hidden; }
.pg-thumb :deep(svg) { width: 100%; height: 100%; }
.pg-thumb.plus { font-size: 28px; color: var(--su-ok); border: 1px dashed var(--su-border-strong); }
.pg-name { font-size: 12px; font-weight: 600; line-height: 1.2; overflow-wrap: anywhere; }
.pg-dims { font-size: 10.5px; color: var(--su-text-faint); font-family: ui-monospace, monospace; }
.pg-empty { color: var(--su-text-dim); font-size: 13px; }
@media (max-width: 760px) {
  .pg { flex-direction: column; height: min(70%, 560px); }
  .pg-cats { flex: none; display: flex; overflow-x: auto; overflow-y: hidden; border-right: 0; border-bottom: 1px solid var(--su-border); padding: 6px; }
  .pg-cat { width: auto; flex: none; }
  .pg-search { width: 140px; }
}
</style>
