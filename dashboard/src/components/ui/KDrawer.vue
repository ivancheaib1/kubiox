<!-- Panel lateral para crear/editar (formularios), en vez de formularios sueltos
     arriba de las tablas. v-model:open. Esc o el fondo lo cierran. En el celular
     ocupa toda la pantalla. Slots: default (contenido) y footer (botones). -->
<template>
  <Teleport to="body">
    <Transition name="k-drawer">
      <div v-if="open" class="k-drawer-root" role="dialog" aria-modal="true" :aria-label="title" @keydown.esc="close">
        <div class="k-drawer-back" @click="close"></div>
        <aside class="k-drawer" :style="{ '--w': width }">
          <header class="k-drawer-head">
            <span v-if="icon" class="k-drawer-ico"><KIcon :name="icon" :size="20" /></span>
            <div class="min-w-0 flex-1">
              <p class="k-drawer-title">{{ title }}</p>
              <p v-if="subtitle" class="k-drawer-sub">{{ subtitle }}</p>
            </div>
            <button ref="closeBtn" type="button" class="k-icon-btn" aria-label="Cerrar" @click="close"><KIcon name="x" /></button>
          </header>
          <div class="k-drawer-body"><slot /></div>
          <footer v-if="$slots.footer" class="k-drawer-foot"><slot name="footer" /></footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, watch, nextTick } from 'vue'
import KIcon from './KIcon.vue'

const props = defineProps({ open: Boolean, title: { type: String, default: '' }, subtitle: String, icon: String, width: { type: String, default: '480px' } })
const emit = defineEmits(['update:open', 'close'])
const closeBtn = ref(null)
function close() { emit('update:open', false); emit('close') }
// Al abrir: foco en el primer campo (o en cerrar), para usarlo con teclado.
watch(() => props.open, async (v) => {
  if (!v) return
  await nextTick()
  const root = closeBtn.value?.closest('.k-drawer')
  const first = root?.querySelector('.k-drawer-body input:not([type=hidden]), .k-drawer-body select, .k-drawer-body textarea')
  ;(first || closeBtn.value)?.focus()
})
</script>

<style scoped>
.k-drawer-root { position: fixed; inset: 0; z-index: 80; }
.k-drawer-back { position: absolute; inset: 0; background: rgba(15, 12, 10, 0.42); backdrop-filter: blur(2px); }
.k-drawer {
  position: absolute; top: 0; right: 0; bottom: 0; width: min(100%, var(--w)); display: flex; flex-direction: column;
  background: var(--k-surface); box-shadow: -20px 0 60px -20px rgba(0, 0, 0, 0.35);
}
.k-drawer-head { display: flex; align-items: center; gap: 12px; padding: 18px 20px; border-bottom: 1px solid var(--k-line); }
.k-drawer-ico { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; color: var(--k-accent); background: var(--k-accent-soft); }
.k-drawer-title { margin: 0; font-weight: 800; font-size: 1.1rem; letter-spacing: -0.01em; }
.k-drawer-sub { margin: 2px 0 0; font-size: 0.82rem; color: var(--k-dim); }
.k-drawer-body { flex: 1; overflow-y: auto; padding: 20px; display: grid; gap: 14px; align-content: start; }
.k-drawer-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 14px 20px; border-top: 1px solid var(--k-line); background: #fcfbfa; }
.k-drawer-enter-active, .k-drawer-leave-active { transition: opacity 0.2s ease; }
.k-drawer-enter-active .k-drawer, .k-drawer-leave-active .k-drawer { transition: transform 0.25s cubic-bezier(.2, .8, .2, 1); }
.k-drawer-enter-from, .k-drawer-leave-to { opacity: 0; }
.k-drawer-enter-from .k-drawer, .k-drawer-leave-to .k-drawer { transform: translateX(100%); }
</style>
