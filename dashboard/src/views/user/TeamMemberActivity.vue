<template>
  <UserLayout>
    <router-link :to="{ name: 'my-team' }" class="mb-3 inline-flex items-center gap-1 text-sm font-semibold" style="color: var(--k-dim)"><KIcon name="chevronLeft" :size="16" />Equipo</router-link>
    <KPageHeader title="Actividad del miembro" :subtitle="`${clients.length} clientes · ${projects.length} proyectos`" icon="history" />
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>

    <div class="grid gap-4 lg:grid-cols-2">
      <section class="k-card k-card-pad">
        <h2 class="k-sec mb-3"><KIcon name="cube" />Proyectos</h2>
        <ul class="k-list">
          <li v-for="p in sortedProjects" :key="p.id">
            <span class="k-list-ico"><KIcon name="cube" :size="16" /></span>
            <span class="min-w-0 flex-1"><b class="block truncate">{{ p.name }}</b><span class="k-sub">Actualizado {{ timeAgo(p.updated_at) }}</span></span>
          </li>
          <li v-if="!projects.length" class="k-sub">Sin proyectos todavía.</li>
        </ul>
      </section>
      <section class="k-card k-card-pad">
        <h2 class="k-sec mb-3"><KIcon name="client" />Clientes</h2>
        <ul class="k-list">
          <li v-for="c in clients" :key="c.id">
            <span class="k-av" style="width: 32px; height: 32px">{{ initials(c.name) }}</span>
            <span class="min-w-0 flex-1"><b class="block truncate">{{ c.name }}</b><span class="k-sub truncate">{{ [c.phone, c.email].filter(Boolean).join(' · ') || 'Sin contacto' }}</span></span>
            <a v-if="c.phone" :href="waLink(c.phone)" target="_blank" rel="noopener" class="k-icon-btn ok" title="WhatsApp" aria-label="WhatsApp"><KIcon name="whatsapp" /></a>
          </li>
          <li v-if="!clients.length" class="k-sub">Sin clientes todavía.</li>
        </ul>
      </section>
    </div>
  </UserLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import axios from 'axios'
import UserLayout from '../../layouts/UserLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { useAuthStore } from '../../stores/auth'
import { timeAgo, initials } from '../../utils/format.js'
import { waLink } from '../../utils/crm'

const auth = useAuthStore()
const route = useRoute()
const clients = ref([])
const projects = ref([])
const error = ref('')
const sortedProjects = computed(() => [...projects.value].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)))

onMounted(async () => {
  const id = route.params.id
  try {
    const [c, p] = await Promise.all([
      axios.get(`/api/v1/team/members/${id}/clients`, { headers: auth.authHeader }),
      axios.get(`/api/v1/team/members/${id}/projects`, { headers: auth.authHeader })
    ])
    clients.value = c.data
    projects.value = p.data
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo cargar la actividad'
  }
})
</script>
