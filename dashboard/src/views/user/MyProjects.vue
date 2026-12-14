<template>
  <UserLayout>
    <KPageHeader title="Proyectos" :subtitle="`${projects.length} proyecto${projects.length === 1 ? '' : 's'}`" icon="cube">
      <router-link :to="{ name: 'my-prices' }" class="k-btn-ghost" title="Placas, tapacantos y ferretería con tus precios"><KIcon name="layers" :size="16" />Materiales y precios</router-link>
      <button class="k-btn-primary" @click="showNewProject = true"><KIcon name="plus" :size="16" />Nuevo proyecto</button>
    </KPageHeader>

    <CarpenterBanner />
    <NewProjectModal v-if="showNewProject" @close="showNewProject = false" @continue="onNewProjectContinue" />
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>
    <p v-if="msg" class="k-msg ok"><KIcon name="check" />{{ msg }}</p>

    <div class="k-toolbar">
      <label class="k-search"><KIcon name="search" :size="17" /><input v-model="search" class="k-input" placeholder="Buscar por nombre o cliente" /></label>
      <select v-model="fClient" class="k-input w-auto">
        <option value="">Todos los clientes</option><option value="__none">Sin cliente</option>
        <option v-for="(name, id) in clients" :key="id" :value="id">{{ name }}</option>
      </select>
      <select v-model="sort" class="k-input w-auto"><option value="recent">Más recientes</option><option value="name">Por nombre</option></select>
      <button class="k-btn-ghost" :class="{ 'k-on': selecting }" @click="toggleSelecting"><KIcon :name="selecting ? 'x' : 'check'" :size="16" />{{ selecting ? 'Cancelar' : 'Seleccionar' }}</button>
      <template v-if="selecting">
        <button class="k-btn-ghost" @click="selectAll">{{ selected.size === filtered.length ? 'Ninguno' : 'Todos' }}</button>
        <button class="k-btn-danger" :disabled="!selected.size || busy" @click="removeSelected"><KIcon name="trash" :size="16" />Eliminar {{ selected.size || '' }}</button>
      </template>
      <span class="ml-auto text-sm" style="color: var(--k-faint)">{{ filtered.length }} de {{ projects.length }}</span>
    </div>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      <article v-for="p in filtered" :key="p.id" class="k-card k-proj" :class="{ picked: selected.has(p.id), selecting }" @click="selecting && toggle(p.id)">
        <a :href="selecting ? undefined : pwaUrlAuth(p.id)" target="_blank" rel="noopener" class="k-proj-art" :aria-label="`Abrir ${p.name} en el editor`" @click="selecting && $event.preventDefault()">
          <KIcon name="cube" :size="40" :stroke="1.4" />
          <span v-if="selecting" class="k-proj-check"><KIcon v-if="selected.has(p.id)" name="check" :size="16" /></span>
          <span v-else class="k-proj-open"><KIcon name="external" :size="15" />Abrir en el editor</span>
        </a>
        <div class="p-4 pb-2">
          <p class="truncate text-base font-extrabold">{{ p.name }}</p>
          <p class="mt-0.5 flex items-center gap-1.5 text-sm" style="color: var(--k-dim)"><KIcon name="client" :size="14" />{{ clientName(p.client_id) }}</p>
          <p class="k-sub mt-1">Actualizado {{ ago(p.updated_at) }}</p>
        </div>
        <footer v-if="!selecting" class="k-proj-foot">
          <a :href="pwaUrlAuth(p.id)" target="_blank" rel="noopener" class="k-btn-primary k-btn-sm"><KIcon name="external" :size="14" />Abrir</a>
          <span class="flex-1"></span>
          <router-link v-if="p.client_id" :to="{ name: 'my-client-detail', params: { id: p.client_id } }" class="k-icon-btn" title="Ficha del cliente" aria-label="Ficha del cliente"><KIcon name="client" /></router-link>
          <button class="k-icon-btn" title="Duplicar" aria-label="Duplicar" @click="duplicate(p)"><KIcon name="copy" /></button>
          <button class="k-icon-btn" title="Descargar (JSON)" aria-label="Descargar JSON" @click="exportJson(p)"><KIcon name="download" /></button>
          <button class="k-icon-btn danger" title="Eliminar" aria-label="Eliminar" :disabled="busy" @click="remove(p)"><KIcon name="trash" /></button>
        </footer>
      </article>
    </div>
    <div v-if="!filtered.length && !error" class="k-card k-empty">
      <KIcon name="cube" :size="32" />
      <template v-if="projects.length">Ningún proyecto coincide con la búsqueda.</template>
      <template v-else>Todavía no tenés proyectos.<button class="k-btn-primary mt-2" @click="showNewProject = true"><KIcon name="plus" :size="16" />Crear el primero</button></template>
    </div>
  </UserLayout>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import axios from 'axios'
