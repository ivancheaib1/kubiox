<!-- Diseñá con IA: arma un ambiente completo con sus medidas (cocina, dormitorio,
     placares, living, comedor, escritorio, lavadero o baño) con los módulos y los
     zócalos de la biblioteca
     (engine/RoomPlanner.js). Tres formas de pedirlo: el formulario, describirlo
     con palabras (Claude vía /api/v1/ai/design, que completa el formulario) o
     pegar una receta JSON hecha por otra IA. Solo en los planes que la incluyen. -->
<template>
  <div class="overlay" @click.self="$emit('close')">
    <div class="modal">
      <h3><span class="spark">✨</span> Diseñá con IA</h3>

      <div v-if="access && !access.allowed" class="upsell">
        <p class="up-title">Diseñá con IA está incluido en {{ upgradeNames }}.</p>
        <p class="muted">Armá cocinas, dormitorios, placares, living, comedor, escritorios, lavaderos y baños completos en segundos, con tus módulos y tus medidas.</p>
        <a class="btn primary" :href="`${dashboardOrigin}/me/plan`" target="_blank" rel="noopener">Subir de nivel</a>
      </div>

      <template v-else>
        <div class="types">
          <button v-for="t in ROOM_TYPES" :key="t.id" class="type" :class="{ on: spec.type === t.id }" @click="setType(t.id)">
            <span class="ico">{{ t.icon }}</span>{{ t.label }}
          </button>
        </div>

        <div class="tabs">
          <button :class="{ on: tab === 'ai' }" @click="tab = 'ai'">Describir con IA</button>
          <button :class="{ on: tab === 'form' }" @click="tab = 'form'">Opciones</button>
          <button :class="{ on: tab === 'json' }" @click="tab = 'json'">Receta (otras IA)</button>
        </div>

        <template v-if="tab === 'ai'">
          <p class="muted">Contá cómo es el ambiente y qué querés. La IA completa las opciones y después las podés ajustar.</p>
          <textarea v-model="prompt" rows="4" maxlength="2000" :placeholder="PLACEHOLDERS[spec.type]" />
          <p v-if="access && !access.enabled" class="note">La IA todavía no está activada. Mientras tanto podés usar <b>Opciones</b>.</p>
          <button class="btn primary" :disabled="!prompt.trim() || busy || (access && !access.enabled)" @click="askAI">
            {{ busy ? 'Pensando…' : 'Diseñar con IA' }}
          </button>
        </template>

        <template v-if="tab === 'form'">
          <div class="grid3">
            <label class="lab">Largo (mm)<input v-model.number="spec.room.length" type="number" min="1500" step="10" /></label>
            <label class="lab">Ancho (mm)<input v-model.number="spec.room.width" type="number" min="1500" step="10" /></label>
            <label class="lab">Alto (mm)<input v-model.number="spec.room.height" type="number" min="2100" step="10" /></label>
          </div>
          <p class="muted tiny">Largo = pared del fondo (la principal). Ancho = la otra medida del ambiente.</p>
          <div class="grid2">
            <label class="lab">Zócalo de los muebles
              <select :value="spec.plinth.type" @change="setPlinthType($event.target.value)">
                <option v-for="p in PLINTHS" :key="p.id" :value="p.id">{{ p.label }}</option>
              </select>
            </label>
            <label v-if="spec.plinth.type !== 'none'" class="lab">{{ spec.plinth.type === 'patas' ? 'Alto de las patas' : 'Alto del zócalo' }}
              <select v-model.number="spec.plinth.height"><option :value="100">10 cm</option><option :value="150">15 cm</option></select>
            </label>
          </div>

          <template v-if="spec.type === 'kitchen'">
            <div class="shapes">
              <button v-for="l in LAYOUTS" :key="l.id" class="shape" :class="{ on: spec.layout === l.id }" @click="spec.layout = l.id">
                <span class="ico">{{ l.icon }}</span>{{ l.label }}
              </button>
            </div>
            <div class="grid2">
              <label v-if="spec.layout === 'L'" class="lab">Pared lateral
                <select v-model="spec.corner_side"><option value="left">Izquierda</option><option value="right">Derecha</option></select>
              </label>
              <label class="lab">Cajoneros
                <select v-model="spec.drawers">
                  <option value="auto">Automático</option><option value="few">Pocos</option><option value="many">Muchos</option>
                  <option value="custom">Elegir cantidad y tipo</option>
                </select>
              </label>
              <label class="lab">Mesada
                <select v-model="spec.countertop"><option value="granite">Granito</option><option value="board">Placa</option></select>
              </label>
              <label class="lab">Heladera
                <select :value="spec.fridge.enabled ? spec.fridge.position : 'no'" @change="setFridge($event.target.value)">
                  <option value="end">Al final (derecha)</option><option value="start">Al principio (izquierda)</option><option value="no">Sin heladera</option>
                </select>
              </label>
            </div>
            <div v-if="spec.drawers === 'custom'" class="units">
              <label v-for="(u, k) in DRAWER_UNITS" :key="k" class="unit">
                <span>{{ u.label }}</span>
                <input v-model.number="spec.drawer_units[k]" type="number" min="0" max="20" step="1" />
              </label>
              <p class="muted tiny">Van primero bajo el anafe y al lado; el resto de los bajos lleva puertas.</p>
            </div>
            <div class="checks">
              <label><input v-model="spec.sink" type="checkbox" /> Pileta</label>
              <label><input type="checkbox" :checked="spec.cooktop === 'anafe'" @change="spec.cooktop = $event.target.checked ? 'anafe' : 'none'" /> Anafe</label>
              <label><input v-model="spec.uppers" type="checkbox" /> Alacenas</label>
              <label><input v-model="spec.tall_oven" type="checkbox" /> Torre de horno</label>
              <label><input v-model="spec.island.enabled" type="checkbox" /> Isla</label>
            </div>
            <div v-if="spec.island.enabled" class="sub">
              <div class="grid2">
                <label class="lab">Tamaño de la isla
                  <select v-model="spec.island.size"><option value="auto">El que entre</option><option value="small">Pequeña</option><option value="medium">Mediana</option><option value="large">Grande</option></select>
                </label>
                <label class="lab">Base
                  <select v-model="spec.island.base"><option value="cabinet">Mueble</option><option value="iron">Hierro</option><option value="waterfall">Cascada</option></select>
                </label>
              </div>
              <div class="checks">
                <label><input v-model="spec.island.cooktop" type="checkbox" /> Anafe en la isla</label>
                <label><input v-model="spec.island.seats" type="checkbox" /> Banquetas</label>
                <label><input v-model="spec.island.bar" type="checkbox" /> Doble altura</label>
                <label><input v-model="spec.island.rounded" type="checkbox" /> Redondeada</label>
              </div>
            </div>
          </template>

          <template v-else-if="spec.type === 'bedroom'">
            <div class="grid2">
              <label class="lab">Cama
                <select v-model="spec.bedroom.bed"><option value="single">1 plaza</option><option value="double">2 plazas</option><option value="queen">Queen</option><option value="king">King</option></select>
              </label>
              <label class="lab">Placard
                <select v-model="spec.bedroom.wardrobe"><option value="sliding">Corredizo</option><option value="hinged">Puertas batientes</option><option value="none">Sin placard</option></select>
              </label>
              <label v-if="spec.bedroom.wardrobe !== 'none'" class="lab">Pared del placard
                <select v-model="spec.bedroom.wardrobe_wall"><option value="left">Izquierda</option><option value="right">Derecha</option><option value="back">Fondo</option></select>
              </label>
              <label v-if="spec.bedroom.wardrobe !== 'none'" class="lab">Ancho del placard (mm, 0 = el que entre)
                <input v-model.number="spec.bedroom.wardrobe_width" type="number" min="0" step="10" />
              </label>
              <label v-if="spec.bedroom.desk" class="lab">Escritorio
                <select v-model="spec.bedroom.desk_type"><option value="simple">Simple</option><option value="drawers">Con cajonera</option></select>
              </label>
            </div>
            <div class="checks">
              <label><input v-model="spec.bedroom.nightstands" type="checkbox" /> Mesas de luz</label>
              <label><input v-model="spec.bedroom.dresser" type="checkbox" /> Cómoda</label>
              <label><input v-model="spec.bedroom.desk" type="checkbox" /> Escritorio</label>
              <label v-if="spec.bedroom.desk"><input v-model="spec.bedroom.shelves" type="checkbox" /> Estante sobre el escritorio</label>
              <label><input v-model="spec.bedroom.tv" type="checkbox" /> Rack con TV</label>
              <label><input v-model="spec.bedroom.shoe_rack" type="checkbox" /> Zapatero</label>
            </div>
          </template>

          <template v-else-if="spec.type === 'closet'">
            <div class="shapes three">
              <button v-for="l in CLOSET_LAYOUTS" :key="l.id" class="shape" :class="{ on: spec.closet.layout === l.id }" @click="spec.closet.layout = l.id">
                <span class="ico">{{ l.icon }}</span>{{ l.label }}
              </button>
            </div>
            <div class="grid2">
              <label class="lab">Puertas
                <select v-model="spec.closet.doors"><option value="sliding">Corredizas</option><option value="hinged">Batientes</option><option value="open">Sin puertas (vestidor abierto)</option></select>
              </label>
              <label class="lab">Alto
                <select v-model="spec.closet.height"><option value="standard">2,40 m</option><option value="ceiling">Hasta el techo</option></select>
              </label>
            </div>
            <div class="checks">
              <label><input v-model="spec.closet.drawers" type="checkbox" /> Cajonera</label>
              <label><input v-model="spec.closet.shoe_rack" type="checkbox" /> Zapatero</label>
              <label><input v-model="spec.closet.island" type="checkbox" /> Isla de cajones</label>
            </div>
          </template>

          <template v-else-if="spec.type === 'living'">
            <div class="grid2">
              <label class="lab">Sofá
                <select v-model="spec.living.sofa"><option value="3">3 cuerpos</option><option value="2">2 cuerpos</option><option value="none">Sin sofá</option></select>
              </label>
              <label v-if="spec.living.tv" class="lab">Ancho del rack (mm, 0 = automático)
                <input v-model.number="spec.living.rack_width" type="number" min="0" step="10" />
              </label>
              <label v-if="spec.living.tv" class="lab">Arriba de la TV
                <select :value="spec.living.wall_cabinets ? 'cabinets' : spec.living.floating_shelves ? 'shelves' : 'none'" @change="setLivingTop($event.target.value)">
                  <option value="none">Nada</option><option value="shelves">Estantes flotantes</option><option value="cabinets">Muebles colgantes</option>
                </select>
              </label>
            </div>
            <div class="checks">
              <label><input v-model="spec.living.tv" type="checkbox" /> Rack con TV</label>
              <label><input v-model="spec.living.shelves" type="checkbox" /> Bibliotecas</label>
              <label><input v-model="spec.living.glass_cabinet" type="checkbox" /> Vitrina</label>
              <label><input v-model="spec.living.bar" type="checkbox" /> Mueble bar</label>
              <label><input v-model="spec.living.desk" type="checkbox" /> Escritorio</label>
              <label><input v-model="spec.living.coffee_table" type="checkbox" /> Mesa ratona</label>
              <label><input v-model="spec.living.armchair" type="checkbox" /> Sillón</label>
            </div>
          </template>

          <template v-else-if="spec.type === 'dining'">
            <div class="grid2">
              <label class="lab">Lugares en la mesa
                <select v-model.number="spec.dining.seats" @change="spec.dining.seats !== 4 && (spec.dining.shape = 'rect')"><option :value="4">4</option><option :value="6">6</option><option :value="8">8</option><option :value="10">10</option></select>
              </label>
              <label v-if="spec.dining.seats === 4" class="lab">Forma de la mesa
                <select v-model="spec.dining.shape"><option value="rect">Rectangular</option><option value="square">Cuadrada</option></select>
              </label>
              <label class="lab">Patas de la mesa
                <select v-model="spec.dining.legs"><option value="wood">Madera</option><option value="iron">Caño cuadrado</option><option v-if="spec.dining.shape !== 'square'" value="round">Caño redondo</option></select>
              </label>
            </div>
            <div class="checks">
              <label><input v-model="spec.dining.sideboard" type="checkbox" /> Aparador</label>
              <label><input v-model="spec.dining.glass_cabinet" type="checkbox" /> Vitrina</label>
              <label><input v-model="spec.dining.bar" type="checkbox" /> Mueble bar</label>
            </div>
          </template>

          <template v-else-if="spec.type === 'office'">
            <div class="grid2">
              <label class="lab">Escritorio
                <select v-model="spec.office.desk"><option value="simple">Simple</option><option value="drawers">Con cajonera</option><option value="two_drawers">Con 2 cajones</option></select>
              </label>
              <label class="lab">Ancho del escritorio (mm)<input v-model.number="spec.office.desk_width" type="number" min="900" max="2400" step="10" /></label>
              <label class="lab">Bibliotecas
                <select v-model.number="spec.office.bookshelves"><option v-for="n in 5" :key="n" :value="n - 1">{{ n - 1 }}</option></select>
              </label>
            </div>
            <div class="checks">
              <label><input v-model="spec.office.drawer_unit" type="checkbox" /> Cajonera al lado</label>
              <label><input v-model="spec.office.floating_shelves" type="checkbox" /> Estantes arriba</label>
              <label><input v-model="spec.office.cabinet" type="checkbox" /> Mueble de archivo</label>
              <label><input v-model="spec.office.chair" type="checkbox" /> Silla</label>
            </div>
          </template>

          <template v-else-if="spec.type === 'laundry'">
            <div class="grid2">
              <label class="lab">Mesada
                <select v-model="spec.laundry.countertop"><option value="granite">Granito</option><option value="board">Placa</option></select>
              </label>
            </div>
            <div class="checks">
              <label><input v-model="spec.laundry.sink" type="checkbox" /> Pileta</label>
              <label><input v-model="spec.laundry.washer" type="checkbox" /> Lugar para lavarropas</label>
              <label><input v-model="spec.laundry.tower" type="checkbox" /> Torre escobero</label>
              <label><input v-model="spec.laundry.uppers" type="checkbox" /> Alacenas</label>
            </div>
          </template>

          <template v-else-if="spec.type === 'bathroom'">
            <div class="grid2">
              <label class="lab">Ancho del vanitory (mm)<input v-model.number="spec.bathroom.vanity_width" type="number" min="500" max="2000" step="10" /></label>
              <label class="lab">Bachas
                <select v-model.number="spec.bathroom.sinks"><option :value="1">1</option><option :value="2">2</option></select>
              </label>
              <label class="lab">Vanitory
                <select v-model="spec.bathroom.mount"><option value="floor">De piso</option><option value="wall">Colgado</option></select>
              </label>
            </div>
            <div class="checks">
              <label><input v-model="spec.bathroom.mirror_cabinet" type="checkbox" /> Botiquín</label>
              <label><input v-model="spec.bathroom.tower" type="checkbox" /> Columna</label>
            </div>
          </template>
        </template>

        <template v-if="tab === 'json'">
          <p class="muted">Pedile a ChatGPT, Gemini, Codex o Claude una receta con este formato y pegala acá.
            <a href="#" @click.prevent="copySchema">{{ copied ? '✓ Formato copiado' : 'Copiar formato para la IA' }}</a></p>
          <textarea v-model="jsonText" rows="7" class="mono" placeholder='{ "type": "bedroom", "room": { "length": 3600, "width": 3200 }, "bedroom": { "bed": "queen" } }' />
          <button class="btn" :disabled="!jsonText.trim()" @click="loadJSON">Usar esta receta</button>
        </template>

        <p v-if="notes" class="ai-notes">🤖 {{ notes }}</p>
        <p v-if="error" class="err">{{ error }}</p>

        <div v-if="plan" class="summary">
          <b>Se va a armar:</b> {{ summary }}
          <ul v-if="plan.warnings.length" class="warns"><li v-for="w in plan.warnings" :key="w">⚠ {{ w }}</li></ul>
        </div>

        <div class="acts">
          <button class="btn" @click="$emit('close')">Cancelar</button>
          <button class="btn magic" :disabled="!plan" @click="build">Armar {{ typeLabel.toLowerCase() }}</button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import axios from 'axios'
