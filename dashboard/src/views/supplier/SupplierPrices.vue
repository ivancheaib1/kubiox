<!-- Lista de precios del proveedor: con esto se arma la cotización automática de cada
     pedido (placas por código, corte por placa, desperdicio, tapacanto por metro y
     herrajes por código). Viene cargada con precios de referencia para ajustar. -->
<template>
  <component :is="isAdmin ? AdminLayout : SupplierLayout">
    <KPageHeader :title="isAdmin ? `Productos y precios de ${partnerName || 'partner'}` : 'Productos y precios'" :subtitle="official ? `Partner oficial: son los únicos precios que ven las cuentas de ${countryName}` : 'La cotización automática de cada pedido sale de esta lista'" icon="price">
      <router-link v-if="isAdmin" :to="{ name: 'admin-partners' }" class="k-btn-ghost"><KIcon name="chevronLeft" :size="16" />Partners</router-link>
      <span v-if="dirty" class="k-badge warn"><KIcon name="clock" :size="12" />Cambios sin guardar</span>
      <button class="k-btn-primary" :disabled="busy || !p" @click="save"><KIcon name="check" :size="16" />{{ busy ? 'Guardando…' : 'Guardar precios' }}</button>
    </KPageHeader>
    <p v-if="msg" class="k-msg ok"><KIcon name="check" />{{ msg }}</p>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>
    <p v-if="official" class="k-msg info"><KIcon name="info" />Lo que quede sin precio (vacío o 0) no se ofrece en el editor de las cuentas de {{ countryName }} hasta que se le cargue uno.</p>
    <div v-if="!p && !error" class="k-card k-empty"><KIcon name="price" :size="32" />Cargando…</div>

    <template v-if="p">
      <nav class="k-tabs">
        <button class="k-tab" :class="{ on: tab === 'general' }" @click="tab = 'general'"><KIcon name="settings" :size="16" />General y tapacanto</button>
        <button class="k-tab" :class="{ on: tab === 'boards' }" @click="tab = 'boards'"><KIcon name="layers" :size="16" />Placas <span class="k-badge">{{ Object.keys(p.boards || {}).length }}</span></button>
        <button class="k-tab" :class="{ on: tab === 'hardware' }" @click="tab = 'hardware'"><KIcon name="settings" :size="16" />Herrajes <span class="k-badge">{{ Object.keys(p.hardware || {}).length }}</span></button>
      </nav>

      <div v-if="tab === 'general'" class="grid gap-4 xl:grid-cols-2" @input="dirty = true">
        <section class="k-card k-card-pad grid content-start gap-3">
          <h2 class="k-sec"><KIcon name="money" />General</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="k-field">Moneda<input v-model="p.currency" class="k-input" maxlength="10" /></label>
            <label class="k-field">Desperdicio (%)<input v-model.number="p.waste_pct" type="number" min="0" max="100" class="k-input" /></label>
            <label class="k-field">Corte por placa<input v-model.number="p.cut_per_board" type="number" min="0" class="k-input" /></label>
            <label class="k-field">Tapacanto que se cobra<select v-model="p.canto_default" class="k-input" @change="dirty = true"><option v-for="(v, k) in p.canto" :key="k" :value="k">{{ k }} mm</option></select></label>
          </div>
          <h3 class="k-label mt-2">Placas sin código: por espesor</h3>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label v-for="(v, k) in p.by_thickness" :key="k" class="k-field">{{ k }} mm<input v-model.number="p.by_thickness[k]" type="number" min="0" class="k-input" /></label>
          </div>
          <h3 class="k-label mt-2">Placas sin código: por color y espesor (ganan sobre la de arriba)</h3>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label v-for="(v, k) in p.by_tone" :key="k" class="k-field">{{ k.split('|')[0] }} {{ k.split('|')[1] }} mm<input v-model.number="p.by_tone[k]" type="number" min="0" class="k-input" /></label>
          </div>
        </section>
        <section class="k-card k-card-pad grid content-start gap-3">
          <h2 class="k-sec"><KIcon name="tag" />Tapacanto y canteado (por metro)</h2>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label v-for="(v, k) in p.canto" :key="k" class="k-field">Tapacanto {{ k }} mm<input v-model.number="p.canto[k]" type="number" min="0" class="k-input" /></label>
            <label v-for="(v, k) in p.canto_tone" :key="'t' + k" class="k-field">{{ k.split('|')[1] }} {{ k.split('|')[0] }} mm<input v-model.number="p.canto_tone[k]" type="number" min="0" class="k-input" /></label>
            <label v-for="(v, k) in p.edging" :key="'e' + k" class="k-field">Canteado {{ k }} mm<input v-model.number="p.edging[k]" type="number" min="0" class="k-input" /></label>
          </div>
          <p class="k-sub">Se cobran según el espesor y el color del tapacanto de cada pieza; otros colores, al precio por espesor.</p>
        </section>
      </div>

      <section v-for="kind in ['boards', 'hardware']" v-show="tab === kind" :key="kind" class="k-card">
        <div class="k-toolbar k-card-pad" style="margin: 0; padding-bottom: 12px">
          <p class="k-sub flex-1" style="font-size: 0.85rem">{{ kind === 'boards' ? 'Precio por placa entera' : 'Precio por unidad, par o metro' }}</p>
          <label class="k-search"><KIcon name="search" :size="17" /><input v-model="filter[kind]" class="k-input" placeholder="Buscar código o nombre" /></label>
          <button class="k-btn-primary" @click="openProduct(kind)"><KIcon name="plus" :size="16" />{{ kind === 'boards' ? 'Nueva placa' : 'Nuevo herraje' }}</button>
        </div>
        <div class="k-prices">
          <div v-for="code in codesOf(kind)" :key="code" class="k-price-row">
            <span class="k-code">{{ code }}</span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-semibold">{{ nameOf(kind, code) || '—' }}</span>
              <span v-if="detailOf(kind, code)" class="k-sub block truncate">{{ detailOf(kind, code) }}</span>
            </span>
            <span v-if="!(Number(p[kind][code]) > 0)" class="k-badge warn" title="Sin precio: no se ofrece a las cuentas">Oculto</span>
            <input v-model.number="p[kind][code]" type="number" min="0" class="k-input k-price" placeholder="Sin precio" :aria-label="`Precio de ${code}`" @input="dirty = true" />
            <button class="k-icon-btn" title="Editar" :aria-label="`Editar ${code}`" @click="openProduct(kind, code)"><KIcon name="edit" /></button>
            <button v-if="canRemove(kind, code)" class="k-icon-btn danger" title="Eliminar" :aria-label="`Eliminar ${code}`" @click="removeCode(kind, code)"><KIcon name="trash" /></button>
            <span v-else class="k-icon-btn" title="De la lista de referencia: vaciá el precio para dejar de ofrecerlo" style="cursor: help; opacity: .35"><KIcon name="lock" /></span>
          </div>
          <div v-if="!codesOf(kind).length" class="k-empty"><KIcon name="search" :size="28" />Nada coincide.</div>
        </div>
      </section>

      <KDrawer v-model:open="drawer" :title="form.isNew ? (form.kind === 'boards' ? 'Nueva placa' : 'Nuevo herraje') : `Editar ${form.code}`" :subtitle="official ? `Se ofrece en el editor de las cuentas de ${countryName} cuando tiene precio` : 'Se usa para cotizar los pedidos'" :icon="form.kind === 'boards' ? 'layers' : 'settings'" width="480px">
        <form id="k-product" class="grid gap-3" @submit.prevent="saveProduct">
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="k-field">Código<input v-model.trim="form.code" class="k-input" maxlength="50" required :disabled="!form.isNew" placeholder="Ej: 2045" /></label>
            <label class="k-field">Precio ({{ p?.currency || 'Gs' }})<input v-model.number="form.price" class="k-input" type="number" min="0" placeholder="Vacío = no se ofrece" /></label>
          </div>
          <label class="k-field">Nombre<input v-model="form.name" class="k-input" maxlength="120" required :placeholder="form.kind === 'boards' ? 'Ej: MDP Gris Grafito 18mm' : 'Ej: Bisagra cierre suave'" /></label>
          <template v-if="form.kind === 'boards'">
            <div class="grid gap-3 sm:grid-cols-3">
              <label class="k-field">Espesor (mm)<input v-model.number="form.thickness" class="k-input" type="number" min="1" max="80" step="0.1" required /></label>
              <label class="k-field">Largo (mm)<input v-model.number="form.w" class="k-input" type="number" min="300" max="6000" /></label>
              <label class="k-field">Ancho (mm)<input v-model.number="form.h" class="k-input" type="number" min="300" max="3000" /></label>
            </div>
            <div class="grid gap-3 sm:grid-cols-3">
              <label class="k-field">Tipo<select v-model="form.type" class="k-input"><option value="melamina">Melamina / MDP</option><option value="mdf">MDF / HDF</option></select></label>
              <label class="k-field">Color<input v-model="form.color" class="k-input k-color" type="color" /></label>
              <label class="k-switch mt-6"><input v-model="form.grain" type="checkbox" /><span></span>Tiene veta</label>
            </div>
          </template>
          <label v-else class="k-field">Unidad<select v-model="form.unit" class="k-input"><option v-for="u in UNITS" :key="u" :value="u">{{ u }}</option></select></label>
          <p v-if="formError" class="k-msg error"><KIcon name="alert" />{{ formError }}</p>
        </form>
        <template #footer>
          <button v-if="!form.isNew && canRemove(form.kind, form.code)" class="k-btn-ghost danger mr-auto" @click="removeCode(form.kind, form.code, true)"><KIcon name="trash" :size="16" />Eliminar</button>
          <button class="k-btn-ghost" @click="drawer = false">Cancelar</button>
          <button class="k-btn-primary" type="submit" form="k-product" :disabled="busy"><KIcon name="check" :size="16" />{{ busy ? 'Guardando…' : 'Guardar' }}</button>
        </template>
      </KDrawer>
    </template>
  </component>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import axios from 'axios'
