<template>
  <AdminLayout>
    <KPageHeader title="Usuarios" :subtitle="`${users.length} cuentas en la plataforma`" icon="users">
      <button class="k-btn-ghost" @click="exportAllCsv"><KIcon name="download" :size="16" />Exportar CSV</button>
      <button class="k-btn-primary" @click="openNew"><KIcon name="plus" :size="16" />Nuevo usuario</button>
    </KPageHeader>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>
    <p v-if="msg" class="k-msg ok"><KIcon name="check" />{{ msg }}</p>

    <div class="k-toolbar">
      <label class="k-search"><KIcon name="search" :size="17" /><input v-model="q" class="k-input" placeholder="Buscar por nombre, email o empresa" /></label>
      <select v-model="fRole" class="k-input w-auto"><option value="">Todos los roles</option><option value="user">Usuarios</option><option value="admin">Admins</option></select>
      <select v-model="fStatus" class="k-input w-auto"><option value="">Todos los estados</option><option value="active">Activos</option><option value="suspended">Suspendidos</option></select>
      <select v-model="fPlan" class="k-input w-auto"><option value="">Todos los planes</option><option value="__none">Sin plan</option><option v-for="p in plans" :key="p.code" :value="p.code">{{ p.name }}</option></select>
      <span class="ml-auto text-sm" style="color: var(--k-faint)">{{ filtered.length }} de {{ users.length }}</span>
    </div>

    <div class="k-card k-table-wrap">
      <table class="k-table k-table-cards">
        <thead>
          <tr>
            <th class="k-th">Usuario</th><th class="k-th">Rol</th><th class="k-th">Plan</th><th class="k-th">Estado</th><th class="k-th k-col-wide">Alta</th><th class="k-th text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="u in filtered" :key="u.id">
            <td class="k-td k-cell-main">
              <router-link :to="{ name: 'admin-user-detail', params: { id: u.id } }" class="flex min-w-0 items-center gap-3">
                <span class="k-av">{{ initials(u) }}</span>
                <span class="min-w-0"><span class="block truncate font-bold">{{ u.full_name || '—' }}</span><span class="block truncate text-xs" style="color: var(--k-faint)">{{ u.email }}</span></span>
              </router-link>
            </td>
            <td class="k-td" data-label="Rol"><span class="k-badge" :class="u.role === 'admin' ? 'accent' : ''"><KIcon :name="u.role === 'admin' ? 'shield' : 'user'" :size="13" />{{ u.role === 'admin' ? 'Admin' : 'Usuario' }}</span></td>
            <td class="k-td" data-label="Plan">
              <select :value="u.plan || ''" class="k-input k-input-sm" :title="u.role === 'admin' ? 'El admin tiene acceso total' : 'Cambiar plan'" @change="setPlan(u, $event.target.value)">
                <option value="">Sin plan</option>
                <option v-for="p in plans" :key="p.code" :value="p.code">{{ p.name }}</option>
              </select>
            </td>
            <td class="k-td" data-label="Estado">
              <button class="k-badge" :class="u.status === 'active' ? 'ok' : 'danger'" :disabled="u.role === 'admin'" :title="u.role === 'admin' ? '' : 'Tocá para cambiar'" @click="toggleStatus(u)">
                <KIcon :name="u.status === 'active' ? 'check' : 'ban'" :size="13" />{{ u.status === 'active' ? 'Activo' : 'Suspendido' }}
              </button>
            </td>
            <td class="k-td k-col-wide" data-label="Alta" style="color: var(--k-dim)">{{ new Date(u.created_at).toLocaleDateString('es') }}</td>
            <td class="k-td">
              <div class="k-actions">
                <router-link :to="{ name: 'admin-user-detail', params: { id: u.id } }" class="k-icon-btn" title="Ver ficha" aria-label="Ver ficha"><KIcon name="eye" /></router-link>
                <button class="k-icon-btn" title="Editar" aria-label="Editar" @click="editing = u"><KIcon name="edit" /></button>
                <button class="k-icon-btn" title="Exportar datos (JSON)" aria-label="Exportar datos" @click="exportOne(u)"><KIcon name="download" /></button>
                <button class="k-icon-btn danger" title="Eliminar" aria-label="Eliminar" :disabled="u.id === auth.user?.id" @click="remove(u)"><KIcon name="trash" /></button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="!filtered.length" class="k-empty"><KIcon name="users" :size="32" />{{ users.length ? 'Ningún usuario coincide con la búsqueda.' : 'Todavía no hay usuarios.' }}</div>
    </div>

    <KDrawer v-model:open="drawer" title="Nuevo usuario" subtitle="La contraseña la define el admin" icon="user">
      <label class="k-field">Email<input v-model="newUser.email" type="email" class="k-input" placeholder="persona@taller.com" /></label>
      <label class="k-field">Nombre completo<input v-model="newUser.full_name" class="k-input" /></label>
      <label class="k-field">Contraseña (mín. 6)<input v-model="newUser.password" type="text" class="k-input" /></label>
      <div class="grid grid-cols-2 gap-3">
        <label class="k-field">Rol<select v-model="newUser.role" class="k-input"><option value="user">Usuario</option><option value="admin">Admin</option></select></label>
        <label class="k-field">Estado<select v-model="newUser.status" class="k-input"><option value="active">Activo</option><option value="suspended">Suspendido</option></select></label>
      </div>
      <label class="k-field">Plan<select v-model="newUser.plan" class="k-input"><option value="">Sin plan</option><option v-for="p in plans" :key="p.code" :value="p.code">{{ p.name }}</option></select></label>
      <template #footer>
        <button class="k-btn-ghost" @click="drawer = false">Cancelar</button>
        <button class="k-btn-primary" :disabled="creating || !newUser.email || newUser.password.length < 6" @click="createUser">
          <KIcon name="check" :size="16" />{{ creating ? 'Creando…' : 'Crear usuario' }}
        </button>
      </template>
    </KDrawer>

    <UserEditModal v-if="editing" :user="editing" :plans="plans"
      @close="editing = null" @updated="onUpdated" @deleted="onDeleted" />
  </AdminLayout>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import axios from 'axios'
