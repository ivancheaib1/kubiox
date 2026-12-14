<template>
  <AdminLayout>
    <KPageHeader title="Pagos" icon="card">
      <template #subtitle>Transferencias y efectivo: verificá el comprobante (acá, en {{ salesEmail }} o por WhatsApp) y confirmá. La cuenta se habilita al instante.</template>
      <button class="k-btn-ghost" @click="exportCsv"><KIcon name="download" :size="16" />Exportar CSV</button>
      <button class="k-btn-ghost" :disabled="loading" @click="load"><KIcon name="refresh" :size="16" />Actualizar</button>
    </KPageHeader>
    <p v-if="msg" class="k-msg" :class="msgError ? 'error' : 'ok'"><KIcon :name="msgError ? 'alert' : 'check'" />{{ msg }}</p>

    <nav class="k-tabs" aria-label="Filtrar por estado">
      <button v-for="f in filters" :key="f.value" class="k-tab" :class="{ on: filter === f.value }" @click="setFilter(f.value)">
        <KIcon :name="f.icon" :size="16" />{{ f.label }}
        <span v-if="f.value === 'pending' && pendingCount" class="k-badge warn">{{ pendingCount }}</span>
      </button>
    </nav>

    <div class="k-toolbar">
      <label class="k-search"><KIcon name="search" :size="17" /><input v-model="q" class="k-input" placeholder="Buscar por nombre, email, empresa o plan" /></label>
      <select v-model="fMethod" class="k-input w-auto">
        <option value="">Todos los métodos</option>
        <option v-for="(label, code) in METHOD_LABELS" :key="code" :value="code">{{ label }}</option>
      </select>
      <span class="ml-auto text-sm" style="color: var(--k-faint)">{{ filtered.length }} de {{ payments.length }}</span>
    </div>

    <div class="k-card k-table-wrap">
      <table class="k-table k-table-cards">
        <thead>
          <tr>
            <th class="k-th">Solicitante</th><th class="k-th">Plan</th><th class="k-th">Monto</th><th class="k-th k-col-wide">Método</th>
            <th class="k-th">Estado</th><th class="k-th k-col-wide">Fecha</th><th class="k-th text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in filtered" :key="p.id">
            <td class="k-td k-cell-main">
              <router-link :to="{ name: 'admin-user-detail', params: { id: p.user_id } }" class="flex min-w-0 items-center gap-3">
                <span class="k-av">{{ initials(p) }}</span>
                <span class="min-w-0">
                  <span class="block truncate font-bold">{{ p.user_name || p.user_email }}</span>
                  <span class="k-sub truncate">{{ [p.user_name ? p.user_email : '', p.business_name].filter(Boolean).join(' · ') }}</span>
                </span>
              </router-link>
            </td>
            <td class="k-td" data-label="Plan">
              <span class="font-semibold">{{ p.plan_name || '—' }}</span>
              <span class="k-sub">
                <span :style="p.kind === 'renewal' ? 'color: var(--k-info)' : ''">{{ p.kind === 'renewal' ? 'Renovación' : 'Alta' }}</span>
                <span v-if="p.due_at && p.status === 'pending'" style="color: var(--k-danger)"> · vence {{ fmtDate(p.due_at) }}</span>
              </span>
            </td>
            <td class="k-td whitespace-nowrap" data-label="Monto">
              <span class="font-bold">{{ p.currency }} {{ Number(p.amount).toLocaleString('es-PY') }}</span>
              <span v-if="p.amount_gs" class="k-sub">Gs. {{ Number(p.amount_gs).toLocaleString('es-PY') }}</span>
            </td>
            <td class="k-td k-col-wide" data-label="Método"><span class="k-badge"><KIcon :name="isManual(p) ? 'money' : 'card'" :size="13" />{{ methodLabel(p.payment_method) }}</span></td>
            <td class="k-td" data-label="Estado"><span class="k-badge" :class="STATUS[p.status]?.tone"><KIcon :name="STATUS[p.status]?.icon || 'dot'" :size="13" />{{ STATUS[p.status]?.label || p.status }}</span></td>
            <td class="k-td k-col-wide whitespace-nowrap" data-label="Fecha" style="color: var(--k-dim)">{{ fmtDateTime(p.created_at) }}</td>
            <td class="k-td">
              <div class="k-actions">
                <button v-if="p.has_proof" class="k-icon-btn" title="Ver comprobante" aria-label="Ver comprobante" @click="openProof(p)"><KIcon name="file" /></button>
                <span v-else-if="isManual(p) && p.status === 'pending'" class="k-icon-btn" title="Sin comprobante subido: revisá el correo o WhatsApp" style="cursor: help"><KIcon name="info" /></span>
                <a v-if="p.user_phone" :href="userWhatsapp(p)" target="_blank" rel="noopener" class="k-icon-btn ok" title="Escribir por WhatsApp" aria-label="WhatsApp"><KIcon name="whatsapp" /></a>
                <a :href="`mailto:${p.user_email}`" class="k-icon-btn" title="Enviar correo" aria-label="Correo"><KIcon name="mail" /></a>
                <template v-if="p.status === 'pending'">
                  <button class="k-icon-btn ok" title="Confirmar pago" aria-label="Confirmar pago" :disabled="busyId === p.id" @click="confirmPayment(p)"><KIcon name="check" /></button>
                  <button class="k-icon-btn danger" title="Rechazar" aria-label="Rechazar" :disabled="busyId === p.id" @click="reject(p)"><KIcon name="x" /></button>
                </template>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="!filtered.length" class="k-empty">
        <KIcon name="card" :size="32" />
        {{ loading ? 'Cargando…' : payments.length ? 'Ningún pago coincide con la búsqueda.' : filter === 'pending' ? 'No hay pagos pendientes. ¡Todo al día!' : 'No hay pagos.' }}
      </div>
    </div>
  </AdminLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import AdminLayout from '../../layouts/AdminLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'
