<template>
  <AdminLayout>
    <KPageHeader title="Planes y cobros" subtitle="Lo que se ve en la landing y en «Mi plan»" icon="plan">
      <button v-if="tab === 'plans'" class="k-btn-primary" @click="openNew"><KIcon name="plus" :size="16" />Nuevo plan</button>
    </KPageHeader>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>
    <p v-if="msg" class="k-msg" :class="msgError ? 'error' : 'ok'"><KIcon :name="msgError ? 'alert' : 'check'" />{{ msg }}</p>

    <nav class="k-tabs">
      <button class="k-tab" :class="{ on: tab === 'plans' }" @click="tab = 'plans'"><KIcon name="plan" :size="16" />Planes <span class="k-badge">{{ plans.length }}</span></button>
      <button class="k-tab" :class="{ on: tab === 'billing' }" @click="tab = 'billing'"><KIcon name="money" :size="16" />Cobros y contacto</button>
      <button class="k-tab" :class="{ on: tab === 'countries' }" @click="tab = 'countries'"><KIcon name="globe" :size="16" />Países <span class="k-badge">{{ availableCountries.length }}</span></button>
    </nav>

    <!-- ===== Planes ===== -->
    <template v-if="tab === 'plans'">
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
        <article v-for="(p, i) in sortedPlans" :key="p.id" class="k-card k-plan" :class="{ 'is-hidden': !p.show_on_landing, 'is-featured': p.featured }">
          <header class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <span class="k-badge"><KIcon name="tag" :size="12" />{{ p.code }}</span>
              <h2 class="mt-2 truncate text-xl font-extrabold">{{ p.name }}</h2>
            </div>
            <div v-if="!p.checkout_enabled && p.price_text?.trim()" class="text-right">
              <p class="text-xl font-extrabold">{{ p.price_text }}</p>
              <p class="text-xs" style="color: var(--k-faint)">sin precio en la landing</p>
            </div>
            <div v-else class="text-right">
              <p class="text-2xl font-extrabold">${{ Number(p.price_usd).toLocaleString('es-PY') }}<small class="text-sm font-semibold" style="color: var(--k-faint)">/mes</small></p>
              <p class="text-xs" style="color: var(--k-faint)">≈ Gs. {{ Math.round(p.price_usd * rate).toLocaleString('es-PY') }}</p>
            </div>
          </header>
          <p v-if="p.description" class="mt-2 line-clamp-2 text-sm" style="color: var(--k-dim)">{{ p.description }}</p>

          <div class="mt-3 flex flex-wrap gap-1.5">
            <span v-if="p.featured" class="k-badge warn"><KIcon name="star" :size="12" />Más elegido</span>
            <span class="k-badge" :class="p.show_on_landing ? 'ok' : ''"><KIcon :name="p.show_on_landing ? 'eye' : 'lock'" :size="12" />{{ p.show_on_landing ? 'En la landing' : 'Oculto' }}</span>
            <span class="k-badge" :class="p.checkout_enabled ? 'info' : ''"><KIcon :name="p.checkout_enabled ? 'cart' : (p.contact_channel === 'whatsapp' ? 'whatsapp' : 'mail')" :size="12" />{{ p.checkout_enabled ? 'Compra automática' : `${p.contact_label?.trim() || 'Contactanos'} · ${p.contact_channel === 'whatsapp' ? 'WhatsApp' : 'correo'}` }}</span>
            <span v-if="p.crm_enabled" class="k-badge accent"><KIcon name="crm" :size="12" />CRM</span>
            <span v-if="p.ai_enabled" class="k-badge accent"><KIcon name="sparkles" :size="12" />IA</span>
          </div>

          <dl class="k-plan-limits">
            <div><dt>Clientes</dt><dd>{{ p.max_clients ?? '∞' }}</dd></div>
            <div><dt>Proy./cliente</dt><dd>{{ p.max_projects_per_client ?? '∞' }}</dd></div>
            <div><dt>Equipo</dt><dd>{{ p.max_team_users ?? 1 }}</dd></div>
          </dl>

          <ul v-if="p.features?.length" class="mt-3 grid gap-1 text-sm">
            <li v-for="(f, k) in p.features.slice(0, 4)" :key="k" class="flex items-start gap-2"><KIcon name="check" :size="15" class="mt-0.5 flex-none" style="color: var(--k-ok)" />{{ f }}</li>
            <li v-if="p.features.length > 4" class="text-xs" style="color: var(--k-faint)">+ {{ p.features.length - 4 }} más</li>
          </ul>

          <footer class="k-plan-foot">
            <button class="k-icon-btn" title="Mover antes" aria-label="Mover antes" :disabled="i === 0" @click="move(i, -1)"><KIcon name="chevronLeft" /></button>
            <button class="k-icon-btn" title="Mover después" aria-label="Mover después" :disabled="i === sortedPlans.length - 1" @click="move(i, 1)"><KIcon name="chevronRight" /></button>
            <span class="flex-1"></span>
            <button class="k-icon-btn" :class="{ ok: p.featured }" :title="p.featured ? 'Quitar «Más elegido»' : 'Marcar como «Más elegido»'" aria-label="Destacar" @click="quick(p, { featured: !p.featured })"><KIcon name="star" /></button>
            <button class="k-icon-btn" :title="p.show_on_landing ? 'Ocultar de la landing' : 'Mostrar en la landing'" aria-label="Visibilidad" @click="quick(p, { show_on_landing: !p.show_on_landing })"><KIcon :name="p.show_on_landing ? 'eye' : 'lock'" /></button>
            <button class="k-icon-btn" title="Duplicar" aria-label="Duplicar" @click="duplicate(p)"><KIcon name="copy" /></button>
            <button class="k-icon-btn" title="Editar" aria-label="Editar" @click="openEdit(p)"><KIcon name="edit" /></button>
            <button class="k-icon-btn danger" title="Eliminar" aria-label="Eliminar" @click="removePlan(p)"><KIcon name="trash" /></button>
          </footer>
        </article>
      </div>
      <div v-if="!plans.length && !error" class="k-card k-empty"><KIcon name="plan" :size="32" />Todavía no hay planes.</div>
    </template>

    <!-- ===== Cobros y contacto ===== -->
    <div v-else-if="tab === 'billing'" class="grid gap-4 xl:grid-cols-2">
      <section class="k-card k-card-pad grid content-start gap-4">
        <h2 class="k-sec"><KIcon name="price" />Precios en guaraníes</h2>
        <label class="k-field">Tasa de cambio USD → Gs
          <span class="flex gap-2"><input v-model.number="rate" type="number" step="1" min="0" class="k-input" /><button class="k-btn-primary" :disabled="saving.rate" @click="saveBilling('rate', { usd_to_gs_rate: rate }, 'Tasa de cambio actualizada.')"><KIcon name="check" :size="16" />Guardar</button></span>
          <span class="k-sub">Calcula el precio en Gs de todos los planes.</span>
        </label>
        <label class="k-field">Texto de disponibilidad
          <span class="flex gap-2"><input v-model="availabilityText" class="k-input" placeholder="Ej. Disponible solo para Paraguay" /><button class="k-btn-primary" :disabled="saving.avail" @click="saveBilling('avail', { availability_text: availabilityText }, 'Texto de disponibilidad actualizado.')"><KIcon name="check" :size="16" />Guardar</button></span>
          <span class="k-sub">Aparece arriba del precio en cada tarjeta de plan de la landing.</span>
        </label>
      </section>

      <section class="k-card k-card-pad grid content-start gap-4 xl:row-span-2">
        <h2 class="k-sec"><KIcon name="whatsapp" />Contacto de ventas y pagos manuales</h2>
        <p class="text-sm" style="color: var(--k-dim)">El WhatsApp va en el botón flotante de la web y es donde los clientes mandan la captura de la transferencia.</p>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="k-field">WhatsApp de ventas<input v-model="contact.whatsapp_number" class="k-input" placeholder="595981123456" inputmode="tel" /></label>
          <label class="k-field">WhatsApp «pedir carpintero»<input v-model="contact.carpenter_whatsapp" class="k-input" placeholder="Vacío = el de ventas" inputmode="tel" /></label>
        </div>
        <label class="k-field">Email de ventas<input v-model="contact.sales_email" type="email" class="k-input" placeholder="ventas@kubiox.com" /></label>
        <label class="k-field">Datos para transferencia<textarea v-model="contact.transfer_instructions" rows="4" class="k-input" placeholder="Banco: …&#10;Titular: …&#10;Cuenta N°: …&#10;RUC / CI: …"></textarea></label>

        <div>
          <p class="k-label">Carpinteros (en «No tengo carpintero» de la app; sin número no se guardan)</p>
          <div v-for="(c, i) in contact.carpenters" :key="i" class="mb-2 flex flex-wrap gap-2">
            <input v-model="c.name" class="k-input min-w-0 flex-1" placeholder="Nombre" maxlength="80" />
            <input v-model="c.city" class="k-input w-28" placeholder="Ciudad" maxlength="60" />
            <input v-model="c.whatsapp" class="k-input w-36" placeholder="595981123456" inputmode="tel" />
            <button type="button" class="k-icon-btn danger" title="Quitar" aria-label="Quitar carpintero" @click="contact.carpenters.splice(i, 1)"><KIcon name="trash" /></button>
          </div>
          <button type="button" class="k-btn-ghost k-btn-sm" @click="contact.carpenters.push({ name: '', city: '', whatsapp: '' })"><KIcon name="plus" :size="14" />Agregar carpintero</button>
        </div>
        <div><button class="k-btn-primary" :disabled="saving.contact" @click="saveContact"><KIcon name="check" :size="16" />{{ saving.contact ? 'Guardando…' : 'Guardar contacto' }}</button></div>
      </section>

      <section class="k-card k-card-pad grid content-start gap-3">
        <h2 class="k-sec"><KIcon name="send" />Correo de prueba</h2>
        <p class="text-sm" style="color: var(--k-dim)">Manda el correo que recibe el cliente al pedir un plan por transferencia, con los datos ya guardados.</p>
        <span class="flex gap-2"><input v-model="testEmailTo" type="email" class="k-input" placeholder="tu@correo.com" /><button class="k-btn-ghost" :disabled="!testEmailTo || saving.test" @click="sendTestEmail"><KIcon name="send" :size="16" />{{ saving.test ? 'Enviando…' : 'Enviar' }}</button></span>
      </section>
    </div>

    <!-- ===== Países ===== -->
    <section v-else class="k-card k-card-pad">
      <div class="mb-4 flex flex-wrap items-center gap-3">
        <p class="flex-1 text-sm" style="color: var(--k-dim)">Responde «¿En qué países funciona Kubiox?» en las preguntas frecuentes de la landing.</p>
        <label class="k-search"><KIcon name="search" :size="17" /><input v-model="countryQ" class="k-input" placeholder="Buscar país" /></label>
        <button class="k-btn-primary" :disabled="saving.countries" @click="saveBilling('countries', { available_countries: availableCountries }, 'Países actualizados.')"><KIcon name="check" :size="16" />Guardar países</button>
      </div>
      <div v-for="group in countriesByRegion" :key="group.region" class="mb-4">
        <p class="k-label">{{ group.region }}</p>
        <div class="flex flex-wrap gap-2">
          <label v-for="c in group.items" :key="c.code" class="k-chip" :class="{ on: availableCountries.includes(c.code) }">
            <input type="checkbox" :value="c.code" v-model="availableCountries" />{{ flagEmoji(c.code) }} {{ c.name }}
          </label>
        </div>
      </div>
    </section>

    <!-- ===== Crear / editar plan ===== -->
    <KDrawer v-model:open="drawer" :title="editingId ? `Editar «${form.name || form.code}»` : 'Nuevo plan'" :subtitle="editingId ? `Código: ${form.code}` : 'Identifica al plan (único); se puede cambiar después'" icon="plan" width="560px">
      <div class="grid grid-cols-2 gap-3">
        <label class="k-field">Código (único)<input v-model="form.code" class="k-input" placeholder="ej. premium" /></label>
        <label class="k-field">Nombre<input v-model="form.name" class="k-input" placeholder="ej. Premium" /></label>
      </div>
      <label class="k-field">Bajada corta<textarea v-model="form.description" rows="2" class="k-input"></textarea></label>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label class="k-field">USD / mes<input v-model.number="form.price_usd" type="number" step="1" min="0" class="k-input" placeholder="0" /><span class="k-sub">{{ !form.checkout_enabled && form.price_text?.trim() ? 'No se muestra: va el texto' : `≈ Gs. ${Math.round((Number(form.price_usd) || 0) * rate).toLocaleString('es-PY')}` }}</span></label>
        <label class="k-field">Clientes<input v-model.number="form.max_clients" type="number" min="0" class="k-input" placeholder="∞" /></label>
        <label class="k-field" title="Vacío = sin límite">Proyectos por cliente<input v-model.number="form.max_projects_per_client" type="number" min="1" class="k-input" placeholder="∞" /></label>
        <label class="k-field">Usuarios del equipo<input v-model.number="form.max_team_users" type="number" min="1" class="k-input" /></label>
      </div>
      <div class="grid gap-2.5">
        <label class="k-switch"><input v-model="form.show_on_landing" type="checkbox" /><span></span>Mostrar en la landing</label>
        <label class="k-switch"><input v-model="form.checkout_enabled" type="checkbox" /><span></span>Compra automática (si no, por consulta: botón de contacto)</label>
        <label class="k-switch"><input v-model="form.crm_enabled" type="checkbox" /><span></span>Incluye CRM</label>
        <label class="k-switch"><input v-model="form.ai_enabled" type="checkbox" /><span></span>Incluye Diseñá con IA</label>
        <label class="k-switch"><input v-model="form.featured" type="checkbox" /><span></span>«Más elegido» (solo uno)</label>
      </div>
      <fieldset v-if="!form.checkout_enabled" class="k-plan-contact">
        <legend class="k-label">Plan por consulta</legend>
        <label class="k-field">Texto en lugar del precio<input v-model="form.price_text" class="k-input" maxlength="80" placeholder="ej. A medida · vacío = muestra el precio" /></label>
        <div class="grid grid-cols-2 gap-3">
          <label class="k-field">Botón por<select v-model="form.contact_channel" class="k-input"><option value="email">Correo</option><option value="whatsapp">WhatsApp</option></select></label>
          <label class="k-field">Texto del botón<input v-model="form.contact_label" class="k-input" maxlength="60" placeholder="Hablar con ventas" /></label>
        </div>
        <label class="k-field">{{ form.contact_channel === 'whatsapp' ? 'Número de WhatsApp' : 'Correo' }}
          <input v-model="form.contact_value" class="k-input" maxlength="255" :type="form.contact_channel === 'whatsapp' ? 'tel' : 'email'"
            :inputmode="form.contact_channel === 'whatsapp' ? 'tel' : 'email'"
            :placeholder="form.contact_channel === 'whatsapp' ? `Vacío = ${contact.whatsapp_number || 'el de ventas'}` : `Vacío = ${contact.sales_email || 'ventas@kubiox.com'}`" />
        </label>
      </fieldset>
      <div v-if="form.checkout_enabled">
        <p class="k-label">Métodos de pago</p>
        <div class="flex flex-wrap gap-2">
          <label v-for="m in paymentMethods" :key="m.code" class="k-chip" :class="{ on: form.enabled_payment_methods.includes(m.code) }" :title="m.implemented ? '' : 'Próximamente'">
            <input v-model="form.enabled_payment_methods" type="checkbox" :value="m.code" />{{ m.label }}<small v-if="!m.implemented">(pronto)</small>
          </label>
        </div>
      </div>
      <div>
        <p class="k-label">Características (se ven como checks)</p>
        <div v-for="(f, i) in form.features" :key="i" class="mb-1.5 flex items-center gap-2">
          <KIcon name="check" :size="16" style="color: var(--k-ok)" />
          <input v-model="form.features[i]" class="k-input" placeholder="ej. Clientes ilimitados" />
          <button class="k-icon-btn danger" aria-label="Quitar" @click="form.features.splice(i, 1)"><KIcon name="x" /></button>
        </div>
        <button class="k-btn-ghost k-btn-sm" @click="form.features.push('')"><KIcon name="plus" :size="14" />Agregar característica</button>
      </div>
      <template #footer>
        <button class="k-btn-ghost" @click="drawer = false">Cancelar</button>
        <button class="k-btn-primary" :disabled="savingPlan || !form.code || !form.name" @click="submitPlan"><KIcon name="check" :size="16" />{{ savingPlan ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Crear plan' }}</button>
      </template>
    </KDrawer>
  </AdminLayout>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import axios from 'axios'
import { useRoute, useRouter } from 'vue-router'
import AdminLayout from '../../layouts/AdminLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import KDrawer from '../../components/ui/KDrawer.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'

const auth = useAuthStore()
const H = () => ({ headers: auth.authHeader })
const route = useRoute()
const router = useRouter()
const tab = ref('plans')
const plans = ref([])
const rate = ref(0)
const error = ref('')
const msg = ref('')
const msgError = ref(false)
const availabilityText = ref('')
const availableCountries = ref([])
const countries = ref([])
const countryQ = ref('')
const contact = ref({ whatsapp_number: '', carpenter_whatsapp: '', carpenters: [], sales_email: '', transfer_instructions: '' })
const paymentMethods = ref([])
const saving = reactive({ rate: false, avail: false, contact: false, countries: false, test: false })
const testEmailTo = ref('')

const drawer = ref(false)
const editingId = ref(null)
const savingPlan = ref(false)
const emptyPlan = () => ({
  code: '', name: '', description: '', price_usd: 0, max_clients: null, max_projects_per_client: null, trial_days: 0, max_team_users: 1,
  checkout_enabled: true, show_on_landing: true, crm_enabled: false, ai_enabled: false, featured: false,
  enabled_payment_methods: ['transfer', 'cash'], features: [''],
  price_text: '', contact_channel: 'email', contact_label: '', contact_value: ''
})
const form = ref(emptyPlan())

function say(t, err = false) { msg.value = t; msgError.value = err }
const errText = (e, fallback) => { const d = e.response?.data?.detail; return (Array.isArray(d) ? d[0]?.msg : d) || fallback }
const normPlan = (pl) => ({
  ...pl,
  features: Array.isArray(pl.features) ? [...pl.features] : [],
  enabled_payment_methods: Array.isArray(pl.enabled_payment_methods) ? [...pl.enabled_payment_methods] : []
})
const sortedPlans = computed(() => [...plans.value].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)))

