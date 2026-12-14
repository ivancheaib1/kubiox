<!-- Cliente del proyecto. En el plan más chico cada proyecto es de un cliente (y cada
     cliente tiene su proyecto): si el guardado en la nube lo pide, se abre esta
     ventana para elegir uno de los clientes o crear uno nuevo al momento.
     `reason`: el mensaje del servidor (por qué hace falta). -->
<template>
  <div class="cp-overlay" @click.self="$emit('close')">
    <div class="cp" role="dialog" aria-labelledby="cp-title">
      <h3 id="cp-title">Cliente del proyecto</h3>
      <p v-if="reason" class="cp-reason">{{ reason }}</p>
      <p v-if="loading" class="cp-muted">Cargando clientes…</p>
      <template v-else>
        <div v-if="clients.length" class="cp-list" role="listbox" aria-label="Clientes">
          <button v-for="c in clients" :key="c.id" class="cp-item" :class="{ on: pick === c.id, full: c.full }" role="option"
            :aria-selected="pick === c.id" :disabled="c.full" @click="pick = c.id">
            <span class="cp-name">{{ c.name }}</span>
            <span class="cp-meta">{{ c.full ? 'ya tiene su proyecto' : [c.phone, c.city].filter(Boolean).join(' · ') }}</span>
          </button>
        </div>
        <p v-else class="cp-muted">Todavía no tenés clientes: creá el primero.</p>
        <form class="cp-new" @submit.prevent="create">
          <input v-model="newName" placeholder="Nuevo cliente (nombre)" aria-label="Nombre del nuevo cliente" />
          <input v-model="newPhone" placeholder="Teléfono (opcional)" aria-label="Teléfono" />
          <button class="cp-btn" :disabled="!newName.trim() || busy">Crear</button>
        </form>
      </template>
      <p v-if="error" class="cp-err">{{ error }}</p>
      <div class="cp-acts">
        <button class="cp-btn" @click="$emit('close')">Ahora no</button>
        <button class="cp-btn primary" :disabled="!pick || busy" @click="save">{{ busy ? 'Guardando…' : 'Usar este cliente' }}</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import axios from 'axios'
import { useAuthStore } from '../../stores/auth'
import { useProjectStore } from '../../stores/project'

// limited: el plan tiene 1 proyecto por cliente (los clientes con otro proyecto no se pueden elegir).
const props = defineProps({ reason: { type: String, default: '' }, limited: Boolean })
const emit = defineEmits(['close', 'saved'])
const auth = useAuthStore()
const project = useProjectStore()
const H = () => ({ headers: { Authorization: `Bearer ${auth.accessToken}` } })
const clients = ref([])
const loading = ref(true)
const pick = ref(project.current.metadata.client_id || null)
const newName = ref('')
const newPhone = ref('')
const busy = ref(false)
const error = ref('')
const msgOf = (e, fb) => { const d = e.response?.data?.detail; return typeof d === 'string' ? d : d?.message || fb }

onMounted(async () => {
  try {
    const [{ data: list }, { data: projects }] = await Promise.all([axios.get('/api/v1/clients/', H()), axios.get('/api/v1/projects/', H())])
    // Clientes que ya tienen otro proyecto (en el plan con 1 por cliente no se pueden elegir).
    const used = new Set(projects.filter((p) => p.client_id && p.id !== project.current.metadata.remote_id).map((p) => p.client_id))
    clients.value = list.map((c) => ({ ...c, full: props.limited && used.has(c.id) }))
  } catch (e) {
    error.value = msgOf(e, 'No se pudieron cargar los clientes.')
  } finally {
    loading.value = false
  }
})
async function create() {
  busy.value = true
  error.value = ''
  try {
    const { data } = await axios.post('/api/v1/clients/', { name: newName.value.trim(), phone: newPhone.value.trim() || null }, H())
    clients.value = [data, ...clients.value]
    pick.value = data.id
    newName.value = ''
    newPhone.value = ''
  } catch (e) {
    error.value = msgOf(e, 'No se pudo crear el cliente.')
  } finally {
    busy.value = false
  }
}
async function save() {
  busy.value = true
  error.value = ''
  const prev = project.current.metadata.client_id || null
  project.setClientId(pick.value)
  try {
    await project.saveToCloud()
    emit('saved')
    emit('close')
  } catch (e) {
    project.setClientId(prev)
    error.value = msgOf(e, 'No se pudo guardar.')
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.cp-overlay { position: fixed; inset: 0; z-index: 70; display: flex; align-items: center; justify-content: center; background: rgba(0, 0, 0, .4); padding: 12px; }
.cp { width: min(460px, 96vw); max-height: 88vh; overflow: auto; display: flex; flex-direction: column; gap: 10px; padding: 18px;
  background: var(--su-panel); border: 1px solid var(--su-border-strong); border-radius: 10px; box-shadow: var(--su-shadow-float); color: var(--su-text); }
h3 { margin: 0; font-size: 1.05rem; }
.cp-reason { margin: 0; padding: 8px 10px; border-radius: 6px; background: var(--su-accent-soft); font-size: 13px; line-height: 1.4; }
.cp-muted { margin: 0; color: var(--su-text-dim); font-size: 13px; }
.cp-err { margin: 0; color: var(--su-danger); font-size: 13px; }
.cp-list { display: flex; flex-direction: column; gap: 4px; max-height: 260px; overflow-y: auto; }
.cp-item { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 9px 10px; border: 1px solid var(--su-border); border-radius: 6px;
  background: var(--su-panel-2); color: var(--su-text); text-align: left; cursor: pointer; }
.cp-item.on { border-color: var(--su-accent); background: var(--su-accent-soft); }
.cp-item:disabled { opacity: .5; cursor: default; }
.cp-name { font-weight: 600; font-size: 13px; }
.cp-meta { font-size: 12px; color: var(--su-text-dim); }
.cp-new { display: flex; gap: 6px; flex-wrap: wrap; }
.cp-new input { flex: 1 1 140px; min-width: 0; height: 34px; padding: 0 9px; border: 1px solid var(--su-border-strong); border-radius: 6px; background: var(--su-bg); color: var(--su-text); font-size: 13px; }
.cp-acts { display: flex; justify-content: flex-end; gap: 8px; }
.cp-btn { padding: 8px 14px; border: 1px solid var(--su-border-strong); border-radius: 6px; background: var(--su-panel-2); color: var(--su-text); font-size: 13px; cursor: pointer; }
.cp-btn.primary { background: var(--su-accent); border-color: var(--su-accent); color: var(--pro-on-accent, #fff); font-weight: 700; }
.cp-btn:disabled { opacity: .5; cursor: default; }
</style>
