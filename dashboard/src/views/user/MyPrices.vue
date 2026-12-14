<!-- Materiales y precios de la cuenta, desde el panel web (antes de abrir un
     proyecto). Es la misma configuración que la pantalla /precios del editor:
     los precios valen para el presupuesto de todos los proyectos (salvo el que
     se cambie a mano adentro de uno) y los materiales por defecto se aplican a
     los proyectos nuevos. Cada cambio se guarda solo (PATCH /catalog/mine/defaults). -->
<template>
  <UserLayout>
    <KPageHeader title="Materiales y precios" :subtitle="locked ? `Precios de ${locked.name}, partner oficial en ${locked.country_name}` : 'Todos tus proyectos presupuestan con estos precios'" icon="layers">
      <span class="k-badge" :class="status === 'saved' ? 'ok' : status === 'error' ? 'danger' : status === 'saving' ? 'warn' : ''"><KIcon :name="status === 'saved' ? 'check' : status === 'error' ? 'alert' : 'clock'" :size="12" />{{ STATUS_TEXT[status] }}</span>
      <button class="k-btn-primary" :disabled="status === 'saving'" @click="flushNow"><KIcon name="check" :size="16" />Guardar</button>
    </KPageHeader>
    <p v-if="locked" class="k-msg info"><KIcon name="info" /><span>En {{ locked.country_name }} las placas, tapacantos, canteado y herrajes los provee <b>{{ locked.name }}</b>, nuestro partner oficial: los precios los actualiza Kubiox y tus pedidos van a {{ locked.name }}. Solo se muestra lo que tiene precio cargado. Vos definís tu margen de venta.</span></p>
    <p v-else class="k-msg"><KIcon name="info" />Cargalos una sola vez. Si en un proyecto cambiás un precio, vale solo para ese proyecto. Lo mismo lo ves y editás en el editor 3D.</p>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>
    <div v-if="loading" class="k-card k-empty"><KIcon name="layers" :size="32" />Cargando…</div>

    <template v-else>
      <div class="mb-4 grid gap-4 xl:grid-cols-2">
        <section class="k-card k-card-pad grid content-start gap-4">
          <h2 class="k-sec"><KIcon name="price" />Presupuesto</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="k-field">Moneda
              <select class="k-input" :value="d.currency" :disabled="!!locked" @change="save({ currency: $event.target.value })"><option v-for="c in ['Gs', 'USD', 'ARS', 'BRL', 'EUR']" :key="c" :value="c">{{ c }}</option></select>
            </label>
            <label class="k-field">Margen
              <select class="k-input" :value="d.margin.mode" @change="save({ margin: { ...d.margin, mode: $event.target.value } })"><option value="factor">Factor (×)</option><option value="percent">% sobre costo</option></select>
            </label>
            <label v-if="d.margin.mode === 'factor'" class="k-field">Factor ×
              <input class="k-input" type="number" min="1" step="0.1" :value="d.margin.factor" @change="save({ margin: { ...d.margin, factor: +$event.target.value || 1 } })" />
            </label>
            <label v-else class="k-field">Porcentaje
              <input class="k-input" type="number" min="0" step="5" :value="d.margin.percent" @change="save({ margin: { ...d.margin, percent: +$event.target.value || 0 } })" />
            </label>
            <div v-if="locked" class="k-field">Canteado ({{ d.currency }}/m)
              <p class="k-ro">{{ edgingText }}</p>
            </div>
            <label v-else class="k-field">Canteado ({{ d.currency }}/m)
              <input class="k-input" type="number" min="0" placeholder="0" :value="d.edging_per_m || ''" @change="save({ edging_per_m: +$event.target.value || 0 })" />
            </label>
          </div>
          <p class="k-sub">Moneda y margen se copian a cada proyecto nuevo.</p>
        </section>

        <section class="k-card k-card-pad grid content-start gap-4">
          <h2 class="k-sec"><KIcon name="cube" />Materiales para muebles nuevos</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="k-field sm:col-span-2">Placa del cuerpo
              <select class="k-input" :value="d.material_id" @change="save({ material_id: $event.target.value })"><option v-for="m in bodyBoards" :key="m.code" :value="m.code">{{ m.name }}</option></select>
            </label>
            <label class="k-field">Tapacanto (4 lados)
              <select class="k-input" :value="d.banding_all?.canto_id || ''" @change="setCanto($event.target.value)"><option value="">Sin tapacanto</option><option v-for="c in cantos" :key="c.id" :value="c.id">{{ c.name }}</option></select>
            </label>
            <label class="k-field">Fondo del mueble
              <select class="k-input" :value="d.back_material_id || ''" @change="setBoard('back', $event.target.value)"><option value="">MDF Crudo 3mm</option><option v-for="m in thinBoards" :key="m.code" :value="m.code">{{ m.name }}</option></select>
            </label>
          </div>
          <p class="k-sub">Se aplican a los proyectos nuevos; los que ya existen no cambian. Los fondos finos van clavados por fuera.</p>
        </section>
      </div>

      <nav class="k-tabs">
        <button v-for="sec in sections" :key="sec.kind" class="k-tab" :class="{ on: secTab === sec.kind }" @click="secTab = sec.kind; adding = null">
          <KIcon :name="SEC_ICON[sec.kind]" :size="16" />{{ sec.title }}<span class="k-badge">{{ sec.rows.length }}</span>
        </button>
      </nav>

      <template v-for="sec in sections" :key="sec.kind">
        <section v-if="secTab === sec.kind" class="k-card">
          <div class="k-toolbar k-card-pad" style="margin: 0; padding-bottom: 12px">
            <p class="k-sub flex-1" style="font-size: 0.85rem">{{ sec.hint }}</p>
            <label v-if="sec.searchable" class="k-search"><KIcon name="search" :size="17" /><input v-model="filter[sec.kind]" class="k-input" type="search" placeholder="Buscar…" /></label>
            <button v-if="!locked" class="k-btn-ghost" :class="{ 'k-on': adding === sec.kind }" @click="adding = adding === sec.kind ? null : sec.kind"><KIcon :name="adding === sec.kind ? 'x' : 'plus'" :size="16" />{{ adding === sec.kind ? 'Cerrar' : sec.addLabel }}</button>
          </div>

          <form v-if="adding === 'boards' && sec.kind === 'boards'" class="k-add" @submit.prevent="addItem('materials', nb)">
            <input v-model="nb.name" class="k-input min-w-[200px] flex-1" required placeholder="Nombre (ej. Melamina Roble)" />
            <input v-model.number="nb.thickness_mm" class="k-input w-28" type="number" min="1" required placeholder="Espesor mm" />
            <input v-model.number="nb.board_w" class="k-input w-28" type="number" min="100" placeholder="Largo 2750" />
            <input v-model.number="nb.board_h" class="k-input w-28" type="number" min="100" placeholder="Ancho 1830" />
            <input v-model="nb.color_hex" class="k-color" type="color" title="Color" />
            <input v-model.number="nb.price" class="k-input w-32" type="number" min="0" placeholder="Precio" />
            <button class="k-btn-primary"><KIcon name="check" :size="16" />Agregar</button>
          </form>
          <form v-if="adding === 'canto' && sec.kind === 'canto'" class="k-add" @submit.prevent="addItem('cantos', nc)">
            <input v-model="nc.name" class="k-input min-w-[200px] flex-1" required placeholder="Nombre (ej. PVC Roble 0.45mm)" />
            <input v-model.number="nc.thickness" class="k-input w-28" type="number" min="0.1" step="0.05" required placeholder="Espesor mm" />
            <input v-model="nc.color" class="k-color" type="color" title="Color" />
            <button class="k-btn-primary"><KIcon name="check" :size="16" />Agregar</button>
          </form>
          <form v-if="adding === 'hardware' && sec.kind === 'hardware'" class="k-add" @submit.prevent="addItem('hardware', nh)">
            <input v-model="nh.name" class="k-input min-w-[200px] flex-1" required placeholder="Nombre (ej. Bisagra cierre suave)" />
            <select v-model="nh.unit" class="k-input w-32"><option value="unidad">unidad</option><option value="par">par</option><option value="metro">metro</option><option value="caja">caja</option></select>
            <input v-model.number="nh.price" class="k-input w-32" type="number" min="0" placeholder="Precio" />
            <button class="k-btn-primary"><KIcon name="check" :size="16" />Agregar</button>
          </form>

          <div class="k-prices">
            <div v-for="r in sec.rows" :key="r.key" class="k-price-row">
              <span class="k-list-ico"><KIcon :name="SEC_ICON[sec.kind]" :size="15" /></span>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-bold">{{ r.label }} <span v-if="r.own" class="k-badge accent">Propio</span></p>
                <p v-if="r.detail" class="k-sub truncate">{{ r.detail }}</p>
              </div>
              <span v-if="locked" class="k-price-ro">{{ fmtMoney(r.value) }} <small>{{ d.currency }}{{ r.unit ? `/${r.unit}` : '' }}</small></span>
              <span v-else class="k-price-input">
                <input type="number" min="0" inputmode="decimal" class="k-input" :class="{ set: r.value != null && r.value !== '' }" :aria-label="`Precio de ${r.label}`"
                  :value="r.value ?? ''" :placeholder="r.fallback ? String(r.fallback) : 'Sin precio'"
                  @input="setPrice(sec.kind, r.key, $event.target.value)" @change="setPrice(sec.kind, r.key, $event.target.value, true)" />
                <small>{{ d.currency }}{{ r.unit ? `/${r.unit}` : '' }}</small>
              </span>
              <button v-if="r.own" class="k-icon-btn danger" title="Eliminar" :aria-label="`Eliminar ${r.label}`" @click="removeOwn(r)"><KIcon name="trash" /></button>
              <span v-else class="k-icon-btn" style="visibility: hidden" aria-hidden="true"></span>
            </div>
            <div v-if="!sec.rows.length" class="k-empty"><KIcon :name="SEC_ICON[sec.kind]" :size="28" />{{ locked ? `Todavía no hay precios de ${locked.name} en esta lista.` : 'No hay ítems.' }}</div>
          </div>
          <p v-if="sec.note && !locked" class="k-sub k-card-pad" style="padding-top: 12px">{{ sec.note }}</p>
        </section>
      </template>
    </template>
  </UserLayout>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import axios from 'axios'