import { useRoute, useRouter } from 'vue-router'
import AdminLayout from '../../layouts/AdminLayout.vue'
import UserEditModal from '../../components/UserEditModal.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import KDrawer from '../../components/ui/KDrawer.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'

const users = ref([])
const plans = ref([])
const editing = ref(null)
const error = ref('')
const msg = ref('')
const creating = ref(false)
const auth = useAuthStore()

const newUser = ref({ email: '', full_name: '', password: '', role: 'user', status: 'active', plan: '' })
const route = useRoute()
const router = useRouter()
const drawer = ref(false)
const q = ref('')
const fRole = ref('')
const fStatus = ref('')
const fPlan = ref('')
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const filtered = computed(() => users.value.filter((u) =>
  (!q.value || norm(`${u.full_name} ${u.email} ${u.business_name || ''}`).includes(norm(q.value))) &&
  (!fRole.value || u.role === fRole.value) &&
  (!fStatus.value || u.status === fStatus.value) &&
  (!fPlan.value || (fPlan.value === '__none' ? !u.plan : u.plan === fPlan.value))))
const initials = (u) => (u.full_name || u.email || '?').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
function openNew() { error.value = ''; drawer.value = true }
// "+ Nuevo → Nuevo usuario" desde cualquier pantalla: ?nuevo=1 abre el panel.
watch(() => route.query.nuevo, (v) => { if (v) { openNew(); router.replace({ query: { ...route.query, nuevo: undefined } }) } }, { immediate: true })
async function remove(u) {
  if (!(await confirmDialog(`Se borra la cuenta de ${u.email} con sus proyectos y clientes. No se puede deshacer.`, { title: 'Eliminar usuario', danger: true }))) return
  try {
    await axios.delete(`/api/v1/users/${u.id}`, { headers: auth.authHeader })
    onDeleted(u.id)
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo eliminar el usuario'
  }
}

async function load() {
  const [u, p] = await Promise.all([
    axios.get('/api/v1/admin/users', { headers: auth.authHeader }),
    axios.get('/api/v1/subscriptions/plans')
  ])
  users.value = u.data
  plans.value = p.data
}

async function createUser() {
  creating.value = true
  msg.value = ''
  try {
    const { data } = await axios.post('/api/v1/users/', { ...newUser.value }, { headers: auth.authHeader })
    users.value.unshift(data)
    newUser.value = { email: '', full_name: '', password: '', role: 'user', status: 'active', plan: '' }
    msg.value = `Usuario ${data.email} creado.`
    drawer.value = false
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo crear el usuario'
  } finally {
    creating.value = false
  }
}

async function setPlan(u, plan) {
  msg.value = ''
  try {
    await axios.put(`/api/v1/users/${u.id}/plan`, { plan }, { headers: auth.authHeader })
    u.plan = plan
    msg.value = `Plan de ${u.email} actualizado.`
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo actualizar el plan'
  }
}

async function toggleStatus(u) {
  msg.value = ''
  const newStatus = u.status === 'active' ? 'suspended' : 'active'
  try {
    await axios.put(`/api/v1/users/${u.id}/status`, { status: newStatus }, { headers: auth.authHeader })
    u.status = newStatus
    msg.value = `Estado de ${u.email} actualizado.`
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo actualizar el estado'
  }
}

function onUpdated(updated) {
  const i = users.value.findIndex((u) => u.id === updated.id)
  if (i !== -1) users.value[i] = updated
  msg.value = `Datos de ${updated.email} actualizados.`
}

function onDeleted(userId) {
  users.value = users.value.filter((u) => u.id !== userId)
  msg.value = 'Usuario eliminado.'
}

function download(filename, content, type) {
  const blob = new Blob([content], { type })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

function exportAllCsv() {
  const cols = ['id', 'email', 'full_name', 'role', 'status', 'plan', 'team_owner_id', 'created_at']
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const rows = [cols.join(',')]
  for (const u of users.value) rows.push(cols.map((c) => esc(u[c])).join(','))
  download(`usuarios-kubiox-${new Date().toISOString().slice(0, 10)}.csv`, '﻿' + rows.join('\r\n'), 'text/csv;charset=utf-8')
}

async function exportOne(u) {
  msg.value = ''
  try {
    const { data } = await axios.get(`/api/v1/admin/users/${u.id}/export`, { headers: auth.authHeader })
    const safe = (u.email || u.id).replace(/[^a-z0-9]+/gi, '_')
    download(`usuario-${safe}.json`, JSON.stringify(data, null, 2), 'application/json')
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo exportar el usuario'
  }
}

onMounted(async () => {
  try {
    await load()
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudieron cargar los usuarios'
  }
})
</script>

