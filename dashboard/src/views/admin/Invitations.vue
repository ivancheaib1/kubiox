<template>
  <AdminLayout>
    <KPageHeader title="Invitaciones" subtitle="Links de registro para un email exacto" icon="invite">
      <button class="k-btn-primary" @click="openNew"><KIcon name="plus" :size="16" />Nueva invitación</button>
    </KPageHeader>
    <p v-if="msg" class="k-msg" :class="msgError ? 'error' : 'ok'"><KIcon :name="msgError ? 'alert' : 'check'" />{{ msg }}</p>

    <section class="k-card k-card-pad mb-4 flex flex-wrap items-center gap-4">
      <span class="k-inv-ico" :class="{ on: inviteOnly }"><KIcon :name="inviteOnly ? 'lock' : 'globe'" :size="22" /></span>
      <div class="min-w-0 flex-1">
        <p class="font-bold">{{ inviteOnly ? 'Registro cerrado: solo por invitación' : 'Registro abierto al público' }}</p>
        <p class="text-sm" style="color: var(--k-dim)">
          {{ inviteOnly ? 'Nadie crea cuenta sin un link válido para su email, y los Planes no se muestran en la página pública.' : 'Cualquiera puede crear una cuenta desde la página pública.' }}
        </p>
      </div>
      <label class="k-switch" :title="inviteOnly ? 'Abrir el registro' : 'Cerrar el registro'">
        <input type="checkbox" v-model="inviteOnly" :disabled="savingSettings" @change="saveSettings" />
        <span></span>
        <b>Modo invitación</b>
      </label>
    </section>

    <div class="k-toolbar">
      <label class="k-search"><KIcon name="search" :size="17" /><input v-model="q" class="k-input" placeholder="Buscar por email" /></label>
      <select v-model="fStatus" class="k-input w-auto">
        <option value="">Todos los estados</option>
        <option v-for="(s, k) in STATUS" :key="k" :value="k">{{ s.label }}</option>
      </select>
      <span class="ml-auto text-sm" style="color: var(--k-faint)">{{ filtered.length }} de {{ invitations.length }}</span>
    </div>

    <div class="k-card k-table-wrap">
      <table class="k-table k-table-cards">
        <thead>
          <tr><th class="k-th">Email</th><th class="k-th">Estado</th><th class="k-th">Creada</th><th class="k-th">Vence</th><th class="k-th text-right">Acciones</th></tr>
        </thead>
        <tbody>
          <tr v-for="inv in filtered" :key="inv.id">
            <td class="k-td k-cell-main"><span class="flex min-w-0 items-center gap-3"><span class="k-av"><KIcon name="mail" :size="16" /></span><span class="truncate font-bold">{{ inv.email }}</span></span></td>
            <td class="k-td" data-label="Estado"><span class="k-badge" :class="statusOf(inv).tone"><KIcon :name="statusOf(inv).icon" :size="13" />{{ statusOf(inv).label }}</span></td>
            <td class="k-td" data-label="Creada" style="color: var(--k-dim)">{{ fmt(inv.created_at) }}</td>
            <td class="k-td" data-label="Vence" style="color: var(--k-dim)">{{ fmt(inv.expires_at) }}</td>
            <td class="k-td">
              <div class="k-actions">
                <template v-if="inv.status === 'pending' && !expired(inv)">
                  <button class="k-icon-btn" :class="{ ok: copiedId === inv.id }" :title="copiedId === inv.id ? '¡Copiado!' : 'Copiar link'" aria-label="Copiar link" @click="copyLink(inv)"><KIcon :name="copiedId === inv.id ? 'check' : 'copy'" /></button>
                  <a class="k-icon-btn" :href="mailto(inv)" title="Enviar por correo" aria-label="Enviar por correo"><KIcon name="send" /></a>
                  <button class="k-icon-btn danger" title="Revocar (el link deja de servir)" aria-label="Revocar" @click="revoke(inv)"><KIcon name="ban" /></button>
                </template>
                <button v-else-if="inv.status !== 'used'" class="k-icon-btn" title="Generar una nueva para este email" aria-label="Reenviar" @click="reissue(inv)"><KIcon name="refresh" /></button>
                <button class="k-icon-btn danger" title="Eliminar" aria-label="Eliminar" @click="remove(inv)"><KIcon name="trash" /></button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="!filtered.length" class="k-empty"><KIcon name="invite" :size="32" />{{ invitations.length ? 'Ninguna invitación coincide.' : 'Todavía no creaste ninguna invitación.' }}</div>
    </div>

    <KDrawer v-model:open="drawer" title="Nueva invitación" subtitle="El link sirve solo para ese email" icon="invite">
      <label class="k-field">Email de la persona<input v-model="newEmail" type="email" class="k-input" placeholder="persona@taller.com" @keydown.enter="createInvitation" /></label>
      <p class="text-sm" style="color: var(--k-dim)">Después de crearla copiá el link o mandalo por correo desde la lista.</p>
      <template #footer>
        <button class="k-btn-ghost" @click="drawer = false">Cancelar</button>
        <button class="k-btn-primary" :disabled="creating || !validEmail" @click="createInvitation"><KIcon name="check" :size="16" />{{ creating ? 'Creando…' : 'Crear invitación' }}</button>
      </template>
    </KDrawer>
  </AdminLayout>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import axios from 'axios'
