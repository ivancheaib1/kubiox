<!-- ARCHIVO → Nuevo: ventana para arrancar un proyecto nuevo (nombre y cliente),
     igual que "+ Nuevo proyecto" en Mis proyectos. Antes el botón recargaba
     directo a un proyecto en blanco, sin preguntar nada. El editor guarda el
     proyecto actual antes de abrir el nuevo (evento `create`). -->
<template>
  <div class="np-overlay" @click.self="$emit('close')">
    <form class="np" role="dialog" aria-labelledby="np-title" @submit.prevent="submit">
      <h3 id="np-title">Nuevo proyecto</h3>
      <p v-if="!start" class="np-muted">
        «{{ currentName }}» se guarda antes de abrir el nuevo{{ auth.isLoggedIn ? ' (en este dispositivo y en la nube)' : ' (en este dispositivo)' }}.
      </p>
      <p v-else class="np-muted">Ponele nombre y, si querés, un cliente (no es obligatorio). Después elegí por dónde empezar.</p>

      <label class="np-lab">Nombre
        <input ref="nameEl" v-model="name" class="np-inp" placeholder="Ej: Cocina García" maxlength="120" />
      </label>

      <label v-if="auth.isLoggedIn" class="np-lab">Cliente
        <select v-model="clientId" class="np-inp" :disabled="loading">
          <option value="">{{ loading ? 'Cargando clientes…' : 'Sin cliente' }}</option>
          <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </label>
      <div v-if="auth.isLoggedIn && !loading" class="np-new">
        <input v-model="newClient" class="np-inp" placeholder="o creá un cliente nuevo (nombre)" aria-label="Nombre del cliente nuevo" />
        <button type="button" class="np-btn" :disabled="!newClient.trim() || busy" @click="createClient">Crear cliente</button>
      </div>

      <template v-if="start">
        <span class="np-sub">¿Por dónde empezamos?</span>
        <div class="np-grid">
          <button v-for="a in START_ACTIONS" :key="a.id" type="button" class="np-tile" :class="{ on: action === a.id }"
            :aria-pressed="action === a.id" @click="action = a.id">
            <span class="np-ico" aria-hidden="true">{{ a.icon }}</span>
            <span class="np-tl">{{ a.label }}</span>
            <span class="np-td">{{ a.desc }}</span>
          </button>
        </div>
      </template>

      <p v-if="error" class="np-err">{{ error }}</p>
      <div class="np-acts">
        <button type="button" class="np-btn" @click="$emit('close')">Cancelar</button>
        <button type="submit" class="np-btn primary" :disabled="busy">{{ busy ? 'Abriendo…' : start ? 'Empezar' : 'Crear proyecto' }}</button>
      </div>
    </form>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import axios from 'axios'
import { useAuthStore } from '../../stores/auth'
import { useProjectStore } from '../../stores/project'

// start: proyecto recién creado (desde el dashboard): no recarga nada, aplica
// nombre/cliente al proyecto en blanco y abre la herramienta elegida.
const props = defineProps({ start: Boolean, initialClientId: { type: String, default: '' } })
const emit = defineEmits(['close', 'create', 'start'])
const START_ACTIONS = [
  { id: 'room', icon: '🏠', label: 'Crear ambiente', desc: 'Piso y paredes, después medidas' },
  { id: 'library', icon: '🗄', label: 'Muebles', desc: 'Elegir de la biblioteca' },
  { id: 'design', icon: '✨', label: 'Diseñá con IA', desc: 'Un ambiente completo' },
  { id: 'importPlan', icon: '📐', label: 'Importar plano', desc: 'PDF o imagen del plano' },
  { id: 'measure', icon: '📷', label: 'Medir con cámara', desc: 'El ambiente real' },
  { id: '', icon: '⬜', label: 'En blanco', desc: 'Empezar sin nada' }
]
const action = ref('room')
const auth = useAuthStore()
const project = useProjectStore()
const H = () => ({ headers: { Authorization: `Bearer ${auth.accessToken}` } })

