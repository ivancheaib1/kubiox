<!-- Panel para crear/editar un cliente (Mis clientes y la ficha del cliente).
     v-model:open; client = null crea uno nuevo. Emite saved(cliente, esNuevo). -->
<template>
  <KDrawer :open="open" :title="client ? 'Editar cliente' : 'Nuevo cliente'" :subtitle="client ? client.name : 'Solo el nombre es obligatorio'" icon="client" @update:open="emit('update:open', $event)">
    <label class="k-field">Nombre *<input v-model="form.name" class="k-input" required maxlength="200" @keydown.enter="save" /></label>
    <div class="grid gap-3 sm:grid-cols-2">
      <label class="k-field">Teléfono / WhatsApp<input v-model="form.phone" class="k-input" inputmode="tel" placeholder="0981 123 456" /></label>
      <label class="k-field">Email<input v-model="form.email" type="email" class="k-input" /></label>
      <label class="k-field">Dirección<input v-model="form.address" class="k-input" /></label>
      <label class="k-field">Ciudad<input v-model="form.city" class="k-input" /></label>
      <label class="k-field">RUC<input v-model="form.ruc" class="k-input" /></label>
    </div>
    <label class="k-field">Notas internas (no salen en el PDF)<textarea v-model="form.notes" rows="3" class="k-input"></textarea></label>
    <p v-if="error" class="k-msg error" style="margin: 0"><KIcon name="alert" />{{ error }}</p>
    <template #footer>
      <button class="k-btn-ghost" @click="emit('update:open', false)">Cancelar</button>
      <button class="k-btn-primary" :disabled="busy || !form.name.trim()" @click="save"><KIcon name="check" :size="16" />{{ busy ? 'Guardando…' : client ? 'Guardar cambios' : 'Agregar cliente' }}</button>
    </template>
  </KDrawer>
</template>

<script setup>
import { ref, watch } from 'vue'
import axios from 'axios'
import KDrawer from './ui/KDrawer.vue'
import KIcon from './ui/KIcon.vue'
import { useAuthStore } from '../stores/auth'

const props = defineProps({ open: Boolean, client: { type: Object, default: null } })
const emit = defineEmits(['update:open', 'saved'])
const auth = useAuthStore()
const EMPTY = { name: '', email: '', phone: '', address: '', city: '', ruc: '', notes: '' }
const form = ref({ ...EMPTY })
const busy = ref(false)
const error = ref('')

watch(() => props.open, (v) => {
  if (!v) return
  error.value = ''
  form.value = props.client ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, props.client[k] || ''])) : { ...EMPTY }
})

async function save() {
  if (!form.value.name.trim() || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const h = { headers: auth.authHeader }
    const { data } = props.client
      ? await axios.put(`/api/v1/clients/${props.client.id}`, form.value, h)
      : await axios.post('/api/v1/clients/', form.value, h)
    emit('saved', data, !props.client)
    emit('update:open', false)
  } catch (e) {
    const d = e.response?.data?.detail
    error.value = (Array.isArray(d) ? 'Revisá los datos (¿el email es válido?)' : d?.message || d) || 'No se pudo guardar el cliente'
  } finally {
    busy.value = false
  }
}
</script>
