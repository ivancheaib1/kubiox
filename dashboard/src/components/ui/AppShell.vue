<!-- Estructura común de los paneles (usuario, admin y partner): menú lateral con
     íconos (plegable, cajón en el celular), barra superior con la sección actual,
     buscador rápido (Ctrl+K), "+ Nuevo" y menú de usuario. El color de acento
     sale del rol (data-role → style.css). -->
<template>
  <div class="k-shell" :data-role="role" :class="{ collapsed }">
    <div v-if="drawer" class="k-shell-back" @click="drawer = false"></div>

    <aside class="k-side" :class="{ open: drawer }" aria-label="Menú principal">
      <div class="k-side-brand">
        <span class="k-side-dot"></span>
        <span class="k-side-brand-text">
          <span class="k-side-name">{{ brand }}</span>
          <span v-if="brandSub" class="k-side-sub">{{ brandSub }}</span>
        </span>
        <button type="button" class="k-side-close" aria-label="Cerrar menú" @click="drawer = false"><KIcon name="x" /></button>
      </div>

      <nav class="k-side-nav">
        <div v-for="g in groups" :key="g.label || g.items[0]?.label" class="k-side-group">
          <p v-if="g.label" class="k-side-label">{{ g.label }}</p>
          <template v-for="it in g.items" :key="it.label">
            <a v-if="it.href" :href="it.href" target="_blank" rel="noopener" class="k-side-item" :title="collapsed ? it.label : undefined">
              <KIcon :name="it.icon" :size="19" /><span class="k-side-text">{{ it.label }}</span>
              <KIcon name="external" :size="14" class="k-side-ext" />
            </a>
            <router-link v-else :to="it.to" class="k-side-item" :class="{ active: isActive(it) }" :title="collapsed ? it.label : undefined">
              <KIcon :name="it.icon" :size="19" /><span class="k-side-text">{{ it.label }}</span>
              <span v-if="it.badge" class="k-side-badge" :class="it.badgeTone">{{ it.badge }}</span>
              <KIcon v-if="it.locked" name="lock" :size="14" class="k-side-ext" />
            </router-link>
          </template>
        </div>
      </nav>

      <div class="k-side-foot">
        <div class="k-side-user">
          <span class="k-avatar">{{ initials }}</span>
          <span class="k-side-text min-w-0">
            <span class="block truncate text-sm font-bold">{{ userName }}</span>
            <span class="block truncate text-xs opacity-60">{{ userEmail }}</span>
          </span>
        </div>
        <button type="button" class="k-side-item" :title="collapsed ? 'Cerrar sesión' : undefined" @click="logout">
          <KIcon name="logout" :size="19" /><span class="k-side-text">Cerrar sesión</span>
        </button>
        <button type="button" class="k-side-collapse" :aria-label="collapsed ? 'Expandir menú' : 'Plegar menú'" @click="toggleCollapsed">
          <KIcon :name="collapsed ? 'chevronRight' : 'chevronLeft'" :size="16" />
        </button>
      </div>
    </aside>

    <div class="k-main">
      <slot name="banner" />
      <header class="k-top">
        <button type="button" class="k-icon-btn k-top-menu" aria-label="Abrir menú" @click="drawer = true"><KIcon name="menu" /></button>
        <p class="k-top-title">
          <KIcon v-if="current?.icon" :name="current.icon" :size="18" />
          <span class="truncate">{{ current?.label || brand }}</span>
        </p>
        <button type="button" class="k-top-search" @click="cmdOpen = true">
          <KIcon name="search" :size="17" /><span>Buscar…</span><kbd>Ctrl K</kbd>
        </button>
        <button type="button" class="k-icon-btn k-top-search-mobile" aria-label="Buscar" @click="cmdOpen = true"><KIcon name="search" /></button>
        <div v-if="quick.length" class="relative">
          <button type="button" class="k-btn-primary k-btn-sm" :aria-expanded="quickOpen" @click="quickOpen = !quickOpen">
            <KIcon name="plus" :size="16" /><span class="hidden sm:inline">Nuevo</span>
          </button>
          <div v-if="quickOpen" class="k-menu" @click="quickOpen = false">
            <router-link v-for="a in quick" :key="a.label" :to="a.to" class="k-menu-item"><KIcon :name="a.icon" :size="17" />{{ a.label }}</router-link>
          </div>
        </div>
      </header>
      <main class="k-content"><slot /></main>
    </div>

    <KCommand v-model:open="cmdOpen" :nav="flatNav" :quick="quick" :search="search" />
    <KConfirmHost />
    <div v-if="quickOpen" class="fixed inset-0 z-40" @click="quickOpen = false"></div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../../stores/auth'
