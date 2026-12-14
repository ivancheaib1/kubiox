<template>
  <UserLayout>
    <KPageHeader title="Equipo" subtitle="Cada miembro ve y edita solo sus propios clientes y proyectos" icon="team">
      <button v-if="status?.is_owner && canInvite" class="k-btn-primary" @click="openInvite"><KIcon name="plus" :size="16" />Invitar</button>
    </KPageHeader>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>
    <p v-if="msg" class="k-msg ok"><KIcon name="check" />{{ msg }}</p>
    <div v-if="!status" class="k-card k-empty"><KIcon name="team" :size="32" />Cargando…</div>

    <template v-else>
      <p v-if="!status.is_owner" class="k-msg"><KIcon name="info" />Formás parte de un equipo: ves y editás solo tus propios clientes y proyectos.</p>
      <template v-else>
        <section class="k-card k-card-pad mb-4 flex flex-wrap items-center gap-4">
          <span class="k-list-ico" style="width: 46px; height: 46px"><KIcon name="team" :size="22" /></span>
          <div class="min-w-[200px] flex-1">
            <p class="font-extrabold">{{ status.used_slots }} de {{ status.max_team_users }} lugares usados</p>
            <div class="k-meter mt-2"><span :style="{ width: Math.min(100, (status.used_slots / Math.max(1, status.max_team_users)) * 100) + '%' }"></span></div>
            <p class="k-sub mt-1">Contás vos, los miembros y las invitaciones pendientes.</p>
          </div>
          <router-link v-if="status.max_team_users <= 1 || !canInvite" :to="{ name: 'my-plan' }" class="k-btn-ghost"><KIcon name="plan" :size="16" />{{ status.max_team_users <= 1 ? 'Tu plan no incluye equipo: ver planes' : 'Sumar más lugares' }}</router-link>
        </section>

        <div class="k-card k-table-wrap mb-4">
          <table class="k-table k-table-cards">
            <thead><tr><th class="k-th">Miembro</th><th class="k-th">Estado</th><th class="k-th text-right">Acciones</th></tr></thead>
            <tbody>
              <tr v-for="m in status.members" :key="m.id">
                <td class="k-td k-cell-main"><span class="flex min-w-0 items-center gap-3"><span class="k-av">{{ initials(m.full_name || m.email) }}</span><span class="min-w-0"><b class="block truncate">{{ m.full_name || '—' }}</b><span class="k-sub truncate">{{ m.email }}</span></span></span></td>
                <td class="k-td" data-label="Estado"><span class="k-badge ok"><KIcon name="check" :size="12" />Activo</span></td>
                <td class="k-td">
                  <div class="k-actions">
                    <router-link :to="{ name: 'team-member-activity', params: { id: m.id } }" class="k-icon-btn" title="Ver actividad" aria-label="Ver actividad"><KIcon name="eye" /></router-link>
                    <a :href="`mailto:${m.email}`" class="k-icon-btn" title="Correo" aria-label="Correo"><KIcon name="mail" /></a>
                    <button class="k-icon-btn danger" title="Quitar del equipo" aria-label="Quitar del equipo" @click="removeMember(m)"><KIcon name="trash" /></button>
                  </div>
                </td>
              </tr>
              <tr v-for="i in status.pending_invitations" :key="i.id">
                <td class="k-td k-cell-main"><span class="flex min-w-0 items-center gap-3"><span class="k-av"><KIcon name="mail" :size="16" /></span><span class="min-w-0"><b class="block truncate">{{ i.email }}</b><span class="k-sub">Vence {{ fmtDate(i.expires_at) }}</span></span></span></td>
                <td class="k-td" data-label="Estado"><span class="k-badge warn"><KIcon name="clock" :size="12" />Invitación pendiente</span></td>
                <td class="k-td">
                  <div class="k-actions">
                    <button class="k-icon-btn" :class="{ ok: copiedId === i.id }" :title="copiedId === i.id ? '¡Copiado!' : 'Copiar link'" aria-label="Copiar link" @click="copy(i)"><KIcon :name="copiedId === i.id ? 'check' : 'copy'" /></button>
                    <a :href="waLink('', inviteText(i))" target="_blank" rel="noopener" class="k-icon-btn ok" title="Mandar por WhatsApp" aria-label="Mandar por WhatsApp"><KIcon name="whatsapp" /></a>
                    <a :href="`mailto:${i.email}?subject=${encodeURIComponent('Te invito a mi equipo en Kubiox')}&body=${encodeURIComponent(inviteText(i))}`" class="k-icon-btn" title="Mandar por correo" aria-label="Mandar por correo"><KIcon name="send" /></a>
                    <button class="k-icon-btn danger" title="Cancelar invitación" aria-label="Cancelar invitación" @click="revoke(i)"><KIcon name="ban" /></button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          <div v-if="!status.members.length && !status.pending_invitations.length" class="k-empty">
            <KIcon name="team" :size="32" />Todavía no invitaste a nadie.
            <button v-if="canInvite" class="k-btn-primary mt-2" @click="openInvite"><KIcon name="plus" :size="16" />Invitar al primero</button>
          </div>
        </div>
      </template>
    </template>

    <KDrawer v-model:open="drawer" title="Invitar al equipo" subtitle="El link vence en 7 días" icon="team">
      <template v-if="!lastLink">
        <label class="k-field">Email de la persona<input v-model="inviteEmail" type="email" class="k-input" placeholder="empleado@taller.com" @keydown.enter="invite" /></label>
        <p class="text-sm" style="color: var(--k-dim)">Se genera un link para que cree su cuenta dentro de tu equipo. Se lo mandás vos (WhatsApp o correo).</p>
      </template>
      <template v-else>
        <p class="k-msg ok" style="margin: 0"><KIcon name="check" />Invitación creada. Mandale este link:</p>
        <code class="block break-all rounded-xl p-3 text-sm" style="background: #faf8f6; border: 1px solid var(--k-line)">{{ lastLink }}</code>
        <div class="flex flex-wrap gap-2">
          <button class="k-btn-ghost" @click="copyText(lastLink)"><KIcon name="copy" :size="16" />Copiar</button>
          <a :href="waLink('', `Te invito a mi equipo en Kubiox: ${lastLink}`)" target="_blank" rel="noopener" class="k-btn-ghost"><KIcon name="whatsapp" :size="16" />WhatsApp</a>
        </div>
      </template>
      <template #footer>
        <button class="k-btn-ghost" @click="drawer = false">{{ lastLink ? 'Listo' : 'Cancelar' }}</button>
        <button v-if="!lastLink" class="k-btn-primary" :disabled="inviting || !inviteEmail" @click="invite"><KIcon name="send" :size="16" />{{ inviting ? 'Generando…' : 'Generar invitación' }}</button>
      </template>
    </KDrawer>
  </UserLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import UserLayout from '../../layouts/UserLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import KDrawer from '../../components/ui/KDrawer.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'