const currentName = computed(() => project.current.metadata.name || 'Proyecto sin título')
const name = ref('')
const clientId = ref(props.initialClientId || '')
const clients = ref([])
const loading = ref(false)
const newClient = ref('')
const busy = ref(false)
const error = ref('')
const nameEl = ref(null)
const msgOf = (e, fb) => { const d = e.response?.data?.detail; return typeof d === 'string' ? d : d?.message || fb }

onMounted(async () => {
  await nextTick()
  nameEl.value?.focus()
  if (!auth.isLoggedIn) return
  loading.value = true
  try {
    const { data } = await axios.get('/api/v1/clients/', H())
    clients.value = data
  } catch (e) {
    error.value = msgOf(e, 'No se pudieron cargar los clientes (podés crear el proyecto igual).')
  } finally {
    loading.value = false
  }
})

async function createClient() {
  busy.value = true
  error.value = ''
  try {
    const { data } = await axios.post('/api/v1/clients/', { name: newClient.value.trim() }, H())
    clients.value = [data, ...clients.value]
    clientId.value = data.id
    if (!name.value.trim()) name.value = data.name
    newClient.value = ''
  } catch (e) {
    error.value = msgOf(e, 'No se pudo crear el cliente.')
  } finally {
    busy.value = false
  }
}

function submit() {
  if (props.start) {
    emit('start', { name: name.value.trim(), clientId: clientId.value || null, action: action.value })
    return
  }
  busy.value = true
  emit('create', { name: name.value.trim(), clientId: clientId.value || null })
}
</script>

<style scoped>
.np-overlay { position: fixed; inset: 0; z-index: 70; display: flex; align-items: center; justify-content: center; background: rgba(0, 0, 0, .4); padding: 12px; }
.np { width: min(480px, 96vw); max-height: 88vh; overflow: auto; display: flex; flex-direction: column; gap: 12px; padding: 18px;
  background: var(--su-panel); border: 1px solid var(--su-border-strong); border-radius: 10px; box-shadow: var(--su-shadow-float); color: var(--su-text); }
h3 { margin: 0; font-size: 1.05rem; }
.np-muted { margin: 0; color: var(--su-text-dim); font-size: 13px; line-height: 1.4; }
.np-err { margin: 0; color: var(--su-danger); font-size: 13px; }
.np-lab { display: flex; flex-direction: column; gap: 5px; font-size: 13px; font-weight: 600; }
.np-inp { height: 38px; padding: 0 10px; border: 1px solid var(--su-border-strong); border-radius: 6px; background: var(--su-bg); color: var(--su-text); font-size: 14px; font-weight: 400; min-width: 0; }
.np-new { display: flex; gap: 6px; }
.np-new .np-inp { flex: 1; }
.np-sub { font-size: 13px; font-weight: 600; }
.np-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(124px, 1fr)); gap: 8px; }
.np-tile { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-height: 76px; padding: 10px; text-align: left;
  border: 1px solid var(--su-border); border-radius: 8px; background: var(--su-panel-2); color: var(--su-text); cursor: pointer; }
.np-tile.on { border-color: var(--su-accent); background: var(--su-accent-soft); box-shadow: 0 0 0 1px var(--su-accent) inset; }
.np-ico { font-size: 18px; line-height: 1; }
.np-tl { font-size: 13px; font-weight: 700; }
.np-td { font-size: 11.5px; color: var(--su-text-dim); line-height: 1.3; }
.np-acts { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
.np-btn { min-height: 38px; padding: 8px 14px; border: 1px solid var(--su-border-strong); border-radius: 6px; background: var(--su-panel-2); color: var(--su-text); font-size: 13px; cursor: pointer; white-space: nowrap; }
.np-btn.primary { background: var(--su-accent); border-color: var(--su-accent); color: var(--pro-on-accent, #fff); font-weight: 700; }
.np-btn:disabled { opacity: .5; cursor: default; }
</style>