import KIcon from './KIcon.vue'
import KCommand from './KCommand.vue'
import KConfirmHost from './KConfirmHost.vue'

const props = defineProps({
  role: { type: String, default: 'user' },
  brand: { type: String, default: 'Kubiox' },
  brandSub: String,
  groups: { type: Array, default: () => [] },
  quick: { type: Array, default: () => [] },
  search: { type: Function, default: null }
})
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const drawer = ref(false)
const cmdOpen = ref(false)
const quickOpen = ref(false)
const COLLAPSE_KEY = 'k-side-collapsed'
const collapsed = ref(false)
try { collapsed.value = localStorage.getItem(COLLAPSE_KEY) === '1' } catch { /* sin storage */ }
function toggleCollapsed() {
  collapsed.value = !collapsed.value
  try { localStorage.setItem(COLLAPSE_KEY, collapsed.value ? '1' : '0') } catch { /* sin storage */ }
}

const flatNav = computed(() => props.groups.flatMap((g) => g.items))
// Ítem activo: el que coincide con la ruta (o con su prefijo, ej. /me/clients/123 → Clientes).
function resolved(it) { try { return router.resolve(it.to).path } catch { return '' } }
function isActive(it) {
  if (!it.to) return false
  const p = resolved(it)
  if (it.exact) return route.path === p
  return route.path === p || (p.length > 1 && route.path.startsWith(p + '/'))
}
const current = computed(() => {
  let best = null
  for (const it of flatNav.value) if (isActive(it) && (!best || resolved(it).length > resolved(best).length)) best = it
  return best
})

const userName = computed(() => auth.user?.full_name || auth.user?.business_name || auth.user?.email || '')
const userEmail = computed(() => auth.user?.email || '')
const initials = computed(() => (userName.value || '?').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join(''))

watch(() => route.fullPath, () => { drawer.value = false; quickOpen.value = false })
function onKey(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); cmdOpen.value = !cmdOpen.value }
}
// Paneles y diálogos se montan en <body> (Teleport): el rol va también en <html>
// para que tomen el mismo color de acento.
watch(() => props.role, (r) => { document.documentElement.dataset.role = r }, { immediate: true })
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
function logout() {
  auth.logout()
  router.push({ name: 'login' })
}
</script>

<style scoped>
.k-shell { --side-w: 252px; display: flex; min-height: 100vh; background: var(--k-bg); }
.k-shell.collapsed { --side-w: 76px; }
.k-shell-back { position: fixed; inset: 0; z-index: 45; background: rgba(15, 12, 10, 0.45); }

