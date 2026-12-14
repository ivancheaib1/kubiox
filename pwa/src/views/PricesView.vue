<!-- Materiales y precios de la cuenta (fuera de los proyectos). Se carga una vez y
     vale para todos: los precios los usa el presupuesto de cada proyecto (salvo
     el que se cambie a mano adentro de un proyecto) y los materiales por defecto
     se aplican a los proyectos nuevos. Se guarda solo, en el servidor. -->
<template>
  <div class="page">
    <AccountNav />
    <main class="wrap">
      <div class="head">
        <div>
          <h1>Materiales y precios</h1>
          <p v-if="lock" class="muted">En {{ lock.country_name }} las placas, tapacantos, canteado y herrajes los provee <b>{{ lock.name }}</b>, nuestro partner oficial: los precios los actualiza Kubiox y tus pedidos van a {{ lock.name }}. Solo se ofrece lo que tiene precio. Vos definís tu margen.</p>
          <p v-else class="muted">Cargalos una sola vez: todos tus proyectos presupuestan con estos precios. Si en un proyecto cambiás un precio, vale solo para ese proyecto.</p>
        </div>
        <div class="save-box">
          <span class="status" :class="status">{{ STATUS_TEXT[status] }}</span>
          <button class="btn primary" :disabled="status === 'saving'" @click="flushNow">💾 Guardar</button>
        </div>
      </div>

      <p v-if="!auth.isLoggedIn" class="msg">Ingresá desde el editor para configurar tus precios.
        <router-link to="/" class="link">Ir al editor</router-link></p>

      <template v-else>
        <section class="card">
          <h2>Presupuesto</h2>
          <div class="row">
            <label class="lab">Moneda
              <select class="inp" :value="d.currency" :disabled="!!lock" @change="save({ currency: $event.target.value })">
                <option v-for="c in ['Gs', 'USD', 'ARS', 'BRL', 'EUR']" :key="c" :value="c">{{ c }}</option>
              </select>
            </label>
            <label class="lab">Margen
              <select class="inp" :value="d.margin.mode" @change="save({ margin: { ...d.margin, mode: $event.target.value } })">
                <option value="factor">Factor (×)</option>
                <option value="percent">% sobre costo</option>
              </select>
            </label>
            <label v-if="d.margin.mode === 'factor'" class="lab">Factor ×
              <input class="inp" type="number" min="1" step="0.1" :value="d.margin.factor"
                @change="save({ margin: { ...d.margin, factor: +$event.target.value || 1 } })" />
            </label>
            <label v-else class="lab">%
              <input class="inp" type="number" min="0" step="5" :value="d.margin.percent"
                @change="save({ margin: { ...d.margin, percent: +$event.target.value || 0 } })" />
            </label>
            <div v-if="lock" class="lab">Servicio de canteado ({{ d.currency }}/m)
              <b class="ro">{{ edgingText }}</b>
            </div>
            <label v-else class="lab">Servicio de canteado ({{ d.currency }}/m)
              <input class="inp" type="number" min="0" :value="d.edging_per_m || ''"  placeholder="MAVEQ: 2000 (0.45) · 2600 (1mm) · 3000 (2mm)"
                @change="save({ edging_per_m: +$event.target.value || 0 })" />
            </label>
          </div>
          <p class="muted">Moneda y margen se copian a cada proyecto nuevo (después se pueden cambiar en ese proyecto).</p>
        </section>

        <section class="card">
          <h2>Materiales para muebles nuevos</h2>
          <div class="row">
            <label class="lab">Placa del cuerpo
              <select class="inp" :value="d.material_id" @change="save({ material_id: $event.target.value })">
                <option v-for="m in bodyBoards" :key="m.code" :value="m.code">{{ m.name }}</option>
              </select>
            </label>
            <label class="lab">Tapacanto (4 lados)
              <select class="inp" :value="d.banding_all?.canto_id || ''" @change="setCanto($event.target.value)">
                <option value="">Sin tapacanto</option>
                <option v-for="c in catalog.cantoChoices" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </label>
            <label class="lab">Fondo del mueble
              <select class="inp" :value="d.back_material_id || ''" @change="setBoard('back', $event.target.value)">
                <option value="">MDF Blanco 3mm</option>
                <option v-for="m in thinBoards" :key="m.code" :value="m.code">{{ m.name }}</option>
              </select>
            </label>
          </div>
          <p class="muted">Se aplican a los proyectos nuevos. Los proyectos que ya existen no cambian.
            Los fondos finos van clavados por fuera; el fondo de los cajones es siempre la placa del mueble, por dentro.</p>
        </section>

        <section class="card">
          <div class="sec-head">
            <h2>Placas <span class="muted">— precio por placa entera</span></h2>
            <button v-if="!lock" class="btn" @click="adding = adding === 'board' ? null : 'board'">+ Agregar placa</button>
          </div>
          <form v-if="adding === 'board'" class="add" @submit.prevent="addBoard">
            <input v-model="nb.name" class="inp" required placeholder="Nombre (ej. Melamina Roble)" />
            <input v-model.number="nb.thickness" class="inp sm" type="number" min="1" required placeholder="Espesor mm" />
            <input v-model.number="nb.board_w" class="inp sm" type="number" min="100" placeholder="Largo 2750" />
            <input v-model.number="nb.board_h" class="inp sm" type="number" min="100" placeholder="Ancho 1830" />
            <input v-model="nb.color" class="color" type="color" title="Color" />
            <input v-model.number="nb.price" class="inp sm" type="number" min="0" placeholder="Precio" />
            <button class="btn primary">Agregar</button>
          </form>
          <input v-model="filter.boards" class="inp filter" type="search" placeholder="Buscar placa…" />
          <PriceTable :readonly="!!lock" :rows="boardRows" :currency="d.currency" unit="placa" @set="(k, v, now) => setPrice('boards', k, v, now)" />
        </section>

        <section class="card">
          <div class="sec-head">
            <h2>Texturas de las placas <span class="muted">— foto de la placa y sentido de la veta</span></h2>
          </div>
          <p class="muted">Cargá una foto de la placa (melamina, madera…). Se ve en el 3D y en la foto renderizada, girada según la veta de cada pieza; si tiene veta, el plano de corte no gira esas piezas. Sin foto, la placa se ve de su color liso.</p>
          <input v-model="filter.tex" class="inp filter" type="search" placeholder="Buscar placa…" />
          <div class="tex-list">
            <BoardTexture v-for="m in textureBoards" :key="m.code" :code="m.code" />
          </div>
        </section>

        <section class="card">
          <div class="sec-head">
            <h2>Tapacantos <span class="muted">— precio por metro, según el espesor y el color</span></h2>
            <button v-if="!lock" class="btn" @click="adding = adding === 'canto' ? null : 'canto'">+ Agregar tapacanto</button>
          </div>
          <form v-if="adding === 'canto'" class="add" @submit.prevent="addCanto">
            <input v-model="nc.name" class="inp" required placeholder="Nombre (ej. PVC Roble 0.45mm)" />
            <input v-model.number="nc.thickness" class="inp sm" type="number" min="0.1" step="0.05" required placeholder="Espesor mm" />
            <input v-model="nc.color" class="color" type="color" title="Color" />
            <button class="btn primary">Agregar</button>
          </form>
          <PriceTable :readonly="!!lock" :rows="cantoRows" :currency="d.currency" unit="m" @set="(k, v, now) => setPrice('canto', k, v, now)" />
        </section>

        <section class="card">
          <div class="sec-head">
            <h2>Ferretería y accesorios <span class="muted">— precio por unidad</span></h2>
            <button v-if="!lock" class="btn" @click="adding = adding === 'hw' ? null : 'hw'">+ Agregar artículo</button>
          </div>
          <form v-if="adding === 'hw'" class="add" @submit.prevent="addHw">
            <input v-model="nh.name" class="inp" required placeholder="Nombre (ej. Bisagra cierre suave)" />
            <select v-model="nh.unit" class="inp sm">
              <option value="unidad">unidad</option>
              <option value="par">par</option>
              <option value="metro">metro</option>
              <option value="caja">caja</option>
            </select>
            <input v-model.number="nh.price" class="inp sm" type="number" min="0" placeholder="Precio" />
            <button class="btn primary">Agregar</button>
          </form>
          <input v-model="filter.hw" class="inp filter" type="search" placeholder="Buscar artículo…" />
          <PriceTable :readonly="!!lock" :rows="hwRows" :currency="d.currency" @set="(k, v, now) => setPrice('hardware', k, v, now)" />
          <p v-if="!lock" class="muted">Los artículos que calcula el diseño (bisagras, guías, tornillos, patas, rieles…) ya están en la lista. Lo que agregues acá queda para sumar a mano en cualquier proyecto.</p>
        </section>
      </template>
    </main>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import AccountNav from '../components/AccountNav.vue'
