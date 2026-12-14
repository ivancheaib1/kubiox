<template>
  <UserLayout>
    <KPageHeader title="Mi plan" subtitle="Tu suscripción, pagos pendientes y cambio de plan" icon="plan">
      <router-link :to="{ name: 'my-payments' }" class="k-btn-ghost"><KIcon name="history" :size="16" />Historial de pagos</router-link>
    </KPageHeader>
    <p v-if="msg" class="k-msg" :class="msgError ? 'error' : 'ok'"><KIcon :name="msgError ? 'alert' : 'check'" />{{ msg }}</p>

    <p v-if="status?.status === 'suspended'" class="k-msg error"><KIcon name="ban" /><span><b>Tu acceso está suspendido por falta de pago.</b> Tus proyectos y datos siguen guardados. Pagá el plan {{ status.plan_name }} y se reactiva en cuanto se apruebe.</span></p>
    <p v-else-if="status?.status === 'past_due'" class="k-msg error"><KIcon name="alert" /><span><b>Llegó la fecha de cobro.</b> Seguís con acceso hasta el {{ fmtDate(status.grace_until) }}. Pagá antes para no tener cortes.</span></p>
    <p v-if="current?.status === 'trialing'" class="k-msg"><KIcon name="info" />Estás en período de prueba. Se cobra automáticamente cuando termina, salvo que canceles antes.</p>

    <div class="mb-6 grid gap-4 xl:grid-cols-2">
      <!-- Pago pendiente -->
      <section v-if="pending" class="k-card k-card-pad k-pend">
        <div class="flex items-start gap-3">
          <span class="k-list-ico" style="width: 46px; height: 46px; color: var(--k-warn); background: var(--k-warn-soft)"><KIcon name="clock" :size="22" /></span>
          <div class="min-w-0 flex-1">
            <p class="k-sub font-bold uppercase tracking-wide">Pago pendiente de aprobación</p>
            <p class="text-xl font-extrabold">{{ pending.plan?.name || status.pending_payment_plan }} <span class="text-base font-semibold" style="color: var(--k-dim)">USD {{ pending.amount }}</span></p>
            <p class="k-sub">{{ methodLabel(status.pending_payment_method) }} · solicitado el {{ fmtDate(status.pending_payment_created_at) }}<span v-if="pending.plan"> · ≈ Gs. {{ Number(pending.plan.price_gs).toLocaleString('es-PY') }}</span></p>
          </div>
        </div>
        <div v-if="status.pending_payment_method === 'transfer' && contact.transfer_instructions" class="mt-4 whitespace-pre-line rounded-xl p-3 text-sm" style="background: #faf8f6; border: 1px solid var(--k-line)">
          <p class="k-label">Datos para la transferencia</p>{{ contact.transfer_instructions }}</div>
        <ol class="k-howto mt-4">
          <li><span>1</span>{{ status.pending_payment_method === 'cash' ? 'Coordiná la entrega del efectivo por WhatsApp o correo.' : 'Hacé la transferencia por el monto del plan.' }}</li>
          <li><span>2</span>Enviá la captura: subila acá o mandala por WhatsApp o a {{ contact.sales_email || 'ventas@kubiox.com' }}.</li>
          <li><span>3</span>La aprobamos en el día (máximo 24 hs) y se habilita tu plan.</li>
        </ol>
        <div class="mt-4 flex flex-wrap items-center gap-2">
          <label class="k-btn-primary cursor-pointer" :class="{ 'opacity-50': uploading }">
            <KIcon name="upload" :size="16" />{{ uploading ? 'Subiendo…' : status.pending_payment_has_proof ? 'Reemplazar captura' : 'Subir captura' }}
            <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" class="sr-only" :disabled="uploading" @change="uploadProof" />
          </label>
          <a v-if="pending.whatsapp" :href="pending.whatsapp" target="_blank" rel="noopener" class="k-btn-ghost"><KIcon name="whatsapp" :size="16" />WhatsApp</a>
          <a :href="pending.mailto" class="k-btn-ghost"><KIcon name="mail" :size="16" />Correo</a>
        </div>
        <p v-if="status.pending_payment_has_proof" class="k-msg ok mt-3" style="margin-bottom: 0"><KIcon name="check" />Recibimos tu comprobante, lo estamos revisando.</p>
      </section>

      <!-- Plan actual -->
      <section v-if="currentPlan" class="k-card k-card-pad k-current">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p class="k-sub font-bold uppercase tracking-wide">Plan actual</p>
            <p class="text-3xl font-extrabold tracking-tight">{{ currentPlan.name }}</p>
            <p v-if="currentPlan.description" class="mt-1 text-sm" style="color: var(--k-dim)">{{ currentPlan.description }}</p>
          </div>
          <p class="text-right text-2xl font-extrabold">${{ currentPlan.price_usd }}<small class="text-sm font-semibold" style="color: var(--k-faint)">/mes</small></p>
        </div>

        <div v-if="status?.has_subscription" class="mt-4 grid gap-2 text-sm">
          <p v-if="status.status === 'trialing'" class="k-msg" style="margin: 0"><KIcon name="clock" /><span><b>Prueba gratis hasta el {{ fmtDate(status.ends_at) }}.</b> {{ status.cancel_at_period_end ? 'Diste de baja: termina ese día y no se cobra nada.' : 'Ese día se cobra el primer mes. Si das de baja antes, no se cobra nada.' }}</span></p>
          <p v-else-if="status.cancel_at_period_end" class="k-msg" style="margin: 0"><KIcon name="info" /><span><b>Baja programada:</b> seguís usando Kubiox hasta el {{ fmtDate(status.ends_at) }} y no se cobra nada más.</span></p>
          <p v-else-if="status.auto_renew && status.ends_at" class="flex items-center gap-2 font-semibold"><KIcon name="refresh" :size="16" style="color: var(--k-ok)" />Se renueva automáticamente el {{ fmtDate(status.ends_at) }}</p>
          <p v-else-if="status.expired" class="k-msg error" style="margin: 0"><KIcon name="alert" />Tu plan venció el {{ fmtDate(status.ends_at) }}. Renovalo para seguir usando Kubiox.</p>
          <div v-else-if="status.ends_at">
            <p class="flex items-center gap-2 font-semibold"><KIcon name="calendar" :size="16" style="color: var(--k-accent)" />Próximo cobro: {{ fmtDate(status.ends_at) }} <span class="k-badge" :class="status.days_left <= 3 ? 'warn' : ''">{{ status.days_left <= 0 ? 'hoy' : `faltan ${status.days_left} día${status.days_left === 1 ? '' : 's'}` }}</span></p>
          </div>
          <p v-else style="color: var(--k-dim)">Sin fecha de vencimiento.</p>
          <p v-if="status.starts_at" class="k-sub">Activo desde el {{ fmtDate(status.starts_at) }}</p>
        </div>

        <div v-if="status?.is_owner && !status?.auto_renew" class="mt-4 border-t pt-4" style="border-color: var(--k-line)">
          <template v-if="currentPlan.checkout_enabled && availableMethods(currentPlan).length">
            <p class="k-label">Renovar 1 mes más{{ status?.ends_at && !status?.expired ? ` (desde el ${fmtDate(status.ends_at)})` : '' }}</p>
            <div class="flex flex-wrap items-center gap-2">
              <select v-if="availableMethods(currentPlan).length > 1" v-model="selectedMethod[currentPlan.code]" class="k-input w-auto">
                <option v-for="m in availableMethods(currentPlan)" :key="m.code" :value="m.code">{{ m.label }}</option>
              </select>
              <button class="k-btn-primary" @click="checkout(currentPlan.code)"><KIcon name="refresh" :size="16" />Renovar plan</button>
            </div>
          </template>
          <a v-else href="mailto:ventas@kubiox.com?subject=Renovar%20mi%20plan" class="k-btn-ghost"><KIcon name="mail" :size="16" />Contactanos para renovar</a>
        </div>
        <p v-else-if="status && !status.is_owner" class="k-sub mt-4">El plan lo renueva el dueño del equipo ({{ status.owner_name || status.owner_email }}).</p>

        <div v-if="status?.is_owner && status?.has_subscription" class="mt-4">
          <button v-if="status.cancel_at_period_end" class="k-btn-primary" @click="resume"><KIcon name="check" :size="16" />Seguir con mi plan</button>
          <button v-else class="k-btn-danger" @click="cancel"><KIcon name="ban" :size="16" />Dar de baja el plan</button>
        </div>
      </section>
      <section v-else-if="!pending" class="k-card k-empty"><KIcon name="plan" :size="32" />Todavía no tenés un plan activo. Elegí uno abajo para empezar.</section>
    </div>

    <h2 class="k-sec mb-3"><KIcon name="star" />{{ currentPlan ? 'Cambiar de plan' : 'Elegí tu plan' }}</h2>
    <div class="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
      <article v-for="p in plans" :key="p.code" class="k-card k-plancard" :class="{ mine: p.code === auth.user?.plan, star: p.featured }">
        <span v-if="p.code === auth.user?.plan" class="k-plancard-tag">Tu plan</span>
        <span v-else-if="p.featured" class="k-plancard-tag star">Más elegido</span>
        <p class="text-xl font-extrabold">{{ p.name }}</p>
        <p v-if="!p.checkout_enabled && p.price_text?.trim()" class="mt-2 text-3xl font-extrabold tracking-tight">{{ p.price_text }}</p>
        <template v-else>
          <p class="mt-2 text-4xl font-extrabold tracking-tight">${{ p.price_usd }}<span class="text-sm font-semibold" style="color: var(--k-faint)">/mes</span></p>
          <p class="k-sub">≈ Gs. {{ Number(p.price_gs).toLocaleString('es-PY') }}</p>
        </template>
        <p v-if="p.description" class="mt-3 text-sm" style="color: var(--k-dim)">{{ p.description }}</p>
        <ul v-if="p.features?.length" class="mt-4 grid gap-1.5 text-sm">
          <li v-for="feat in p.features" :key="feat" class="flex items-start gap-2"><KIcon name="check" :size="16" class="mt-0.5 flex-none" style="color: var(--k-ok)" />{{ feat }}</li>
        </ul>
        <div class="mt-auto grid gap-2 pt-5">
          <template v-if="p.checkout_enabled && p.code !== auth.user?.plan">
            <select v-if="availableMethods(p).length > 1" v-model="selectedMethod[p.code]" class="k-input" aria-label="Forma de pago">
              <option v-for="m in availableMethods(p)" :key="m.code" :value="m.code">{{ m.label }}</option>
            </select>
            <button class="k-btn-primary w-full" @click="checkout(p.code)"><KIcon name="chevronRight" :size="16" />Elegir {{ p.name }}</button>
          </template>
          <a v-else-if="!p.checkout_enabled" :href="planContact(p, contact).href" :target="planContact(p, contact).external ? '_blank' : null" rel="noopener" class="k-btn-ghost w-full"><KIcon :name="planContact(p, contact).channel === 'whatsapp' ? 'whatsapp' : 'mail'" :size="16" />{{ p.contact_label?.trim() || 'Contactanos' }}</a>
          <p v-else class="k-badge ok justify-center">Plan actual</p>
        </div>
      </article>
    </div>
  </UserLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import UserLayout from '../../layouts/UserLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'
