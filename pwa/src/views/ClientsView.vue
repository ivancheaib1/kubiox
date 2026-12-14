<!-- Mis clientes, dentro de la app: alta, edición y baja. Mismo dominio y sesión que el editor. -->
<template>
  <div class="page">
    <AccountNav />
    <main class="wrap">
      <h1>Mis clientes</h1>

      <p v-if="!auth.isLoggedIn" class="msg">Ingresá desde el editor para ver tus clientes.
        <router-link to="/" class="link">Ir al editor</router-link></p>
      <p v-else-if="err" class="msg" :class="err.kind">{{ err.message }}
        <a v-if="err.kind === 'plan'" class="link" :href="plansUrl" target="_blank" rel="noopener">Ver planes</a></p>

      <template v-if="auth.isLoggedIn && !blocked">
        <form class="form" @submit.prevent="guardar">
          <h2>{{ editing ? 'Editar cliente' : 'Nuevo cliente' }}</h2>
          <label class="lab">Nombre *<input v-model="form.name" required class="inp" autocomplete="off" /></label>
          <label class="lab">Email<input v-model="form.email" type="email" class="inp" inputmode="email" /></label>
          <label class="lab">Teléfono<input v-model="form.phone" class="inp" inputmode="tel" /></label>
          <label class="lab">Dirección<input v-model="form.address" class="inp" /></label>
          <label class="lab">Notas<textarea v-model="form.notes" class="inp" rows="2"></textarea></label>
          <div class="acts">
            <button type="submit" class="btn primary" :disabled="saving">{{ editing ? 'Guardar cambios' : 'Agregar cliente' }}</button>
            <button v-if="editing" type="button" class="btn" @click="reset">Cancelar</button>
          </div>
        </form>

        <input v-model="search" class="search" type="search" placeholder="Buscar cliente…" />
        <p v-if="loading" class="muted">Cargando…</p>
        <ul class="list">
          <li v-for="c in filtered" :key="c.id" class="row">
            <div class="info">
              <strong>{{ c.name }}</strong>
              <span class="muted">{{ [c.phone, c.email].filter(Boolean).join(' · ') || 'Sin datos de contacto' }}</span>
              <span v-if="c.address" class="muted">{{ c.address }}</span>
            </div>
            <div class="acts">
              <button class="btn" @click="editar(c)">Editar</button>
              <button v-if="confirmId !== c.id" class="btn danger" @click="confirmId = c.id">Eliminar</button>
              <template v-else>
                <button class="btn danger solid" @click="eliminar(c)">Sí, eliminar</button>
                <button class="btn" @click="confirmId = null">No</button>
              </template>
            </div>
          </li>
        </ul>
        <p v-if="!loading && !filtered.length && !err" class="muted">Sin clientes{{ search ? ' con ese nombre' : ' todavía' }}.</p>
      </template>
    </main>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import AccountNav from '../components/AccountNav.vue'
import { useAuthStore } from '../stores/auth'
import { filterByName, friendlyError, clientPayload } from './accountHelpers.js'

const auth = useAuthStore()
const clients = ref([])
const search = ref('')
const loading = ref(false)
const saving = ref(false)
const err = ref(null)
const editing = ref(null)
const confirmId = ref(null)
const blank = () => ({ name: '', email: '', phone: '', address: '', notes: '' })
const form = ref(blank())

const H = () => ({ headers: { Authorization: `Bearer ${auth.accessToken}` } })
const blocked = computed(() => !!err.value && err.value.kind !== 'other')
const filtered = computed(() => filterByName(clients.value, search.value))
const plansUrl = computed(() => `${location.origin.replace('//app.', '//')}/me/plan`)

async function load() {
  loading.value = true
  err.value = null
  try { clients.value = (await axios.get('/api/v1/clients/', H())).data } catch (e) { err.value = friendlyError(e) } finally { loading.value = false }
}
function editar(c) { editing.value = c.id; form.value = { name: c.name, email: c.email || '', phone: c.phone || '', address: c.address || '', notes: c.notes || '' }; window.scrollTo?.(0, 0) }
function reset() { editing.value = null; form.value = blank() }
async function guardar() {
  const body = clientPayload(form.value)
  if (!body.name) return
  saving.value = true
  try {
    if (editing.value) await axios.put(`/api/v1/clients/${editing.value}`, body, H())
    else await axios.post('/api/v1/clients/', body, H())
    reset()
    await load()
  } catch (e) { err.value = friendlyError(e) } finally { saving.value = false }
}
async function eliminar(c) {
  try { await axios.delete(`/api/v1/clients/${c.id}`, H()); confirmId.value = null; await load() } catch (e) { err.value = friendlyError(e) }
}
onMounted(() => { if (auth.isLoggedIn) load() })
</script>

<style scoped>
.page { min-height: 100%; height: 100%; overflow-y: auto; background: var(--su-bg); color: var(--su-text); }
.wrap { max-width: 800px; margin: 0 auto; padding: 16px; padding-bottom: max(24px, env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 14px; }
h1 { font-size: 1.4rem; font-weight: 800; }
h2 { font-size: 1.05rem; font-weight: 700; }
.form { background: var(--su-panel); border: 1px solid var(--su-border); border-radius: var(--su-radius); padding: 14px; display: flex; flex-direction: column; gap: 10px; box-shadow: var(--su-shadow); }
.lab { display: flex; flex-direction: column; gap: 4px; font-size: 0.85rem; color: var(--su-text-dim); }
.inp, .search { width: 100%; padding: 10px 12px; border: 1px solid var(--su-border); border-radius: var(--su-radius); background: var(--su-panel); color: var(--su-text); font-size: 1rem; }
.search { max-width: 420px; }
.list { list-style: none; display: flex; flex-direction: column; gap: 10px; }
.row { background: var(--su-panel); border: 1px solid var(--su-border); border-radius: var(--su-radius); padding: 12px 14px; display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; }
.info { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.muted { color: var(--su-text-dim); font-size: 0.85rem; }
.acts { display: flex; flex-wrap: wrap; gap: 6px; }
.btn { min-height: 40px; padding: 8px 12px; border: 1px solid var(--su-border-strong); border-radius: 8px; background: var(--su-panel); color: var(--su-text); cursor: pointer; font-weight: 600; font-size: 0.85rem; }
.btn.primary { background: var(--su-accent); border-color: var(--su-accent); color: #fff; }
.btn.danger { color: var(--su-danger); border-color: var(--su-danger); }
.btn.danger.solid { background: var(--su-danger); color: #fff; }
.btn:disabled { opacity: 0.5; }
.msg { padding: 12px 14px; border-radius: var(--su-radius); background: var(--su-panel); border: 1px solid var(--su-border); }
.msg.plan, .msg.auth { border-color: var(--su-danger); }
.link { color: var(--su-accent); font-weight: 700; margin-left: 6px; }
</style>