import UserLayout from '../../layouts/UserLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'

const auth = useAuthStore()
const H = () => ({ headers: auth.authHeader })

const BASE = {
  currency: 'Gs', margin: { mode: 'factor', factor: 2.5, percent: 100 }, edging_per_m: 0, material_id: 'MEL-BLA-18',
  banding_all: null, back_material_id: null, back_thickness: null, drawer_bottom_material_id: null, drawer_bottom_thickness: null,
  prices: { boards: {}, canto: {}, hardware: {} }
}
const normalize = (x = {}) => ({
  ...BASE, ...x,
  margin: { ...BASE.margin, ...(x.margin || {}) },
  prices: { boards: { ...(x.prices?.boards || {}) }, canto: { ...(x.prices?.canto || {}) }, hardware: { ...(x.prices?.hardware || {}) } }
})

const loading = ref(true)
const error = ref('')
// Guardado en cola: cada cambio se manda solo tras una pausa corta (o con Guardar
// / al salir de la página), así no se pierde nada aunque no se salga del campo.
const status = ref('saved') // saved | pending | saving | error
const STATUS_TEXT = { saved: '✓ Guardado', pending: 'Sin guardar…', saving: 'Guardando…', error: 'No se pudo guardar' }
let queued = null
let saveTimer = null
const adding = ref(null)
const filter = reactive({ boards: '', hardware: '' })
const d = ref(normalize())
const materials = ref([])
const hardware = ref([])
const builtin = ref({ cantos: [], hardware: [] })
const mine = ref({ materials: [], hardware: [], cantos: [] })

