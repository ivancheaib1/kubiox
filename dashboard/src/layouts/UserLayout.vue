<!-- Panel del carpintero / diseñador (usuario final). Acento naranja Kubiox. -->
<template>
  <AppShell role="user" brand="Kubiox" :brand-sub="auth.user?.business_name || 'Mi taller'" :groups="groups" :quick="quick" :search="search">
    <template #banner><PlanExpiryBanner /></template>
    <slot />
  </AppShell>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useAuthStore } from '../stores/auth'
import AppShell from '../components/ui/AppShell.vue'
import PlanExpiryBanner from '../components/PlanExpiryBanner.vue'
import { fetchCrmAccess } from '../utils/crm'
import { pwaOrigin } from '../utils/pwaUrl'
import { cachedSearch } from '../utils/quickSearch'

const auth = useAuthStore()
const crmLocked = ref(false)
fetchCrmAccess(auth.authHeader).then((a) => { crmLocked.value = !a.enabled })

const groups = computed(() => [
  { label: 'Trabajo', items: [
    { label: 'Resumen', icon: 'dashboard', to: { name: 'my-dashboard' }, exact: true },
    { label: 'Proyectos', icon: 'cube', to: { name: 'my-projects' } },
    { label: 'Clientes', icon: 'client', to: { name: 'my-clients' } },
    { label: 'CRM', icon: 'crm', to: { name: 'my-crm' }, locked: crmLocked.value },
    { label: 'Pedidos', icon: 'truck', to: { name: 'my-orders' } }
  ] },
  { label: 'Taller', items: [
    { label: 'Materiales y precios', icon: 'layers', to: { name: 'my-prices' } },
    { label: 'Equipo', icon: 'team', to: { name: 'my-team' } }
  ] },
  { label: 'Cuenta', items: [
    { label: 'Mi plan', icon: 'plan', to: { name: 'my-plan' } },
    { label: 'Pagos', icon: 'history', to: { name: 'my-payments' } },
    { label: 'Perfil', icon: 'user', to: { name: 'my-profile' } }
  ] },
  { label: 'Accesos', items: [
    ...(auth.user?.role === 'admin' ? [{ label: 'Panel admin', icon: 'shield', to: { name: 'admin-dashboard' } }] : []),
    { label: 'Abrir el editor 3D', icon: 'cube', href: typeof window !== 'undefined' ? pwaOrigin() : '#' },
    { label: 'Ver la página web', icon: 'globe', href: '/' }
  ] }
])

const quick = [
  { label: 'Nuevo proyecto', icon: 'cube', to: { name: 'my-projects', query: { nuevo: '1' } } },
  { label: 'Nuevo cliente', icon: 'client', to: { name: 'my-clients', query: { nuevo: '1' } } },
  { label: 'Nuevo trabajo (CRM)', icon: 'crm', to: { name: 'my-crm', query: { nuevo: '1' } } }
]

// Buscador rápido: clientes y proyectos.
const search = cachedSearch(auth, [
  {
    url: '/api/v1/clients/',
    map: (c) => ({ label: c.name, sub: [c.phone, c.email, c.city].filter(Boolean).join(' · ') || 'Cliente', icon: 'client', to: { name: 'my-client-detail', params: { id: c.id } } })
  },
  {
    url: '/api/v1/projects/',
    map: (p) => ({ label: p.name || 'Proyecto sin nombre', sub: p.is_template ? 'Plantilla' : 'Proyecto', icon: 'cube', to: { name: 'my-projects', query: { q: p.name || '' } } })
  }
])
</script>