import PriceTable from '../components/PriceTable.vue'
import BoardTexture from '../components/ui/BoardTexture.vue'
import { useAuthStore } from '../stores/auth'
import { useCatalogStore } from '../stores/catalog'
import { HARDWARE_DEFS } from '../engine/BOM.js'
import { defaultBoardPrice, defaultCantoPrice, cantoTone, cantoRowName } from '../engine/maveqPrices.js'

const auth = useAuthStore()
const catalog = useCatalogStore()
const d = computed(() => catalog.defaults)
const adding = ref(null)
const filter = reactive({ boards: '', hw: '', tex: '' })
// Guardado: cada cambio entra a una cola y se manda solo después de una pausa
// corta (o al tocar Guardar / salir de la pantalla). Así no se pierde nada aunque
// no se salga del campo.
const status = ref('saved') // saved | pending | saving | offline
const STATUS_TEXT = { saved: '✓ Guardado', pending: 'Sin guardar…', saving: 'Guardando…', offline: 'Guardado en el dispositivo (se sube al volver la conexión)' }
let queued = null
let saveTimer = null

const nb = reactive({ name: '', thickness: 18, board_w: null, board_h: null, color: '#e8e2d6', price: null })
const nc = reactive({ name: '', thickness: 0.45, color: '#f5f5f0' })
const nh = reactive({ name: '', unit: 'unidad', price: null })

