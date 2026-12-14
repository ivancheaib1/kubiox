<!-- Admin → Proyectos: todos los proyectos de la plataforma, con dueño y cliente.
     Abrir en el editor, ver la ficha del dueño y eliminar. -->
<template>
  <AdminLayout>
    <KPageHeader title="Proyectos" :subtitle="`${projects.length} proyectos en la plataforma`" icon="cube">
      <button class="k-btn-ghost" @click="exportCsv"><KIcon name="download" :size="16" />Exportar CSV</button>
    </KPageHeader>
    <p v-if="msg" class="k-msg" :class="msgError ? 'error' : 'ok'"><KIcon :name="msgError ? 'alert' : 'check'" />{{ msg }}</p>

    <div class="k-toolbar">
      <label class="k-search"><KIcon name="search" :size="17" /><input v-model="q" class="k-input" placeholder="Buscar por proyecto, dueño o cliente" /></label>
      <select v-model="fKind" class="k-input w-auto"><option value="">Todos</option><option value="project">Solo proyectos</option><option value="template">Solo plantillas</option></select>
      <select v-model="fAge" class="k-input w-auto"><option value="">Cualquier fecha</option><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="90">Últimos 90 días</option></select>
      <span class="ml-auto text-sm" style="color: var(--k-faint)">{{ filtered.length }} de {{ projects.length }}</span>
    </div>

    <div class="k-card k-table-wrap">
      <table class="k-table k-table-cards">
        <thead><tr><th class="k-th">Proyecto</th><th class="k-th">Dueño</th><th class="k-th">Cliente</th><th class="k-th k-col-wide">Creado</th><th class="k-th">Actualizado</th><th class="k-th text-right">Acciones</th></tr></thead>
        <tbody>
          <tr v-for="p in shown" :key="p.id">
            <td class="k-td k-cell-main">
              <span class="flex min-w-0 items-center gap-3"><span class="k-av"><KIcon name="cube" :size="16" /></span><b class="truncate">{{ p.name }}</b><span v-if="p.is_template" class="k-badge accent">Plantilla</span></span>
            </td>
            <td class="k-td" data-label="Dueño">
              <router-link :to="{ name: 'admin-user-detail', params: { id: p.user_id } }" class="min-w-0 hover:underline"><span class="block truncate font-semibold">{{ p.user_name || p.user_email }}</span><span v-if="p.user_name" class="k-sub truncate">{{ p.user_email }}</span></router-link>
            </td>
            <td class="k-td" data-label="Cliente" style="color: var(--k-dim)">{{ p.client_name || '—' }}</td>
            <td class="k-td k-col-wide" data-label="Creado" style="color: var(--k-dim)">{{ fmt(p.created_at) }}</td>
            <td class="k-td" data-label="Actualizado" style="color: var(--k-dim)">{{ ago(p.updated_at) }}</td>
            <td class="k-td">
              <div class="k-actions">
                <a :href="editorUrl(p.id)" target="_blank" rel="noopener" class="k-icon-btn" title="Abrir en el editor" aria-label="Abrir en el editor"><KIcon name="external" /></a>
                <router-link :to="{ name: 'admin-user-detail', params: { id: p.user_id } }" class="k-icon-btn" title="Ficha del dueño" aria-label="Ficha del dueño"><KIcon name="user" /></router-link>
                <button class="k-icon-btn danger" title="Eliminar" aria-label="Eliminar" @click="remove(p)"><KIcon name="trash" /></button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="!filtered.length" class="k-empty"><KIcon name="cube" :size="32" />{{ loading ? 'Cargando…' : projects.length ? 'Ningún proyecto coincide.' : 'Todavía no hay proyectos.' }}</div>
      <div v-if="filtered.length > shown.length" class="flex justify-center p-4"><button class="k-btn-ghost" @click="page++"><KIcon name="chevronDown" :size="16" />Mostrar más ({{ filtered.length - shown.length }})</button></div>
    </div>
  </AdminLayout>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import axios from 'axios'
import AdminLayout from '../../layouts/AdminLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'
import { pwaOrigin } from '../../utils/pwaUrl'

const PAGE = 100
const auth = useAuthStore()
const projects = ref([])
const loading = ref(true)
const msg = ref('')
const msgError = ref(false)
const q = ref('')
const fKind = ref('')
const fAge = ref('')
const page = ref(1)

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const fmt = (d) => (d ? new Date(d).toLocaleDateString('es-PY') : '—')
const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' })
function ago(d) {
  if (!d) return '—'
  const s = (new Date(d) - Date.now()) / 1000
  for (const [unit, sec] of [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (Math.abs(s) >= sec) return rtf.format(Math.round(s / sec), unit)
  }
  return 'recién'
}
const editorUrl = (id) => `${pwaOrigin()}/?project=${id}`

const filtered = computed(() => {
  const t = norm(q.value)
  const since = fAge.value ? Date.now() - Number(fAge.value) * 86400000 : 0
  return projects.value.filter((p) =>
    (!fKind.value || (fKind.value === 'template') === !!p.is_template) &&
    (!since || new Date(p.updated_at || p.created_at) >= since) &&
    (!t || norm([p.name, p.user_name, p.user_email, p.client_name].join(' ')).includes(t)))
})
const shown = computed(() => filtered.value.slice(0, page.value * PAGE))
watch([q, fKind, fAge], () => { page.value = 1 })

async function load() {
  try {
    projects.value = (await axios.get('/api/v1/admin/projects', { headers: auth.authHeader })).data
  } catch (e) {
    msgError.value = true
    msg.value = e.response?.data?.detail || 'No se pudieron cargar los proyectos'
  } finally {
    loading.value = false
  }
}

async function remove(p) {
  if (!(await confirmDialog(`Se borra «${p.name}» de ${p.user_name || p.user_email}. No se puede deshacer.`, { title: '¿Eliminar el proyecto?', danger: true }))) return
  try {
    await axios.delete(`/api/v1/projects/${p.id}`, { headers: auth.authHeader })
    projects.value = projects.value.filter((x) => x.id !== p.id)
    msgError.value = false
    msg.value = `Proyecto «${p.name}» eliminado.`
  } catch (e) {
    msgError.value = true
    msg.value = e.response?.data?.detail || 'No se pudo eliminar el proyecto'
  }
}

function exportCsv() {
  const rows = [['Proyecto', 'Plantilla', 'Dueño', 'Email', 'Cliente', 'Creado', 'Actualizado']]
  for (const p of filtered.value) rows.push([p.name, p.is_template ? 'Sí' : 'No', p.user_name, p.user_email, p.client_name, p.created_at, p.updated_at])
  const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }))
  a.download = `proyectos-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
}

onMounted(load)
</script>
