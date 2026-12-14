<!-- Admin → Partners: proveedor aliado. "Recibe pedidos" lo muestra en el editor
     (Exportar → Enviar pedido a proveedor); el correo recibe el aviso de cada
     pedido; los usuarios entran a kubiox.com y ven su panel (/proveedor). -->
<template>
  <div class="grid gap-3 text-sm">
    <div>
      <p class="k-label">Usuarios del partner</p>
      <ul class="grid gap-1.5">
        <li v-for="u in users" :key="u.id" class="flex items-center gap-3 rounded-xl px-3 py-2" style="background: var(--k-surface)">
          <span class="k-av" style="width: 30px; height: 30px">{{ (u.full_name || u.email)[0].toUpperCase() }}</span>
          <span class="min-w-0 flex-1" :style="u.status !== 'active' ? 'opacity: .5' : ''"><b class="block truncate">{{ u.full_name }}</b><span class="k-sub truncate">{{ u.email }}</span></span>
          <span class="k-badge" :class="u.status === 'active' ? 'ok' : 'danger'">{{ u.status === 'active' ? 'Activo' : 'Suspendido' }}</span>
          <button class="k-icon-btn" :class="u.status === 'active' ? 'danger' : 'ok'" :title="u.status === 'active' ? 'Suspender' : 'Reactivar'" :aria-label="u.status === 'active' ? 'Suspender' : 'Reactivar'" @click="toggle(u)"><KIcon :name="u.status === 'active' ? 'ban' : 'check'" /></button>
        </li>
        <li v-if="!users.length" class="k-sub">Todavía no tiene usuarios.</li>
      </ul>
    </div>
    <form class="grid gap-2 rounded-xl p-3" style="background: var(--k-surface); border: 1px dashed var(--k-line-strong)" @submit.prevent="addUser">
      <p class="k-label" style="margin: 0">Crear usuario</p>
      <div class="grid gap-2 sm:grid-cols-2">
        <input v-model="form.full_name" class="k-input" placeholder="Nombre" required />
        <input v-model="form.email" class="k-input" type="email" placeholder="correo@empresa.com" required />
      </div>
      <div class="flex gap-2">
        <input v-model="form.password" class="k-input" type="text" minlength="8" placeholder="Contraseña (mín. 8)" required autocomplete="new-password" />
        <button type="button" class="k-icon-btn" title="Generar contraseña" aria-label="Generar contraseña" @click="genPassword"><KIcon name="refresh" /></button>
        <button class="k-btn-primary" :disabled="busy"><KIcon name="plus" :size="16" />Crear</button>
      </div>
    </form>
    <p v-if="msg" class="k-msg" :class="err ? 'error' : 'ok'" style="margin: 0">{{ msg }}</p>
    <label class="k-switch">
      <input type="checkbox" :checked="partner.orders_enabled" @change="saveSettings({ orders_enabled: $event.target.checked })" /><span></span>
      Recibe pedidos de los talleres (aparece en «Enviar pedido a proveedor» del editor)
    </label>
    <label v-if="partner.orders_enabled" class="k-field">Correo para avisos de pedidos nuevos
      <input class="k-input" type="email" :value="partner.orders_email" placeholder="Vacío = el primer usuario" @change="saveSettings({ orders_email: $event.target.value })" />
    </label>
  </div>
</template>

<script setup>
import { ref, reactive, watch } from 'vue'
import axios from 'axios'
import { useAuthStore } from '../stores/auth'
import KIcon from './ui/KIcon.vue'

const props = defineProps({ partner: { type: Object, required: true } })
const auth = useAuthStore()
const H = () => ({ headers: auth.authHeader })
const users = ref([])
const busy = ref(false)
const msg = ref('')
const err = ref(false)
const form = reactive({ full_name: '', email: '', password: '' })
const say = (t, e = false) => { msg.value = t; err.value = e }
function genPassword() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  const a = new Uint32Array(12)
  crypto.getRandomValues(a)
  form.password = Array.from(a, (n) => abc[n % abc.length]).join('')
}

async function loadUsers() {
  users.value = (await axios.get(`/api/v1/admin/partners/${props.partner.id}/users`, H())).data
}
watch(() => props.partner.id, loadUsers, { immediate: true })

async function saveSettings(patch) {
  try {
    Object.assign(props.partner, (await axios.put(`/api/v1/admin/partners/${props.partner.id}/orders`, patch, H())).data)
    say('Guardado.')
  } catch (e) {
    say(e.response?.data?.detail || 'No se pudo guardar.', true)
  }
}
async function addUser() {
  busy.value = true
  try {
    users.value.push((await axios.post(`/api/v1/admin/partners/${props.partner.id}/users`, form, H())).data)
    // Con un usuario el partner ya tiene panel (el backend activa la recepción de pedidos).
    props.partner.orders_enabled = true
    say(`Usuario creado. Pasale a ${form.full_name} el correo y la contraseña: entra en kubiox.com y ve su panel.`)
    Object.assign(form, { full_name: '', email: '', password: '' })
  } catch (e) {
    const d = e.response?.data?.detail
    say(typeof d === 'string' ? d : 'No se pudo crear (revisá el correo y la contraseña).', true)
  } finally {
    busy.value = false
  }
}
async function toggle(u) {
  try {
    Object.assign(u, (await axios.put(`/api/v1/admin/partners/${props.partner.id}/users/${u.id}`, null, { ...H(), params: { active: u.status !== 'active' } })).data)
  } catch (e) {
    say(e.response?.data?.detail || 'No se pudo cambiar.', true)
  }
}
</script>
