<!-- Mis proyectos, dentro de la app (mismo dominio y sesión que el editor: en Android instalada
     no salta al navegador). Abrir / duplicar / exportar / eliminar y crear uno nuevo con cliente. -->
<template>
  <div class="page">
    <AccountNav />
    <main class="wrap">
      <div class="head">
        <h1>Mis proyectos</h1>
        <div class="acts">
          <router-link to="/precios" class="btn" title="Placas, tapacantos y ferretería con tus precios, para todos los proyectos">💲 Materiales y precios</router-link>
          <button class="btn primary" :disabled="!auth.isLoggedIn || blocked" @click="showNew = true">+ Nuevo proyecto</button>
        </div>
      </div>

      <p v-if="!auth.isLoggedIn" class="msg">Ingresá desde el editor para ver tus proyectos.
        <router-link to="/" class="link">Ir al editor</router-link></p>
      <p v-else-if="err" class="msg" :class="err.kind">{{ err.message }}
        <a v-if="err.kind === 'plan'" class="link" :href="plansUrl" target="_blank" rel="noopener">Ver planes</a></p>

      <template v-if="auth.isLoggedIn && !blocked">
        <CarpenterPrompt mode="banner" />
        <input v-model="search" class="search" type="search" placeholder="Buscar por nombre…" />
        <p v-if="loading" class="muted">Cargando…</p>
        <div class="grid">
          <article v-for="p in filtered" :key="p.id" class="card">
            <div class="thumb" aria-hidden="true">🪑</div>
            <h3 :title="p.name">{{ p.name }}</h3>
            <p class="muted">Actualizado {{ fecha(p.updated_at) }}</p>
            <div class="acts">
              <button class="btn primary" @click="abrir(p)">Abrir</button>
              <button class="btn" @click="duplicar(p)">Duplicar</button>
              <button class="btn" @click="exportar(p)">JSON</button>
              <button v-if="confirmId !== p.id" class="btn danger" @click="confirmId = p.id">Eliminar</button>
              <template v-else>
                <button class="btn danger solid" @click="eliminar(p)">Sí, eliminar</button>
                <button class="btn" @click="confirmId = null">No</button>
              </template>
            </div>
          </article>
        </div>
        <p v-if="!loading && !filtered.length && !err" class="muted">No hay proyectos{{ search ? ' con ese nombre' : ' todavía' }}.</p>
      </template>
    </main>

    <div v-if="showNew" class="overlay" @click.self="showNew = false">
      <div class="modal">
        <h2>Nuevo proyecto</h2>
        <p class="muted">Elegí el cliente: el proyecto nace con sus datos, sin tener que cargarlos al exportar. Podés cambiarlo después.</p>
        <label class="lab">Cliente
          <select v-model="clientId" class="inp">
            <option value="">Sin cliente</option>
            <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </label>
        <div class="acts end">
          <button class="btn" @click="showNew = false">Cancelar</button>
          <button class="btn primary" @click="nuevo">Continuar</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import AccountNav from '../components/AccountNav.vue'
import CarpenterPrompt from '../components/ui/CarpenterPrompt.vue'
import { useAuthStore } from '../stores/auth'
import { filterByName, sortRecent, friendlyError, exportFileName } from './accountHelpers.js'

const auth = useAuthStore()
const projects = ref([])
const clients = ref([])
const search = ref('')
const loading = ref(false)
const err = ref(null)
const showNew = ref(false)
const clientId = ref('')
const confirmId = ref(null)

const H = () => ({ headers: { Authorization: `Bearer ${auth.accessToken}` } })
const blocked = computed(() => !!err.value && err.value.kind !== 'other')
const filtered = computed(() => sortRecent(filterByName(projects.value, search.value)))
const plansUrl = computed(() => `${location.origin.replace('//app.', '//')}/me/plan`)
const fecha = (d) => (d ? new Date(d).toLocaleDateString('es') : '—')

