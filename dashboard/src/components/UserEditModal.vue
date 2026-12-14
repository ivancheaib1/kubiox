<template>
  <KDrawer :open="true" title="Editar usuario" :subtitle="user.email" icon="edit" width="520px" @close="$emit('close')">
      <dl class="my-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-ink/50">
        <dt>ID</dt><dd class="truncate text-ink/70">{{ user.id }}</dd>
        <dt>Registrado</dt><dd class="text-ink/70">{{ new Date(user.created_at).toLocaleString('es') }}</dd>
      </dl>

      <label class="k-label mt-2">Nombre completo</label>
      <input v-model="fullName" class="k-input" />

      <label class="k-label mt-2">Email</label>
      <input v-model="email" type="email" class="k-input" />

      <div class="mt-2 grid grid-cols-2 gap-3">
        <div>
          <label class="k-label">Rol</label>
          <select v-model="role" class="k-input">
            <option value="user">Usuario</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <div>
          <label class="k-label">Estado</label>
          <select v-model="status" class="k-input">
            <option value="active">Activo</option>
            <option value="suspended">Suspendido</option>
          </select>
        </div>
      </div>

      <label class="k-label mt-2">Plan <span class="font-normal text-ink/40">(se asigna por 1 mes)</span></label>
      <div class="flex gap-2">
        <select v-model="plan" class="k-input">
          <option value="">Sin plan</option>
          <option v-for="p in plans" :key="p.code" :value="p.code">{{ p.name }}</option>
        </select>
        <button v-if="user.plan && plan === user.plan" type="button" class="k-btn-ghost shrink-0 text-xs" :disabled="renewing" @click="renew">
          {{ renewing ? 'Renovando…' : 'Renovar 1 mes' }}
        </button>
      </div>

      <h4 class="mt-4 flex items-center gap-2 text-sm font-bold"><KIcon name="building" :size="16" />Datos de empresa (salen en PDF/Excel)</h4>
      <div class="mt-2 flex items-center gap-3">
        <img v-if="logoPreview" :src="logoPreview" alt="Logo" class="h-12 w-12 border border-ink/10 object-contain" />
        <div v-else class="flex h-12 w-12 items-center justify-center border border-dashed border-ink/20 text-[10px] text-ink/40">Sin logo</div>
        <label class="k-btn-ghost cursor-pointer text-xs">
          {{ logoPreview ? 'Cambiar logo' : 'Subir logo' }}
          <input type="file" accept="image/png,image/jpeg,image/webp" class="hidden" @change="onLogoChange" />
        </label>
      </div>
      <label class="k-label mt-2">Nombre de la empresa</label>
      <input v-model="biz.business_name" class="k-input" />
      <div class="mt-2 grid grid-cols-2 gap-3">
        <div><label class="k-label">Teléfono</label><input v-model="biz.phone" class="k-input" /></div>
        <div><label class="k-label">RUC</label><input v-model="biz.ruc" class="k-input" /></div>
        <div><label class="k-label">Dirección</label><input v-model="biz.address" class="k-input" /></div>
        <div><label class="k-label">Ciudad</label><input v-model="biz.city" class="k-input" /></div>
        <div><label class="k-label">País</label><select v-model="biz.country" class="k-input"><option v-for="(n, c) in COUNTRIES" :key="c" :value="c">{{ n }}</option></select><p class="k-sub mt-1">En Paraguay los precios son los de MAVEQ (partner oficial).</p></div>
      </div>
      <label class="k-label mt-2">Página web</label>
      <input v-model="biz.website" class="k-input" placeholder="https://" />

      <button @click="saveProfile" :disabled="savingProfile" class="k-btn-primary mt-3 justify-self-start">
        <KIcon name="check" :size="16" />{{ savingProfile ? 'Guardando…' : 'Guardar cambios' }}
      </button>

      <hr class="my-3 border-ink/15" />

      <label class="k-label flex items-center gap-2"><KIcon name="key" :size="15" />Restablecer contraseña</label>
      <input v-model="newPassword" type="text" minlength="6" placeholder="Nueva contraseña (mín. 6 caracteres)" class="k-input" />
      <button @click="savePassword" :disabled="newPassword.length < 6 || savingPassword" class="k-btn-ghost mt-2 justify-self-start">
        {{ savingPassword ? 'Guardando…' : 'Restablecer contraseña' }}
      </button>

      <template v-if="user.role !== 'admin'">
        <hr class="my-3 border-ink/15" />
        <button @click="deleteUser" class="k-btn-danger justify-self-start"><KIcon name="trash" :size="16" />Eliminar usuario</button>
        <p class="mt-1 text-xs text-ink/40">Borra también sus clientes, proyectos y suscripciones. No se puede deshacer.</p>
      </template>

      <p v-if="msg" class="k-msg" :class="msgError ? 'error' : 'ok'">{{ msg }}</p>
  </KDrawer>
