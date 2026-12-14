<!-- "¿Ya tenés carpintero?" en el panel: pedir uno por WhatsApp o "Ya tengo" (no se
     vuelve a mostrar en este navegador; la misma marca usa el editor). -->
<template>
  <div v-if="show" class="mb-5 flex flex-wrap items-center gap-3 rounded-lg border border-ink/15 bg-paper px-4 py-3">
    <div class="min-w-0 flex-1">
      <p class="font-semibold">¿Ya tenés carpintero para fabricar tus muebles?</p>
      <p class="text-sm text-ink/60">Si no, te conectamos con uno que recibe tu diseño, la lista de corte y el armado.</p>
    </div>
    <a v-if="link" :href="link" target="_blank" rel="noopener" class="k-btn-primary" style="background:#25D366;border-color:#25D366">Pedir carpintero por WhatsApp</a>
    <button class="k-btn-ghost" @click="hide">Ya tengo carpintero</button>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { carpenterWhatsappLink } from '../utils/contact'

const KEY = 'kubiox_carpenter_hide'
const read = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
const show = ref(!read())
const link = ref('')
function hide() {
  show.value = false
  try { localStorage.setItem(KEY, '1') } catch { /* sin storage */ }
}
onMounted(async () => { if (show.value) link.value = await carpenterWhatsappLink() })
</script>
