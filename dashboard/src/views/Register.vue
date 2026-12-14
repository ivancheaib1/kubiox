<template>
  <div class="flex min-h-screen items-center justify-center bg-paper p-4" :style="dotGrid">
    <form @submit.prevent="submit" class="w-full max-w-sm space-y-4 border-2 border-ink bg-white p-8 shadow-[10px_10px_0_0_#1a1a1a]">
      <span class="flex items-center gap-2 text-xl font-extrabold tracking-tight"><span class="k-mark"></span> Kubiox</span>
      <p class="text-sm text-ink/60">Creá tu cuenta y elegí tu plan. Se activa en el día.</p>
      <p v-if="inviteError" class="text-sm text-accent-600">{{ inviteError }}</p>
      <input v-model="fullName" placeholder="Nombre completo" class="k-input" />
      <input v-model="email" type="email" required placeholder="Email" class="k-input" :readonly="!!inviteToken" />
      <input v-model="password" type="password" required minlength="6" placeholder="Contraseña (mín. 6 caracteres)" class="k-input" />
      <p v-if="error" class="text-sm text-accent-600">{{ error }}</p>
      <button type="submit" :disabled="loading" class="k-btn-primary w-full py-2.5">
        {{ loading ? 'Creando cuenta…' : 'Crear cuenta' }}
      </button>
      <p class="text-center text-xs text-ink/50">
        Al crear tu cuenta aceptás los
        <router-link to="/terminos" class="underline hover:text-ink">Términos y Condiciones</router-link>
        y la <router-link to="/privacidad" class="underline hover:text-ink">Política de Privacidad</router-link>.
      </p>
      <router-link :to="{ name: 'login' }" class="block text-center text-xs text-ink/50 hover:text-ink">
        ¿Ya tenés cuenta? Ingresá
      </router-link>
    </form>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import axios from 'axios'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const fullName = ref('')
const email = ref('')
const password = ref('')
const error = ref('')
const inviteError = ref('')
const loading = ref(false)
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

// ?invite=<token> viene del link que un admin genera en el panel (Invitaciones)
// y manda a mano por correo — si está presente, se resuelve el email atado a
// esa invitación y se bloquea el campo (evita que alguien tipee otro email y
// se lleve un rechazo confuso al final).
const inviteToken = route.query.invite || null

const dotGrid = {
  backgroundImage: 'radial-gradient(rgba(26,26,26,0.09) 1px, transparent 1px)',
  backgroundSize: '24px 24px'
}

async function submit() {
  loading.value = true
  error.value = ''
  try {
    await axios.post('/api/v1/auth/register', {
      email: email.value, password: password.value, full_name: fullName.value || null, invite_token: inviteToken
    })
    await auth.login(email.value, password.value)
    router.push({ name: 'my-plan' })
  } catch (e) {
    error.value = e.response?.data?.detail || 'Error al crear la cuenta'
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  if (inviteToken) {
    try {
      const { data } = await axios.get(`/api/v1/invitations/${inviteToken}`)
      email.value = data.email
    } catch (e) {
      inviteError.value = e.response?.data?.detail || 'Este link de invitación ya no es válido'
    }
    return
  }
  // Sin token en la URL: si el modo invitación está activo, avisamos antes de
  // que la persona llene todo el formulario para nada — el rechazo real
  // sigue pasando en el backend de todos modos.
  try {
    const { data } = await axios.get('/api/v1/subscriptions/platform-settings')
    if (data.invite_only_enabled) inviteError.value = 'Este registro requiere una invitación — pedile el link a quien te invitó.'
  } catch {
    // si falla el chequeo, no bloqueamos el formulario por esto
  }
})
</script>