const nb = reactive({ name: '', thickness_mm: 18, board_w: null, board_h: null, color_hex: '#e8e2d6', price: null })
const nc = reactive({ name: '', thickness: 0.45, color: '#f5f5f0' })
const nh = reactive({ name: '', unit: 'unidad', price: null })

// Productos propios del partner oficial (placas y herrajes que creó en su panel).
const partnerItems = computed(() => d.value.partner_items || { materials: [], hardware: [] })
const withPartner = (base, extra) => { const codes = new Set(extra.map((x) => x.code)); return [...base.filter((x) => !codes.has(x.code)), ...extra] }
const allBoards = computed(() => withPartner([...materials.value, ...mine.value.materials], partnerItems.value.materials || []))
const cantos = computed(() => [...builtin.value.cantos, ...mine.value.cantos].filter((c) => !locked.value || priced('canto', cantoKey(c)) || c.id === d.value.banding_all?.canto_id))
// Placas que se ofrecen: las de MAVEQ (MV-…), las propias y vidrio/espejo (igual
// que en la app). Las genéricas de antes ya no se listan, salvo la que esté elegida.
// Con partner oficial (defaults.price_source) solo se ofrece lo que tiene precio en su lista.
const locked = computed(() => d.value.price_source || null)
const priced = (kind, key) => d.value.prices[kind]?.[key] != null
const fmtMoney = (v) => Number(v || 0).toLocaleString('es-PY')
const edgingText = computed(() => Object.entries(d.value.edging_by_thickness || {}).sort((a, b) => a[0] - b[0]).map(([th, v]) => `${th}mm: ${fmtMoney(v)}`).join(' · ') || 'Sin precio')
const cantoKey = (c) => { const tone = cantoTone(c.name, c.color); return tone ? `Tapacanto ${tone} ${c.thickness}mm` : `Tapacanto ${c.thickness}mm` }
const offered = (m, keep = []) => locked.value ? priced('boards', m.code) || keep.includes(m.code) : String(m.code).startsWith('MV-') || m.custom || m.type === 'vidrio' || m.type === 'espejo' || keep.includes(m.code)
const bodyBoards = computed(() => allBoards.value.filter((m) => (m.type === 'melamina' || m.type === 'mdf') && offered(m, [d.value.material_id])))
const thinBoards = computed(() => allBoards.value.filter((m) => !['vidrio', 'espejo'].includes(m.type) && offered(m, [d.value.back_material_id]))
  .slice().sort((a, b) => (a.thickness_mm || 0) - (b.thickness_mm || 0)))
