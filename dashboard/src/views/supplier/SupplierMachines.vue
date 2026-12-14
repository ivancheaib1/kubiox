<!-- Máquinas y exportación: perfiles para sacar la lista de cortes de cada pedido en
     el formato de cada máquina u optimizador (SCM Tecmatic, Corte Certo, Cut Rite,
     planilla…). Los perfiles base no se tocan: se copian y se ajustan las columnas,
     el separador, la codificación y cómo va el tapacanto. Vista previa en vivo. -->
<template>
  <SupplierLayout>
    <KPageHeader title="Máquinas y exportación" subtitle="La lista de cortes en el formato de tu máquina u optimizador" icon="download">
      <button class="k-btn-primary" @click="newProfile"><KIcon name="plus" :size="16" />Perfil nuevo</button>
    </KPageHeader>
    <p class="k-msg"><KIcon name="info" /><span>Cada pedido se descarga con el perfil que elijas (en el detalle del pedido y en Mecanización). Los perfiles base son un <b>punto de partida</b>: probá el archivo una vez en tu máquina y, si tu software pide otro orden o formato, copiá el perfil y ajustalo.</span></p>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>
    <p v-if="msg" class="k-msg ok"><KIcon name="check" />{{ msg }}</p>
    <div v-if="!profiles.length && !error" class="k-card k-empty"><KIcon name="download" :size="32" />Cargando…</div>

    <div class="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
      <article v-for="p in profiles" :key="p.id" class="k-card k-prof" :class="{ own: !p.preset }">
        <header class="flex items-start gap-3">
          <span class="k-list-ico" style="width: 42px; height: 42px"><KIcon :name="p.preset ? 'machine' : 'edit'" :size="20" /></span>
          <div class="min-w-0 flex-1">
            <p class="truncate font-extrabold">{{ p.name }}</p>
            <p class="k-sub truncate">{{ [p.brand, p.machine].filter(Boolean).join(' · ') || 'Perfil propio' }}</p>
          </div>
          <span class="k-badge" :class="p.preset ? '' : 'accent'">{{ p.preset ? 'Base' : 'Propio' }}</span>
        </header>
        <div class="mt-3 flex flex-wrap gap-1.5">
          <span class="k-badge">Separador {{ SEP_LABEL[p.sep] }}</span>
          <span class="k-badge">{{ p.encoding === 'latin-1' ? 'ISO-8859-1' : 'UTF-8' }}</span>
          <span class="k-badge">Decimal «{{ p.decimal }}»</span>
          <span class="k-badge">{{ p.columns.length }} columnas</span>
        </div>
        <p class="k-cols mt-3">{{ p.columns.map((c) => c.title).join(p.sep === '\t' ? ' ⇥ ' : ` ${p.sep} `) }}</p>
        <p v-if="p.note" class="k-sub mt-2 line-clamp-3">{{ p.note }}</p>
        <footer class="k-prof-foot">
          <button class="k-icon-btn" title="Vista previa" aria-label="Vista previa" @click="openEdit(p, true)"><KIcon name="eye" /></button>
          <span class="flex-1"></span>
          <button class="k-btn-ghost k-btn-sm" @click="duplicate(p)"><KIcon name="copy" :size="14" />{{ p.preset ? 'Copiar y ajustar' : 'Duplicar' }}</button>
          <template v-if="!p.preset">
            <button class="k-icon-btn" title="Editar" aria-label="Editar" @click="openEdit(p)"><KIcon name="edit" /></button>
            <button class="k-icon-btn danger" title="Eliminar" aria-label="Eliminar" @click="remove(p)"><KIcon name="trash" /></button>
          </template>
        </footer>
      </article>
    </div>

    <KDrawer v-model:open="drawer" :title="readOnly ? form.name : (form._new ? 'Perfil nuevo' : `Editar «${form.name}»`)" :subtitle="readOnly ? 'Perfil base: para cambiarlo, copialo' : 'La vista previa se actualiza sola'" icon="download" width="760px">
      <template v-if="!readOnly">
        <div class="grid gap-3 sm:grid-cols-3">
          <label class="k-field sm:col-span-3">Nombre<input v-model="form.name" class="k-input" maxlength="80" placeholder="Ej: Star 3.4 del taller central" /></label>
          <label class="k-field">Marca<input v-model="form.brand" class="k-input" maxlength="60" placeholder="SCM Tecmatic" /></label>
          <label class="k-field sm:col-span-2">Máquina / software<input v-model="form.machine" class="k-input" maxlength="80" placeholder="Seccionadora con optimizador" /></label>
          <label class="k-field">Separador<select v-model="form.sep" class="k-input"><option v-for="(l, v) in SEP_LABEL" :key="v" :value="v">{{ l }}</option></select></label>
          <label class="k-field">Codificación<select v-model="form.encoding" class="k-input"><option value="latin-1">ISO-8859-1 (Windows)</option><option value="utf-8">UTF-8</option><option value="utf-8-sig">UTF-8 con BOM (Excel)</option></select></label>
          <label class="k-field">Decimal<select v-model="form.decimal" class="k-input"><option value=",">Coma (720,5)</option><option value=".">Punto (720.5)</option></select></label>
          <label class="k-field sm:col-span-2">Tapacanto por lado<select v-model="form.edge" class="k-input"><option v-for="(l, v) in edgeModes" :key="v" :value="v">{{ l }}</option></select></label>
          <label class="k-field">Extensión<select v-model="form.ext" class="k-input"><option value="csv">.csv</option><option value="txt">.txt</option></select></label>
        </div>
        <label class="k-switch"><input v-model="form.header" type="checkbox" /><span></span>Primera fila con los títulos de las columnas</label>

        <div>
          <div class="mb-2 flex items-center justify-between"><p class="k-label" style="margin: 0">Columnas (en orden)</p><button class="k-btn-ghost k-btn-sm" @click="form.columns.push({ field: 'qty', title: 'Cantidad' })"><KIcon name="plus" :size="14" />Agregar columna</button></div>
          <ol class="grid gap-1.5">
            <li v-for="(c, i) in form.columns" :key="i" class="k-colrow">
              <span class="k-colrow-n">{{ i + 1 }}</span>
              <select v-model="c.field" class="k-input k-input-sm flex-1" aria-label="Dato" @change="c.title = c.title || fields[c.field]"><option v-for="(l, f) in fields" :key="f" :value="f">{{ l }}</option></select>
              <input v-model="c.title" class="k-input k-input-sm flex-1" placeholder="Título en el archivo" aria-label="Título" />
              <button class="k-icon-btn" :disabled="i === 0" aria-label="Subir" @click="move(i, -1)"><KIcon name="chevronDown" style="transform: rotate(180deg)" /></button>
              <button class="k-icon-btn" :disabled="i === form.columns.length - 1" aria-label="Bajar" @click="move(i, 1)"><KIcon name="chevronDown" /></button>
              <button class="k-icon-btn danger" aria-label="Quitar columna" @click="form.columns.splice(i, 1)"><KIcon name="x" /></button>
            </li>
          </ol>
        </div>
        <label class="k-field">Nota (para recordar cómo se importa)<textarea v-model="form.note" rows="2" class="k-input" maxlength="300"></textarea></label>
      </template>

      <section>
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p class="k-label" style="margin: 0">Vista previa</p>
          <select v-model="previewOrder" class="k-input k-input-sm" aria-label="Pedido de ejemplo">
            <option value="">Pedido de ejemplo</option>
            <option v-for="o in orders.slice(0, 30)" :key="o.id" :value="o.id">N° {{ o.number }} · {{ o.project_name }}</option>
          </select>
        </div>
        <div class="k-preview">
          <table v-if="preview.length">
            <tr v-for="(row, i) in preview" :key="i" :class="{ head: i === 0 && (readOnly ? form.header : form.header) }"><td v-for="(v, j) in row" :key="j">{{ v }}</td></tr>
          </table>
          <p v-else class="k-sub p-3">{{ previewError || 'Sin filas para mostrar.' }}</p>
        </div>
        <p class="k-sub mt-1">Archivo: separador {{ SEP_LABEL[form.sep] }}, {{ form.encoding === 'latin-1' ? 'ISO-8859-1' : 'UTF-8' }}. Las piezas desmarcadas en el pedido no salen.</p>
      </section>

      <template #footer>
        <button class="k-btn-ghost" @click="drawer = false">{{ readOnly ? 'Cerrar' : 'Cancelar' }}</button>
        <button v-if="readOnly" class="k-btn-primary" @click="duplicate(form)"><KIcon name="copy" :size="16" />Copiar y ajustar</button>
        <button v-else class="k-btn-primary" :disabled="busy || !form.name.trim() || !form.columns.length" @click="saveForm"><KIcon name="check" :size="16" />{{ busy ? 'Guardando…' : 'Guardar perfil' }}</button>
      </template>
    </KDrawer>
  </SupplierLayout>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import axios from 'axios'
