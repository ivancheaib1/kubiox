<template>
  <div class="overlay" @click.self="$emit('close')">
    <form class="modal" @submit.prevent="submit">
      <h3>{{ mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta' }}</h3>
      <p class="muted">Necesaria para guardar tus proyectos en la nube</p>
      <input v-if="mode === 'register'" v-model="fullName" placeholder="Nombre completo" />
      <input v-model="email" type="email" required placeholder="Email" />
      <input v-model="password" type="password" required minlength="6" placeholder="Contraseña" />
      <p v-if="error" class="error">{{ error }}</p>
      <button type="submit" class="primary" :disabled="loading">
        {{ loading ? '…' : mode === 'login' ? 'Ingresar' : 'Registrarme' }}
      </button>
      <button type="button" class="link" @click="mode = mode === 'login' ? 'register' : 'login'">
        {{ mode === 'login' ? '¿No tenés cuenta? Registrate' : '¿Ya tenés cuenta? Ingresá' }}
      </button>
    </form>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import axios from 'axios'
import { useAuthStore } from '../../stores/auth'

const emit = defineEmits(['close', 'success'])
const auth = useAuthStore()
const mode = ref('login')
const email = ref('')
const password = ref('')
const fullName = ref('')
const error = ref('')
const loading = ref(false)

async function submit() {
  loading.value = true
  error.value = ''
  try {
    if (mode.value === 'register') {
      await axios.post('/api/v1/auth/register', {
        email: email.value, password: password.value, full_name: fullName.value || null
      })
    }
    await auth.login(email.value, password.value)
    emit('success')
    emit('close')
  } catch (e) {
    error.value = e.response?.data?.detail || 'Error de conexión'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.overlay {
  position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center;
  background: rgba(0, 0, 0, .35);
}
.modal {
  width: min(340px, 92vw); background: var(--su-panel); border: 1px solid var(--su-border);
  border-radius: var(--su-radius); box-shadow: var(--su-shadow); color: var(--su-text);
  padding: 20px; display: flex; flex-direction: column; gap: 10px;
}
h3 { color: var(--su-text); }
.muted { color: var(--su-text-dim); font-size: 0.78rem; }
input {
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 8px;
  color: var(--su-text); padding: 10px; font-size: 0.9rem; min-height: var(--su-tap);
}
input:focus { border-color: var(--su-accent); outline: none; }
.error { color: var(--su-danger); font-size: 0.78rem; }
.primary {
  min-height: var(--su-tap); background: var(--su-accent); border: none; border-radius: 8px;
  color: #fff; font-weight: 600; cursor: pointer;
}
.primary:disabled { opacity: 0.6; }
.link { background: none; border: none; color: var(--su-accent); font-size: 0.78rem; cursor: pointer; }
</style>