const has = (t, q) => !q || t.toLowerCase().includes(q.toLowerCase())
// Tono de un tapacanto (mismo criterio que pwa/src/engine/maveqPrices.js) y su precio de MAVEQ.
const MAVEQ_CANTO = { 0.45: { blanco: 900, maderado: 2500 }, 1: { blanco: 2000, maderado: 4500, negro: 3500 }, 2: { blanco: 3500, maderado: 5000 } }
const WOOD = ['madera', 'roble', 'nogal', 'carvalho', 'peroba', 'dakota', 'noce', 'cedro', 'teca', 'haya', 'olmo', 'fresno', 'pino']
function cantoTone(name, color) {
  const n = String(name || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (WOOD.some((w) => n.includes(w))) return 'maderado'
  if (n.includes('blanc')) return 'blanco'
  if (n.includes('negr')) return 'negro'
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color || '')
  if (!m) return null
  const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16))
  if (Math.min(r, g, b) >= 225 && Math.max(r, g, b) - Math.min(r, g, b) <= 20) return 'blanco'
  if (Math.max(r, g, b) <= 50) return 'negro'
  if (r > g && g > b && r - b >= 40 && r >= 90) return 'maderado'
  return null
}

const SEC_ICON = { boards: 'layers', canto: 'tag', hardware: 'settings' }
const secTab = ref('boards')

async function removeOwn(r) {
  if (!(await confirmDialog(`Se borra «${r.label}» de tu catálogo.`, { title: '¿Eliminar el ítem?', danger: true }))) return
  try {
    await axios.delete(`/api/v1/catalog/mine/items/${r.own.kind}/${encodeURIComponent(r.own.id)}`, H())
    mine.value[r.own.kind] = mine.value[r.own.kind].filter((x) => x.id !== r.own.id)
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo eliminar.'
  }
}