import SupplierLayout from '../../layouts/SupplierLayout.vue'
import KPageHeader from '../../components/ui/KPageHeader.vue'
import KIcon from '../../components/ui/KIcon.vue'
import KDrawer from '../../components/ui/KDrawer.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'
import { useSupplierOrders } from '../../composables/useSupplierOrders'
import { resetExportProfiles } from '../../composables/useExportProfiles'

const SEP_LABEL = { ';': 'punto y coma (;)', ',': 'coma (,)', '\t': 'tabulación', '|': 'barra (|)' }
const auth = useAuthStore()
const H = () => ({ headers: auth.authHeader })
const profiles = ref([])
const fields = ref({})
const edgeModes = ref({})
const error = ref('')
const msg = ref('')
const busy = ref(false)
const drawer = ref(false)
const readOnly = ref(false)
const form = ref({ columns: [] })
const preview = ref([])
const previewError = ref('')
const previewOrder = ref('')
const { orders, load: loadOrders } = useSupplierOrders()
const custom = computed(() => profiles.value.filter((p) => !p.preset))
const errText = (e, fb) => { const d = e.response?.data?.detail; return (Array.isArray(d) ? d[0]?.msg : d) || fb }
const slug = (s) => String(s || 'perfil').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'perfil'
const clone = (p) => JSON.parse(JSON.stringify(p))

