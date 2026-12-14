<template>
  <UserLayout>
    <KPageHeader title="Clientes" :subtitle="`${clients.length} cliente${clients.length === 1 ? '' : 's'}`" icon="client">
      <button class="k-btn-ghost" :disabled="!clients.length" @click="exportCsv"><KIcon name="download" :size="16" />Exportar CSV</button>
      <button class="k-btn-primary" @click="openNew"><KIcon name="plus" :size="16" />Nuevo cliente</button>
    </KPageHeader>
    <UpgradeBanner v-if="crmAccess && !crmAccess.enabled" :plans="crmAccess.upgrade_plans" compact />
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>
    <p v-if="msg" class="k-msg ok"><KIcon name="check" />{{ msg }}</p>

    <div class="k-toolbar">
      <label class="k-search"><KIcon name="search" :size="17" /><input v-model="q" class="k-input" placeholder="Buscar por nombre, teléfono, email, ciudad o RUC" /></label>
      <select v-model="fCity" class="k-input w-auto"><option value="">Todas las ciudades</option><option v-for="c in cities" :key="c" :value="c">{{ c }}</option></select>
      <span class="ml-auto text-sm" style="color: var(--k-faint)">{{ filtered.length }} de {{ clients.length }}</span>
    </div>

    <div class="k-card k-table-wrap">
      <table class="k-table k-table-cards">
        <thead><tr><th class="k-th">Cliente</th><th class="k-th">Teléfono</th><th class="k-th">Ubicación</th><th class="k-th k-col-wide">RUC</th><th class="k-th text-center">Proyectos</th><th class="k-th text-right">Acciones</th></tr></thead>
        <tbody>
          <tr v-for="c in filtered" :key="c.id">
            <td class="k-td k-cell-main">
              <router-link :to="{ name: 'my-client-detail', params: { id: c.id } }" class="flex min-w-0 items-center gap-3">
                <span class="k-av">{{ initials(c.name) }}</span>
                <span class="min-w-0"><b class="block truncate">{{ c.name }}</b><span class="k-sub truncate">{{ c.email || (c.notes ? c.notes.slice(0, 60) : 'Sin email') }}</span></span>
              </router-link>
            </td>
            <td class="k-td" data-label="Teléfono">{{ c.phone || '—' }}</td>
            <td class="k-td" data-label="Ubicación" style="color: var(--k-dim)">{{ [c.address, c.city].filter(Boolean).join(', ') || '—' }}</td>
            <td class="k-td k-col-wide" data-label="RUC" style="color: var(--k-dim)">{{ c.ruc || '—' }}</td>
            <td class="k-td text-center" data-label="Proyectos"><span class="k-badge" :class="projectCount[c.id] ? 'accent' : ''">{{ projectCount[c.id] || 0 }}</span></td>
            <td class="k-td">
              <div class="k-actions">
                <a v-if="c.phone" :href="waLink(c.phone, `Hola ${c.name}`)" target="_blank" rel="noopener" class="k-icon-btn ok" title="WhatsApp" aria-label="WhatsApp"><KIcon name="whatsapp" /></a>
                <a v-if="c.phone" :href="telLink(c.phone)" class="k-icon-btn" title="Llamar" aria-label="Llamar"><KIcon name="phone" /></a>
                <router-link :to="{ name: 'my-client-detail', params: { id: c.id } }" class="k-icon-btn" title="Ver ficha" aria-label="Ver ficha"><KIcon name="eye" /></router-link>
                <button class="k-icon-btn" title="Editar" aria-label="Editar" @click="edit(c)"><KIcon name="edit" /></button>
                <button class="k-icon-btn danger" title="Eliminar" aria-label="Eliminar" @click="remove(c)"><KIcon name="trash" /></button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="!filtered.length" class="k-empty">
        <KIcon name="client" :size="32" />
        <template v-if="clients.length">Ningún cliente coincide con la búsqueda.</template>
        <template v-else>Todavía no cargaste clientes.<button class="k-btn-primary mt-2" @click="openNew"><KIcon name="plus" :size="16" />Agregar el primero</button></template>
      </div>
    </div>

    <ClientDrawer v-model:open="drawer" :client="editing" @saved="onSaved" />
  </UserLayout>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import axios from 'axios'
import { useRoute, useRouter } from 'vue-router'
import UserLayout from '../../layouts/UserLayout.vue'
import UpgradeBanner from '../../components/crm/UpgradeBanner.vue'
import ClientDrawer from '../../components/ClientDrawer.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'
import { fetchCrmAccess, waLink, telLink } from '../../utils/crm'
import { norm, initials, downloadCsv } from '../../utils/format.js'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const clients = ref([])
const projects = ref([])
const crmAccess = ref(null)
const q = ref('')
const fCity = ref('')
const drawer = ref(false)
const editing = ref(null)
const error = ref('')
const msg = ref('')
fetchCrmAccess(auth.authHeader).then((a) => { crmAccess.value = a })

const cities = computed(() => [...new Set(clients.value.map((c) => c.city).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')))
const projectCount = computed(() => projects.value.reduce((m, p) => { if (p.client_id) m[p.client_id] = (m[p.client_id] || 0) + 1; return m }, {}))
const filtered = computed(() => {
  const t = norm(q.value)
  return clients.value.filter((c) => (!fCity.value || c.city === fCity.value) &&
    (!t || norm([c.name, c.phone, c.email, c.city, c.address, c.ruc, c.notes].join(' ')).includes(t)))
})

async function load() {
  const [c, p] = await Promise.all([
    axios.get('/api/v1/clients/', { headers: auth.authHeader }),
    axios.get('/api/v1/projects/', { headers: auth.authHeader }).catch(() => ({ data: [] }))
  ])
  clients.value = c.data
  projects.value = p.data
}

function openNew() { editing.value = null; drawer.value = true }
function edit(c) { editing.value = c; drawer.value = true }
async function onSaved(c, isNew) {
  msg.value = isNew ? `Cliente «${c.name}» agregado.` : `Cliente «${c.name}» actualizado.`
  error.value = ''
  await load()
}

async function remove(c) {
  const n = projectCount.value[c.id] || 0
  if (!(await confirmDialog(n ? `«${c.name}» tiene ${n} proyecto${n === 1 ? '' : 's'}; quedan sin cliente.` : `Se borra «${c.name}».`, { title: '¿Eliminar el cliente?', danger: true }))) return
  try {
    await axios.delete(`/api/v1/clients/${c.id}`, { headers: auth.authHeader })
    clients.value = clients.value.filter((x) => x.id !== c.id)
    msg.value = `Cliente «${c.name}» eliminado.`
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo eliminar el cliente'
  }
}

function exportCsv() {
  const rows = [['Nombre', 'Email', 'Teléfono', 'Dirección', 'Ciudad', 'RUC', 'Notas', 'Proyectos']]
  for (const c of filtered.value) rows.push([c.name, c.email, c.phone, c.address, c.city, c.ruc, c.notes, projectCount.value[c.id] || 0])
  downloadCsv(`clientes-${new Date().toISOString().slice(0, 10)}.csv`, rows)
}

watch(() => route.query.nuevo, (v) => {
  if (v) { openNew(); router.replace({ query: { ...route.query, nuevo: undefined } }) }
}, { immediate: true })
onMounted(() => load().catch((e) => { error.value = e.response?.data?.detail || 'No se pudieron cargar los clientes' }))
</script>