import { useProjectStore } from '../../stores/project'
import { useAuthStore } from '../../stores/auth'
import { planRoom, normalizeDesign, ROOM_TYPES } from '../../engine/RoomPlanner.js'
import { DRAWER_UNITS } from '../../engine/KitchenPlanner.js'

const props = defineProps({ access: { type: Object, default: null }, dashboardOrigin: { type: String, default: '' } })
const emit = defineEmits(['close'])
const project = useProjectStore()
const auth = useAuthStore()

const LAYOUTS = [
  { id: 'linear', label: 'Lineal', icon: '▬' }, { id: 'L', label: 'En L', icon: '▙' },
  { id: 'U', label: 'En U', icon: '⊔' }, { id: 'parallel', label: 'Paralela', icon: '〓' }
]
const PLINTHS = [
  { id: 'armado', label: 'Zócalo armado' }, { id: 'armado_sin_fondo', label: 'Zócalo armado sin fondo' },
  { id: 'frente', label: 'Zócalo solo frente' }, { id: 'patas', label: 'Patas regulables' }, { id: 'none', label: 'Sin zócalo' }
]
const CLOSET_LAYOUTS = [
  { id: 'linear', label: 'Una pared', icon: '▬' }, { id: 'L', label: 'En L', icon: '▙' }, { id: 'U', label: 'En U', icon: '⊔' }
]
const PLACEHOLDERS = {
  kitchen: 'Ej: Cocina en L de 3,60 × 3 m, heladera a la derecha, 2 cajoneros de 3 cajones y uno con cubertero, granito negro y una isla chica con 2 banquetas.',
  bedroom: 'Ej: Dormitorio de 3,50 × 3,20 con cama queen, placard corredizo en la pared izquierda, mesas de luz y escritorio.',
  closet: 'Ej: Vestidor en U de 2,40 × 2 m, sin puertas, con cajonera y zapatero.',
  living: 'Ej: Living de 4,50 × 3,80 con rack de TV de 1,80, bibliotecas a los costados, sofá de 3 cuerpos y mesa ratona.',
  dining: 'Ej: Comedor de 4 × 3,50 para 8 personas, mesa con patas de hierro y aparador con vitrina.',
  office: 'Ej: Oficina de 3 × 3 con escritorio de 1,60 con cajonera, dos bibliotecas y estantes arriba del escritorio.',
  laundry: 'Ej: Lavadero de 2,40 con pileta, lugar para el lavarropas, torre escobero y alacenas.',
  bathroom: 'Ej: Baño de 2 × 1,80 con vanitory colgado de 1,20 con dos bachas y botiquín.'
}

