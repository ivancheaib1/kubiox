<template>
  <div class="flex min-h-screen items-center justify-center bg-paper p-4" :style="dotGrid">
    <form @submit.prevent="submit" class="w-full max-w-sm space-y-4 border-2 border-ink bg-white p-8 shadow-[10px_10px_0_0_#1a1a1a]">
      <span class="flex items-center gap-2 text-xl font-extrabold tracking-tight"><span class="k-mark"></span> Kubiox</span>
      <p class="text-sm text-ink/60">Ingresá con tu cuenta</p>
      <input v-model="email" type="email" required placeholder="Email" class="k-input" />
      <input v-model="password" type="password" required placeholder="Contraseña" class="k-input" />
      <p v-if="error" class="text-sm text-accent-600">{{ error }}</p>
      <button type="submit" :disabled="loading" class="k-btn-primary w-full py-2.5">
        {{ loading ? 'Ingresando…' : 'Ingresar' }}
      </button>
      <router-link :to="{ name: 'register' }" class="block text-center text-xs text-ink/50 hover:text-ink">
        ¿No tenés cuenta? Creá una
      </router-link>
    </form>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const email = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)
const router = useRouter()
const auth = useAuthStore()

const dotGrid = {
  backgroundImage: 'radial-gradient(rgba(26,26,26,0.09) 1px, transparent 1px)',
  backgroundSize: '24px 24px'
}

async function submit() {
  loading.value = true
  error.value = ''
  try {
    await auth.login(email.value, password.value)
    router.push({ name: auth.user?.role === 'admin' ? 'admin-dashboard' : auth.user?.role === 'supplier' ? 'supplier-dashboard' : 'my-dashboard' })
  } catch (e) {
    error.value = e.response?.data?.detail || 'Error de conexión'
  } finally {
    loading.value = false
  }
}
</script>