/* Menú lateral oscuro */
.k-side {
  position: fixed; inset: 0 auto 0 0; z-index: 50; width: 268px; display: flex; flex-direction: column;
  background: #15110f; color: rgba(255, 255, 255, 0.78); transform: translateX(-100%); transition: transform 0.25s ease, width 0.25s ease;
}
.k-side.open { transform: none; }
.k-side-brand { display: flex; align-items: center; gap: 10px; padding: 18px 18px 14px; }
.k-side-dot { flex: none; width: 14px; height: 14px; border-radius: 50%; background: #d93a00; box-shadow: 0 0 14px rgba(217, 58, 0, 0.8); }
.k-side-brand-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.k-side-name { font-weight: 900; font-size: 1.05rem; letter-spacing: 0.01em; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.k-side-sub { font-size: 0.7rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--k-accent); filter: brightness(1.35); }
.k-side-close { color: rgba(255, 255, 255, 0.6); padding: 6px; border-radius: 8px; }
.k-side-nav { flex: 1; overflow-y: auto; padding: 4px 10px 12px; }
.k-side-group + .k-side-group { margin-top: 10px; }
.k-side-label { margin: 10px 10px 6px; font-size: 10.5px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; color: rgba(255, 255, 255, 0.35); white-space: nowrap; }
.k-side-item {
  width: 100%; display: flex; align-items: center; gap: 12px; padding: 9px 12px; border-radius: 12px; font-size: 0.92rem; font-weight: 600;
  color: rgba(255, 255, 255, 0.72); transition: background-color 0.15s, color 0.15s; text-align: left; white-space: nowrap;
}
.k-side-item:hover { background: rgba(255, 255, 255, 0.06); color: #fff; }
.k-side-item.active { background: color-mix(in srgb, var(--k-accent) 22%, transparent); color: #fff; box-shadow: inset 3px 0 0 var(--k-accent); }
.k-side-item.active :deep(.k-icon) { color: var(--k-accent); filter: brightness(1.4); }
.k-side-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.k-side-ext { opacity: 0.45; }
.k-side-badge { min-width: 22px; padding: 1px 7px; border-radius: 999px; font-size: 11px; font-weight: 800; text-align: center; color: #fff; background: var(--k-accent); }
.k-side-foot { padding: 10px; border-top: 1px solid rgba(255, 255, 255, 0.08); display: grid; gap: 2px; }
.k-side-user { display: flex; align-items: center; gap: 10px; padding: 8px 10px; color: #fff; }
.k-avatar { flex: none; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 0.8rem; color: #fff; background: var(--k-accent); }
.k-side-collapse { display: none; justify-self: end; width: 30px; height: 30px; border-radius: 8px; place-items: center; color: rgba(255, 255, 255, 0.5); }
.k-side-collapse:hover { background: rgba(255, 255, 255, 0.08); color: #fff; }

/* Contenido */
.k-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.k-top {
  position: sticky; top: 0; z-index: 30; display: flex; align-items: center; gap: 10px; padding: 10px clamp(14px, 3vw, 28px);
  background: color-mix(in srgb, var(--k-bg) 85%, transparent); backdrop-filter: blur(12px); border-bottom: 1px solid var(--k-line);
}
.k-top-title { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; margin: 0; font-weight: 800; font-size: 0.95rem; color: var(--k-dim); }
.k-top-title :deep(.k-icon) { color: var(--k-accent); }
.k-top-search {
  display: none; align-items: center; gap: 10px; min-width: 260px; height: 40px; padding: 0 10px 0 14px; border-radius: 12px;
  background: var(--k-surface); border: 1px solid var(--k-line-strong); color: var(--k-faint); font-size: 0.9rem;
}
.k-top-search:hover { border-color: var(--k-accent); }
.k-top-search span { flex: 1; text-align: left; }
kbd { font: 600 11px/1 ui-monospace, monospace; padding: 4px 6px; border-radius: 6px; border: 1px solid var(--k-line-strong); }
.k-content { flex: 1; padding: clamp(16px, 3vw, 32px); max-width: 1440px; width: 100%; }
.k-menu { position: absolute; right: 0; top: calc(100% + 6px); z-index: 50; min-width: 220px; padding: 6px; border-radius: 14px; background: var(--k-surface); border: 1px solid var(--k-line); box-shadow: 0 20px 50px -20px rgba(0, 0, 0, 0.35); }
.k-menu-item { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: 10px; font-size: 0.9rem; font-weight: 600; color: var(--k-text); }
.k-menu-item:hover { background: var(--k-accent-soft); color: var(--k-accent-ink); }
.k-menu-item :deep(.k-icon) { color: var(--k-accent); }

@media (min-width: 900px) {
  .k-side { position: sticky; top: 0; height: 100vh; width: var(--side-w); transform: none; flex: none; }
  .k-side-close, .k-top-menu, .k-shell-back { display: none; }
  .k-side-collapse { display: grid; }
  .k-top-search { display: flex; }
  .k-top-search-mobile { display: none; }
  .collapsed .k-side-text, .collapsed .k-side-brand-text, .collapsed .k-side-label, .collapsed .k-side-ext, .collapsed .k-side-badge { display: none; }
  .collapsed .k-side-item { justify-content: center; padding: 10px; }
  .collapsed .k-side-brand { justify-content: center; }
  .collapsed .k-side-user { justify-content: center; padding: 8px 0; }
  .collapsed .k-side-collapse { justify-self: center; }
}
</style>