import { useRoute, useRouter } from 'vue-router'
import AdminLayout from '../../layouts/AdminLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import KDrawer from '../../components/ui/KDrawer.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const invitations = ref([])
const newEmail = ref('')
const creating = ref(false)
const inviteOnly = ref(false)
const savingSettings = ref(false)
const msg = ref('')
const msgError = ref(false)
const copiedId = ref(null)
const drawer = ref(false)
const q = ref('')
const fStatus = ref('')

const STATUS = {
  pending: { label: 'Pendiente', tone: 'info', icon: 'clock' },
  used: { label: 'Usada', tone: 'ok', icon: 'check' },
  revoked: { label: 'Revocada', tone: 'danger', icon: 'ban' },
  expired: { label: 'Vencida', tone: 'warn', icon: 'alert' }
}
const expired = (inv) => inv.status === 'pending' && inv.expires_at && new Date(inv.expires_at) < new Date()
const statusKey = (inv) => (expired(inv) ? 'expired' : inv.status)
const statusOf = (inv) => STATUS[statusKey(inv)] || { label: inv.status, tone: '', icon: 'dot' }
const fmt = (d) => (d ? new Date(d).toLocaleDateString('es-PY') : '—')
const validEmail = computed(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.value.trim()))
const linkOf = (inv) => `${window.location.origin}/registro?invite=${inv.token}`
const mailto = (inv) => `mailto:${inv.email}?subject=${encodeURIComponent('Tu invitación a Kubiox')}&body=${encodeURIComponent(`Hola! Te invitamos a crear tu cuenta en Kubiox:\n\n${linkOf(inv)}\n\nEl link es personal y sirve solo para este email.`)}`

const filtered = computed(() => {
  const t = q.value.trim().toLowerCase()
  return invitations.value.filter((i) => (!fStatus.value || statusKey(i) === fStatus.value) && (!t || i.email.toLowerCase().includes(t)))
})

// 422 de validación: detail es una lista; se muestra el primer mensaje.
function errDetail(e) {
  const d = e.response?.data?.detail
  if (Array.isArray(d)) return /email/i.test(JSON.stringify(d[0]?.loc)) ? 'Ese email no es válido.' : d[0]?.msg
  return d
}
function say(text, isError = false) {
  msg.value = text
  msgError.value = isError
}

async function load() {
  const [inv, settings] = await Promise.all([
    axios.get('/api/v1/admin/invitations', { headers: auth.authHeader }),
    axios.get('/api/v1/admin/platform-settings', { headers: auth.authHeader })
  ])
  invitations.value = inv.data
  inviteOnly.value = settings.data.invite_only_enabled
}

