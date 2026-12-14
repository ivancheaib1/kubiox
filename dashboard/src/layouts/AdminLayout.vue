<!-- Panel de administración de Kubiox. Acento violeta. -->
<template>
  <AppShell role="admin" brand="Kubiox" brand-sub="Administración" :groups="groups" :quick="quick" :search="search">
    <slot />
  </AppShell>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import axios from 'axios'
import { useAuthStore } from '../stores/auth'
import AppShell from '../components/ui/AppShell.vue'
import { cachedSearch } from '../utils/quickSearch'

const auth = useAuthStore()

// Solicitudes de pago (transferencia/efectivo) esperando aprobación.
const pendingPayments = ref(0)
async function loadPendingPayments() {
  try {
    const { data } = await axios.get('/api/v1/admin/payments/pending-count', { headers: auth.authHeader })
    pendingPayments.value = data.count
  } catch { /* el contador es informativo */ }
}
onMounted(() => {
  loadPendingPayments()
  window.addEventListener('kubapp:payments-changed', loadPendingPayments)
})
onUnmounted(() => window.removeEventListener('kubapp:payments-changed', loadPendingPayments))

const groups = computed(() => [
  { label: 'Plataforma', items: [
    { label: 'Resumen', icon: 'dashboard', to: { name: 'admin-dashboard' }, exact: true },
    { label: 'Usuarios', icon: 'users', to: { name: 'admin-users' } },
    { label: 'Proyectos', icon: 'cube', to: { name: 'admin-projects' } },
    { label: 'Pagos', icon: 'card', to: { name: 'admin-payments' }, badge: pendingPayments.value || null },
    { label: 'Planes', icon: 'plan', to: { name: 'admin-plans' } },
    { label: 'Invitaciones', icon: 'invite', to: { name: 'admin-invitations' } },
    { label: 'Partners', icon: 'building', to: { name: 'admin-partners' } },
    { label: 'Inteligencia artificial', icon: 'sparkles', to: { name: 'admin-ai' } }
  ] },
  { label: 'Mi taller', items: [
    { label: 'Mi resumen', icon: 'home', to: { name: 'my-dashboard' } },
    { label: 'Mis proyectos', icon: 'cube', to: { name: 'my-projects' } },
    { label: 'Mis clientes', icon: 'client', to: { name: 'my-clients' } }
  ] },
  { label: 'Accesos', items: [
    { label: 'Ver la página web', icon: 'globe', href: '/' }
  ] }
])

const quick = [
  { label: 'Nuevo usuario', icon: 'user', to: { name: 'admin-users', query: { nuevo: '1' } } },
  { label: 'Nueva invitación', icon: 'invite', to: { name: 'admin-invitations', query: { nuevo: '1' } } },
  { label: 'Nuevo partner', icon: 'building', to: { name: 'admin-partners', query: { nuevo: '1' } } },
  { label: 'Nuevo plan', icon: 'plan', to: { name: 'admin-plans', query: { nuevo: '1' } } }
]

// Buscador rápido: usuarios (nombre, email, empresa).
const search = cachedSearch(auth, [
  {
    url: '/api/v1/admin/users',
    map: (u) => ({ label: u.full_name || u.email, sub: [u.email, u.business_name, u.plan_name || u.plan].filter(Boolean).join(' · '), icon: 'user', to: { name: 'admin-user-detail', params: { id: u.id } } })
  },
  {
    url: '/api/v1/admin/projects',
    map: (p) => ({ label: p.name, sub: ['Proyecto', p.user_name || p.user_email, p.client_name].filter(Boolean).join(' · '), icon: 'cube', to: { name: 'admin-user-detail', params: { id: p.user_id } } })
  }
])
</script>
