<!-- Ventana flotante genérica: título + arrastre + resize nativo + cerrar.
     La usa EditorTray.vue para Biblioteca/BOM/Corte/Ambiente/Presupuesto —
     cada sección es una instancia independiente montada por separado, así que
     se pueden tener varias abiertas a la vez, cada una movida/redimensionada
     sin afectar a las demás.
     El tamaño usa `resize: both` nativo del navegador (sin JS) — por eso el
     ancho/alto inicial se aplica UNA sola vez sobre el elemento (onMounted,
     vía la API del DOM) en vez de con un :style reactivo: si acompañara a
     `pos` en el :style, cada re-render (p.ej. al arrastrar) pisaría el tamaño
     que el usuario ya redimensionó a mano con el handle nativo.
     En pantallas táctiles (≤1024px) se vuelve casi de pantalla completa, fija,
     sin arrastre ni resize — no entran varias ventanitas chicas en un celular. -->
<template>
  <div class="fp" ref="fpEl" :style="{ left: pos.x + 'px', top: pos.y + 'px' }">
    <header class="fp-head" @pointerdown="startDrag">
      <span class="fp-title">{{ title }}</span>
      <button class="fp-close" @click="$emit('close')" aria-label="Cerrar">✕</button>
    </header>
    <div class="fp-body"><slot /></div>
  </div>
</template>

<script setup>
import { reactive, ref, onMounted } from 'vue'

const props = defineProps({
  title: { type: String, required: true },
  initialX: { type: Number, default: 40 },
  initialY: { type: Number, default: 80 },
  initialW: { type: Number, default: 520 },
  initialH: { type: Number, default: 480 }
})
defineEmits(['close'])

const fpEl = ref(null)
const pos = reactive({ x: props.initialX, y: props.initialY })

onMounted(() => {
  if (!fpEl.value) return
  fpEl.value.style.width = props.initialW + 'px'
  fpEl.value.style.height = props.initialH + 'px'
})

let dragging = null
function startDrag(e) {
  if (e.target.closest('.fp-close')) return
  dragging = { startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y }
  window.addEventListener('pointermove', onDrag)
  window.addEventListener('pointerup', stopDrag)
}
function onDrag(e) {
  if (!dragging) return
  pos.x = Math.max(0, dragging.origX + (e.clientX - dragging.startX))
  pos.y = Math.max(0, dragging.origY + (e.clientY - dragging.startY))
}
function stopDrag() {
  dragging = null
  window.removeEventListener('pointermove', onDrag)
  window.removeEventListener('pointerup', stopDrag)
}
</script>

<style scoped>
.fp {
  position: absolute; z-index: var(--su-z-modal);
  min-width: 280px; min-height: 200px;
  max-width: 90vw; max-height: 85vh;
  display: flex; flex-direction: column;
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: var(--su-radius);
  box-shadow: var(--su-shadow-float);
  overflow: auto; /* junto con `resize` habilita el handle nativo del navegador */
  resize: both;
}
.fp-head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 8px 10px; background: var(--su-panel-2); border-bottom: 1px solid var(--su-border);
  cursor: move; flex-shrink: 0; touch-action: none; user-select: none;
}
.fp-title { font-size: 0.8rem; font-weight: 700; color: var(--su-text); }
.fp-close { background: none; border: none; color: var(--su-text-dim); cursor: pointer; font-size: 0.95rem; padding: 2px 4px; }
.fp-close:hover { color: var(--su-danger); }
.fp-body { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; }

@media (max-width: 1024px) {
  .fp {
    position: fixed; inset: 12px !important; width: auto !important; height: auto !important;
    max-width: none; max-height: none; resize: none;
  }
  .fp-head { cursor: default; }
}
</style>