async function load() {
  loading.value = true
  err.value = null
  try {
    projects.value = (await axios.get('/api/v1/projects/', H())).data
    // Los clientes son opcionales para "Nuevo proyecto": si fallan, se sigue sin ellos.
    axios.get('/api/v1/clients/', H()).then((r) => { clients.value = r.data }).catch(() => {})
  } catch (e) {
    err.value = friendlyError(e)
  } finally {
    loading.value = false
  }
}

// El editor arranca leyendo la URL (?project= / ?new=1&client=): se navega con recarga completa,
// dentro del mismo dominio, así que en Android sigue en la app instalada.
function abrir(p) { location.assign(`/?project=${encodeURIComponent(p.id)}`) }
function nuevo() { location.assign(`/?new=1${clientId.value ? `&client=${encodeURIComponent(clientId.value)}` : ''}`) }

async function duplicar(p) {
  try { await axios.post(`/api/v1/projects/${p.id}/duplicate`, null, H()); await load() } catch (e) { err.value = friendlyError(e) }
}
async function eliminar(p) {
  try { await axios.delete(`/api/v1/projects/${p.id}`, H()); confirmId.value = null; await load() } catch (e) { err.value = friendlyError(e) }
}
async function exportar(p) {
  try {
    const { data } = await axios.get(`/api/v1/projects/${p.id}`, H())
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data.data, null, 2)], { type: 'application/json' }))
    a.download = exportFileName(p.name)
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  } catch (e) { err.value = friendlyError(e) }
}

onMounted(() => { if (auth.isLoggedIn) load() })
</script>

<style scoped>
.page { min-height: 100%; background: var(--su-bg); color: var(--su-text); overflow-y: auto; height: 100%; }
.wrap { max-width: 1100px; margin: 0 auto; padding: 16px; padding-bottom: max(24px, env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 14px; }
.head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
h1 { font-size: 1.4rem; font-weight: 800; }
.search, .inp { width: 100%; max-width: 420px; padding: 10px 12px; border: 1px solid var(--su-border); border-radius: var(--su-radius); background: var(--su-panel); color: var(--su-text); font-size: 1rem; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 14px; }
.card { background: var(--su-panel); border: 1px solid var(--su-border); border-radius: var(--su-radius); padding: 14px; display: flex; flex-direction: column; gap: 6px; box-shadow: var(--su-shadow); min-width: 0; }
.thumb { height: 84px; display: flex; align-items: center; justify-content: center; font-size: 2rem; background: var(--su-panel-2); border-radius: 6px; }
.card h3 { font-size: 1rem; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.muted { color: var(--su-text-dim); font-size: 0.85rem; }
.acts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.acts.end { justify-content: flex-end; }
.btn { display: inline-flex; align-items: center; text-decoration: none; min-height: 40px; padding: 8px 12px; border: 1px solid var(--su-border-strong); border-radius: 8px; background: var(--su-panel); color: var(--su-text); cursor: pointer; font-weight: 600; font-size: 0.85rem; }
.btn.primary { background: var(--su-accent); border-color: var(--su-accent); color: #fff; }
.btn.danger { color: var(--su-danger); border-color: var(--su-danger); }
.btn.danger.solid { background: var(--su-danger); color: #fff; }
.btn:disabled { opacity: 0.5; cursor: default; }
.msg { padding: 12px 14px; border-radius: var(--su-radius); background: var(--su-panel); border: 1px solid var(--su-border); }
.msg.plan, .msg.auth { border-color: var(--su-danger); }
.link { color: var(--su-accent); font-weight: 700; margin-left: 6px; }
.overlay { position: fixed; inset: 0; background: rgba(0,0,0,.4); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 50; }
.modal { width: 100%; max-width: 420px; background: var(--su-panel); border-radius: var(--su-radius); padding: 18px; display: flex; flex-direction: column; gap: 12px; box-shadow: var(--su-shadow-float); }
.modal h2 { font-size: 1.15rem; }
.lab { display: flex; flex-direction: column; gap: 4px; font-size: 0.85rem; color: var(--su-text-dim); }
</style>