// Placas que se ofrecen: las de MAVEQ (MV-…), las propias y vidrio/espejo. Las
// genéricas de antes (Melamina Blanca 18mm…) ya no se listan; si una sigue elegida
// como placa por defecto, aparece igual para que el control la muestre.
// Con partner oficial (MAVEQ en Paraguay) solo lo que tiene precio en su lista.
const lock = computed(() => catalog.priceLock)
const edgingText = computed(() => Object.entries(d.value.edging_by_thickness || {}).sort((a, b) => a[0] - b[0]).map(([th, v]) => `${th}mm: ${Number(v).toLocaleString('es-PY')}`).join(' · ') || 'Sin precio')
const offered = (m, keep = []) => lock.value
  ? d.value.prices.boards[m.code] != null || keep.includes(m.code)
  : String(m.code).startsWith('MV-') || m.custom || m.type === 'vidrio' || m.type === 'espejo' || keep.includes(m.code)
const bodyBoards = computed(() => catalog.materials.filter((m) => (m.type === 'melamina' || m.type === 'mdf') && offered(m, [d.value.material_id])))
const thinBoards = computed(() =>
  catalog.materials.filter((m) => !['vidrio', 'espejo'].includes(m.type) && offered(m, [d.value.back_material_id]))
    .slice().sort((a, b) => (a.thickness_mm || 0) - (b.thickness_mm || 0))
)
const textureBoards = computed(() => bodyBoards.value.filter((m) => has(m.name, filter.tex)))
const has = (text, q) => !q || text.toLowerCase().includes(q.toLowerCase())

