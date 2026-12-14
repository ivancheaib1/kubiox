<template>
  <div v-if="visible" class="flex items-center justify-between gap-4 border-b-2 border-ink bg-accent-50 px-6 py-3 text-sm">
    <p v-if="status.status === 'past_due' && status.is_owner">
      Llegó la fecha de cobro de tu plan. Pagá antes del <strong>{{ graceLabel }}</strong> para no perder el acceso.
    </p>
    <p v-else-if="status.cancel_at_period_end && status.is_owner">
      Diste de baja tu plan: termina el <strong>{{ endsAtLabel }}</strong>. Podés seguir con él desde Mi Plan.
    </p>
    <p v-else-if="status.expired && status.is_owner">
      Tu plan venció el <strong>{{ endsAtLabel }}</strong>. Renovalo para volver a usar Kubiox.
    </p>
    <p v-else-if="status.expired">
      El plan de tu equipo venció el {{ endsAtLabel }}. Avisale a {{ status.owner_name || status.owner_email }} para que lo renueve.
    </p>
    <p v-else-if="status.is_owner">
      Tu plan vence en <strong>{{ status.days_left }} día{{ status.days_left === 1 ? '' : 's' }}</strong>.
      Si no se renueva, vos y todo tu equipo van a perder acceso el {{ endsAtLabel }}.
    </p>
    <p v-else>
      El plan de tu equipo vence en <strong>{{ status.days_left }} día{{ status.days_left === 1 ? '' : 's' }}</strong>.
      Avisale a {{ status.owner_name || status.owner_email }} para que lo renueve.
    </p>
    <div class="flex shrink-0 items-center gap-3">
      <router-link v-if="status.is_owner" :to="{ name: 'my-plan' }" class="k-btn-primary px-3 py-1.5 text-xs">
        Ir a Mi Plan
      </router-link>
      <button @click="dismiss" class="text-lg leading-none text-ink/40 hover:text-ink">×</button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const status = ref(null)
const dismissed = ref(false)

const visible = computed(() =>
  !dismissed.value && status.value?.has_subscription && !status.value.auto_renew && status.value.days_left !== null &&
  (status.value.status === 'past_due' || status.value.expired || (status.value.days_left >= 0 && status.value.days_left <= 7))
)
const graceLabel = computed(() => status.value?.grace_until ? new Date(status.value.grace_until).toLocaleDateString('es-PY') : '')
const endsAtLabel = computed(() => status.value?.ends_at ? new Date(status.value.ends_at).toLocaleDateString('es-PY') : '')

function dismiss() {
  dismissed.value = true
  if (status.value) sessionStorage.setItem(`plan-warning-dismissed-${status.value.days_left}`, '1')
}

onMounted(async () => {
  if (auth.user?.role === 'admin') return
  try {
    const { data } = await axios.get('/api/v1/subscriptions/status', { headers: auth.authHeader })
    status.value = data
    if (data.days_left !== null && sessionStorage.getItem(`plan-warning-dismissed-${data.days_left}`)) {
      dismissed.value = true
    }
  } catch {
    // silencioso
  }
})
</script>