import SupplierLayout from '../../layouts/SupplierLayout.vue'
import AdminLayout from '../../layouts/AdminLayout.vue'
import { useRoute } from 'vue-router'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import KDrawer from '../../components/ui/KDrawer.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'

const auth = useAuthStore()
const route = useRoute()
// Admin → Partners → Lista de precios (/admin/partners/:id/precios) o el panel del proveedor.
const isAdmin = computed(() => route.name === 'admin-partner-prices')
const api = computed(() => (isAdmin.value ? `/api/v1/admin/partners/${route.params.id}/prices` : '/api/v1/supplier/prices'))
const COUNTRY_NAMES = { PY: 'Paraguay', AR: 'Argentina', BR: 'Brasil', UY: 'Uruguay', BO: 'Bolivia', CL: 'Chile' }
const official = ref(null)
const partnerName = ref('')
const countryName = computed(() => COUNTRY_NAMES[official.value] || official.value)
const p = ref(null)
const labels = ref({})
const defaults = ref({})
const error = ref('')
const msg = ref('')
const busy = ref(false)
const filter = reactive({ boards: '', hardware: '' })
const tab = ref('general')
const dirty = ref(false)
const drawer = ref(false)
const formError = ref('')
const UNITS = ['unidad', 'par', 'metro', 'm²', 'juego', 'caja', 'rollo', 'kit']
const form = reactive({ kind: 'boards', isNew: true, code: '', name: '', price: null, thickness: 18, w: 2750, h: 1830, type: 'melamina', color: '#e8e2d6', grain: false, unit: 'unidad' })
const prod = (kind, code) => p.value?.products?.[kind]?.[code]
const nameOf = (kind, code) => prod(kind, code)?.name || labels.value[kind]?.[code] || ''
function detailOf(kind, code) {
  const x = prod(kind, code)
  if (!x) return ''
  return kind === 'boards' ? `${x.thickness} mm · ${x.w}×${x.h}${x.grain ? ' · con veta' : ''}` : `por ${x.unit}`
}
// El partner oficial puede sacar cualquier ítem (vacío = no se ofrece); el resto, solo los propios.
const canRemove = (kind, code) => !!official.value || !(code in (defaults.value[kind] || {}))
function openProduct(kind, code = null) {
  formError.value = ''
  const x = code ? prod(kind, code) : null
  Object.assign(form, {
    kind, isNew: !code, code: code || '', name: code ? nameOf(kind, code) : '', price: code ? (p.value[kind][code] ?? null) : null,
    thickness: x?.thickness ?? (Number(/(\d+(?:\.\d+)?)\s*mm/i.exec(nameOf(kind, code || ''))?.[1]) || 18), w: x?.w ?? 2750, h: x?.h ?? 1830,
    type: x?.type ?? (/mdf|hdf/i.test(nameOf(kind, code || '')) ? 'mdf' : 'melamina'), color: x?.color ?? '#e8e2d6', grain: x?.grain ?? false, unit: x?.unit ?? 'unidad'
  })
  drawer.value = true
}
async function saveProduct() {
  const code = form.code.trim()
  if (form.isNew && code in (p.value[form.kind] || {})) { formError.value = `Ya existe el código ${code}.`; return }
  p.value.products ||= { boards: {}, hardware: {} }
  p.value.products[form.kind] ||= {}
  p.value.products[form.kind][code] = form.kind === 'boards'
    ? { name: form.name.trim(), thickness: form.thickness, w: form.w, h: form.h, type: form.type, color: form.color, grain: form.grain }
    : { name: form.name.trim(), unit: form.unit }
  p.value[form.kind][code] = form.price === '' || form.price == null ? '' : form.price
  await save()
  if (!error.value) drawer.value = false
}

