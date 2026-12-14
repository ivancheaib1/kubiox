<template>
  <div class="overlay" @click.self="$emit('close')">
    <div class="modal">
      <h3 class="mb-1 text-lg font-bold">Nuevo proyecto</h3>
      <p class="mb-4 text-sm text-ink/60">
        Elegí el cliente para este proyecto — se abre el diseñador ya con sus datos cargados,
        sin tener que elegirlo de nuevo al exportar. Podés cambiarlo después.
      </p>

      <label class="k-label">Cliente existente</label>
      <select v-model="selectedId" class="k-input mb-3" @change="creatingNew = false">
        <option value="">Sin cliente</option>
        <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>

      <button v-if="!creatingNew" type="button" class="k-btn-ghost mb-3" @click="startNewClient">
        + Cliente nuevo
      </button>

      <template v-if="creatingNew">
        <div class="mb-3 grid grid-cols-2 gap-3">
          <label class="k-label">Nombre *<input v-model="newClient.name" class="k-input" /></label>
          <label class="k-label">Email<input v-model="newClient.email" type="email" class="k-input" /></label>
          <label class="k-label">Teléfono<input v-model="newClient.phone" class="k-input" /></label>
          <label class="k-label">Dirección<input v-model="newClient.address" class="k-input" /></label>
          <label class="k-label">Ciudad<input v-model="newClient.city" class="k-input" /></label>
          <label class="k-label">RUC<input v-model="newClient.ruc" class="k-input" /></label>
        </div>
        <button type="button" class="k-btn-ghost mb-3 text-xs" @click="creatingNew = false">Cancelar cliente nuevo</button>
      </template>

      <p v-if="error" class="mb-3 text-sm text-accent-600">{{ error }}</p>

      <div class="flex justify-end gap-2">
        <button class="k-btn-ghost" @click="$emit('close')">Cancelar</button>
        <button class="k-btn-primary" :disabled="loading" @click="continueToEditor">
          {{ loading ? 'Abriendo…' : 'Continuar' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import axios from 'axios'
import { useAuthStore } from '../stores/auth'

const emit = defineEmits(['close', 'continue'])
const auth = useAuthStore()
const clients = ref([])
const selectedId = ref('')
const creatingNew = ref(false)
const newClient = ref({ name: '', email: '', phone: '', address: '', city: '', ruc: '' })
const loading = ref(false)
const error = ref('')

function startNewClient() {
  creatingNew.value = true
  selectedId.value = ''
}

async function load() {
  const { data } = await axios.get('/api/v1/clients/', { headers: auth.authHeader })
  clients.value = data
}

async function continueToEditor() {
  error.value = ''
  if (creatingNew.value && !newClient.value.name.trim()) {
    error.value = 'El nombre del cliente es obligatorio'
    return
  }
  loading.value = true
  try {
    let clientId = selectedId.value || null
    if (creatingNew.value) {
      const { data } = await axios.post('/api/v1/clients/', newClient.value, { headers: auth.authHeader })
      clientId = data.id
    }
    emit('continue', clientId)
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo crear el cliente'
  } finally {
    loading.value = false
  }
}

onMounted(() => { load().catch(() => {}) })
</script>

<style scoped>
.overlay {
  position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center;
  background: rgba(26, 26, 26, 0.4); padding: 16px;
}
.modal {
  width: min(480px, 100%); background: #fff; border: 2px solid #1a1a1a;
  box-shadow: 8px 8px 0 0 #1a1a1a; border-radius: 4px; padding: 24px;
}
</style>