async function load() {
  try {
    const { data } = await axios.get('/api/v1/supplier/export-profiles', H())
    profiles.value = data.profiles
    fields.value = data.fields
    edgeModes.value = data.edge_modes
  } catch (e) {
    error.value = errText(e, 'No se pudieron cargar los perfiles.')
  }
}

function openEdit(p, view = false) {
  readOnly.value = view || p.preset
  form.value = { ...clone(p), _new: false, _origId: p.id }
  drawer.value = true
}
function newProfile() {
  readOnly.value = false
  form.value = { _new: true, id: '', name: 'Perfil nuevo', brand: '', machine: '', sep: ';', encoding: 'latin-1', decimal: ',', header: true, edge: 'binary', ext: 'csv', note: '',
    columns: [{ field: 'material', title: 'Material' }, { field: 'largo', title: 'Largo' }, { field: 'ancho', title: 'Ancho' }, { field: 'qty', title: 'Cantidad' }, { field: 'label', title: 'Descripcion' }] }
  drawer.value = true
}
function duplicate(p) {
  readOnly.value = false
  const c = clone(p)
  form.value = { ...c, _new: true, preset: false, id: '', name: p.preset ? `${p.name} (mío)` : `${p.name} (copia)` }
  drawer.value = true
}
function move(i, d) {
  const cols = form.value.columns
  const [x] = cols.splice(i, 1)
  cols.splice(i + d, 0, x)
}

async function saveAll(list, okText) {
  busy.value = true
  error.value = ''
  try {
    const { data } = await axios.put('/api/v1/supplier/export-profiles', { profiles: list }, H())
    profiles.value = data.profiles
    resetExportProfiles()
    msg.value = okText
    return true
  } catch (e) {
    error.value = errText(e, 'No se pudo guardar.')
    return false
  } finally {
    busy.value = false
  }
}
async function saveForm() {
  const f = clone(form.value)
  const others = custom.value.filter((p) => p.id !== f._origId)
  if (f._new) f.id = slug(f.name)
  delete f._new
  delete f._origId
  delete f.preset
  if (await saveAll([...others, f], `Perfil «${f.name}» guardado. Ya aparece al exportar los pedidos.`)) drawer.value = false
}
async function remove(p) {
  if (!(await confirmDialog(`Se borra el perfil «${p.name}».`, { title: '¿Eliminar el perfil?', danger: true }))) return
  await saveAll(custom.value.filter((x) => x.id !== p.id), `Perfil «${p.name}» eliminado.`)
}

// Vista previa en vivo (con un pedido real o uno de ejemplo).
let timer = null
async function refreshPreview() {
  if (!drawer.value || !form.value.columns?.length) { preview.value = []; return }
  try {
    const prof = clone(form.value)
    const { data } = await axios.post('/api/v1/supplier/export-preview', { profile: prof, order_id: previewOrder.value || null }, H())
    preview.value = data.rows
    previewError.value = ''
  } catch (e) {
    preview.value = []
    previewError.value = errText(e, 'No se pudo armar la vista previa.')
  }
}
watch([form, previewOrder, drawer], () => { clearTimeout(timer); timer = setTimeout(refreshPreview, 250) }, { deep: true })

onMounted(() => { load(); loadOrders() })
</script>

<style scoped>
.k-prof { display: flex; flex-direction: column; padding: 18px; transition: transform 0.2s, box-shadow 0.2s; }
.k-prof:hover { transform: translateY(-2px); box-shadow: 0 1px 2px rgba(26, 26, 26, 0.04), 0 18px 36px -18px rgba(26, 26, 26, 0.28); }
.k-prof.own { border-top: 4px solid var(--k-accent); }
.k-cols { margin: 0; padding: 8px 10px; border-radius: 10px; background: #faf8f6; font-family: ui-monospace, monospace; font-size: 0.75rem; color: var(--k-dim); overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.k-prof-foot { display: flex; align-items: center; gap: 4px; margin-top: auto; padding-top: 12px; }
.k-colrow { display: flex; align-items: center; gap: 6px; }
.k-colrow-n { flex: none; width: 24px; font-size: 0.75rem; font-weight: 800; color: var(--k-faint); text-align: right; }
.k-preview { max-height: 260px; overflow: auto; border-radius: 12px; border: 1px solid var(--k-line); background: #fff; }
.k-preview table { border-collapse: collapse; font-family: ui-monospace, monospace; font-size: 0.75rem; white-space: nowrap; }
.k-preview td { padding: 5px 10px; border-bottom: 1px solid var(--k-line); border-right: 1px solid var(--k-line); }
.k-preview tr.head td { font-weight: 800; background: var(--k-accent-soft); color: var(--k-accent-ink); position: sticky; top: 0; }
</style>