const byCode = (a, b) => (Number(a) || 1e9) - (Number(b) || 1e9) || a.localeCompare(b)
function codesOf(kind) {
  const f = filter[kind].trim().toLowerCase()
  // También los productos sin precio (quedan ocultos para las cuentas hasta que tengan uno)
  const keys = [...new Set([...Object.keys(p.value?.[kind] || {}), ...Object.keys(p.value?.products?.[kind] || {})])]
  return (kind === 'boards' ? keys.sort(byCode) : keys.sort())
    .filter((c) => !f || c.toLowerCase().includes(f) || (labels.value[kind]?.[c] || '').toLowerCase().includes(f))
}
async function removeCode(kind, code, now = false) {
  if (!(await confirmDialog(`«${nameOf(kind, code) || code}» sale de tu lista${official.value ? ' y deja de ofrecerse a las cuentas' : ''}.`, { title: '¿Eliminar el producto?', danger: true, okLabel: 'Eliminar' }))) return
  delete p.value[kind][code]
  if (p.value.products?.[kind]) delete p.value.products[kind][code]
  dirty.value = true
  if (now) { await save(); drawer.value = false }
}

onMounted(async () => {
  try {
    const { data } = await axios.get(api.value, { headers: auth.authHeader })
    p.value = data.prices
    official.value = data.official_country || null
    partnerName.value = data.partner?.name || ''
    labels.value = data.labels || {}
    defaults.value = data.defaults || {}
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudieron cargar los precios.'
  }
})
async function save() {
  busy.value = true
  msg.value = ''
  error.value = ''
  try {
    const { data } = await axios.put(api.value, p.value, { headers: auth.authHeader })
    p.value = data.prices
    labels.value = data.labels || labels.value
    msg.value = official.value ? `Precios guardados. Las cuentas de ${countryName.value} los ven al abrir el editor.` : 'Precios guardados. Las cotizaciones se recalculan con estos.'
    dirty.value = false
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudieron guardar.'
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.k-add { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 20px 14px; padding: 12px; border-radius: 12px; background: var(--k-accent-soft); }
.k-prices { border-top: 1px solid var(--k-line); }
.k-price-row { display: flex; align-items: center; gap: 12px; padding: 8px 20px; border-top: 1px solid var(--k-line); }
.k-price-row:first-child { border-top: 0; }
.k-price-row:hover { background: #fcfbfa; }
.k-code { flex: none; min-width: 90px; padding: 3px 8px; border-radius: 8px; font-family: ui-monospace, monospace; font-size: 0.8rem; font-weight: 700; background: #f1efec; }
.k-price { width: 130px; text-align: right; }
.k-color { height: 42px; padding: 3px; }
@media (max-width: 640px) { .k-price-row { flex-wrap: wrap; padding: 10px 14px; } .k-price { flex: 1; } }
</style>