const boardRows = computed(() => catalog.materials
  .filter((m) => offered(m) && has(m.name, filter.boards))
  .map((m) => ({
    key: m.code,
    label: m.name,
    detail: `${m.board_w || 2750}×${m.board_h || 1830}${m.custom ? ' · propia' : ''}`,
    value: d.value.prices.boards[m.code],
    fallback: Number(m.price) || defaultBoardPrice(m.code, m) || null
  })))

// El presupuesto suma los tapacantos por espesor ("Tapacanto 2mm") y, en 0.45mm,
// también por tono ("Tapacanto blanco 0.45mm"); se listan los nombres que lo usan.
const cantoRows = computed(() => {
  const byTh = new Map()
  for (const c of catalog.cantoChoices) {
    // Blanco / maderado / negro tienen su propia fila (y precio de MAVEQ precargado).
    const tone = cantoTone(c.name, c.color)
    const key = cantoRowName(c.thickness, tone)
    if (!byTh.has(key)) byTh.set(key, { key, label: key, names: [], fallback: Number(c.price) || defaultCantoPrice(c.thickness, tone) || null })
    byTh.get(key).names.push(c.name)
  }
  return [...byTh.values()]
    .sort((a, b) => parseFloat(a.key.replace(/^\D+/, '')) - parseFloat(b.key.replace(/^\D+/, '')) || a.key.localeCompare(b.key))
    .map((r) => ({ ...r, detail: r.names.join(', '), value: d.value.prices.canto[r.key] ?? (lock.value ? d.value.prices.canto[`Tapacanto ${r.key.match(/[\d.]+mm$/)?.[0]}`] : undefined) }))
    .filter((r) => !lock.value || r.value != null)
})

const hwRows = computed(() => {
  const out = new Map()
  for (const def of Object.values(HARDWARE_DEFS)) {
    out.set(def.name, { key: def.name, label: def.name, detail: `por ${def.unit} · lo calcula el diseño`, fallback: null })
  }
  for (const h of catalog.hardware) {
    if (out.has(h.name)) { out.get(h.name).fallback = Number(h.price) || null; continue }
    out.set(h.name, { key: h.name, label: h.name, detail: `por ${h.unit || 'unidad'}${h.custom ? ' · propio' : ''}`, fallback: Number(h.price) || null })
  }
  return [...out.values()]
    .filter((r) => has(r.label, filter.hw) && (!lock.value || d.value.prices.hardware[r.key] != null))
    .map((r) => ({ ...r, value: d.value.prices.hardware[r.key] }))
})

function mergePatch(a, b) {
  const out = { ...a, ...b }
  if (a.prices || b.prices) {
    out.prices = {}
    for (const k of ['boards', 'canto', 'hardware']) out.prices[k] = { ...(a.prices?.[k] || {}), ...(b.prices?.[k] || {}) }
  }
  return out
}
function queue(patch, delay = 700) {
  catalog.previewDefaults(patch)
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
  const ok = await catalog.saveDefaults(patch)
  if (!queued) status.value = ok ? 'saved' : 'offline'
}
// Altas de placas/artículos: se guardan al toque.
function flash() { flushNow() }
function save(patch) {
  queue(patch, 150)
}
function setPrice(kind, key, value, now = false) {
  queue({ prices: { [kind]: { [key]: value === '' || value === null ? null : +value } } }, now ? 150 : 700)
}
function setCanto(id) {
  const c = catalog.cantos.find((x) => x.id === id)
  save({ banding_all: c ? { canto_id: c.id, thickness: c.thickness, color: c.color, name: c.name, profile: c.profile || 'flat' } : null })
}
function setBoard(prefix, code) {
  const m = catalog.materials.find((x) => x.code === code)
  save({ [`${prefix}_material_id`]: m ? m.code : null, [`${prefix}_thickness`]: m ? +(m.thickness_mm || 3) : null })
}
async function addBoard() {
  const m = await catalog.addMaterial({ ...nb, price: nb.price || 0 })
  if (nb.price) await save({ prices: { boards: { [m.code]: nb.price } } })
  Object.assign(nb, { name: '', price: null })
  adding.value = null
  flash()
}
async function addCanto() {
  await catalog.addCanto({ ...nc, profile: 'flat' })
  Object.assign(nc, { name: '' })
  adding.value = null
  flash()
}
async function addHw() {
  await catalog.addHardware({ name: nh.name, type: 'otro', unit: nh.unit, price: nh.price || 0 })
  if (nh.price) await save({ prices: { hardware: { [nh.name]: nh.price } } })
  Object.assign(nh, { name: '', price: null })
  adding.value = null
  flash()
}

