<!-- Panel del proveedor aliado (Maveq S.A. u otro partner con pedidos): pedidos
     de los carpinteros, mecanizado, proyectos, clientes y precios. Acento turquesa. -->
<template>
  <AppShell role="partner" :brand="partnerName" brand-sub="Partner · Kubiox" :groups="groups" :quick="quick" :search="search">
    <slot />
  </AppShell>
</template>

<script>
// Nombre del proveedor: se pide una sola vez por sesión (el layout se vuelve a montar en cada página).
let cachedPartnerName = ''
</script>

<script setup>
import { ref, onMounted } from 'vue'
import axios from 'axios'
import { useAuthStore } from '../stores/auth'
import AppShell from '../components/ui/AppShell.vue'
import { cachedSearch } from '../utils/quickSearch'

const auth = useAuthStore()
const partnerName = ref(cachedPartnerName || auth.user?.business_name || 'Proveedor')
onMounted(async () => {
  if (cachedPartnerName) return
  try {
    const { data } = await axios.get('/api/v1/supplier/me', { headers: auth.authHeader })
    if (data.partner?.name) partnerName.value = cachedPartnerName = data.partner.name
  } catch { /* queda el nombre de la cuenta */ }
})

const groups = [
  { label: 'Pedidos', items: [
    { label: 'Resumen', icon: 'dashboard', to: { name: 'supplier-dashboard' }, exact: true },
    { label: 'Pedidos', icon: 'cart', to: { name: 'supplier-orders' } },
    { label: 'Mecanización', icon: 'machine', to: { name: 'supplier-machining' } }
  ] },
  { label: 'Clientes y datos', items: [
    { label: 'Clientes (CRM)', icon: 'client', to: { name: 'supplier-clients' } },
    { label: 'Reportes', icon: 'chart', to: { name: 'supplier-reports' } },
    { label: 'Proyectos', icon: 'cube', to: { name: 'supplier-projects' } }
  ] },
  { label: 'Configuración', items: [
    { label: 'Productos y precios', icon: 'price', to: { name: 'supplier-prices' } },
    { label: 'Máquinas y exportación', icon: 'download', to: { name: 'supplier-machines' } }
  ] }
]
const quick = [{ label: 'Nuevo pedido', icon: 'cart', to: { name: 'supplier-order-new' } }]

// Buscador rápido: pedidos (carpintero, proyecto) y clientes.
const search = cachedSearch(auth, [
  {
    url: '/api/v1/supplier/orders',
    map: (o) => ({ label: `#${o.number || String(o.id).slice(0, 6)} · ${o.project_name || 'Pedido'}`, sub: [o.shop?.name, o.status_label].filter(Boolean).join(' · '), icon: 'cart', to: { name: 'supplier-order', params: { id: o.id } } })
  },
  {
    url: '/api/v1/supplier/clients',
    map: (c) => ({ label: c.name || c.email, sub: [c.email, c.phone, c.city].filter(Boolean).join(' · ') || 'Cliente', icon: 'client', to: { name: 'supplier-clients', query: { q: c.name || c.email } } })
  }
])
</script>
