<!-- Propiedades del accesorio seleccionado (electrodomésticos, camas, sillas,
     TV, modelos importados): nombre, medidas, posición X/Z, altura desde el
     piso, giro, bloquear, duplicar y eliminar. Hermano de RightPanel. -->
<template>
  <div v-if="acc" class="ac-panel">
    <div class="ac-head">
      <span class="ac-icon">{{ acc.icon }}</span>
      <input class="ac-name" :value="acc.name" @change="set({ name: $event.target.value })" />
      <button class="ac-lock" :class="{ on: acc.locked }" @click="project.toggleLock('accessories', acc.id)"
        :title="acc.locked ? 'Bloqueado: tocá para desbloquear' : 'Bloquear (no se mueve ni cambia de medida)'">{{ acc.locked ? '🔒' : '🔓' }}</button>
      <button class="ac-x" @click="project.selectAccessory(null)" aria-label="Cerrar">✕</button>
    </div>

    <div class="ac-sec">Medidas (mm)</div>
    <label v-for="d in DIMS" :key="d.key" class="ac-row">{{ d.label }}
      <input type="number" min="10" step="10" :value="acc.dimensions[d.key]" :disabled="acc.locked"
        @change="project.resizeAccessory(acc.id, { [d.key]: +$event.target.value })" />
    </label>

    <template v-if="def?.sizes">
      <div v-for="(vals, key) in def.sizes" :key="key" class="ac-sizes">
        <span>{{ key === 'width' ? 'Ancho' : 'Prof.' }}</span>
        <button v-for="v in vals" :key="v" :class="{ on: acc.dimensions[key] === v }" :disabled="acc.locked"
          @click="project.resizeAccessory(acc.id, { [key]: v })">{{ v / 10 }}</button>
      </div>
      <p class="ac-tip">Medidas estándar en cm; arriba podés poner cualquier otra.</p>
    </template>

    <div class="ac-sec">Ubicación (mm)</div>
    <label class="ac-row">Altura desde el piso
      <input type="number" min="0" step="10" :value="acc.transform.y || 0" :disabled="acc.locked"
        @change="move({ y: Math.max(0, +$event.target.value || 0) })" />
    </label>
    <div class="ac-xyz">
      <label>X <input type="number" step="10" :value="Math.round(acc.transform.x)" :disabled="acc.locked" @change="move({ x: +$event.target.value || 0 })" /></label>
      <label>Z <input type="number" step="10" :value="Math.round(acc.transform.z)" :disabled="acc.locked" @change="move({ z: +$event.target.value || 0 })" /></label>
    </div>
    <div class="ac-quick">
      <button :disabled="acc.locked" @click="move({ y: 0 })" title="Apoyar en el piso">Al piso</button>
      <button :disabled="acc.locked" @click="move({ y: 900 })" title="Sobre la mesada (900 mm)">Sobre mesada</button>
    </div>

    <div class="ac-sec">Giro</div>
    <div class="ac-rot">
      <button :disabled="acc.locked" @click="project.rotateAccessory(acc.id, -90)" title="Girar 90° a la izquierda">⟲ 90°</button>
      <button :disabled="acc.locked" @click="project.rotateAccessory(acc.id, 90)" title="Girar 90° a la derecha">⟳ 90°</button>
      <label>° <input type="number" step="15" :value="acc.transform.rotation_y || 0" :disabled="acc.locked"
        @change="project.setAccessoryRotation(acc.id, +$event.target.value || 0)" /></label>
    </div>

    <div class="ac-actions">
      <button @click="project.duplicateAccessory(acc.id)">⧉ Duplicar</button>
      <button class="danger" @click="project.removeAccessory(acc.id)">🗑 Eliminar</button>
    </div>
    <p class="ac-tip">Arrastralo en el 3D para moverlo: se pega a muebles y paredes.</p>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useProjectStore } from '../../stores/project'
import { getAccessory } from '../../engine/accessories.js'

const project = useProjectStore()
const acc = computed(() => project.accessories.find((a) => a.id === project.selectedAccessoryId) || null)
const def = computed(() => (acc.value ? getAccessory(acc.value.catalogId) : null))
const DIMS = [{ key: 'width', label: 'Ancho' }, { key: 'height', label: 'Alto' }, { key: 'depth', label: 'Profundidad' }]

function move(partial) {
  const t = acc.value.transform
  project.moveAccessory(acc.value.id, partial.x ?? t.x, partial.y ?? (t.y || 0), partial.z ?? t.z)
}
function set(partial) {
  project.updateAccessory(acc.value.id, partial)
}
</script>

<style scoped>
.ac-panel {
  position: absolute; right: 44px; top: 64px; z-index: var(--su-z-overlay);
  width: 260px; max-height: calc(100% - 80px); overflow-y: auto;
  display: flex; flex-direction: column; gap: 6px; padding: 12px;
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 12px;
  box-shadow: var(--su-shadow-float); color: var(--su-text); font-size: 0.8rem;
}
.ac-head { display: flex; align-items: center; gap: 6px; }
.ac-icon { font-size: 1.1rem; }
.ac-name { flex: 1; min-width: 0; background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); border-radius: 6px; padding: 4px 6px; font-weight: 700; }
.ac-lock { border: 1px solid var(--su-border); background: var(--su-panel-2); border-radius: 6px; cursor: pointer; padding: 2px 6px; }
.ac-lock.on { background: color-mix(in srgb, #e0a800 25%, var(--su-panel)); border-color: #e0a800; }
.ac-x { background: none; border: none; color: var(--su-text-dim); cursor: pointer; font-size: 0.9rem; }
.ac-sec { margin-top: 6px; font-size: 0.7rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: var(--su-text-dim); }
.ac-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.ac-row input, .ac-xyz input, .ac-rot input { width: 84px; background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); border-radius: 6px; padding: 3px 5px; }
.ac-xyz { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.ac-xyz label, .ac-rot label { display: flex; align-items: center; gap: 4px; color: var(--su-text-dim); }
.ac-xyz input { width: 100%; min-width: 0; }
.ac-quick, .ac-rot, .ac-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.ac-rot input { width: 60px; }
.ac-quick button, .ac-rot button, .ac-actions button {
  flex: 1 1 auto; min-height: 32px; padding: 0 8px; border-radius: 8px; cursor: pointer;
  background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); font-size: 0.76rem; font-weight: 600;
}
.ac-actions { margin-top: 6px; }
.ac-sizes { display: flex; align-items: center; gap: 4px; }
.ac-sizes span { width: 42px; color: var(--su-text-dim); font-size: 0.74rem; }
.ac-sizes button {
  flex: 1; min-height: 28px; border-radius: 6px; cursor: pointer; font-weight: 600;
  background: var(--su-panel-2); border: 1px solid var(--su-border); color: var(--su-text); font-size: 0.74rem;
}
.ac-sizes button.on { background: var(--su-accent-soft); border-color: var(--su-accent); color: var(--su-accent); }
.ac-actions .danger { color: var(--su-danger); }
button:disabled, input:disabled { opacity: 0.5; cursor: default; }
.ac-tip { margin: 4px 0 0; font-size: 0.72rem; color: var(--su-text-dim); }
</style>