const env = project.current.environments?.[0]?.dimensions
const spec = reactive(normalizeDesign({ type: 'kitchen', ...(env ? { room: { length: env.length, width: env.width, height: env.height } } : {}) }))
const tab = ref(props.access && props.access.enabled === false ? 'form' : 'ai')
const prompt = ref('')
const jsonText = ref('')
const busy = ref(false)
const error = ref('')
const notes = ref('')
const copied = ref(false)

const upgradeNames = computed(() => (props.access?.upgrade_plans || []).map((p) => p.name).join(' o ') || 'los planes superiores')
const typeLabel = computed(() => ROOM_TYPES.find((t) => t.id === spec.type)?.label || 'Ambiente')
const plan = computed(() => {
  try { return planRoom(JSON.parse(JSON.stringify(spec))) } catch { return null }
})
const summary = computed(() => {
  const m = plan.value.modules
  const a = plan.value.accessories
  const count = (re) => m.filter((x) => re.test(x.template_id)).length
  const accCount = (re) => a.filter((x) => re.test(x.catalog_id)).length
  const parts = [
    `${spec.room.length} × ${spec.room.width} mm`,
    count(/^base_/) ? `${count(/^base_/)} bajos` : null,
    count(/^alto_/) ? `${count(/^alto_/)} alacenas` : null,
    count(/^placard/) ? `${count(/^placard/)} placard(s)` : null,
    count(/^biblioteca/) ? `${count(/^biblioteca/)} biblioteca(s)` : null,
    count(/^isla/) ? 'isla' : null,
    count(/^escritorio/) ? 'escritorio' : null,
    m.some((x) => x.name === 'Vanitory') ? 'vanitory' : null,
    count(/^mesa_(rect|cuad)/) ? 'mesa' : null,
    accCount(/^cama/) ? 'cama' : null,
    accCount(/^silla$/) ? `${accCount(/^silla$/)} sillas` : null,
    accCount(/^sofa/) ? 'sofá' : null,
    a.some((x) => x.catalog_id === 'heladera') ? 'heladera' : null
  ].filter(Boolean)
  const others = m.length - count(/^(base_|alto_|placard|biblioteca|isla|mesa_|escritorio)/) - count(/^(mesada|zocalo)_/)
  if (others > 0) parts.push(`${others} mueble(s) más`)
  parts.push(PLINTHS.find((p) => p.id === spec.plinth.type).label.toLowerCase() + (spec.plinth.height ? ` de ${spec.plinth.height / 10} cm` : ''))
  return parts.join(' · ')
})