const countriesByRegion = computed(() => {
  const t = countryQ.value.trim().toLowerCase()
  const groups = []
  const byRegion = new Map()
  for (const c of countries.value) {
    if (t && !c.name.toLowerCase().includes(t)) continue
    if (!byRegion.has(c.region)) { byRegion.set(c.region, { region: c.region, items: [] }); groups.push(byRegion.get(c.region)) }
    byRegion.get(c.region).items.push(c)
  }
  return groups
})
const flagEmoji = (code) => code.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)))

async function load() {
  const [p, b, pm, c] = await Promise.all([
    axios.get('/api/v1/admin/plans', H()),
    axios.get('/api/v1/admin/billing-settings', H()),
    axios.get('/api/v1/admin/payment-methods', H()),
    axios.get('/api/v1/admin/countries', H())
  ])
  plans.value = p.data.map(normPlan)
  rate.value = Number(b.data.usd_to_gs_rate)
  availabilityText.value = b.data.availability_text
  availableCountries.value = Array.isArray(b.data.available_countries) ? [...b.data.available_countries] : []
  contact.value = {
    whatsapp_number: b.data.whatsapp_number || '',
    carpenter_whatsapp: b.data.carpenter_whatsapp || '',
    carpenters: Array.isArray(b.data.carpenters) ? b.data.carpenters.map((x) => ({ ...x })) : [],
    sales_email: b.data.sales_email || '',
    transfer_instructions: b.data.transfer_instructions || ''
  }
  paymentMethods.value = pm.data
  countries.value = c.data
}

