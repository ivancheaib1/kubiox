<!-- Precios: los planes que el admin marcó "Mostrar en landing" (misma API y
     reglas que antes: "Más elegido" el marcado o el más barato con checkout;
     los de equipos, por consulta). -->
<template>
  <section id="planes" class="kx-section kx-plans" aria-labelledby="kx-plans-title">
    <div class="kx-wrap">
      <div class="kx-plans-head" data-reveal>
        <span class="kx-eyebrow"><i></i>Precios</span>
        <h2 id="kx-plans-title" class="kx-h2">elegí tu plan, <span class="kx-grad kx-it">empezá hoy</span></h2>
        <p class="kx-lead">Cambiá o cancelá cuando quieras. {{ availabilityText }}.</p>
      </div>

      <p v-if="error" class="kx-plans-error">{{ error }}</p>
      <div v-else-if="!plans.length" class="kx-plans-grid" aria-hidden="true">
        <div v-for="i in 3" :key="i" class="kx-plan kx-plan-skel"></div>
      </div>
      <div v-else class="kx-plans-grid">
        <article v-for="(p, i) in plans" :key="p.code" class="kx-plan" :class="{ featured: p.code === featuredCode, team: !p.checkout_enabled }"
          data-tilt="4" data-reveal :style="{ '--d': `${i * 0.08}s` }">
          <span v-if="p.code === featuredCode" class="kx-plan-badge">★ Más elegido</span>
          <span v-else class="kx-plan-badge none" aria-hidden="true">&nbsp;</span>
          <h3 class="kx-plan-name">{{ p.name }}</h3>
          <p v-if="priceText(p)" class="kx-plan-price is-text">
            <small class="kx-plan-from none">Desde</small><b>{{ priceText(p) }}</b>
          </p>
          <p v-else class="kx-plan-price">
            <small class="kx-plan-from" :class="{ none: p.checkout_enabled }">Desde</small>${{ p.price_usd }}<span>/mes</span>
          </p>
          <p class="kx-plan-gs" :class="{ none: priceText(p) }">≈ Gs. {{ Number(p.price_gs).toLocaleString('es-PY') }}</p>
          <p class="kx-plan-desc">{{ p.description }}</p>
          <ul class="kx-plan-feats">
            <li v-for="f in p.features" :key="f">{{ f }}</li>
          </ul>
          <router-link v-if="p.checkout_enabled" :to="{ name: 'register' }" class="kx-btn" :class="p.code === featuredCode ? 'kx-btn-primary' : 'kx-btn-ghost'">Empezar</router-link>
          <a v-else :href="planContact(p, contact).href" class="kx-btn kx-btn-ghost" :class="`is-${planContact(p, contact).channel}`"
            :target="planContact(p, contact).external ? '_blank' : null" :rel="planContact(p, contact).external ? 'noopener' : null">{{ planContact(p, contact).label }}</a>
        </article>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import { fetchContactSettings, planContact } from '../../../utils/contact.js'

const plans = ref([])
const error = ref('')
const availabilityText = ref('Disponible solo para Paraguay')
const contact = ref({})
// Plan por consulta con texto propio en lugar del precio (ej. «A medida»).
const priceText = (p) => (!p.checkout_enabled && (p.price_text || '').trim()) || ''
const featuredCode = computed(() => {
  const explicit = plans.value.find((p) => p.featured)
  if (explicit) return explicit.code
  const buyable = plans.value.filter((p) => p.checkout_enabled)
  if (!buyable.length) return null
  return buyable.reduce((a, b) => (Number(b.price_usd) < Number(a.price_usd) ? b : a)).code
})
onMounted(async () => {
  try {
    const { data } = await axios.get('/api/v1/subscriptions/plans', { headers: { 'Cache-Control': 'no-cache' } })
    plans.value = data.filter((p) => p.show_on_landing)
  } catch {
    error.value = 'No se pudieron cargar los planes. Reintentá en unos segundos.'
  }
  const data = await fetchContactSettings()
  contact.value = data
  if (data.availability_text) availabilityText.value = data.availability_text
})
</script>

