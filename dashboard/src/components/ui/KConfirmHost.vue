<!-- Diálogo de confirmación (confirm.js). Se monta una vez en AppShell. -->
<template>
  <Teleport to="body">
    <Transition name="k-confirm">
      <div v-if="state.open" class="k-confirm-root" role="alertdialog" aria-modal="true" :aria-label="state.title" @keydown.esc="answerConfirm(false)">
        <div class="k-confirm-back" @click="answerConfirm(false)"></div>
        <div class="k-confirm">
          <span class="k-confirm-ico" :class="{ danger: state.danger }"><KIcon :name="state.danger ? 'trash' : 'info'" :size="22" /></span>
          <p class="k-confirm-title">{{ state.title }}</p>
          <p class="k-confirm-text">{{ state.text }}</p>
          <div class="k-confirm-actions">
            <button type="button" class="k-btn-ghost" @click="answerConfirm(false)">Cancelar</button>
            <button ref="okBtn" type="button" :class="state.danger ? 'k-btn k-confirm-danger' : 'k-btn-primary'" @click="answerConfirm(true)">{{ state.okLabel }}</button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import KIcon from './KIcon.vue'
import { confirmState as state, answerConfirm } from './confirm.js'

const okBtn = ref(null)
onMounted(() => { state.hostReady = true })
onBeforeUnmount(() => { state.hostReady = false })
watch(() => state.open, async (v) => { if (v) { await nextTick(); okBtn.value?.focus() } })
</script>

<style scoped>
.k-confirm-root { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; padding: 16px; }
.k-confirm-back { position: absolute; inset: 0; background: rgba(15, 12, 10, 0.45); backdrop-filter: blur(2px); }
.k-confirm { position: relative; width: min(100%, 420px); padding: 24px; border-radius: 20px; background: var(--k-surface); box-shadow: 0 30px 80px -20px rgba(0, 0, 0, 0.45); text-align: center; }
.k-confirm-ico { display: inline-grid; place-items: center; width: 52px; height: 52px; border-radius: 16px; color: var(--k-accent); background: var(--k-accent-soft); }
.k-confirm-ico.danger { color: var(--k-danger); background: var(--k-danger-soft); }
.k-confirm-title { margin: 14px 0 6px; font-size: 1.15rem; font-weight: 800; }
.k-confirm-text { margin: 0; color: var(--k-dim); font-size: 0.92rem; line-height: 1.5; white-space: pre-line; }
.k-confirm-actions { display: flex; justify-content: center; gap: 8px; margin-top: 20px; }
.k-confirm-danger { background: var(--k-danger); color: #fff; }
.k-confirm-danger:hover { background: #b91c1c; }
.k-confirm-enter-active, .k-confirm-leave-active { transition: opacity 0.18s ease; }
.k-confirm-enter-from, .k-confirm-leave-to { opacity: 0; }
</style>