// Un input numérico vacío da "" con v-model.number: se omite o pasa a null.
const intOrSkip = (v) => {
  if (v === '' || v == null) return undefined
  const n = Number(v)
  return Number.isFinite(n) ? Math.trunc(n) : undefined
}
const intOrNull = (v, min = 0) => (v === '' || v == null ? null : Math.max(min, Math.trunc(Number(v))))

function bodyOf(f) {
  const body = {
    name: f.name,
    description: f.description,
    features: f.features.map((x) => x.trim()).filter(Boolean),
    enabled_payment_methods: f.enabled_payment_methods,
    checkout_enabled: !!f.checkout_enabled,
    show_on_landing: !!f.show_on_landing,
    featured: !!f.featured,
    crm_enabled: !!f.crm_enabled,
    ai_enabled: !!f.ai_enabled,
    max_clients: intOrNull(f.max_clients),
    max_projects_per_client: intOrNull(f.max_projects_per_client, 1),
    price_usd: Number(f.price_usd) || 0,
    price_text: (f.price_text || '').trim(),
    contact_channel: f.contact_channel === 'whatsapp' ? 'whatsapp' : 'email',
    contact_label: (f.contact_label || '').trim(),
    contact_value: (f.contact_value || '').trim()
  }
  const mtu = intOrSkip(f.max_team_users); if (mtu !== undefined) body.max_team_users = mtu
  body.trial_days = 0 // sin prueba gratis
  return body
}

