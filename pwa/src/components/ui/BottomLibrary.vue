<template>
  <div class="lib-wrap">
    <div class="cat-pills">
      <button
        v-for="c in categories" :key="c"
        class="cat-pill" :class="{ active: cat === c }"
        @click="cat = c"
      >{{ c }}</button>
    </div>
    <div class="lib-list">
      <button class="module-card create-piece" @click="project.addCustomPiece()">
        <span class="card-thumb plus" aria-hidden="true">＋</span>
        <span class="card-info">
          <span class="card-name">Pieza suelta</span>
          <span class="card-dims">Crear desde 0</span>
          <span class="card-cat">Medidas libres</span>
        </span>
      </button>
      <template v-for="g in displayGroups" :key="g.category ?? 'one'">
        <h4 v-if="g.category" class="cat-head">{{ g.category }}</h4>
        <button
          v-for="t in g.items" :key="t.id"
          class="module-card" :class="{ custom: t.category === 'Custom' }"
          :style="{ borderLeftColor: categoryColor(t.category) }"
          draggable="true"
          @dragstart="onDragStart($event, t)"
          @dragend="onDragEnd"
          @click="addItem(t)"
          :title="`${t.defaults.width}×${t.defaults.height}×${t.defaults.depth}mm — arrastrá para elegir dónde colocarlo`"
        >
          <span class="card-thumb"><TemplateThumb :template="t" /></span>
          <span class="card-info">
            <span class="card-name">{{ t.isAccessory ? `${t.icon} ${t.name}` : t.name }}</span>
            <span class="card-dims">{{ t.defaults.width }}×{{ t.defaults.height }}×{{ t.defaults.depth }}</span>
            <span class="card-cat" :style="{ color: categoryColor(t.category) }">{{ t.category }}</span>
          </span>
        </button>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useCatalogStore } from '../../stores/catalog'
import { useProjectStore } from '../../stores/project'
import { draggingTemplateId } from '../../stores/dragState'
import { ACCESSORIES } from '../../engine/accessories.js'
import { OPENING_ITEMS } from '../../engine/openingsCatalog.js'
import { SHAPES } from '../../engine/shapes.js'
import TemplateThumb from './TemplateThumb.vue'

const catalog = useCatalogStore()
const project = useProjectStore()

const accessoryItems = ACCESSORIES.map((a) => ({ ...a, category: 'Accesorios', isAccessory: true }))
const openingItems = OPENING_ITEMS

function onDragStart(e, t) {
  draggingTemplateId.value = t.id
  e.dataTransfer.effectAllowed = 'copy'
  e.dataTransfer.setData('text/plain', t.id)
}

function onDragEnd() {
  draggingTemplateId.value = null
}

function addItem(t) {
  if (t.isOpening) project.addOpeningItem(t)
  else if (t.isAccessory) project.addAccessory(t)
  else if (t.isShape) project.addShape(t)
  else project.addModule(t)
}

const catNames = computed(() => [...new Set(catalog.templates.map((t) => t.category)), 'Aberturas', 'Accesorios', 'Figuras'])
const categories = computed(() => ['Todos', ...catNames.value])
const cat = ref(project.libraryRequest?.cat || 'Todos')
// Interfaz Pro: los botones Bajo/Alacena/Torre… de la cinta abren la biblioteca en su categoría.
watch(() => project.libraryRequest?.n, () => { cat.value = project.libraryRequest?.cat || 'Todos' })
const allItems = computed(() => [...catalog.templates, ...openingItems, ...accessoryItems, ...SHAPES])
const filtered = computed(() => allItems.value.filter((t) => t.category === cat.value))

// "Todos": cada categoría como sección con encabezado, los módulos en columna.
// Categoría puntual: un solo grupo sin encabezado.
const displayGroups = computed(() => {
  if (cat.value !== 'Todos') return [{ category: null, items: filtered.value }]
  return catNames.value
    .map((c) => ({ category: c, items: allItems.value.filter((t) => t.category === c) }))
    .filter((g) => g.items.length)
})

