<template>
  <UserLayout>
    <KPageHeader title="Perfil" subtitle="Estos datos salen en tus presupuestos y PDF" icon="user">
      <button class="k-btn-primary" :disabled="saving" @click="save"><KIcon name="check" :size="16" />{{ saving ? 'Guardando…' : 'Guardar cambios' }}</button>
    </KPageHeader>
    <p v-if="msg" class="k-msg" :class="msgError ? 'error' : 'ok'"><KIcon :name="msgError ? 'alert' : 'check'" />{{ msg }}</p>

    <div class="grid gap-4 lg:grid-cols-[320px_1fr]">
      <section class="k-card k-card-pad flex flex-col items-center gap-3 text-center">
        <label class="k-logo" title="Cambiar logo">
          <img v-if="logoPreview" :src="logoPreview" alt="Logo" />
          <span v-else class="flex flex-col items-center gap-1 text-xs" style="color: var(--k-faint)"><KIcon name="upload" :size="24" />Subir logo</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" class="sr-only" @change="onLogoChange" />
        </label>
        <div>
          <p class="text-lg font-extrabold">{{ form.business_name || auth.user?.full_name || 'Tu taller' }}</p>
          <p class="k-sub">{{ auth.user?.email }}</p>
        </div>
        <p class="k-sub">PNG, JPG o WEBP. Se ajusta solo; con fondo transparente queda mejor en el PDF.</p>
      </section>

      <section class="k-card k-card-pad grid content-start gap-4">
        <h2 class="k-sec"><KIcon name="building" />Datos del taller</h2>
        <label class="k-field">Nombre a mostrar (empresa o personal)<input v-model="form.business_name" class="k-input" placeholder="Ej. Carpintería López" /></label>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="k-field">Teléfono / WhatsApp<input v-model="form.phone" class="k-input" inputmode="tel" /></label>
          <label class="k-field">RUC<input v-model="form.ruc" class="k-input" placeholder="Ej. 80012345-6" /></label>
          <label class="k-field">Dirección<input v-model="form.address" class="k-input" /></label>
          <label class="k-field">Ciudad<input v-model="form.city" class="k-input" /></label>
        </div>
        <label class="k-field">Página web<input v-model="form.website" class="k-input" placeholder="https://" /></label>
        <div><button class="k-btn-primary" :disabled="saving" @click="save"><KIcon name="check" :size="16" />{{ saving ? 'Guardando…' : 'Guardar cambios' }}</button></div>
      </section>
    </div>
  </UserLayout>
</template>

<script setup>
import { reactive, ref, onMounted, onBeforeUnmount } from 'vue'
import axios from 'axios'
import UserLayout from '../../layouts/UserLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { useAuthStore } from '../../stores/auth'
import { resizeLogoForUpload } from '../../utils/logo'

const auth = useAuthStore()
const msg = ref('')
const msgError = ref(false)
const saving = ref(false)
const logoPreview = ref(null)

const form = reactive({
  business_name: auth.user?.business_name || '',
  phone: auth.user?.phone || '',
  address: auth.user?.address || '',
  website: auth.user?.website || '',
  ruc: auth.user?.ruc || '',
  city: auth.user?.city || ''
})

async function loadLogoPreview() {
  if (!auth.user?.has_logo) return
  try {
    const { data } = await axios.get('/api/v1/users/me/logo', { responseType: 'blob', headers: auth.authHeader })
    if (logoPreview.value) URL.revokeObjectURL(logoPreview.value)
    logoPreview.value = URL.createObjectURL(data)
  } catch {
    // sin logo o error de red — se queda sin vista previa, no bloquea la pantalla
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
    await axios.post('/api/v1/users/me/logo', body, { headers: auth.authHeader })
    await auth.fetchMe()
    await loadLogoPreview()
    msgError.value = false
    msg.value = 'Logo actualizado.'
  } catch (err) {
    msgError.value = true
    msg.value = err.response?.data?.detail || 'Error al subir el logo'
  }
}

async function save() {
  saving.value = true
  msg.value = ''
  try {
    await axios.put('/api/v1/users/me', { ...form }, { headers: auth.authHeader })
    await auth.fetchMe()
    msgError.value = false
    msg.value = 'Datos guardados.'
  } catch (err) {
    msgError.value = true
    msg.value = err.response?.data?.detail || 'Error al guardar'
  } finally {
    saving.value = false
  }
}

onMounted(loadLogoPreview)
onBeforeUnmount(() => { if (logoPreview.value) URL.revokeObjectURL(logoPreview.value) })
</script>

<style scoped>
.k-logo { display: grid; place-items: center; width: 140px; height: 140px; padding: 14px; border-radius: 24px; cursor: pointer; background: linear-gradient(135deg, #faf8f6, #f1eeea); border: 2px dashed var(--k-line-strong); transition: border-color 0.2s, background 0.2s; }
.k-logo:hover { border-color: var(--k-accent); background: var(--k-accent-soft); }
.k-logo img { max-width: 100%; max-height: 100%; object-fit: contain; }
</style>