// "Más elegido" es único: el backend apaga los demás; acá se refleja igual.
function applySaved(data) {
  const i = plans.value.findIndex((x) => x.id === data.id)
  if (i === -1) plans.value.push(normPlan(data))
  else plans.value[i] = normPlan(data)
  if (data.featured) for (const o of plans.value) if (o.id !== data.id) o.featured = false
}

function openNew() {
  editingId.value = null
  form.value = { ...emptyPlan(), sort_order: plans.value.length }
  drawer.value = true
}
function openEdit(p) {
  editingId.value = p.id
  form.value = normPlan(p)
  if (!form.value.features.length) form.value.features.push('')
  drawer.value = true
}
function duplicate(p) {
  editingId.value = null
  form.value = { ...normPlan(p), id: undefined, code: `${p.code}-copia`, name: `${p.name} (copia)`, featured: false, show_on_landing: false, sort_order: plans.value.length }
  drawer.value = true
}

async function submitPlan() {
  savingPlan.value = true
  try {
    const body = bodyOf(form.value)
    const { data } = editingId.value
      ? await axios.put(`/api/v1/admin/plans/${editingId.value}`, { ...body, code: form.value.code.trim() }, H())
      : await axios.post('/api/v1/admin/plans', { ...body, code: form.value.code.trim(), sort_order: intOrSkip(form.value.sort_order) ?? plans.value.length }, H())
    applySaved(data)
    drawer.value = false
    say(editingId.value ? `Plan «${data.name}» actualizado: ya se ve en la landing y en «Mi plan».` : `Plan «${data.name}» creado.`)
  } catch (e) {
    say(errText(e, 'No se pudo guardar el plan'), true)
  } finally {
    savingPlan.value = false
  }
}