import { useRoute, useRouter } from 'vue-router'
import UserLayout from '../../layouts/UserLayout.vue'
import NewProjectModal from '../../components/NewProjectModal.vue'
import CarpenterBanner from '../../components/CarpenterBanner.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'
import { pwaOrigin } from '../../utils/pwaUrl'
import { timeAgo, norm } from '../../utils/format.js'

const PWA_URL = pwaOrigin()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const projects = ref([])
const clients = ref({})
const search = ref(String(route.query.q || ''))
const fClient = ref('')
const sort = ref('recent')
const error = ref('')
const msg = ref('')
const busy = ref(false)
const showNewProject = ref(false)
const selecting = ref(false)
const selected = ref(new Set())
const ago = timeAgo

const clientName = (id) => (id ? clients.value[id] || 'Cliente' : 'Sin cliente')
const filtered = computed(() => {
  const q = norm(search.value)
  const list = projects.value.filter((p) =>
    (!fClient.value || (fClient.value === '__none' ? !p.client_id : p.client_id === fClient.value)) &&
    (!q || norm(`${p.name} ${clientName(p.client_id)}`).includes(q)))
  return sort.value === 'name'
    ? list.sort((a, b) => a.name.localeCompare(b.name, 'es'))
    : list.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
})
const errText = (e, fb) => { const d = e.response?.data?.detail; return typeof d === 'string' ? d : d?.message || fb }

function toggleSelecting() { selecting.value = !selecting.value; selected.value = new Set() }
function toggle(id) { const s = new Set(selected.value); s.has(id) ? s.delete(id) : s.add(id); selected.value = s }
function selectAll() { selected.value = selected.value.size === filtered.value.length ? new Set() : new Set(filtered.value.map((p) => p.id)) }

function pwaUrlAuth(projectId, clientId) {
  const query = projectId ? `?project=${projectId}` : `?new=1${clientId ? `&client=${clientId}` : ''}`
  const fragment = `access=${encodeURIComponent(auth.accessToken || '')}&refresh=${encodeURIComponent(auth.refreshToken || '')}`
  return `${PWA_URL}/${query}#${fragment}`
}
function onNewProjectContinue(clientId) {
  showNewProject.value = false
  window.open(pwaUrlAuth(null, clientId), '_blank')
}

async function load() {
  const { data } = await axios.get('/api/v1/projects/', { headers: auth.authHeader })
  projects.value = data
  try {
    const { data: cl } = await axios.get('/api/v1/clients/', { headers: auth.authHeader })
    clients.value = Object.fromEntries(cl.map((c) => [c.id, c.name]))
  } catch { /* sin clientes: se muestra "Sin cliente" */ }
}

async function duplicate(p) {
  error.value = ''
  try {
    await axios.post(`/api/v1/projects/${p.id}/duplicate`, null, { headers: auth.authHeader })
    msg.value = `«${p.name}» duplicado.`
    await load()
  } catch (e) {
    error.value = errText(e, 'No se pudo duplicar.')
  }
}