<style scoped>
.kx-plans { background: var(--kx-bg-2); border-top: 1px solid var(--kx-line); }
.kx-plans-head { display: grid; gap: 18px; justify-items: center; text-align: center; max-width: 820px; margin: 0 auto clamp(30px, 5vw, 56px); }
.kx-plans-error { text-align: center; color: #ff8a73; }
.kx-plans-grid { display: grid; gap: 18px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr)); align-items: stretch; }
.kx-plan {
  position: relative; display: flex; flex-direction: column; gap: 10px; padding: clamp(24px, 3vw, 34px); border-radius: var(--kx-radius);
  background: rgba(255, 255, 255, 0.04); border: 1px solid var(--kx-line);
}
.kx-plan.featured { background: linear-gradient(170deg, rgba(241, 91, 40, 0.22), rgba(255, 255, 255, 0.03) 55%); border-color: rgba(241, 91, 40, 0.7); box-shadow: 0 30px 80px -30px rgba(241, 91, 40, 0.55); }
.kx-plan.team { background: linear-gradient(170deg, #2a1b14, #191310); }
.kx-plan-skel { min-height: 420px; animation: kx-shimmer 1.4s ease-in-out infinite; }
@keyframes kx-shimmer { 50% { opacity: 0.45; } }
.kx-plan-badge { align-self: flex-start; padding: 6px 12px; border-radius: 999px; font-size: 0.76rem; font-weight: 800; letter-spacing: 0.04em; color: #fff; background: var(--kx-grad); }
.kx-plan-badge.ghost { background: transparent; border: 1px solid rgba(255, 255, 255, 0.3); }
.kx-plan-name { margin: 6px 0 0; font-size: 1.6rem; font-weight: 900; letter-spacing: -0.03em; }
.kx-plan-price { margin: 0; font-size: clamp(3rem, 6vw, 4.2rem); font-weight: 900; letter-spacing: -0.05em; line-height: 1; }
.kx-plan-price { white-space: nowrap; }
/* "Desde" va en su propia línea arriba del número en TODAS las tarjetas (oculto si no
   aplica): así el número no salta de renglón y queda a la misma altura en todas. */
.kx-plan-price .kx-plan-from { display: block; margin-bottom: 6px; font-size: 1rem; font-weight: 700; color: var(--kx-dim); letter-spacing: 0; line-height: 1.2; }
.kx-plan-price .kx-plan-from.none { visibility: hidden; }
.kx-plan-price span { font-size: 1rem; font-weight: 600; color: var(--kx-dim); letter-spacing: 0; }
.kx-plan-gs { margin: 0; color: var(--kx-faint); font-size: 0.9rem; }
.kx-plan-gs.none { visibility: hidden; }
/* Texto en lugar del precio: más chico que el número, alineado abajo como él. */
.kx-plan-price.is-text { white-space: normal; }
.kx-plan-price.is-text b { font-size: clamp(2rem, 4vw, 2.6rem); font-weight: 900; letter-spacing: -0.03em; line-height: 1.1; min-height: 1.6em; display: flex; align-items: flex-end; }
.kx-plan-desc { margin: 4px 0 0; color: var(--kx-dim); line-height: 1.5; }
.kx-plan-feats { list-style: none; margin: 8px 0 18px; padding: 0; display: grid; gap: 10px; }
.kx-plan-feats li { position: relative; padding-left: 28px; line-height: 1.4; }
.kx-plan-feats li::before {
  content: '✓'; position: absolute; left: 0; top: 0.05em; width: 19px; height: 19px; border-radius: 50%;
  display: grid; place-items: center; font-size: 11px; font-weight: 900; color: #fff; background: var(--kx-grad);
}
.kx-plan .kx-btn { margin-top: auto; width: 100%; }
.kx-plan-badge.none { visibility: hidden; }
/* Todas las tarjetas comparten las filas (etiqueta, nombre, precio, Gs., bajada,
   lista, botón): cada texto queda a la misma altura aunque cambie el largo. */
@supports (grid-template-rows: subgrid) {
  .kx-plans-grid { row-gap: 18px; }
  .kx-plan { display: grid; grid-row: span 7; grid-template-rows: subgrid; row-gap: 10px; align-content: start; }
  .kx-plan-badge { justify-self: start; align-self: start; }
  .kx-plan-feats { align-self: start; }
  .kx-plan .kx-btn { align-self: end; }
}
</style>