async function quick(p, patch) {
  try {
    applySaved((await axios.put(`/api/v1/admin/plans/${p.id}`, patch, H())).data)
    say(`Plan «${p.name}» actualizado.`)
  } catch (e) {
    say(errText(e, 'No se pudo guardar'), true)
  }
}

async function move(i, dir) {
  const list = [...sortedPlans.value]
  const [item] = list.splice(i, 1)
  list.splice(i + dir, 0, item)
  try {
    await Promise.all(list.map((p, k) => (p.sort_order !== k ? axios.put(`/api/v1/admin/plans/${p.id}`, { sort_order: k }, H()).then(() => { p.sort_order = k }) : null)))
    say('Orden guardado: así se ven en la landing.')
  } catch (e) {
    say(errText(e, 'No se pudo guardar el orden'), true)
  }
}

async function removePlan(p) {
  if (!(await confirmDialog(`Se borra el plan «${p.name}». Si alguien lo usa no se puede borrar: ocultalo de la landing.`, { title: '¿Eliminar el plan?', danger: true }))) return
  try {
    await axios.delete(`/api/v1/admin/plans/${p.id}`, H())
    plans.value = plans.value.filter((x) => x.id !== p.id)
    say(`Plan «${p.name}» eliminado.`)
  } catch (e) {
    say(errText(e, 'No se pudo eliminar el plan'), true)
  }
}