function setType(t) {
  const room = { ...spec.room }
  const n = normalizeDesign({ type: t, room })
  for (const k of Object.keys(spec)) delete spec[k]
  Object.assign(spec, JSON.parse(JSON.stringify(n)))
  notes.value = ''
}
function setPlinthType(type) {
  spec.plinth = { type, height: type === 'none' ? 0 : spec.plinth.height || 100 }
}
function setLivingTop(v) {
  spec.living.wall_cabinets = v === 'cabinets'
  spec.living.floating_shelves = v === 'shelves'
}
function setFridge(v) {
  spec.fridge = v === 'no' ? { enabled: false, position: 'end' } : { enabled: true, position: v }
}
function applySpec(raw) {
  const n = normalizeDesign(raw)
  for (const k of Object.keys(spec)) delete spec[k]
  Object.assign(spec, JSON.parse(JSON.stringify(n)))
  notes.value = typeof raw.notes === 'string' ? raw.notes : ''
}

async function askAI() {
  error.value = ''
  busy.value = true
  try {
    const { data } = await axios.post('/api/v1/ai/design', { prompt: prompt.value, type: spec.type, room: { ...spec.room } },
      { headers: { Authorization: `Bearer ${auth.accessToken}` } })
    applySpec(data.spec)
    tab.value = 'form'
  } catch (e) {
    error.value = e.response?.data?.detail || 'No se pudo hablar con la IA.'
  } finally {
    busy.value = false
  }
}