import { fetchContactSettings } from '../../utils/contact'

const auth = useAuthStore()
const payments = ref([])
const filter = ref('pending')
const busyId = ref(null)
const loading = ref(false)
const msg = ref('')
const msgError = ref(false)
const salesEmail = ref('ventas@kubiox.com')
const pendingCount = ref(0)
const q = ref('')
const fMethod = ref('')

const filters = [
  { value: 'pending', label: 'Pendientes', icon: 'clock' },
  { value: 'paid', label: 'Cobrados', icon: 'check' },
  { value: 'rejected', label: 'Rechazados', icon: 'ban' },
  { value: '', label: 'Todos', icon: 'layers' }
]
const STATUS = {
  paid: { label: 'Cobrado', tone: 'ok', icon: 'check' },
  pending: { label: 'Pendiente', tone: 'warn', icon: 'clock' },
  rejected: { label: 'Rechazado', tone: 'danger', icon: 'ban' },
  canceled: { label: 'Reemplazado', tone: '', icon: 'refresh' }
}
const METHOD_LABELS = { transfer: 'Transferencia', cash: 'Efectivo', bancard_vpos: 'Bancard (online)', bancard_tpago: 'T-Pago', stripe: 'Stripe', paypal: 'PayPal', '2checkout': '2Checkout' }
const methodLabel = (code) => METHOD_LABELS[code] || code
const isManual = (p) => p.payment_method === 'transfer' || p.payment_method === 'cash'
const userWhatsapp = (p) => `https://wa.me/${(p.user_phone || '').replace(/\D/g, '')}`
const fmtDate = (d) => new Date(d).toLocaleDateString('es-PY')
const fmtDateTime = (d) => new Date(d).toLocaleString('es-PY', { dateStyle: 'short', timeStyle: 'short' })
const initials = (p) => (p.user_name || p.user_email || '?').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

const filtered = computed(() => {
  const t = norm(q.value)
  return payments.value.filter((p) =>
    (!fMethod.value || p.payment_method === fMethod.value) &&
    (!t || norm([p.user_name, p.user_email, p.business_name, p.plan_name].join(' ')).includes(t)))
})

async function load() {
  loading.value = true
  try {
    const params = filter.value ? { status: filter.value } : {}
    const [list, count] = await Promise.all([
      axios.get('/api/v1/admin/payments', { headers: auth.authHeader, params }),
      axios.get('/api/v1/admin/payments/pending-count', { headers: auth.authHeader }).catch(() => ({ data: {} }))
    ])
    payments.value = list.data
    pendingCount.value = count.data?.count ?? count.data?.pending ?? 0
  } catch (e) {
    msgError.value = true
    msg.value = e.response?.data?.detail || 'No se pudieron cargar los pagos'
  } finally {
    loading.value = false
  }
}

function setFilter(v) {
  filter.value = v
  load()
}

// La captura va con el token de admin: se baja como blob y se abre en otra pestaña.
async function openProof(p) {
  const tab = window.open('', '_blank')
  try {
    const { data } = await axios.get(`/api/v1/admin/payments/${p.id}/proof`, { headers: auth.authHeader, responseType: 'blob' })
    tab.location.href = URL.createObjectURL(data)
  } catch (e) {
    tab?.close()
    msgError.value = true
    msg.value = 'No se pudo abrir el comprobante'
  }
}

async function act(p, action, okText, errText) {
  busyId.value = p.id
  msg.value = ''
  try {
    await axios.post(`/api/v1/admin/payments/${p.id}/${action}`, null, { headers: auth.authHeader })
    msgError.value = false
    msg.value = okText
    await load()
    window.dispatchEvent(new Event('kubapp:payments-changed'))
  } catch (e) {
    msgError.value = true
    msg.value = e.response?.data?.detail || errText
  } finally {
    busyId.value = null
  }
}

async function confirmPayment(p) {
  const ok = await confirmDialog(`Se le habilita el plan ${p.plan_name || ''} a ${p.user_name || p.user_email}.`, { title: '¿Confirmar el pago?', okLabel: 'Confirmar pago' })
  if (ok) act(p, 'confirm', `Pago de ${p.user_email} confirmado: cuenta habilitada.`, 'No se pudo confirmar el pago')
}

async function reject(p) {
  const ok = await confirmDialog(`La solicitud de ${p.user_name || p.user_email} queda rechazada.`, { title: '¿Rechazar el pago?', okLabel: 'Rechazar', danger: true })
  if (ok) act(p, 'reject', `Solicitud de ${p.user_email} rechazada.`, 'No se pudo rechazar el pago')
}

function exportCsv() {
  const rows = [['Nombre', 'Email', 'Empresa', 'Plan', 'Tipo', 'Método', 'Moneda', 'Monto', 'Monto Gs', 'Estado', 'Fecha']]
  for (const p of filtered.value) {
    rows.push([p.user_name, p.user_email, p.business_name, p.plan_name, p.kind === 'renewal' ? 'Renovación' : 'Alta', methodLabel(p.payment_method),
      p.currency, p.amount, p.amount_gs, STATUS[p.status]?.label || p.status, p.created_at])
  }
  const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }))
  a.download = `pagos-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
}

onMounted(() => {
  fetchContactSettings().then((c) => { if (c.sales_email) salesEmail.value = c.sales_email })
  load()
})
</script>