async function saveBilling(key, body, okText) {
  saving[key] = true
  try {
    await axios.put('/api/v1/admin/billing-settings', body, H())
    say(okText)
  } catch (e) {
    say(errText(e, 'No se pudo guardar'), true)
  } finally {
    saving[key] = false
  }
}

async function saveContact() {
  saving.contact = true
  try {
    const { data } = await axios.put('/api/v1/admin/billing-settings', contact.value, H())
    contact.value.whatsapp_number = data.whatsapp_number
    contact.value.carpenter_whatsapp = data.carpenter_whatsapp
    contact.value.carpenters = (data.carpenters || []).map((c) => ({ ...c }))
    say('Contacto de ventas actualizado.')
  } catch (e) {
    say(errText(e, 'No se pudo guardar el contacto'), true)
  } finally {
    saving.contact = false
  }
}

async function sendTestEmail() {
  saving.test = true
  try {
    const { data } = await axios.post('/api/v1/admin/email/test', { to: testEmailTo.value }, H())
    say(data.detail)
  } catch (e) {
    say(errText(e, 'No se pudo enviar el correo de prueba'), true)
  } finally {
    saving.test = false
  }
}

watch(() => route.query.nuevo, (v) => {
  if (v) { tab.value = 'plans'; openNew(); router.replace({ query: { ...route.query, nuevo: undefined } }) }
}, { immediate: true })