import { fetchContactSettings, whatsappLink, planContact } from '../../utils/contact'

const auth = useAuthStore()
const plans = ref([])
const current = ref(null)
const status = ref(null)
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('es-PY', { day: 'numeric', month: 'long', year: 'numeric' }) : '')
const methodLabel = (code) => paymentMethods.value.find((m) => m.code === code)?.label || code || ''
const msg = ref('')
const msgError = ref(false)
const paymentMethods = ref([])
// Método elegido por plan (code -> method code) — se inicializa al primero disponible cuando cargan los planes.
const selectedMethod = ref({})

const currentPlan = computed(() => plans.value.find((p) => p.code === auth.user?.plan))
const contact = ref({})
const uploading = ref(false)

// Solicitud de pago manual (transferencia/efectivo) esperando aprobación del admin.
const pending = computed(() => {
  const s = status.value
  if (!s?.pending_payment_id) return null
  const plan = plans.value.find((p) => p.code === s.pending_payment_plan)
  const who = auth.user?.full_name ? `${auth.user.full_name} (${auth.user.email})` : auth.user?.email
  const text = `Hola Kubiox, envío el comprobante de pago del plan ${plan?.name || s.pending_payment_plan} ` +
    `(USD ${s.pending_payment_amount}, ${methodLabel(s.pending_payment_method).toLowerCase()}). Cuenta: ${who}`
  const email = contact.value.sales_email || 'ventas@kubiox.com'
  return {
    plan,
    amount: s.pending_payment_amount,
    whatsapp: whatsappLink(contact.value.whatsapp_number, text),
    mailto: `mailto:${email}?subject=${encodeURIComponent('Comprobante de pago - ' + (plan?.name || ''))}&body=${encodeURIComponent(text + '\n\n(Adjunto la captura)')}`
  }
})