const sections = computed(() => {
  const boardRows = allBoards.value.filter((m) => offered(m) && has(m.name, filter.boards)).map((m) => ({
    key: m.code, label: m.name, unit: 'placa',
    detail: `${m.board_w || 2750}×${m.board_h || 1830} mm`,
    value: d.value.prices.boards[m.code], fallback: Number(m.price) || null,
    own: m.custom && m.id ? { kind: 'materials', id: m.id } : null
  }))
  // Igual que la app (pwa/src/views/PricesView.vue): blanco / maderado / negro
  // tienen su propia fila ("Tapacanto blanco 0.45mm", con el precio de MAVEQ) y el
  // resto va por espesor ("Tapacanto 1mm").
  const byTh = new Map()
  for (const c of cantos.value) {
    const tone = cantoTone(c.name, c.color)
    const key = tone ? `Tapacanto ${tone} ${c.thickness}mm` : `Tapacanto ${c.thickness}mm`
    if (!byTh.has(key)) byTh.set(key, { key, label: key, names: [], unit: 'm', fallback: Number(c.price) || (tone && MAVEQ_CANTO[c.thickness]?.[tone]) || null })
    byTh.get(key).names.push(c.name)
  }
  const cantoRows = [...byTh.values()].filter((r) => !locked.value || priced('canto', r.key)).sort((a, b) => parseFloat(a.key.replace(/^\D+/, '')) - parseFloat(b.key.replace(/^\D+/, '')) || a.key.localeCompare(b.key))
    .map((r) => ({ ...r, detail: r.names.join(', '), value: d.value.prices.canto[r.key] }))
  const hw = new Map()
  for (const h of builtin.value.hardware) hw.set(h.name, { key: h.name, label: h.name, unit: h.unit, detail: 'Lo calcula el diseño', fallback: null })
  for (const h of [...hardware.value, ...mine.value.hardware, ...(partnerItems.value.hardware || [])]) {
    if (hw.has(h.name)) { hw.get(h.name).fallback = Number(h.price) || null; continue }
    hw.set(h.name, { key: h.name, label: h.name, unit: h.unit || 'unidad', detail: '', fallback: Number(h.price) || null, own: h.custom && h.id ? { kind: 'hardware', id: h.id } : null })
  }
  const hwRows = [...hw.values()].filter((r) => has(r.label, filter.hardware) && (!locked.value || priced('hardware', r.key))).map((r) => ({ ...r, value: d.value.prices.hardware[r.key] }))
  return [
    { kind: 'boards', title: 'Placas', hint: 'precio por placa entera', addLabel: 'Agregar placa', rows: boardRows, searchable: true },
    { kind: 'canto', title: 'Tapacantos', hint: 'precio por metro, según el espesor', addLabel: 'Agregar tapacanto', rows: cantoRows },
    {
      kind: 'hardware', title: 'Ferretería y accesorios', hint: 'precio por unidad', addLabel: 'Agregar artículo', rows: hwRows, searchable: true,
      note: 'Los artículos que calcula el diseño (bisagras, guías, tornillos, patas, rieles…) ya están en la lista. Lo que agregues queda para sumar a mano en cualquier proyecto.'
    }
  ]
})

