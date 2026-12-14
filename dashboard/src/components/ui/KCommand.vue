<!-- Buscador rápido (Ctrl+K / ⌘K): ir a cualquier sección, crear algo y buscar
     datos (clientes, proyectos, usuarios… según el panel). Flechas + Enter. -->
<template>
  <Teleport to="body">
    <Transition name="k-cmd">
      <div v-if="open" class="k-cmd-root" role="dialog" aria-modal="true" aria-label="Buscar" @keydown="onKey">
        <div class="k-cmd-back" @click="close"></div>
        <div class="k-cmd">
          <div class="k-cmd-input">
            <KIcon name="search" :size="20" />
            <input ref="input" v-model="q" placeholder="Buscar secciones, clientes, proyectos…" aria-label="Buscar" />
            <kbd>Esc</kbd>
          </div>
          <div class="k-cmd-list" role="listbox">
            <template v-for="g in groups" :key="g.label">
              <p v-if="g.items.length" class="k-cmd-group">{{ g.label }}</p>
              <button v-for="it in g.items" :key="it.key" type="button" role="option" class="k-cmd-item"
                :class="{ on: it.key === active?.key }" :aria-selected="it.key === active?.key"
                @mouseenter="activeKey = it.key" @click="go(it)">
                <span class="k-cmd-ico"><KIcon :name="it.icon || 'chevronRight'" /></span>
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-semibold">{{ it.label }}</span>
                  <span v-if="it.sub" class="block truncate text-xs" style="color: var(--k-faint)">{{ it.sub }}</span>
                </span>
                <KIcon name="chevronRight" :size="16" class="opacity-40" />
              </button>
            </template>
            <p v-if="searching" class="k-cmd-empty">Buscando…</p>
            <p v-else-if="!flat.length" class="k-cmd-empty">Sin resultados para “{{ q }}”.</p>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import KIcon from './KIcon.vue'

const props = defineProps({
  open: Boolean,
  nav: { type: Array, default: () => [] }, // [{ label, icon, to | href }]
  quick: { type: Array, default: () => [] }, // [{ label, icon, to }]
  search: { type: Function, default: null } // async (q) => [{ label, sub, icon, to }]
})
const emit = defineEmits(['update:open'])
const router = useRouter()
const input = ref(null)
const q = ref('')
const results = ref([])
const searching = ref(false)
const activeKey = ref(null)

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const match = (it) => !q.value || norm(it.label + ' ' + (it.sub || '')).includes(norm(q.value))
const groups = computed(() => [
  { label: 'Ir a', items: props.nav.filter(match).map((it, i) => ({ ...it, key: `n${i}` })) },
  { label: 'Crear', items: props.quick.filter(match).map((it, i) => ({ ...it, key: `q${i}` })) },
  { label: 'Resultados', items: results.value.map((it, i) => ({ ...it, key: `r${i}` })) }
])
const flat = computed(() => groups.value.flatMap((g) => g.items))
const active = computed(() => flat.value.find((i) => i.key === activeKey.value) || flat.value[0])

let timer = 0
watch(q, (v) => {
  clearTimeout(timer)
  results.value = []
  if (!props.search || v.trim().length < 2) { searching.value = false; return }
  searching.value = true
  timer = setTimeout(async () => {
    try { results.value = (await props.search(v.trim())) || [] } catch { results.value = [] }
    searching.value = false
  }, 250)
})
watch(() => props.open, async (v) => {
  if (!v) return
  q.value = ''; results.value = []; activeKey.value = null
  await nextTick(); input.value?.focus()
})
function close() { emit('update:open', false) }
function go(it) {
  close()
  if (it.href) window.open(it.href, '_blank', 'noopener')
  else if (it.to) router.push(it.to)
  else it.run?.()
}
function onKey(e) {
  if (e.key === 'Escape') { close(); return }
  const list = flat.value
  if (!list.length) return
  const i = Math.max(0, list.findIndex((x) => x.key === active.value?.key))
  if (e.key === 'ArrowDown') { e.preventDefault(); activeKey.value = list[(i + 1) % list.length].key }
  else if (e.key === 'ArrowUp') { e.preventDefault(); activeKey.value = list[(i - 1 + list.length) % list.length].key }
  else if (e.key === 'Enter') { e.preventDefault(); if (active.value) go(active.value) }
}
</script>

<style scoped>
.k-cmd-root { position: fixed; inset: 0; z-index: 95; display: flex; justify-content: center; align-items: flex-start; padding: 10vh 16px 16px; }
.k-cmd-back { position: absolute; inset: 0; background: rgba(15, 12, 10, 0.45); backdrop-filter: blur(3px); }
.k-cmd { position: relative; width: min(100%, 620px); max-height: 70vh; display: flex; flex-direction: column; border-radius: 20px; background: var(--k-surface); box-shadow: 0 40px 100px -30px rgba(0, 0, 0, 0.55); overflow: hidden; }
.k-cmd-input { display: flex; align-items: center; gap: 10px; padding: 14px 18px; border-bottom: 1px solid var(--k-line); color: var(--k-faint); }
.k-cmd-input input { flex: 1; border: 0; outline: none; font: inherit; font-size: 1.05rem; color: var(--k-text); background: transparent; }
kbd { font: 600 11px/1 ui-monospace, monospace; padding: 4px 6px; border-radius: 6px; border: 1px solid var(--k-line-strong); color: var(--k-faint); }
.k-cmd-list { overflow-y: auto; padding: 8px; }
.k-cmd-group { margin: 8px 10px 4px; font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: var(--k-faint); }
.k-cmd-item { width: 100%; display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 12px; text-align: left; font-size: 0.92rem; color: var(--k-text); }
.k-cmd-item.on { background: var(--k-accent-soft); }
.k-cmd-ico { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; color: var(--k-accent); background: var(--k-accent-soft); flex: none; }
.k-cmd-item.on .k-cmd-ico { background: var(--k-surface); }
.k-cmd-empty { padding: 18px; text-align: center; color: var(--k-faint); font-size: 0.9rem; }
.k-cmd-enter-active, .k-cmd-leave-active { transition: opacity 0.15s ease; }
.k-cmd-enter-from, .k-cmd-leave-to { opacity: 0; }
</style>
