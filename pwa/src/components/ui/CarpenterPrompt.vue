<!-- "¿Ya tenés carpintero para fabricar tus muebles?": "No tengo carpintero" muestra la
     lista de carpinteros de Admin → Planes (cada uno con su WhatsApp) y el número
     general; o "Ya lo tengo". Dos formas:
     - banner: recuadro en Mis proyectos;
     - modal: al exportar, una vez por sesión (emite 'continue' para seguir exportando).
     "No volver a mostrar" lo apaga en este dispositivo (shouldAskCarpenter). -->
<template>
  <div v-if="mode === 'banner' && show" class="cb">
    <div class="cb-text">
      <b>¿Ya tenés carpintero para fabricar tus muebles?</b>
      <span>Si no, te conectamos con uno que recibe tu diseño, la lista de corte y el armado.</span>
    </div>
    <button class="cb-btn wa" @click="picking = !picking">No tengo carpintero</button>
    <button class="cb-btn" @click="hideForever">Ya tengo carpintero</button>
    <div v-if="picking" class="cb-pick"><CarpenterList :list="carpenters" :general="general" :email="email" :text="text" /></div>
  </div>

  <div v-else-if="mode === 'modal'" class="cm-overlay" @click.self="go">
    <div class="cm" role="dialog" aria-labelledby="cm-title">
      <h3 id="cm-title">¿Ya tenés carpintero para fabricar tus muebles?</h3>
      <p>Si todavía no tenés quién los fabrique, te conectamos con un carpintero que trabaja con Kubiox: le llega tu diseño con las medidas, la lista de corte y el armado.</p>
      <template v-if="picking">
        <p class="cm-sub">Elegí un carpintero y escribile por WhatsApp (el mensaje ya va armado):</p>
        <CarpenterList :list="carpenters" :general="general" :email="email" :text="text" />
      </template>
      <label class="cm-chk"><input v-model="never" type="checkbox" /> No volver a mostrar este mensaje</label>
      <div class="cm-acts">
        <button v-if="!picking" class="cb-btn wa" @click="picking = true">No tengo carpintero, solicitar</button>
        <button class="cb-btn primary" @click="go">{{ picking ? 'Seguir con la exportación' : 'Ya lo tengo, seguir' }}</button>
      </div>
    </div>
  </div>
</template>

<script>
const KEY = 'kubiox_carpenter_hide'
const SESSION = 'kubiox_carpenter_asked'
const get = (s, k) => { try { return s.getItem(k) } catch { return null } }
const set = (s, k) => { try { s.setItem(k, '1') } catch { /* sin storage */ } }
// Al exportar: preguntar solo si no lo apagó y todavía no se preguntó en esta sesión.
export function shouldAskCarpenter() {
  return get(localStorage, KEY) !== '1' && get(sessionStorage, SESSION) !== '1'
}
</script>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import CarpenterList from './CarpenterList.vue'
import { useProjectStore } from '../../stores/project'

const props = defineProps({ mode: { type: String, default: 'banner' } })
const emit = defineEmits(['continue'])
const show = ref(get(localStorage, KEY) !== '1')
const never = ref(false)
const picking = ref(false)
const carpenters = ref([])
const general = ref('')
const email = ref('')
const project = useProjectStore()
// Mensaje que llega al carpintero (con el nombre del proyecto si hay uno abierto).
const text = computed(() => {
  const name = props.mode === 'modal' ? project.current?.metadata?.name : ''
  return `Hola, te escribo desde Kubiox: quiero fabricar mis muebles${name ? ` (proyecto "${name}")` : ''}. Tengo el diseño con medidas, lista de corte y armado.`
})

onMounted(async () => {
  if (props.mode === 'banner' && !show.value) return
  try {
    const { data } = await axios.get('/api/v1/subscriptions/billing-settings')
    carpenters.value = Array.isArray(data.carpenters) ? data.carpenters : []
    general.value = data.carpenter_whatsapp || data.whatsapp_number || ''
    email.value = data.sales_email || ''
  } catch { /* sin conexión: la lista queda vacía y se ofrece el correo */ }
})
function hideForever() {
  show.value = false
  set(localStorage, KEY)
}
function go() {
  set(sessionStorage, SESSION)
  if (never.value) set(localStorage, KEY)
  emit('continue')
}
</script>

<style scoped>
.cb { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0 0 14px; padding: 12px 14px; border: 1px solid var(--su-border-strong); border-radius: 10px; background: var(--su-panel-2); color: var(--su-text); }
.cb-text { flex: 1 1 260px; display: flex; flex-direction: column; gap: 2px; font-size: 13px; }
.cb-text span { color: var(--su-text-dim); }
.cb-btn { display: inline-flex; align-items: center; justify-content: center; padding: 8px 13px; border: 1px solid var(--su-border-strong); border-radius: 7px; background: var(--su-panel); color: var(--su-text); font-size: 13px; font-weight: 600; text-decoration: none; cursor: pointer; }
.cb-btn.wa { background: #25d366; border-color: #25d366; color: #fff; }
.cb-btn.primary { background: var(--su-accent); border-color: var(--su-accent); color: var(--pro-on-accent, #fff); }
.cm-overlay { position: fixed; inset: 0; z-index: 88; display: flex; align-items: center; justify-content: center; padding: 12px; background: rgba(0, 0, 0, .45); }
.cm { width: min(480px, 96vw); display: flex; flex-direction: column; gap: 12px; padding: 20px; background: var(--su-panel); color: var(--su-text); border: 1px solid var(--su-border-strong); border-radius: 12px; box-shadow: var(--su-shadow-float); }
.cm h3 { margin: 0; font-size: 1.1rem; }
.cm p { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--su-text-dim); }
.cm .cm-sub { color: var(--su-text); font-weight: 600; }
.cb-pick { flex-basis: 100%; }
.cm-chk { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.cm-acts { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
</style>
