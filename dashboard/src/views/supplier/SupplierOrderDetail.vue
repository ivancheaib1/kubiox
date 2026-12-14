<!-- Detalle de un pedido para el proveedor: qué pide (piezas, placas, tapacanto y
     herrajes en desplegables, con medidas, cantidades y precios), la cotización
     automática con su lista de precios, marcar/desmarcar lo que no se corta o no se
     vende (sale del CSV y de la cotización), editar partidas y datos, eliminar el
     pedido, descargar los archivos y atenderlo (estado, cotización, nota). -->
<template>
  <SupplierLayout>
    <router-link :to="{ name: 'supplier-orders' }" class="mb-3 inline-flex items-center gap-1 text-sm font-semibold" style="color: var(--k-dim)"><KIcon name="chevronLeft" :size="16" />Pedidos</router-link>
    <p v-if="error" class="k-msg error"><KIcon name="alert" />{{ error }}</p>
    <div v-if="!o && !error" class="k-card k-empty"><KIcon name="cart" :size="32" />Cargando pedido…</div>
    <template v-if="o">
      <section class="k-card k-card-pad mb-4 flex flex-wrap items-center gap-4">
        <span class="k-list-ico" style="width: 54px; height: 54px; font-weight: 900; font-size: 1rem">#{{ o.number }}</span>
        <div class="min-w-[220px] flex-1">
          <h1 class="k-page-title" style="overflow-wrap: anywhere">{{ o.project_name }}</h1>
          <p class="text-sm" style="color: var(--k-dim)">{{ o.shop?.name }} · {{ dateText(o.created_at) }}{{ o.manual ? ' · cargado a mano' : '' }}</p>
          <ol v-if="o.status !== 'cancelado'" class="k-steps" :aria-label="`Estado: ${o.status_label}`">
            <li v-for="(st, i) in FLOW" :key="st" :class="{ done: i <= FLOW.indexOf(o.status) }" :title="statusOf(st).label"><span></span></li>
          </ol>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <span class="k-badge" :class="statusOf(o.status).tone"><KIcon :name="statusOf(o.status).icon" :size="12" />{{ o.status_label }}</span>
          <a v-if="phone" :href="`https://wa.me/${phone.replace(/\D/g, '')}`" target="_blank" rel="noopener" class="k-icon-btn ok" title="WhatsApp del taller" aria-label="WhatsApp"><KIcon name="whatsapp" /></a>
          <button class="k-icon-btn danger" title="Eliminar pedido" aria-label="Eliminar pedido" @click="remove"><KIcon name="trash" /></button>
          <button class="k-btn-ghost" @click="editing = !editing"><KIcon :name="editing ? 'x' : 'edit'" :size="16" />{{ editing ? 'Cerrar' : 'Editar datos' }}</button>
          <a href="#atender" class="k-btn-primary"><KIcon name="check" :size="16" />Atender</a>
        </div>
      </section>

      <section v-if="editing" class="k-card k-card-pad mb-4">
        <h2 class="k-sec mb-3"><KIcon name="edit" />Datos del pedido</h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <label><span class="k-label">Proyecto</span><input v-model="info.project_name" class="k-input" maxlength="255" /></label>
          <label v-if="o.manual"><span class="k-label">Cliente</span><input v-model="info.client_name" class="k-input" maxlength="255" /></label>
          <label><span class="k-label">Teléfono</span><input v-model="info.contact_phone" class="k-input" maxlength="50" /></label>
          <label><span class="k-label">Entrega</span>
            <select v-model="info.delivery" class="k-input"><option value="retiro">Retira en el local</option><option value="envio">Envío</option></select>
          </label>
          <label v-if="info.delivery === 'envio'" class="sm:col-span-2"><span class="k-label">Dirección</span><input v-model="info.delivery_address" class="k-input" maxlength="500" /></label>
          <label class="sm:col-span-2"><span class="k-label">Nota del taller</span><textarea v-model="info.note" rows="2" class="k-input" /></label>
        </div>
        <button class="k-btn-primary mt-3" :disabled="busy" @click="saveInfo"><KIcon name="check" :size="16" />Guardar datos</button>
      </section>

      <div class="grid gap-4 lg:grid-cols-3">
        <section class="k-card k-card-pad lg:col-span-2">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 class="k-sec"><KIcon name="money" />Cotización automática</h2>
            <span class="k-sub">{{ saving ? 'Guardando…' : 'Con tu lista de precios' }} ·
              <router-link :to="{ name: 'supplier-prices' }" class="k-link">editar precios</router-link></span>
          </div>
          <table class="w-full text-sm">
            <tbody>
              <tr><td class="py-1">Placas ({{ boardsCount }})</td><td class="text-right">{{ m(q.totals.boards) }}</td></tr>
              <tr><td class="py-1">Corte</td><td class="text-right">{{ m(q.totals.cut) }}</td></tr>
              <tr><td class="py-1">Tapacanto ({{ q.banding.meters }} m)</td><td class="text-right">{{ m(q.totals.banding) }}</td></tr>
              <tr v-if="q.totals.edging"><td class="py-1">Canteado ({{ q.edging.meters }} m)</td><td class="text-right">{{ m(q.totals.edging) }}</td></tr>
              <tr class="font-bold" style="border-top: 1px solid var(--k-line)"><td class="py-1">Total piezas</td><td class="text-right">{{ m(q.totals.pieces) }}</td></tr>
              <tr class="font-bold"><td class="py-1">Total herrajes</td><td class="text-right">{{ m(q.totals.hardware) }}</td></tr>
              <tr class="text-lg font-extrabold" style="border-top: 2px solid var(--k-text)"><td class="py-2">Total</td><td class="text-right">{{ m(q.totals.total) }}</td></tr>
            </tbody>
          </table>
          <p v-if="q.missing_prices.length" class="k-msg error mt-2" style="margin-bottom: 0"><KIcon name="alert" />Sin precio cargado: {{ q.missing_prices.join(', ') }} (se cotiza por espesor o en 0).</p>
          <button class="k-btn-primary mt-3" @click="useAutoQuote"><KIcon name="check" :size="16" />Usar {{ m(q.totals.total) }} como cotización</button>
        </section>

        <section class="k-card k-card-pad">
          <h2 class="k-sec mb-3"><KIcon name="client" />Cliente</h2>
          <p class="font-bold">{{ o.shop?.name }}</p>
          <p v-if="o.shop?.city" class="text-sm text-ink/60">{{ o.shop.city }}</p>
          <p v-if="o.shop?.ruc" class="text-sm text-ink/60">RUC {{ o.shop.ruc }}</p>
          <p v-if="o.shop?.email" class="mt-2 text-sm"><a :href="`mailto:${o.shop.email}`" class="k-link">{{ o.shop.email }}</a></p>
          <p v-if="phone" class="text-sm">
            <a :href="`https://wa.me/${phone.replace(/\D/g, '')}`" target="_blank" rel="noopener" class="k-link">WhatsApp {{ phone }}</a>
          </p>
          <p class="mt-3 text-sm"><b>Entrega:</b> {{ o.delivery === 'envio' ? `Envío a ${o.delivery_address}` : 'Retira en el local' }}</p>
          <p v-if="o.note" class="k-msg mt-3" style="margin-bottom: 0"><b>Nota:</b> {{ o.note }}</p>
          <img v-if="image" :src="image" alt="Dibujo del proyecto" class="mt-4 w-full rounded-xl" style="border: 1px solid var(--k-line)" loading="lazy" />
        </section>

        <section class="k-card k-card-pad lg:col-span-3">
          <details open>
            <summary class="k-sum"><KIcon name="layers" />Piezas — {{ activePieces }} de {{ items.pieces.length }} marcadas · {{ m(q.totals.pieces) }}</summary>
            <p class="k-sub mt-2">Desmarcá lo que no se corta: sale del CSV de Corte Certo y de la cotización. Las medidas y cantidades se pueden corregir.</p>
            <div class="mt-3 overflow-x-auto">
              <table class="w-full text-sm">
                <thead class="k-thead">
                  <tr><th class="py-1 pr-2"><input type="checkbox" :checked="allPieces" title="Todas" @change="markAll('pieces', $event.target.checked)" /></th>
                    <th class="pr-2 text-right">Cant.</th><th class="pr-2 text-right">Largo</th><th class="pr-2 text-right">Ancho</th><th class="pr-2 text-right">Esp.</th>
                    <th class="pr-2">Placa</th><th class="pr-2">Canto</th><th class="pr-2">Pieza</th><th class="pr-2">Mueble</th>
                    <th class="pr-2 text-right">Unit.</th><th class="pr-2 text-right">Subtotal</th><th></th></tr>
                </thead>
                <tbody>
                  <tr v-for="p in items.pieces" :key="p.id" class="k-row" :class="{ 'text-ink/30 line-through': p.excluded }">
                    <td class="py-1 pr-2"><input v-model="p.excluded" type="checkbox" :true-value="false" :false-value="true" @change="changed" /></td>
                    <td class="pr-2"><input v-model.number="p.qty" type="number" min="0" class="cell w-14" @change="changed" /></td>
                    <td class="pr-2"><input v-model.number="p.largo" type="number" min="0" step="0.1" class="cell w-20" @change="changed" /></td>
                    <td class="pr-2"><input v-model.number="p.ancho" type="number" min="0" step="0.1" class="cell w-20" @change="changed" /></td>
                    <td class="pr-2 text-right">{{ p.espesor }}</td>
                    <td class="pr-2"><input v-model="p.material" list="sup-boards" class="cell w-24 font-mono" :title="p.material_name" @change="pickBoard(p)" /></td>
                    <td class="pr-2 font-mono text-xs">{{ p.banding || '—' }}</td>
                    <td class="pr-2"><input v-model="p.piece" class="cell w-44" @change="changed" /></td>
                    <td class="pr-2 text-ink/60">{{ p.module }}</td>
                    <td class="pr-2 text-right whitespace-nowrap">{{ m(qp[p.id]?.unit_price) }}</td>
                    <td class="pr-2 text-right font-bold whitespace-nowrap">{{ m(qp[p.id]?.subtotal) }}</td>
                    <td><button class="k-icon-btn danger" title="Quitar pieza" aria-label="Quitar pieza" @click="drop('pieces', p.id)"><KIcon name="trash" :size="16" /></button></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <button class="k-btn-ghost k-btn-sm mt-2" @click="addPiece"><KIcon name="plus" :size="14" />Agregar pieza</button>
          </details>
        </section>

        <section class="k-card k-card-pad lg:col-span-3">
          <details open>
            <summary class="k-sum"><KIcon name="cube" />Placas y corte — {{ boardsCount }} placa(s) · {{ m(q.totals.boards + q.totals.cut) }}</summary>
            <div class="mt-3 overflow-x-auto">
              <table class="w-full text-sm">
                <thead class="k-thead">
                  <tr><th class="py-1 pr-2">Código</th><th class="pr-2">Placa</th><th class="pr-2 text-right">Esp.</th><th class="pr-2">Medida</th>
                    <th class="pr-2 text-right">m² piezas</th><th class="pr-2 text-right">Placas</th><th class="pr-2 text-right">Precio placa</th>
                    <th class="pr-2 text-right">Corte</th><th class="text-right">Subtotal</th></tr>
                </thead>
                <tbody>
                  <tr v-for="b in q.boards" :key="b.material" class="k-row">
                    <td class="py-1 pr-2 font-mono">{{ b.material }}</td><td class="pr-2">{{ b.name }}</td><td class="pr-2 text-right">{{ b.espesor }}</td>
                    <td class="pr-2">{{ b.size }}</td><td class="pr-2 text-right">{{ b.area_m2 }}</td><td class="pr-2 text-right font-bold">{{ b.boards }}</td>
                    <td class="pr-2 text-right" :class="{ 'text-accent-600': !b.has_price }">{{ m(b.unit_price) }}</td>
                    <td class="pr-2 text-right">{{ m(b.cut_cost) }}</td><td class="text-right font-bold">{{ m(b.subtotal) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </details>
        </section>

        <section class="k-card k-card-pad lg:col-span-3">
          <details>
            <summary class="k-sum"><KIcon name="tag" />Tapacanto y canteado — {{ q.banding.meters }} m · {{ m(q.totals.banding + (q.totals.edging || 0)) }}</summary>
            <p class="mt-2 text-sm">{{ q.banding.meters }} m de tapacanto (suma de los cantos de las piezas marcadas), a {{ m(q.banding.unit_price) }} el metro en promedio, según el espesor y el color de cada tapacanto.</p>
            <p v-if="q.edging?.subtotal" class="mt-1 text-sm">Servicio de canteado: {{ q.edging.meters }} m = {{ m(q.edging.subtotal) }} (según el espesor del tapacanto).</p>
          </details>
        </section>

        <section class="k-card k-card-pad lg:col-span-3">
          <details open>
            <summary class="k-sum"><KIcon name="settings" />Herrajes y materiales — {{ m(q.totals.hardware) }}</summary>
            <p class="k-sub mt-2">Desmarcá lo que el taller no te compra: sale de la lista de materiales y de la cotización.</p>
            <div class="mt-3 overflow-x-auto">
              <table class="w-full text-sm">
                <thead class="k-thead">
                  <tr><th class="py-1 pr-2"><input type="checkbox" :checked="allMaterials" title="Todos" @change="markAll('materials', $event.target.checked)" /></th>
                    <th class="pr-2">Tipo</th><th class="pr-2">Código</th><th class="pr-2">Descripción</th><th class="pr-2">Medida</th>
                    <th class="pr-2 text-right">Cant.</th><th class="pr-2">Unidad</th><th class="pr-2 text-right">Unit.</th><th class="pr-2 text-right">Subtotal</th><th></th></tr>
                </thead>
                <tbody>
                  <tr v-for="r in items.materials" :key="r.id" class="k-row" :class="{ 'text-ink/30 line-through': r.excluded }">
                    <td class="py-1 pr-2"><input v-model="r.excluded" type="checkbox" :true-value="false" :false-value="true" @change="changed" /></td>
                    <td class="pr-2">
                      <select v-model="r.tipo" class="cell" @change="changed"><option>Placa</option><option>Tapacanto</option><option>Ferretería</option></select>
                    </td>
                    <td class="pr-2"><input v-model="r.codigo" :list="r.tipo === 'Placa' ? 'sup-boards' : 'sup-hardware'" class="cell w-28 font-mono" @change="pickCode(r)" /></td>
                    <td class="pr-2"><input v-model="r.descripcion" class="cell w-56" @change="changed" /></td>
                    <td class="pr-2 text-ink/60">{{ r.medida }}</td>
                    <td class="pr-2"><input v-model.number="r.cantidad" type="number" min="0" step="0.01" class="cell w-20" @change="changed" /></td>
                    <td class="pr-2">{{ r.unidad }}</td>
                    <td class="pr-2 text-right whitespace-nowrap" :class="{ 'text-accent-600': qh[r.id] && !qh[r.id].has_price }">{{ qh[r.id] ? m(qh[r.id].unit_price) : '—' }}</td>
                    <td class="pr-2 text-right font-bold whitespace-nowrap">{{ qh[r.id] ? m(qh[r.id].subtotal) : '—' }}</td>
                    <td><button class="k-icon-btn danger" title="Quitar" aria-label="Quitar" @click="drop('materials', r.id)"><KIcon name="trash" :size="16" /></button></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <button class="k-btn-ghost k-btn-sm mt-2" @click="addMaterial"><KIcon name="plus" :size="14" />Agregar herraje o material</button>
          </details>
        </section>

        <section class="k-card k-card-pad lg:col-span-2">
          <h2 class="k-sec mb-3"><KIcon name="download" />Archivos</h2>
          <div class="k-export">
            <KIcon name="machine" :size="18" style="color: var(--k-accent)" />
            <select v-model="exportProfile" class="k-input min-w-0 flex-1" aria-label="Máquina o programa">
              <option v-for="p in exportProfiles" :key="p.id" :value="p.id">{{ p.name }}{{ p.preset ? '' : ' (propio)' }}</option>
            </select>
            <button class="k-btn-primary" :disabled="!exportProfile" @click="exportFor"><KIcon name="download" :size="16" />Exportar para la máquina</button>
            <router-link :to="{ name: 'supplier-machines' }" class="k-icon-btn" title="Configurar perfiles de exportación" aria-label="Configurar perfiles"><KIcon name="settings" /></router-link>
          </div>
          <div class="flex flex-wrap gap-2">
            <button class="k-btn-primary" @click="file('corte_certo', 'csv')"><KIcon name="download" :size="16" />CSV para Corte Certo</button>
            <button class="k-btn-ghost" @click="file('materiales', 'csv')"><KIcon name="file" :size="16" />Lista de materiales</button>
            <button v-if="o.has_csv" class="k-btn-ghost" @click="file('csv')"><KIcon name="machine" :size="16" />CSV de corte y mecanizado</button>
            <button v-if="o.has_pdf" class="k-btn-ghost" @click="file('pdf')"><KIcon name="file" :size="16" />PDF (planos y armado)</button>
          </div>
          <p class="k-sub mt-2">El CSV de Corte Certo y la lista de materiales salen con lo marcado y editado acá
            (ISO-8859-1, separador ";", tapacanto como ¨@L1 ¨@R1 ¨@T1 ¨@B1).</p>
          <p v-if="o.summary.cut" class="mt-1 text-xs text-ink/50">La app calculó las placas con refilado de {{ o.summary.cut.trim }} mm por borde y sierra de {{ o.summary.cut.kerf }} mm.</p>
        </section>

        <section class="k-card k-card-pad">
          <h2 class="k-sec mb-3"><KIcon name="history" />Historial</h2>
          <ol class="k-timeline">
            <li v-for="(h, i) in [...o.history].reverse()" :key="i">
              <span class="k-badge" :class="statusOf(h.status).tone"><KIcon :name="statusOf(h.status).icon" :size="12" />{{ statusOf(h.status).label }}</span>
              <span class="k-sub">{{ dateText(h.at) }} · {{ h.by }}</span>
            </li>
          </ol>
        </section>

        <section id="atender" class="k-card k-card-pad k-attend lg:col-span-3">
          <h2 class="k-sec mb-3"><KIcon name="check" />Atender el pedido</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="k-field">Estado
              <select v-model="form.status" class="k-input">
                <option v-for="s in ORDER_STATUSES" :key="s.id" :value="s.id">{{ s.label }}</option>
              </select>
            </label>
            <label><span class="k-label">Cotización ({{ o.currency }})</span>
              <input v-model="form.quote" type="number" min="0" step="1" class="k-input" placeholder="Monto total" />
            </label>
            <label class="sm:col-span-2"><span class="k-label">Nota para el taller{{ o.manual ? '' : ' (la ve y le llega por correo)' }}</span>
              <textarea v-model="form.note" rows="3" class="k-input" placeholder="Ej: entrega el jueves; falta canto gris, lo cambiamos por blanco" />
            </label>
          </div>
          <div class="mt-3 flex items-center gap-3">
            <button class="k-btn-primary" :disabled="busy" @click="save"><KIcon :name="o.manual ? 'check' : 'send'" :size="16" />{{ o.manual ? 'Guardar' : 'Guardar y avisar al taller' }}</button>
            <span v-if="msg" class="k-badge ok"><KIcon name="check" :size="12" />{{ msg }}</span>
          </div>
        </section>
      </div>
    </template>
    <datalist id="sup-boards"><option v-for="(label, c) in codes.boards" :key="c" :value="c">{{ label }}</option></datalist>
    <datalist id="sup-hardware"><option v-for="(label, c) in codes.hardware" :key="c" :value="c">{{ label }}</option></datalist>
  </SupplierLayout>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import axios from 'axios'
import { useRoute, useRouter } from 'vue-router'
import SupplierLayout from '../../layouts/SupplierLayout.vue'
import KIcon from '../../components/ui/KIcon.vue'
import { confirmDialog } from '../../components/ui/confirm.js'
import { useAuthStore } from '../../stores/auth'
import { ORDER_STATUSES, statusOf, dateText, money, downloadOrderFile } from '../../utils/orders'
import { cachedOrder, rememberOrder, forgetOrder } from '../../composables/useSupplierOrders'
import { useExportProfiles } from '../../composables/useExportProfiles'

const FLOW = ['enviado', 'recibido', 'cotizado', 'en_produccion', 'listo', 'entregado']
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const o = ref(cachedOrder(route.params.id))
const items = reactive({ pieces: [], materials: [] })
const error = ref('')
const msg = ref('')
const busy = ref(false)
const saving = ref(false)
const editing = ref(false)
const image = ref('')
const form = reactive({ status: '', quote: '', note: '' })
const info = reactive({ project_name: '', client_name: '', contact_phone: '', delivery: 'retiro', delivery_address: '', note: '' })
const phone = computed(() => o.value?.contact_phone || o.value?.shop?.phone || '')
const url = (p = '') => `/api/v1/supplier/orders/${route.params.id}${p}`
const EMPTY_Q = { totals: { boards: 0, cut: 0, banding: 0, edging: 0, pieces: 0, hardware: 0, total: 0 }, banding: { meters: 0, unit_price: 0 }, edging: { meters: 0, unit_price: 0, subtotal: 0 }, boards: [], pieces: [], hardware: [], missing_prices: [] }
const q = computed(() => o.value?.auto_quote || EMPTY_Q)
const qp = computed(() => Object.fromEntries(q.value.pieces.map((p) => [p.id, p])))
const qh = computed(() => Object.fromEntries(q.value.hardware.map((h) => [h.id, h])))
const boardsCount = computed(() => q.value.boards.reduce((t, b) => t + b.boards, 0))
const activePieces = computed(() => items.pieces.filter((p) => !p.excluded).length)
const allPieces = computed(() => items.pieces.length > 0 && items.pieces.every((p) => !p.excluded))
const allMaterials = computed(() => items.materials.length > 0 && items.materials.every((r) => !r.excluded))
const m = (v) => money(v ?? 0, o.value?.currency || 'Gs')
// Códigos precargados (placas MAVEQ, herrajes y los que agregó el proveedor)
const codes = computed(() => o.value?.codes || { boards: {}, hardware: {} })
const thicknessOf = (label) => Number((/(\d+(?:[.,]\d+)?)\s*mm/i.exec(label || '') || [])[1]?.replace(',', '.')) || null
function pickBoard(p) {
  p.material = (p.material || '').trim()
  const label = codes.value.boards[p.material]
  if (label) {
    p.material_name = label
    p.espesor = thicknessOf(label) || p.espesor
  }
  changed()
}
function pickCode(r) {
  r.codigo = (r.codigo || '').trim()
  const label = codes.value[r.tipo === 'Placa' ? 'boards' : 'hardware'][r.codigo]
  if (label) {
    r.descripcion = label
    if (r.tipo === 'Placa') r.espesor = thicknessOf(label) || r.espesor
  }
  changed()
}

function apply(data, { keepItems = false } = {}) {
  o.value = data
  rememberOrder(data)
  if (!keepItems) {
    items.pieces = JSON.parse(JSON.stringify(data.items?.pieces || []))
    items.materials = JSON.parse(JSON.stringify(data.items?.materials || []))
  }
}
function fill() {
  form.status = o.value.status
  form.quote = o.value.quote_amount ?? ''
  form.note = o.value.supplier_note || ''
  Object.assign(info, { project_name: o.value.project_name, client_name: o.value.shop?.name || '', contact_phone: o.value.contact_phone || '',
    delivery: o.value.delivery, delivery_address: o.value.delivery_address || '', note: o.value.note || '' })
}
let imageUrl = ''
onMounted(async () => {
  if (o.value) { apply(o.value); fill() } // lo último que se vio, al instante; después se actualiza
  try {
    apply((await axios.get(url(), { headers: auth.authHeader })).data)
    fill()
    if (o.value.files?.includes('imagen')) {
      const { data } = await axios.get(url('/files/imagen'), { headers: auth.authHeader, responseType: 'blob' })
      image.value = imageUrl = URL.createObjectURL(data)
    }
  } catch (e) {
    if (!o.value) error.value = e.response?.data?.detail || 'No se pudo abrir el pedido.'
  }
})
onBeforeUnmount(() => {
  if (imageUrl) URL.revokeObjectURL(imageUrl)
  if (timer) { clearTimeout(timer); saveItems() }
})

// Partidas: se guardan solas un instante después de cada cambio (y se recotiza).
let timer = null
function changed() {
  clearTimeout(timer)
  timer = setTimeout(saveItems, 500)
}
async function saveItems() {
  timer = null
  saving.value = true
  try {
    const { data } = await axios.put(url('/items'), { pieces: items.pieces, materials: items.materials }, { headers: auth.authHeader })
    apply(data, { keepItems: true })
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudieron guardar los cambios.'
  } finally {
    saving.value = false
  }
}
const nextId = (list, prefix) => `${prefix}${Math.max(0, ...list.map((x) => parseInt(String(x.id).replace(/\D/g, ''), 10) || 0)) + 1}`
function addPiece() {
  const last = items.pieces[items.pieces.length - 1]
  items.pieces.push({ id: nextId(items.pieces, 'p'), qty: 1, largo: 0, ancho: 0, espesor: last?.espesor || 18, material: last?.material || '',
    material_name: last?.material_name || '', banding: '', canto_m: 0, piece: 'PIEZA', module: '', excluded: false })
}
function addMaterial() {
  items.materials.push({ id: nextId(items.materials, 'm'), tipo: 'Ferretería', codigo: '', descripcion: '', espesor: '', medida: '', cantidad: 1, unidad: 'unidad', excluded: false })
}
function drop(kind, id) {
  items[kind] = items[kind].filter((x) => x.id !== id)
  changed()
}
function markAll(kind, on) {
  for (const x of items[kind]) x.excluded = !on
  changed()
}
function useAutoQuote() {
  form.quote = q.value.totals.total
  msg.value = 'Cotización cargada: revisala y guardá.'
}

const { profiles: exportProfiles, selected: exportProfile, download: downloadExport } = useExportProfiles()
const exportFor = () => downloadExport(o.value, exportProfile.value).catch((e) => { error.value = e.response?.data?.detail || 'No se pudo exportar.' })
const file = (kind, ext = kind) => downloadOrderFile(url(`/files/${kind}`), `pedido-${o.value.number}-${kind}.${ext}`, auth.authHeader)
async function patch(body, okMsg) {
  busy.value = true
  msg.value = ''
  try {
    apply((await axios.patch(url(), body, { headers: auth.authHeader })).data, { keepItems: true })
    fill()
    msg.value = okMsg
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo guardar.'
  } finally {
    busy.value = false
  }
}
const save = () => patch({ status: form.status, supplier_note: form.note, quote_amount: form.quote === '' ? null : Number(form.quote) },
  o.value.manual ? 'Guardado.' : 'Guardado. El taller recibe el aviso si cambió el estado.')
async function saveInfo() {
  const body = { ...info }
  if (!o.value.manual) delete body.client_name
  await patch(body, 'Datos guardados.')
  editing.value = false
}
async function remove() {
  if (!(await confirmDialog(`Se borra el pedido N° ${o.value.number} con sus archivos. No se puede deshacer.`, { title: '¿Eliminar el pedido?', danger: true }))) return
  try {
    await axios.delete(url(), { headers: auth.authHeader })
    forgetOrder(o.value.id)
    router.push({ name: 'supplier-orders' })
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo eliminar.'
  }
}
</script>

<style scoped>
.cell { border: 1px solid var(--k-line-strong); border-radius: 8px; padding: 4px 8px; background: var(--k-surface); }
.cell:focus { outline: none; border-color: var(--k-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--k-accent) 18%, transparent); }
td input[type='number'].cell { text-align: right; }
.k-sum { display: flex; align-items: center; gap: 8px; cursor: pointer; font-weight: 800; list-style: none; }
.k-sum::-webkit-details-marker { display: none; }
.k-sum::after { content: ''; margin-left: auto; width: 8px; height: 8px; border-right: 2px solid var(--k-faint); border-bottom: 2px solid var(--k-faint); transform: rotate(45deg); transition: transform 0.2s; }
details[open] > .k-sum::after { transform: rotate(-135deg); }
.k-sum :deep(.k-icon) { color: var(--k-accent); }
.k-thead th { padding: 8px 8px 8px 0; text-align: left; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--k-faint); border-bottom: 1px solid var(--k-line); }
.k-row td { padding: 4px 8px 4px 0; border-top: 1px solid var(--k-line); }
.k-row:hover td { background: #fcfbfa; }
.k-steps { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; max-width: 320px; margin: 10px 0 0; padding: 0; list-style: none; }
.k-steps li span { display: block; height: 5px; border-radius: 5px; background: #eee9e4; }
.k-steps li.done span { background: var(--k-accent); }
.k-timeline { display: grid; gap: 10px; margin: 0; padding: 0 0 0 14px; list-style: none; border-left: 2px solid var(--k-line); }
.k-timeline li { display: grid; gap: 2px; justify-items: start; }
.k-export { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; padding: 12px; border-radius: 12px; background: var(--k-accent-soft); }
.k-attend { border-top: 4px solid var(--k-accent); scroll-margin-top: 80px; }
</style>