import { initials, fmtDate, waLink } from '../../utils/format.js'

const auth = useAuthStore()
const status = ref(null)
const inviteEmail = ref('')
const inviting = ref(false)
const error = ref('')
const msg = ref('')
const lastLink = ref('')
const drawer = ref(false)
const copiedId = ref(null)
const canInvite = computed(() => status.value && status.value.max_team_users > 1 && status.value.used_slots < status.value.max_team_users)
const linkOf = (i) => `${window.location.origin}/aceptar-invitacion?token=${i.token}`
const inviteText = (i) => `Te invito a mi equipo en Kubiox. Creá tu cuenta acá: ${linkOf(i)}`
const errText = (e, fb) => { const d = e.response?.data?.detail; return (Array.isArray(d) ? 'Ese email no es válido.' : d?.message || d) || fb }

async function load() {
  status.value = (await axios.get('/api/v1/team', { headers: auth.authHeader })).data
}
function openInvite() {
  inviteEmail.value = ''
  lastLink.value = ''
  drawer.value = true
}
async function invite() {
  if (!inviteEmail.value || inviting.value) return
  inviting.value = true
  error.value = ''
  try {
    const { data } = await axios.post('/api/v1/team/invitations', { email: inviteEmail.value }, { headers: auth.authHeader })
    lastLink.value = linkOf(data)
    await load()
  } catch (e) {
    drawer.value = false
    error.value = errText(e, 'No se pudo crear la invitación')
  } finally {
    inviting.value = false
  }
}
function copyText(t) { navigator.clipboard?.writeText(t) }
function copy(i) {
  copyText(linkOf(i))
  copiedId.value = i.id
  setTimeout(() => { if (copiedId.value === i.id) copiedId.value = null }, 2000)
}
async function revoke(i) {
  if (!(await confirmDialog(`El link de ${i.email} deja de servir y se libera el lugar.`, { title: '¿Cancelar la invitación?', danger: true, okLabel: 'Cancelar invitación' }))) return
  try {
    await axios.delete(`/api/v1/team/invitations/${i.id}`, { headers: auth.authHeader })
    msg.value = `Invitación de ${i.email} cancelada.`
    await load()
  } catch (e) {
    error.value = errText(e, 'No se pudo cancelar')
  }
}
async function removeMember(m) {
  if (!(await confirmDialog(`${m.full_name || m.email} deja de formar parte del equipo y pierde el acceso a sus datos.`, { title: '¿Quitar del equipo?', danger: true, okLabel: 'Quitar' }))) return
  try {
    await axios.delete(`/api/v1/team/members/${m.id}`, { headers: auth.authHeader })
    msg.value = `${m.full_name || m.email} ya no forma parte del equipo.`
    await load()
  } catch (e) {
    error.value = errText(e, 'No se pudo quitar')
  }
}
onMounted(() => load().catch((e) => { error.value = errText(e, 'No se pudo cargar el equipo') }))
</script>

<style scoped>
.k-meter { height: 8px; border-radius: 8px; background: #eee9e4; overflow: hidden; }
.k-meter span { display: block; height: 100%; border-radius: 8px; background: var(--k-accent); transition: width 0.6s cubic-bezier(.2, .8, .2, 1); }
</style>
