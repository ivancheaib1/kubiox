<template>
  <div class="flex min-h-screen items-center justify-center bg-paper p-4" :style="dotGrid">
    <div v-if="loadError" class="w-full max-w-sm border-2 border-ink bg-white p-8 text-center shadow-[10px_10px_0_0_#1a1a1a]">
      <p class="text-accent-600">{{ loadError }}</p>
      <router-link :to="{ name: 'login' }" class="mt-4 inline-block text-sm text-ink/50 hover:text-ink">Ir a Ingresar</router-link>
    </div>
    <form v-else-if="invitation" @submit.prevent="submit" class="w-full max-w-sm space-y-4 border-2 border-ink bg-white p-8 shadow-[10px_10px_0_0_#1a1a1a]">
      <span class="flex items-center gap-2 text-xl font-extrabold tracking-tight"><span class="k-mark"></span> Kubiox</span>
      <p class="text-sm text-ink/60">
        {{ invitation.owner_name || 'Tu administrador' }} te invitó a Kubiox con el email <strong>{{ invitation.email }}</strong>.
        Elegí tu contraseña para entrar.
      </p>
      <input v-model="fullName" placeholder="Nombre completo" class="k-input" />
      <input v-model="password" type="password" required minlength="6" placeholder="Contraseña (mín. 6 caracteres)" class="k-input" />
      <p v-if="error" class="text-sm text-accent-600">{{ error }}</p>
      <button type="submit" :disabled="loading" class="k-btn-primary w-full py-2.5">
        {{ loading ? 'Entrando…' : 'Crear mi cuenta' }}
      </button>
    </form>
    <p v-else class="text-ink/60">Cargando…</p>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import axios from 'axios'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const invitation = ref(null)
const loadError = ref('')
const fullName = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)
const token = route.query.token

const dotGrid = {
  backgroundImage: 'radial-gradient(rgba(26,26,26,0.09) 1px, transparent 1px)',
  backgroundSize: '24px 24px'
}

async function submit() {
  loading.value = true
  error.value = ''
  try {
    await axios.post(`/api/v1/team/invitations/${token}/accept`, {
      full_name: fullName.value || null, password: password.value
    })
    await auth.login(invitation.value.email, password.value)
    router.push({ name: 'my-dashboard' })
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo crear la cuenta'
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  if (!token) { loadError.value = 'Falta el link de invitación'; return }
  try {
    const { data } = await axios.get(`/api/v1/team/invitations/${token}`)
    invitation.value = data
  } catch (e) {
    loadError.value = e.response?.data?.detail || 'Este link ya no es válido'
  }
})
</script>