onMounted(() => { if (auth.isLoggedIn) catalog.load() })
// Al salir de la pantalla (o cerrar la pestaña) se manda lo que haya quedado en cola.
onBeforeUnmount(flushNow)
const onUnload = () => { if (queued) flushNow() }
onMounted(() => window.addEventListener('beforeunload', onUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', onUnload))
</script>

<style scoped>
.page { min-height: 100%; background: var(--su-bg); color: var(--su-text); overflow-y: auto; height: 100%; }
.wrap { max-width: 1100px; margin: 0 auto; padding: 16px; padding-bottom: max(24px, env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 14px; }
.head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
h1 { font-size: 1.4rem; font-weight: 800; }
h2 { font-size: 1.05rem; font-weight: 800; }
h2 .muted { font-weight: 500; }
.muted { color: var(--su-text-dim); font-size: 0.85rem; }
.card { background: var(--su-panel); border: 1px solid var(--su-border); border-radius: var(--su-radius); padding: 16px; display: flex; flex-direction: column; gap: 12px; box-shadow: var(--su-shadow); min-width: 0; }
.row { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px; }
.lab { display: flex; flex-direction: column; gap: 4px; font-size: 0.82rem; color: var(--su-text-dim); }
.inp { width: 100%; padding: 9px 11px; border: 1px solid var(--su-border); border-radius: var(--su-radius); background: var(--su-panel); color: var(--su-text); font-size: 0.95rem; }
.inp.sm { max-width: 130px; }
.filter { max-width: 320px; }
.color { width: 44px; height: 40px; padding: 2px; border: 1px solid var(--su-border); border-radius: 8px; background: var(--su-panel); }
.sec-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.add { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px; border-radius: var(--su-radius); background: var(--su-panel-2); }
.add .inp:first-child { flex: 1 1 220px; }
.btn { min-height: 40px; padding: 8px 12px; border: 1px solid var(--su-border-strong); border-radius: 8px; background: var(--su-panel); color: var(--su-text); cursor: pointer; font-weight: 600; font-size: 0.85rem; }
.btn.primary { background: var(--su-accent); border-color: var(--su-accent); color: #fff; }
.msg { padding: 12px 14px; border-radius: var(--su-radius); background: var(--su-panel); border: 1px solid var(--su-border); }
.link { color: var(--su-accent); font-weight: 700; margin-left: 6px; }
.save-box { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
.status { font-size: 0.8rem; font-weight: 700; color: var(--su-ok); }
.status.pending, .status.saving { color: var(--su-text-dim); }
.status.offline { color: var(--su-danger); max-width: 220px; }
.tex-list { display: flex; flex-direction: column; border-top: 1px solid var(--su-border); }
.tex-list > * { border-bottom: 1px solid var(--su-border); }
.ro { display: block; padding: 8px 0; font-size: 0.9rem; }
</style>