async function uploadProof(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  uploading.value = true
  msg.value = ''
  try {
    const form = new FormData()
    form.append('file', file)
    const { data } = await axios.post(`/api/v1/payments/${status.value.pending_payment_id}/proof`, form, { headers: auth.authHeader })
    msgError.value = false
    msg.value = data.detail
    await loadStatus()
  } catch (err) {
    msgError.value = true
    msg.value = err.response?.data?.detail || 'No se pudo subir el comprobante'
  } finally {
    uploading.value = false
  }
}

// Solo los métodos habilitados para ESE plan Y que ya están implementados
// (paypal/2checkout pueden estar marcados en el plan pero todavía no procesan pagos reales).
function availableMethods(plan) {
  const enabled = plan.enabled_payment_methods || []
  return paymentMethods.value.filter((m) => enabled.includes(m.code) && m.implemented)
}

async function checkout(planCode) {
  msg.value = ''
  const plan = plans.value.find((p) => p.code === planCode)
  const method = selectedMethod.value[planCode] || availableMethods(plan)[0]?.code || 'transfer'
  try {
    const { data } = await axios.post('/api/v1/subscriptions/checkout', { plan: planCode, payment_method: method }, { headers: auth.authHeader })
    if (data.checkout_url) {
      window.location.href = data.checkout_url
    } else {
      msgError.value = false
      msg.value = data.detail || 'Solicitud registrada.'
      await loadStatus()
    }
  } catch (e) {
    msgError.value = true
    msg.value = e.response?.data?.detail || 'Error al iniciar el pago'
  }
}