onMounted(async () => {
  try {
    await load()
  } catch (e) {
    error.value = errText(e, 'No se pudieron cargar los planes')
  }
})
</script>

<style scoped>
.k-plan { display: flex; flex-direction: column; padding: 18px 20px 12px; border-top: 4px solid var(--k-accent); transition: transform 0.2s, box-shadow 0.2s; }
.k-plan:hover { transform: translateY(-2px); box-shadow: 0 1px 2px rgba(26, 26, 26, 0.04), 0 18px 36px -18px rgba(26, 26, 26, 0.28); }
.k-plan.is-hidden { border-top-color: var(--k-line-strong); }
.k-plan.is-hidden h2 { color: var(--k-dim); }
.k-plan.is-featured { border-top-color: #eab308; }
.k-plan-limits { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 14px 0 0; }
.k-plan-limits div { padding: 8px 6px; border-radius: 10px; background: #faf8f6; text-align: center; }
.k-plan-limits dt { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--k-faint); }
.k-plan-limits dd { margin: 2px 0 0; font-weight: 800; }
.k-plan-foot { display: flex; align-items: center; gap: 2px; margin-top: auto; padding-top: 12px; border-top: 1px solid var(--k-line); }
.k-plan > ul { margin-bottom: 12px; }
.k-plan-contact { display: grid; gap: 12px; margin: 0; padding: 12px 14px 14px; border: 1px solid var(--k-line); border-radius: 12px; }
.k-plan-contact legend { padding: 0 6px; }
</style>