function mergePatch(a, b) {
  const out = { ...a, ...b }
  if (a.prices || b.prices) {
    out.prices = {}
    for (const k of ['boards', 'canto', 'hardware']) out.prices[k] = { ...(a.prices?.[k] || {}), ...(b.prices?.[k] || {}) }
  }
  return out
}
// Lo escrito se ve al instante (si no, un redibujado devolvía el valor viejo).
function applyLocal(patch) {
  const next = normalize({ ...d.value, ...patch, prices: d.value.prices })
  for (const k of ['boards', 'canto', 'hardware']) {
    for (const [name, v] of Object.entries(patch.prices?.[k] || {})) {
      if (v === null || v === '' || Number.isNaN(v)) delete next.prices[k][name]
      else next.prices[k][name] = v
    }
  }
  d.value = next
}
function queue(patch, delay) {
  applyLocal(patch)
  queued = mergePatch(queued || {}, patch)
  status.value = 'pending'
  clearTimeout(saveTimer)
  saveTimer = setTimeout(flushNow, delay)
}
async function flushNow() {
  clearTimeout(saveTimer)
  if (!queued) { if (status.value === 'pending') status.value = 'saved'; return }
  const patch = queued
  queued = null
  status.value = 'saving'
  error.value = ''
  try {
    const { data } = await axios.patch('/api/v1/catalog/mine/defaults', patch, H())
    if (!queued) status.value = 'saved'
  } catch {
    queued = mergePatch(patch, queued || {}) // se reintenta con Guardar
    status.value = 'error'
    error.value = 'No se pudo guardar. Revisá la conexión y tocá Guardar.'
  }
}
function flash() { flushNow() }
// Los selects (moneda, margen, materiales) se guardan casi al toque; los precios tras una pausa.
const save = (patch) => queue(patch, 150)
const setPrice = (kind, key, value, now = false) => queue({ prices: { [kind]: { [key]: value === '' ? null : +value } } }, now ? 150 : 700)
function setCanto(id) {
  const c = cantos.value.find((x) => x.id === id)
  save({ banding_all: c ? { canto_id: c.id, thickness: c.thickness, color: c.color, name: c.name, profile: c.profile || 'flat' } : null })
}
function setBoard(prefix, code) {
  const m = allBoards.value.find((x) => x.code === code)
  save({ [`${prefix}_material_id`]: m ? m.code : null, [`${prefix}_thickness`]: m ? +(m.thickness_mm || 3) : null })
}
async function addItem(kind, form) {
  error.value = ''
  try {
    const { data } = await axios.post('/api/v1/catalog/mine/items', { kind, item: { ...form } }, H())
    mine.value[kind] = [...mine.value[kind], data]
    if (form.price) {
      const priceKind = kind === 'materials' ? 'boards' : kind === 'hardware' ? 'hardware' : null
      if (priceKind) await save({ prices: { [priceKind]: { [priceKind === 'boards' ? data.code : data.name]: form.price } } })
    }
    form.name = ''
    if ('price' in form) form.price = null
    adding.value = null
    flash()
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo agregar.'
  }
}

// Al salir de la página o cerrar la pestaña se manda lo que haya quedado en cola.
onBeforeRouteLeave(() => flushNow())
const onUnload = () => { if (queued) flushNow() }
onMounted(() => window.addEventListener('beforeunload', onUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', onUnload))

onMounted(async () => {
  try {
    const [mats, hw, bi, my] = await Promise.all([
      axios.get('/api/v1/catalog/materials'),
      axios.get('/api/v1/catalog/hardware'),
      axios.get('/api/v1/catalog/builtin'),
      axios.get('/api/v1/catalog/mine', H())
    ])
    materials.value = mats.data
    hardware.value = hw.data
    builtin.value = bi.data
    mine.value = { materials: my.data.materials || [], hardware: my.data.hardware || [], cantos: my.data.cantos || [] }
    d.value = normalize(my.data.defaults)
  } catch {
    error.value = 'No se pudieron cargar los materiales.'
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.k-add { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 20px 14px; padding: 12px; border-radius: 12px; background: var(--k-accent-soft); }
.k-color { width: 44px; height: 40px; padding: 2px; border-radius: 10px; border: 1px solid var(--k-line-strong); background: #fff; }
.k-prices { border-top: 1px solid var(--k-line); }
.k-price-row { display: flex; align-items: center; gap: 12px; padding: 10px 20px; border-top: 1px solid var(--k-line); }
.k-price-row:first-child { border-top: 0; }
.k-price-row:hover { background: #fcfbfa; }
.k-price-ro { width: 206px; text-align: right; font-weight: 800; font-variant-numeric: tabular-nums; }
.k-price-ro small { font-weight: 500; font-size: 0.72rem; color: var(--k-faint); }
.k-ro { margin: 0; padding: 9px 0; font-weight: 700; font-size: 0.9rem; }
.k-price-input { display: flex; align-items: center; gap: 6px; }
.k-price-input .k-input { width: 130px; text-align: right; }
.k-price-input .k-input.set { border-color: color-mix(in srgb, var(--k-ok) 50%, transparent); background: var(--k-ok-soft); font-weight: 700; }
.k-price-input small { width: 70px; font-size: 0.72rem; color: var(--k-faint); }
.k-on { border-color: var(--k-accent); color: var(--k-accent-ink); background: var(--k-accent-soft); }
@media (max-width: 640px) {
  .k-price-row { flex-wrap: wrap; padding: 10px 14px; }
  .k-price-row > .min-w-0 { flex-basis: calc(100% - 50px); }
  .k-price-input { margin-left: 44px; flex: 1; }
  .k-price-input .k-input { width: 100%; }
}
</style>