// Baja: en prueba o al día no se cobra nada más y sigue hasta el fin del período;
// con el cobro del mes ya vencido, la baja corta el acceso y ese pago queda pendiente.
async function cancel() {
  const s = status.value || {}
  const text = s.status === 'past_due'
    ? 'Ya llegó la fecha de cobro: el acceso se corta ahora y queda pendiente el pago del período que empezó.'
    : s.status === 'trialing'
      ? `Tu prueba sigue hasta el ${fmtDate(s.ends_at)} y no se te cobra nada.`
      : `Seguís usando Kubiox hasta el ${fmtDate(s.ends_at)} y no se te cobra nada más.`
  if (!(await confirmDialog(text, { title: '¿Dar de baja el plan?', danger: true, okLabel: 'Dar de baja' }))) return
  try {
    const { data } = await axios.post('/api/v1/subscriptions/cancel', null, { headers: auth.authHeader })
    await auth.fetchMe()
    msgError.value = false
    msg.value = data.detail
    await loadStatus()
  } catch (e) {
    msgError.value = true
    msg.value = e.response?.data?.detail || 'No se pudo dar de baja'
  }
}

async function resume() {
  try {
    const { data } = await axios.post('/api/v1/subscriptions/resume', null, { headers: auth.authHeader })
    msgError.value = false
    msg.value = data.detail
    await loadStatus()
  } catch (e) {
    msgError.value = true
    msg.value = e.response?.data?.detail || 'No se pudo reactivar'
  }
}

async function loadStatus() {
  try {
    status.value = (await axios.get('/api/v1/subscriptions/status', { headers: auth.authHeader })).data
  } catch {
    status.value = null
  }
}

onMounted(async () => {
  loadStatus()
  fetchContactSettings().then((c) => { contact.value = c })
  const [p, cur, pm] = await Promise.all([
    axios.get('/api/v1/subscriptions/plans'),
    axios.get('/api/v1/subscriptions/current', { headers: auth.authHeader }),
    axios.get('/api/v1/subscriptions/payment-methods')
  ])
  plans.value = p.data
  current.value = cur.data
  paymentMethods.value = pm.data
  for (const plan of plans.value) {
    selectedMethod.value[plan.code] = availableMethods(plan)[0]?.code || 'transfer'
  }
  if (new URLSearchParams(location.search).get('checkout') === 'success') {
    msg.value = '¡Pago exitoso! Tu plan se activará en segundos.'
    await auth.fetchMe()
  }
})
</script>

<style scoped>
.k-current { border-top: 4px solid var(--k-accent); }
.k-pend { border-top: 4px solid #eab308; }
.k-howto { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; font-size: 0.88rem; }
.k-howto li { display: flex; align-items: flex-start; gap: 10px; }
.k-howto li span { flex: none; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-size: 0.72rem; font-weight: 800; color: #fff; background: var(--k-accent); }
.k-plancard { position: relative; display: flex; flex-direction: column; padding: 22px; transition: transform 0.2s, box-shadow 0.2s; }
.k-plancard:hover { transform: translateY(-3px); box-shadow: 0 1px 2px rgba(26, 26, 26, 0.04), 0 22px 40px -20px rgba(26, 26, 26, 0.3); }
.k-plancard.mine { outline: 2px solid var(--k-accent); outline-offset: -2px; }
.k-plancard.star:not(.mine) { outline: 2px solid #eab308; outline-offset: -2px; }
.k-plancard-tag { position: absolute; top: 16px; right: 16px; padding: 3px 10px; border-radius: 999px; font-size: 0.72rem; font-weight: 800; color: #fff; background: var(--k-accent); }
.k-plancard-tag.star { background: #eab308; }
</style>