</template>

<script setup>
const COUNTRIES = { PY: 'Paraguay', AR: 'Argentina', BR: 'Brasil', UY: 'Uruguay', BO: 'Bolivia', CL: 'Chile' }
import { ref, reactive, onMounted, onBeforeUnmount } from 'vue'
import axios from 'axios'
import { useAuthStore } from '../stores/auth'
import { resizeLogoForUpload } from '../utils/logo'
import KDrawer from './ui/KDrawer.vue'
import KIcon from './ui/KIcon.vue'
import { confirmDialog } from './ui/confirm.js'

const props = defineProps({
  user: { type: Object, required: true },
  plans: { type: Array, default: () => [] }
})
const emit = defineEmits(['close', 'updated', 'deleted'])

const auth = useAuthStore()
const fullName = ref(props.user.full_name || '')
const email = ref(props.user.email)
const role = ref(props.user.role || 'user')
const status = ref(props.user.status || 'active')
const plan = ref(props.user.plan || '')
const biz = reactive({
  business_name: props.user.business_name || '',
  phone: props.user.phone || '',
  address: props.user.address || '',
  city: props.user.city || '',
  country: props.user.country || 'PY',
  ruc: props.user.ruc || '',
  website: props.user.website || ''
})
const logoPreview = ref(null)
const renewing = ref(false)

async function renew() {
  renewing.value = true
  msg.value = ''
  try {
    await axios.post(`/api/v1/users/${props.user.id}/renew`, null, { headers: auth.authHeader })
    msgError.value = false
    msg.value = 'Plan renovado: se sumó 1 mes desde su vencimiento.'
  } catch (e) {
    msgError.value = true
    msg.value = e.response?.data?.detail || 'No se pudo renovar'
  } finally {
    renewing.value = false
  }
}
const newPassword = ref('')
const savingProfile = ref(false)
const savingPassword = ref(false)
const msg = ref('')
const msgError = ref(false)

async function saveProfile() {
  savingProfile.value = true
  msg.value = ''
  try {
    const { data } = await axios.put(`/api/v1/users/${props.user.id}`, {
      full_name: fullName.value || null,
      email: email.value,
      role: role.value,
      status: status.value,
      plan: plan.value,
      ...biz
    }, { headers: auth.authHeader })
    msgError.value = false
    msg.value = 'Datos actualizados.'
    emit('updated', data)
  } catch (e) {
    msgError.value = true
    msg.value = e.response?.data?.detail || 'No se pudo guardar'
  } finally {
    savingProfile.value = false
  }
}

async function loadLogoPreview() {
  if (!props.user.has_logo) return
  try {
    const { data } = await axios.get(`/api/v1/users/${props.user.id}/logo`, { responseType: 'blob', headers: auth.authHeader })
    if (logoPreview.value) URL.revokeObjectURL(logoPreview.value)
    logoPreview.value = URL.createObjectURL(data)
  } catch {
    // sin logo o error de red — sin vista previa
  }
}

async function onLogoChange(e) {
  const file = e.target.files?.[0]
  if (!file) return
  msg.value = ''
  const resized = await resizeLogoForUpload(file)
  const body = new FormData()
  body.append('file', resized || file, resized ? 'logo.png' : file.name)
  try {
    await axios.post(`/api/v1/users/${props.user.id}/logo`, body, { headers: auth.authHeader })
    if (logoPreview.value) URL.revokeObjectURL(logoPreview.value)
    logoPreview.value = URL.createObjectURL(resized || file)
    msgError.value = false
    msg.value = 'Logo actualizado.'
  } catch (err) {
    msgError.value = true
    msg.value = err.response?.data?.detail || 'Error al subir el logo'
  }
}

onMounted(loadLogoPreview)
onBeforeUnmount(() => { if (logoPreview.value) URL.revokeObjectURL(logoPreview.value) })

async function savePassword() {
  savingPassword.value = true
  msg.value = ''
  try {
    await axios.put(`/api/v1/users/${props.user.id}/password`, { password: newPassword.value }, { headers: auth.authHeader })
    msgError.value = false
    msg.value = 'Contraseña restablecida.'
    newPassword.value = ''
  } catch (e) {
    msgError.value = true
    msg.value = e.response?.data?.detail || 'No se pudo restablecer la contraseña'
  } finally {
    savingPassword.value = false
  }
}

async function deleteUser() {
  if (!(await confirmDialog(`Se borran también sus clientes, proyectos y suscripciones de ${props.user.email}. No se puede deshacer.`, { title: 'Eliminar usuario', danger: true }))) return
  try {
    await axios.delete(`/api/v1/users/${props.user.id}`, { headers: auth.authHeader })
    emit('deleted', props.user.id)
    emit('close')
  } catch (e) {
    msgError.value = true
    msg.value = e.response?.data?.detail || 'No se pudo eliminar'
  }
}
</script>
