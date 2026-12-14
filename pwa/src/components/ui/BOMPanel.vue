<template>
  <div class="bom-panel">
    <div class="tabs">
      <button v-for="t in tabs" :key="t" :class="{ active: tab === t }" @click="tab = t">{{ t }}</button>
      <button v-if="!catalog.priceLock" :class="{ active: tab === 'Catálogo' }" @click="tab = 'Catálogo'">Catálogo</button>
      <span class="summary" v-if="tab !== 'Catálogo'">{{ filtered.length }} ítems</span>
    </div>

    <div class="bom-body">
      <div class="table-wrap" v-if="tab === 'Ferretería'">
        <form class="add-form" @submit.prevent="addToProject">
          <strong>+ Agregar a este proyecto:</strong>
          <select v-model="pickCode">
            <option value="" disabled>Elegí de tu catálogo…</option>
            <option v-for="h in catalog.hardwareChoices" :key="h.code" :value="h.code">
              {{ h.name }} ({{ TYPE_LABELS[h.type] || h.type || 'otro' }})
            </option>
          </select>
          <input v-model.number="pickQty" type="number" min="1" step="1" style="width:70px" title="Cantidad" />
          <button type="submit" :disabled="!pickCode">Agregar</button>
        </form>
        <p class="extras-hint" v-if="!catalog.hardware.length && !catalog.priceLock">
          Primero agregá ítems a tu catálogo en la pestaña "Catálogo" (bisagras, tiradores, luces, tornillos, tarugos…).
        </p>
        <div class="extras-list" v-if="project.current.extras.length">
          <div v-for="ex in project.current.extras" :key="ex.id" class="extra-row">
            <span class="extra-name">{{ ex.name }}</span>
            <input type="number" min="1" class="extra-qty" :value="ex.qty"
              @change="project.updateExtraQty(ex.id, +$event.target.value)" />
            <span class="muted">{{ ex.unit }}</span>
            <button class="extra-del" @click="project.removeExtra(ex.id)">×</button>
          </div>
        </div>
      </div>

      <div class="table-wrap" v-if="tab !== 'Catálogo'">
        <p class="excl-hint">
          Los ítems tachados no se van a pedir ni exportar (quedan igual en el diseño 3D) — tocá "Incluir" para volver a pedirlos.
        </p>
        <table>
          <thead>
            <tr><th>Código</th><th>Nombre</th><th>Descripción</th><th>Cant.</th><th>Unidad</th><th>Medidas</th><th>Tipo</th><th></th></tr>
          </thead>
          <tbody>
            <tr v-for="r in filtered" :key="r.code" :class="{ excluded: isExcluded(r.key) }">
              <td class="code">{{ r.code }}</td>
              <td>{{ r.name }}<span v-if="r.qty > 1" class="qty-note"> ({{ r.qty }} unidades)</span></td>
              <td class="muted">{{ r.description }}</td>
              <td>{{ r.qty }}</td>
              <td class="muted">{{ r.unit }}</td>
              <td class="muted">{{ r.dims }}</td>
              <td>{{ r.category }}</td>
              <td>
                <button class="excl-btn" @click="project.toggleBomExclusion(r.key)">
                  {{ isExcluded(r.key) ? 'Incluir' : 'No pedir' }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="table-wrap" v-else>
        <form class="add-form" @submit.prevent="addMaterial">
          <strong>+ Tablero propio:</strong>
          <input v-model="nm.name" required placeholder="Nombre (ej. Melamina Wengue)" />
          <input v-model.number="nm.thickness" type="number" step="0.5" min="3" title="Espesor mm" style="width:70px" />
          <input v-model="nm.color" type="color" title="Color" />
          <input v-model.number="nm.board_w" type="number" step="10" title="Ancho tablero" style="width:80px" />
          <input v-model.number="nm.board_h" type="number" step="10" title="Alto tablero" style="width:80px" />
          <input v-model.number="nm.price" type="number" min="0" placeholder="Precio" style="width:100px" />
          <button type="submit">Agregar</button>
        </form>

        <form class="add-form" @submit.prevent="addHardware">
          <strong>+ Ferretería propia:</strong>
          <input v-model="nh.name" required placeholder="Nombre (ej. Tira LED 5m cálida)" />
          <select v-model="nh.type">
            <option v-for="(label, key) in TYPE_LABELS" :key="key" :value="key">{{ label }}</option>
          </select>
          <select v-model="nh.unit">
            <option value="unidad">unidad</option>
            <option value="par">par</option>
            <option value="metro">metro</option>
            <option value="rollo">rollo</option>
            <option value="juego">juego</option>
          </select>
          <input v-model.number="nh.price" type="number" min="0" placeholder="Precio costo" style="width:110px" />
          <button type="submit">Agregar</button>
        </form>

        <table>
          <thead>
            <tr><th>Material / Tablero</th><th>Espesor</th><th>Color</th><th>Tablero (mm)</th><th>Precio costo</th><th></th></tr>
          </thead>
          <tbody>
            <tr v-for="m in catalog.materials" :key="m.code">
              <td>
                <input v-if="m.custom" class="edit-input" :value="m.name"
                  @change="catalog.updateMaterial(m.id, { name: $event.target.value })" />
                <template v-else>{{ m.name }}</template>
                <span v-if="m.custom" class="custom-tag">propio</span>
              </td>
              <td class="muted">
                <input v-if="m.custom" type="number" step="0.5" min="1" class="edit-input edit-num" :value="m.thickness_mm"
                  @change="catalog.updateMaterial(m.id, { thickness_mm: +$event.target.value })" />
                <template v-else>{{ m.thickness_mm }}mm</template>
              </td>
              <td>
                <input v-if="m.custom" type="color" class="edit-color" :value="m.color_hex || '#cccccc'"
                  @change="catalog.updateMaterial(m.id, { color_hex: $event.target.value })" />
                <span v-else class="swatch" :style="{ background: m.color_hex || '#ccc' }"></span>
              </td>
              <td class="muted">
                <template v-if="m.custom">
                  <input type="number" step="10" min="1" class="edit-input edit-num" :value="m.board_w"
                    @change="catalog.updateMaterial(m.id, { board_w: +$event.target.value })" />×<input
                    type="number" step="10" min="1" class="edit-input edit-num" :value="m.board_h"
                    @change="catalog.updateMaterial(m.id, { board_h: +$event.target.value })" />
                </template>
                <template v-else>{{ m.board_w || 2750 }}×{{ m.board_h || 1830 }}</template>
              </td>
              <td>
                <input type="number" min="0" class="price-input"
                  :value="pricing.boards?.[m.code] ?? m.price ?? 0"
                  @change="project.updatePricing({ boards: { [m.code]: +$event.target.value } })" />
              </td>
              <td class="actions-cell">
                <template v-if="m.custom || isAdmin">
                  <button v-if="!isPendingDelete('material', m.id)" class="row-del" title="Eliminar"
                    @click="askDelete('material', m.id)">🗑</button>
                  <span v-else class="confirm-del">
                    {{ deleteError || (m.custom ? '¿Eliminar?' : '¿Borrar para siempre? Afecta a todos los usuarios.') }}
                    <button class="mini-yes" @click="confirmDelete">Sí</button>
                    <button class="mini-no" @click="cancelDelete">No</button>
                  </span>
                </template>
              </td>
            </tr>
            <tr v-for="c in catalog.cantos" :key="c.id">
              <td>
                <input v-if="isCustomCanto(c)" class="edit-input" :value="c.name"
                  @change="catalog.updateCanto(c.id, { name: $event.target.value })" />
                <template v-else>{{ c.name }}</template>
                <span class="muted">(tapacanto)</span>
              </td>
              <td class="muted">
                <input v-if="isCustomCanto(c)" type="number" step="0.05" min="0.1" class="edit-input edit-num" :value="c.thickness"
                  @change="catalog.updateCanto(c.id, { thickness: +$event.target.value })" />
                <template v-else>{{ c.thickness }}mm</template>
              </td>
              <td>
                <input v-if="isCustomCanto(c)" type="color" class="edit-color" :value="c.color || '#cccccc'"
                  @change="catalog.updateCanto(c.id, { color: $event.target.value })" />
                <span v-else class="swatch" :style="{ background: c.color }"></span>
              </td>
              <td class="muted">por metro</td>
              <td>
                <input type="number" min="0" class="price-input"
                  :value="pricing.canto?.[c.name] ?? c.price ?? 0"
                  @change="project.updatePricing({ canto: { [c.name]: +$event.target.value } })" />
              </td>
              <td class="actions-cell">
                <template v-if="isCustomCanto(c)">
                  <button v-if="!isPendingDelete('canto', c.id)" class="row-del" title="Eliminar"
                    @click="askDelete('canto', c.id)">🗑</button>
                  <span v-else class="confirm-del">¿Eliminar?
                    <button class="mini-yes" @click="confirmDelete">Sí</button>
                    <button class="mini-no" @click="cancelDelete">No</button>
                  </span>
                </template>
              </td>
            </tr>
          </tbody>
        </table>

        <h4 class="hw-title">Ferretería del catálogo</h4>
        <table>
          <thead>
            <tr><th>Nombre</th><th>Tipo</th><th>Unidad</th><th>Precio costo</th><th></th></tr>
          </thead>
          <tbody>
            <tr v-for="h in catalog.hardware" :key="h.code">
              <td>
                <input v-if="h.custom" class="edit-input" :value="h.name"
                  @change="catalog.updateHardware(h.id, { name: $event.target.value })" />
                <template v-else>{{ h.name }}</template>
                <span v-if="h.custom" class="custom-tag">propio</span>
              </td>
              <td class="muted">
                <select v-if="h.custom" class="edit-input" :value="h.type"
                  @change="catalog.updateHardware(h.id, { type: $event.target.value })">
                  <option v-for="(label, key) in TYPE_LABELS" :key="key" :value="key">{{ label }}</option>
                </select>
                <template v-else>{{ TYPE_LABELS[h.type] || h.type || 'otro' }}</template>
              </td>
              <td class="muted">
                <select v-if="h.custom" class="edit-input" :value="h.unit || 'unidad'"
                  @change="catalog.updateHardware(h.id, { unit: $event.target.value })">
                  <option value="unidad">unidad</option>
                  <option value="par">par</option>
                  <option value="metro">metro</option>
                  <option value="rollo">rollo</option>
                  <option value="juego">juego</option>
                </select>
                <template v-else>{{ h.unit || 'unidad' }}</template>
              </td>
              <td>
                <input type="number" min="0" class="price-input"
                  :value="pricing.hardware?.[h.name] ?? h.price ?? 0"
                  @change="project.updatePricing({ hardware: { [h.name]: +$event.target.value } })" />
              </td>
              <td class="actions-cell">
                <template v-if="h.custom || isAdmin">
                  <button v-if="!isPendingDelete('hardware', h.id)" class="row-del" title="Eliminar"
                    @click="askDelete('hardware', h.id)">🗑</button>
                  <span v-else class="confirm-del">
                    {{ deleteError || (h.custom ? '¿Eliminar?' : '¿Borrar para siempre? Afecta a todos los usuarios.') }}
                    <button class="mini-yes" @click="confirmDelete">Sí</button>
                    <button class="mini-no" @click="cancelDelete">No</button>
                  </span>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
        <p v-if="!catalog.hardware.length" class="extras-hint">Todavía no hay ferretería en el catálogo.</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { generateBOM } from '../../engine/BOM.js'
import { useProjectStore } from '../../stores/project'
import { useCatalogStore } from '../../stores/catalog'
import { useAuthStore } from '../../stores/auth'

const project = useProjectStore()
const catalog = useCatalogStore()
const auth = useAuthStore()
const isAdmin = computed(() => auth.user?.role === 'admin')
const tabs = ['Todo', 'Corte', 'Ferretería', 'Canto']
const tab = ref('Todo')

const TYPE_LABELS = {
  bisagra: 'Bisagra', tirador: 'Tirador', guia: 'Guía', led: 'Iluminación',
  tornillo: 'Tornillo', tarugo: 'Tarugo', pata: 'Pata', escuadra: 'Escuadra', otro: 'Otro'
}

const pricing = computed(() => project.current.config.pricing || { boards: {}, canto: {}, hardware: {} })
const nm = ref({ name: '', thickness: 18, color: '#c8a165', board_w: 2750, board_h: 1830, price: 0 })
const nh = ref({ name: '', type: 'bisagra', unit: 'unidad', price: 0 })
const pickCode = ref('')
const pickQty = ref(1)

async function addMaterial() {
  await catalog.addMaterial({ ...nm.value })
  nm.value = { name: '', thickness: 18, color: '#c8a165', board_w: 2750, board_h: 1830, price: 0 }
}

async function addHardware() {
  await catalog.addHardware({ ...nh.value })
  nh.value = { name: '', type: 'bisagra', unit: 'unidad', price: 0 }
}

function addToProject() {
  const item = catalog.hardware.find((h) => h.code === pickCode.value)
  if (!item) return
  project.addExtra(item, pickQty.value)
  pickQty.value = 1
}

// Los tapacantos predefinidos (DEFAULT_CANTOS en catalog.js) tienen ids fijos
// como 'pvc-blanco-045'; los propios se guardan como 'canto-<timestamp>'.
const isCustomCanto = (c) => c.id.startsWith('canto-')

// Editar solo aplica a ítems propios (custom) — el catálogo base viene del
// backend y todavía no tiene edición ahí. Eliminar sí aplica a los dos: los
// propios se borran localmente, los del catálogo base piden el borrado
// físico al backend (admin-only, ver catalog.deleteMaterial/deleteHardware).
const pendingDelete = ref(null) // { type: 'material' | 'hardware' | 'canto', id }
const deleteError = ref('')
const isPendingDelete = (type, id) => pendingDelete.value?.type === type && pendingDelete.value?.id === id
function askDelete(type, id) {
  deleteError.value = ''
  pendingDelete.value = { type, id }
}
function cancelDelete() {
  pendingDelete.value = null
}
async function confirmDelete() {
  const del = pendingDelete.value
  if (!del) return
  try {
    if (del.type === 'material') await catalog.deleteMaterial(del.id)
    else if (del.type === 'hardware') await catalog.deleteHardware(del.id)
    else if (del.type === 'canto') await catalog.deleteCanto(del.id)
    pendingDelete.value = null
  } catch {
    deleteError.value = 'No se pudo eliminar — probá de nuevo.'
  }
}

const materialsByCode = computed(() =>
  Object.fromEntries(catalog.materials.map((m) => [m.code, m]))
)
// Acá se muestran TODAS las filas (incluidas las excluidas, tachadas) para
// poder volver a incluirlas — los paneles de corte/presupuesto/exportación
// sí filtran las excluidas antes de calcular totales o generar archivos.
const bom = computed(() => {
  project.rev // dependencia reactiva: regenerar al cambiar el proyecto
  // Piezas separadas (Separar pieza): se envuelven como módulo sintético de
  // solo lectura para que entren en la lista de materiales sin cambiar
  // generateBOM. structure.single evita que se les cuente ferretería
  // automática (bisagras/tornillos) como si siguieran armadas a un mueble.
  const modulesForBOM = project.bomModules
  return generateBOM(modulesForBOM, materialsByCode.value, project.current.extras, { excludedKeys: excludedKeys.value })
})
const excludedKeys = computed(() => project.current.config.excluded_bom_keys || [])
const isExcluded = (key) => excludedKeys.value.includes(key)
const filtered = computed(() =>
  tab.value === 'Todo' ? bom.value : bom.value.filter((r) => r.category === tab.value)
)
</script>

<style scoped>
.bom-panel { display: flex; flex-direction: column; height: 100%; background: var(--su-panel); color: var(--su-text); }
.tabs { display: flex; gap: 6px; align-items: center; padding: 8px 12px; border-bottom: 1px solid var(--su-border); flex-shrink: 0; }
.bom-body { flex: 1; min-height: 0; overflow-y: auto; }
.tabs button {
  padding: 6px 14px; min-height: var(--su-tap); border-radius: 6px; cursor: pointer;
  background: var(--su-panel); border: 1px solid var(--su-border); color: var(--su-text-dim); font-size: 0.75rem;
}
.tabs button.active { background: var(--su-accent); border-color: var(--su-accent); color: #fff; }
.summary { margin-left: auto; color: var(--su-text-faint); font-size: 0.72rem; }
.table-wrap { overflow: auto; }
table { width: 100%; border-collapse: collapse; font-size: 0.72rem; }
th {
  text-align: left; padding: 6px 10px; color: var(--su-text-dim); position: sticky; top: 0;
  background: var(--su-panel-2); text-transform: uppercase; font-size: 0.72rem;
}
td { padding: 5px 10px; color: var(--su-text); border-top: 1px solid var(--su-border); }
.code { color: var(--su-accent); font-family: monospace; }
.muted { color: var(--su-text-dim); }
.qty-note { color: var(--su-text-faint); }
.excl-hint { color: var(--su-text-dim); font-size: 0.68rem; padding: 6px 10px 0; }
tr.excluded td { opacity: 0.4; text-decoration: line-through; }
tr.excluded .excl-btn { text-decoration: none; opacity: 1; }
.excl-btn {
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px; color: var(--su-text);
  padding: 4px 10px; font-size: 0.7rem; cursor: pointer; white-space: nowrap;
}
.excl-btn:hover { border-color: var(--su-danger); color: var(--su-danger); }
tr.excluded .excl-btn:hover { border-color: var(--su-ok); color: var(--su-ok); }
.add-form { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; padding: 8px 10px; color: var(--su-text-dim); font-size: 0.75rem; }
.add-form input, .add-form select { background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px; color: var(--su-text); padding: 6px; font-size: 0.78rem; min-height: var(--su-tap); }
.add-form input:focus, .add-form select:focus { border-color: var(--su-accent); outline: none; }
.add-form input[type='color'] { width: 40px; padding: 2px; }
.add-form button { padding: 6px 12px; background: var(--su-accent); border: none; border-radius: 6px; color: #fff; cursor: pointer; font-size: 0.75rem; }
.add-form button:disabled { opacity: 0.5; cursor: not-allowed; }
.custom-tag { margin-left: 6px; background: var(--su-accent-soft); color: var(--su-accent); font-size: 0.6rem; padding: 1px 5px; border-radius: 4px; }
.swatch { display: inline-block; width: 20px; height: 20px; border-radius: 4px; border: 1px solid var(--su-border); }
.price-input { width: 100px; background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px; color: var(--su-text); padding: 5px; font-size: 0.75rem; min-height: var(--su-tap); }
.price-input:focus { border-color: var(--su-accent); outline: none; }
.hw-title { color: var(--su-text-dim); font-size: 0.75rem; padding: 10px 10px 0; }
.extras-hint { color: var(--su-text-dim); font-size: 0.72rem; padding: 4px 10px 8px; }
.extras-list { display: flex; flex-direction: column; gap: 4px; padding: 0 10px 10px; }
.extra-row {
  display: flex; align-items: center; gap: 8px; font-size: 0.75rem; color: var(--su-text);
  background: var(--su-panel-2); border: 1px solid var(--su-border); border-radius: 6px; padding: 5px 10px;
}
.extra-name { flex: 1; }
.extra-qty { width: 60px; background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px; color: var(--su-text); padding: 4px; font-size: 0.75rem; min-height: var(--su-tap); }
.extra-del { background: none; border: none; color: var(--su-danger); cursor: pointer; font-size: 1rem; }
.edit-input {
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px;
  color: var(--su-text); padding: 4px 6px; font-size: 0.72rem; min-height: var(--su-tap); width: 120px;
}
.edit-input:focus { border-color: var(--su-accent); outline: none; }
.edit-num { width: 56px; }
.edit-color { width: 32px; height: 26px; padding: 1px; border: 1px solid var(--su-border); border-radius: 4px; background: var(--su-panel); }
.actions-cell { white-space: nowrap; }
.row-del { background: none; border: none; color: var(--su-danger); cursor: pointer; font-size: 0.9rem; padding: 4px; }
.confirm-del { font-size: 0.68rem; color: var(--su-text-dim); white-space: nowrap; }
.mini-yes, .mini-no {
  border: none; border-radius: 4px; padding: 2px 7px; font-size: 0.68rem; cursor: pointer; margin-left: 4px;
}
.mini-yes { background: var(--su-danger); color: #fff; }
.mini-no { background: var(--su-panel-2); color: var(--su-text); border: 1px solid var(--su-border); }
</style>