async function exportJson(p) {
  const { data } = await axios.get(`/api/v1/projects/${p.id}`, { headers: auth.authHeader })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data.data, null, 2)], { type: 'application/json' }))
  a.download = `${p.name.replace(/\s+/g, '_')}.kubiox.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

async function remove(p) {
  if (!(await confirmDialog(`Se borra «${p.name}». No se puede deshacer.`, { title: '¿Eliminar el proyecto?', danger: true }))) return
  busy.value = true
  error.value = ''
  try {
    await axios.delete(`/api/v1/projects/${p.id}`, { headers: auth.authHeader })
    projects.value = projects.value.filter((x) => x.id !== p.id)
    msg.value = `«${p.name}» eliminado.`
  } catch (e) {
    error.value = errText(e, 'No se pudo eliminar el proyecto.')
  } finally {
    busy.value = false
  }
}

async function removeSelected() {
  const n = selected.value.size
  if (!(await confirmDialog(`Se borran ${n} proyecto${n === 1 ? '' : 's'}. No se puede deshacer.`, { title: '¿Eliminar los seleccionados?', danger: true }))) return
  busy.value = true
  error.value = ''
  let ok = 0
  for (const id of selected.value) {
    try { await axios.delete(`/api/v1/projects/${id}`, { headers: auth.authHeader }); ok++ } catch (e) { error.value = errText(e, 'Algunos proyectos no se pudieron eliminar.') }
  }
  busy.value = false
  msg.value = `${ok} proyecto${ok === 1 ? '' : 's'} eliminado${ok === 1 ? '' : 's'}.`
  toggleSelecting()
  await load()
}

// Acceso rápido "Nuevo proyecto" (?nuevo=1) y búsqueda desde Ctrl+K (?q=).
watch(() => route.query, (qy) => {
  if (qy.q != null) search.value = String(qy.q)
  if (qy.nuevo) { showNewProject.value = true; router.replace({ query: { ...qy, nuevo: undefined } }) }
}, { immediate: true })

onMounted(() => load().catch((e) => { error.value = errText(e, 'Error al cargar') }))
</script>

<style scoped>
.k-proj { display: flex; flex-direction: column; overflow: hidden; transition: transform 0.2s, box-shadow 0.2s, outline-color 0.2s; outline: 2px solid transparent; outline-offset: -2px; }
.k-proj:hover { transform: translateY(-2px); box-shadow: 0 1px 2px rgba(26, 26, 26, 0.04), 0 18px 36px -18px rgba(26, 26, 26, 0.28); }
.k-proj.selecting { cursor: pointer; }
.k-proj.picked { outline-color: var(--k-accent); }
.k-proj-art { position: relative; display: grid; place-items: center; height: 120px; color: var(--k-accent); background: radial-gradient(circle at 30% 20%, var(--k-accent-soft), #f4f1ed 70%); border-bottom: 1px solid var(--k-line); }
.k-proj-open { position: absolute; inset: auto 10px 10px auto; display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px; font-size: 0.75rem; font-weight: 700; color: #fff; background: rgba(21, 17, 15, 0.82); opacity: 0; transform: translateY(4px); transition: opacity 0.2s, transform 0.2s; }
.k-proj-art:hover .k-proj-open, .k-proj-art:focus-visible .k-proj-open { opacity: 1; transform: none; }
.k-proj-check { position: absolute; top: 10px; left: 10px; width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; background: #fff; border: 2px solid var(--k-line-strong); color: #fff; }
.k-proj.picked .k-proj-check { background: var(--k-accent); border-color: var(--k-accent); }
.k-proj-foot { display: flex; align-items: center; gap: 2px; margin-top: auto; padding: 8px 12px; border-top: 1px solid var(--k-line); }
.k-on { border-color: var(--k-accent); color: var(--k-accent-ink); background: var(--k-accent-soft); }
</style>