const CATEGORY_COLORS = {
  'Cocina inferior': '#f59e0b',
  'Cocina superior': '#ea580c',
  'Cocina torres': '#dc2626',
  'Dormitorio': '#8b5cf6',
  'Living': '#06b6d4',
  'Oficina': '#3b82f6',
  'Placares': '#ec4899',
  'Cajoneros': '#0d9488',
  'Puertas': '#0ea5e9',
  'Mesas': '#65a30d',
  'Islas de cocina': '#b45309',
  'Zócalos': '#57534e',
  'Estructura': '#78716c',
  'Accesorios': '#22c55e',
  'Custom': '#a855f7'
}
function categoryColor(category) {
  return CATEGORY_COLORS[category] || '#3b82f6'
}
</script>

<style scoped>
/* La biblioteca llena el alto disponible de la bandeja: las pills quedan fijas
   arriba y SOLO la lista de módulos scrollea. */
.lib-wrap {
  background: var(--su-panel); border-top: 1px solid var(--su-border);
  height: 100%; display: flex; flex-direction: column; min-height: 0;
}

/* Pills de categoría: grilla de columnas iguales (mismo ancho), rectángulo
   redondeado, paleta neutra. Bloque fijo — no scrollea ni se reacomoda al
   cambiar de categoría. Sin desplazamiento en hover/activo. */
.cat-pills {
  flex-shrink: 0;
  display: grid; grid-template-columns: repeat(2, 1fr);
  grid-auto-rows: 40px; gap: 6px;
  padding: 12px 12px 10px; background: var(--su-panel);
  border-bottom: 1px solid var(--su-border);
}
.cat-pill {
  display: flex; align-items: center; justify-content: center; text-align: center;
  padding: 4px 8px; cursor: pointer;
  font-size: 0.76rem; font-weight: 600; line-height: 1.1;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  border-radius: 6px; border: 1px solid var(--su-border);
  background: var(--su-panel-2); color: var(--su-text-dim);
  transition: background 0.1s ease, color 0.1s ease, border-color 0.1s ease;
}
.cat-pill:hover { color: var(--su-text); border-color: var(--su-border-strong); }
.cat-pill.active {
  background: var(--su-accent-soft); color: var(--su-accent);
  border-color: var(--su-accent);
}

/* Lista de módulos: columna vertical, tarjeta a lo ancho de la bandeja.
   Es el único elemento que scrollea; ocupa todo el alto restante. */
.lib-list {
  flex: 1; min-height: 0; overflow-y: auto;
  display: flex; flex-direction: column; gap: 8px; padding: 8px 14px 16px;
}
.cat-head {
  margin: 10px 0 0; font-size: 0.72rem; font-weight: 800;
  text-transform: uppercase; letter-spacing: 0.04em;
  color: var(--su-text-dim);
}
.module-card {
  width: 100%; min-height: 76px; padding: 8px 12px 8px 8px;
  display: flex; flex-direction: row; align-items: center; gap: 10px; text-align: left;
  background: var(--su-panel);
  border: 1px solid var(--su-border); border-left-width: 3px; border-left-style: solid;
  border-radius: var(--su-radius);
  color: var(--su-text); cursor: pointer;
  transition: transform 0.1s ease, border-color 0.1s ease, box-shadow 0.1s ease;
}
.module-card:hover { border-color: var(--su-border-strong); transform: translateX(2px); box-shadow: var(--su-shadow); }
.module-card.custom { border-left-color: #a855f7; }
.module-card.create-piece { border-left-color: var(--su-ok); border-style: dashed; }
.card-thumb {
  flex: 0 0 76px; width: 76px; height: 64px;
  background: var(--su-panel-2); border: 1px solid var(--su-border); border-radius: 6px;
  display: flex; align-items: center; justify-content: center; overflow: hidden;
}
.card-thumb.plus { font-size: 1.6rem; color: var(--su-ok); border-style: dashed; }
.card-info { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.card-name { font-weight: 700; font-size: 0.9rem; line-height: 1.15; overflow-wrap: anywhere; }
.card-dims { color: var(--su-text-dim); font-size: 0.76rem; }
.card-cat { font-size: 0.68rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; }
</style>