async function saveSettings() {
  savingSettings.value = true
  try {
    await axios.put('/api/v1/admin/platform-settings', { invite_only_enabled: inviteOnly.value }, { headers: auth.authHeader })
    say(inviteOnly.value ? 'Modo invitación activado.' : 'Modo invitación desactivado: el registro público está abierto.')
  } catch (e) {
    inviteOnly.value = !inviteOnly.value
    say(errDetail(e) || 'No se pudo guardar', true)
  } finally {
    savingSettings.value = false
  }
}

function openNew() {
  newEmail.value = ''
  drawer.value = true
}

async function createInvitation(email) {
  const target = typeof email === 'string' ? email : newEmail.value.trim()
  if (!target) return
  creating.value = true
  try {
    const { data } = await axios.post('/api/v1/admin/invitations', { email: target }, { headers: auth.authHeader })
    invitations.value.unshift(data)
    drawer.value = false
    say(`Invitación creada para ${data.email}. Copiá el link o mandalo por correo.`)
  } catch (e) {
    say(errDetail(e) || 'No se pudo crear la invitación', true)
  } finally {
    creating.value = false
  }
}

async function revoke(inv) {
  if (!(await confirmDialog(`El link de ${inv.email} deja de servir.`, { title: '¿Revocar la invitación?', okLabel: 'Revocar', danger: true }))) return
  try {
    const { data } = await axios.post(`/api/v1/admin/invitations/${inv.id}/revoke`, null, { headers: auth.authHeader })
    const i = invitations.value.findIndex((x) => x.id === inv.id)
    if (i !== -1) invitations.value[i] = data
    say(`Invitación de ${inv.email} revocada.`)
  } catch (e) {
    say(errDetail(e) || 'No se pudo revocar', true)
  }
}

// Vencida o revocada: se revoca la vieja si hace falta y se crea una nueva para el mismo email.
async function reissue(inv) {
  try {
    if (inv.status === 'pending') await axios.post(`/api/v1/admin/invitations/${inv.id}/revoke`, null, { headers: auth.authHeader })
    await createInvitation(inv.email)
    await load()
  } catch (e) {
    say(errDetail(e) || 'No se pudo generar la invitación', true)
  }
}

async function remove(inv) {
  const pending = inv.status === 'pending' && !expired(inv)
  if (!(await confirmDialog(pending ? `El link de ${inv.email} deja de servir y se borra del historial.` : `Se borra del historial la invitación de ${inv.email}.`, { title: '¿Eliminar la invitación?', danger: true }))) return
  try {
    await axios.delete(`/api/v1/admin/invitations/${inv.id}`, { headers: auth.authHeader })
    invitations.value = invitations.value.filter((x) => x.id !== inv.id)
    say(`Invitación de ${inv.email} eliminada.`)
  } catch (e) {
    say(errDetail(e) || 'No se pudo eliminar', true)
  }
}

function copyLink(inv) {
  navigator.clipboard?.writeText(linkOf(inv))
  copiedId.value = inv.id
  setTimeout(() => { if (copiedId.value === inv.id) copiedId.value = null }, 2000)
}

// Acceso rápido "Invitar a alguien" (?nuevo=1) abre el panel directo.
watch(() => route.query.nuevo, (v) => {
  if (v) { openNew(); router.replace({ query: { ...route.query, nuevo: undefined } }) }
}, { immediate: true })

onMounted(async () => {
  try {
    await load()
  } catch (e) {
    say(errDetail(e) || 'No se pudo cargar', true)
  }
})
</script>

<style scoped>
.k-inv-ico { flex: none; width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center; color: var(--k-ok); background: var(--k-ok-soft); }
.k-inv-ico.on { color: var(--k-accent); background: var(--k-accent-soft); }
</style>