function loadJSON() {
  error.value = ''
  try {
    const text = jsonText.value.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '')
    applySpec(JSON.parse(text))
    tab.value = 'form'
  } catch {
    error.value = 'La receta no es un JSON válido.'
  }
}

async function copySchema() {
  try {
    const { data } = await axios.get('/api/v1/ai/design-spec')
    await navigator.clipboard.writeText(`Devolvé SOLO un JSON con este formato (medidas en mm), para el software de muebles Kubiox:\n${JSON.stringify(data, null, 2)}`)
    copied.value = true
  } catch {
    error.value = 'No se pudo copiar el formato.'
  }
}

function build() {
  const hasStuff = project.modules.some((m) => !m.isWall) || project.accessories.length
  if (hasStuff && !confirm('Se reemplaza lo que hay en este proyecto por el ambiente nuevo. ¿Seguir?')) return
  project.applyKitchenPlan(plan.value)
  emit('close')
}
</script>

<style scoped>
.overlay { position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; background: rgba(0, 0, 0, .4); padding: 12px; }
.modal {
  width: min(640px, 96vw); max-height: 92vh; overflow-y: auto;
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 16px;
  box-shadow: var(--su-shadow-float); color: var(--su-text); padding: 20px;
  display: flex; flex-direction: column; gap: 12px;
}
h3 { font-size: 1.15rem; display: flex; align-items: center; gap: 8px; }
.spark { display: inline-flex; width: 30px; height: 30px; align-items: center; justify-content: center; border-radius: 9px; background: var(--ai-gradient); background-size: 300% 300%; animation: ai-flow 6s ease infinite; }
.muted { color: var(--su-text-dim); font-size: 0.82rem; margin: 0; }
.muted.tiny { font-size: 0.74rem; margin-top: -6px; }
.muted a { color: var(--su-accent); font-weight: 600; margin-left: 4px; }
.upsell { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; padding: 16px; border-radius: 12px; background: var(--su-panel-2); }
.up-title { font-weight: 700; margin: 0; }
.types { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.type { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 9px 4px; border: 1px solid var(--su-border); border-radius: 12px; background: var(--su-panel-2); color: var(--su-text); cursor: pointer; font-size: 0.74rem; font-weight: 600; text-align: center; }
.type .ico { font-size: 1.35rem; line-height: 1; }
.type.on { border-color: transparent; color: #fff; background: var(--ai-gradient); background-size: 300% 300%; animation: ai-flow 6s ease infinite; }
.tabs { display: flex; gap: 4px; padding: 3px; border-radius: 10px; background: var(--su-panel-2); }
.tabs button { flex: 1; height: 34px; border-radius: 8px; border: none; cursor: pointer; background: none; color: var(--su-text-dim); font-size: 0.8rem; font-weight: 600; }
.tabs button.on { background: var(--su-panel); color: var(--su-text); box-shadow: var(--su-shadow); }
textarea { width: 100%; padding: 10px; border: 1px solid var(--su-border); border-radius: var(--su-radius); background: var(--su-panel); color: var(--su-text); font-size: 0.9rem; resize: vertical; }
textarea.mono { font-family: ui-monospace, monospace; font-size: 0.78rem; }
.grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.grid2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
@media (max-width: 520px) { .grid3, .grid2 { grid-template-columns: 1fr; } }
.lab { display: flex; flex-direction: column; gap: 4px; font-size: 0.76rem; color: var(--su-text-dim); }
.lab input, .lab select { height: 36px; }
.shapes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.shapes.three { grid-template-columns: repeat(3, 1fr); }
.shape { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 4px; border: 1px solid var(--su-border); border-radius: var(--su-radius); background: var(--su-panel-2); color: var(--su-text); cursor: pointer; font-size: 0.78rem; font-weight: 600; }
.shape .ico { font-size: 1.3rem; line-height: 1; }
.shape.on { border-color: var(--su-accent); background: var(--su-accent-soft); }
.units { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px 10px; margin-top: 8px; }
.unit { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.82rem; }
.unit input { width: 64px; }
.units .tiny { grid-column: 1 / -1; margin: 0; }
@media (max-width: 520px) { .units { grid-template-columns: 1fr; } }
.checks { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 0.85rem; }
.checks label { display: flex; align-items: center; gap: 6px; }
.sub { padding: 10px; border-radius: var(--su-radius); background: var(--su-panel-2); display: flex; flex-direction: column; gap: 8px; }
.note { padding: 8px 10px; border-radius: var(--su-radius); background: var(--su-panel-2); font-size: 0.82rem; margin: 0; }
.ai-notes { margin: 0; padding: 10px 12px; border-radius: var(--su-radius); background: var(--su-accent-soft); font-size: 0.86rem; }
.err { color: var(--su-danger); font-size: 0.85rem; margin: 0; }
.summary { font-size: 0.85rem; padding: 10px 12px; border: 1px solid var(--su-border); border-radius: var(--su-radius); }
.warns { margin: 6px 0 0; padding-left: 18px; color: var(--su-text-dim); font-size: 0.8rem; }
.acts { display: flex; justify-content: flex-end; gap: 8px; }
.btn { display: inline-flex; align-items: center; min-height: 40px; padding: 8px 14px; border: 1px solid var(--su-border-strong); border-radius: 10px; background: var(--su-panel); color: var(--su-text); cursor: pointer; font-weight: 600; text-decoration: none; }
.btn.primary { background: var(--su-accent); border-color: var(--su-accent); color: #fff; }
.btn.magic { border: none; color: #fff; background: var(--ai-gradient); background-size: 300% 300%; animation: ai-flow 6s ease infinite; }
.btn:disabled { opacity: 0.45; cursor: default; }
</style>
