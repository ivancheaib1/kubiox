<!-- Mini-selector de la herramienta Pintar (B2). Overlay flotante pegado al
     rail; solo se muestra con project.tool === 'paint'. Elegir un chip de
     material, un color libre, o "usar material del módulo" fija
     project.activeMaterial; después, tocar una pieza en el visor la pinta
     (la integración del click vive en ThreeViewer.vue). -->
<template>
  <div v-if="project.tool === 'paint'" class="paint-palette">
    <div class="pp-title">Pintar con</div>
    <div class="pp-chips">
      <button
        v-for="m in paintableMaterials"
        :key="m.code"
        class="pp-chip"
        :class="{ active: isActiveMaterial(m.code) }"
        :title="m.name"
        :style="{ background: m.color_hex }"
        @click="project.setActiveMaterial({ type: 'material', id: m.code })"
      ><span class="pp-chip-label">{{ m.name }}</span></button>
    </div>
    <label class="pp-color">
      <span>Color libre</span>
      <input
        type="color"
        :value="activeColorHex"
        @input="project.setActiveMaterial({ type: 'color', hex: $event.target.value })"
      />
    </label>
    <button
      class="pp-module"
      :class="{ active: project.activeMaterial && project.activeMaterial.type === 'module' }"
      @click="project.setActiveMaterial({ type: 'module' })"
    >↺ Usar material del módulo</button>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useProjectStore } from '../../stores/project'
import { useCatalogStore } from '../../stores/catalog'

const project = useProjectStore()
const catalog = useCatalogStore()

// Placas de MAVEQ y las propias (más vidrio/espejo); sin las genéricas viejas.
const paintableMaterials = computed(() => catalog.materials.filter((m) => m.color_hex &&
  (String(m.code).startsWith('MV-') || m.custom || m.type === 'vidrio' || m.type === 'espejo')))

function isActiveMaterial(code) {
  const a = project.activeMaterial
  return !!a && a.type === 'material' && a.id === code
}

const activeColorHex = computed(() =>
  project.activeMaterial && project.activeMaterial.type === 'color'
    ? project.activeMaterial.hex
    : '#f5f5f0'
)
</script>

<style scoped>
.paint-palette {
  position: absolute;
  left: calc(var(--su-rail-w) + 8px);
  top: 80px;
  z-index: var(--su-z-overlay);
  width: 220px;
  max-height: calc(100% - 140px);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  background: var(--su-panel);
  border: 1px solid var(--su-border);
  border-radius: var(--su-radius);
  box-shadow: var(--su-shadow-float);
}
.pp-title {
  font-size: 0.72rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--su-text-dim);
}
.pp-chips {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
}
.pp-chip {
  height: 40px;
  border: 1px solid var(--su-border);
  border-radius: 6px;
  cursor: pointer;
  position: relative;
  overflow: hidden;
}
.pp-chip.active {
  outline: 2px solid var(--su-accent);
  outline-offset: 1px;
}
.pp-chip-label {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  font-size: 0.6rem;
  line-height: 1.1;
  padding: 2px 3px;
  /* Colores fijos a propósito: es un velo de legibilidad sobre el color
     arbitrario del material (swatch), tiene que leerse igual en cualquier tema. */
  background: color-mix(in srgb, var(--su-panel) 88%, transparent);
  color: var(--su-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pp-color {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.8rem;
  color: var(--su-text);
}
.pp-color input {
  width: 44px;
  height: 32px;
  border: 1px solid var(--su-border);
  border-radius: 6px;
  background: none;
  cursor: pointer;
}
.pp-module {
  min-height: var(--su-tap);
  border: 1px solid var(--su-border);
  border-radius: var(--su-radius);
  background: var(--su-panel-2);
  color: var(--su-text);
  font-size: 0.8rem;
  cursor: pointer;
}
.pp-module.active {
  background: var(--su-accent-soft);
  border-color: var(--su-accent);
  color: var(--su-accent);
}
</style>
