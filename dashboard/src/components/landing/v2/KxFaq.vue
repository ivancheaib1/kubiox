<!-- Preguntas frecuentes (misma fuente que el FAQPage de schema.org:
     src/content/faq.js). Acordeón con <details>: funciona sin JavaScript. -->
<template>
  <section id="faq" class="kx-section kx-faq" aria-labelledby="kx-faq-title">
    <div class="kx-wrap kx-faq-grid">
      <div class="kx-faq-head" data-reveal>
        <span class="kx-eyebrow"><i></i>Preguntas frecuentes</span>
        <h2 id="kx-faq-title" class="kx-h2">¿dudas? <span class="kx-grad kx-it">respondemos</span></h2>
        <p class="kx-lead">Y si no está acá, escribinos a <a href="mailto:hola@kubiox.com">hola@kubiox.com</a>.</p>
      </div>
      <div class="kx-faq-list">
        <!-- Dos columnas independientes: al abrir una pregunta no deja hueco en la otra -->
        <div v-for="(col, c) in columns" :key="c" class="kx-faq-col">
          <details v-for="(f, i) in col" :key="f.q" class="kx-faq-item" data-reveal :style="{ '--d': `${i * 0.04}s` }">
            <summary>{{ f.q }}<span class="kx-faq-icon" aria-hidden="true"></span></summary>
            <p>{{ f.a }}</p>
          </details>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import { faqItems } from '../../../content/faq.js'

const countryCodes = ref(['PY'])
const countryCatalog = ref([])
const KNOWN = { PY: 'Paraguay' }
const flagEmoji = (code) => code.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)))
const countriesText = computed(() => {
  const byCode = Object.fromEntries(countryCatalog.value.map((c) => [c.code, c.name]))
  const names = countryCodes.value.map((code) => `${flagEmoji(code)} ${byCode[code] || KNOWN[code] || code}`)
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`
})
const faq = computed(() => faqItems(countriesText.value))
const columns = computed(() => { const h = Math.ceil(faq.value.length / 2); return [faq.value.slice(0, h), faq.value.slice(h)] })
onMounted(async () => {
  try {
    const [settings, catalog] = await Promise.all([
      axios.get('/api/v1/subscriptions/billing-settings'),
      axios.get('/api/v1/subscriptions/countries')
    ])
    if (Array.isArray(settings.data.available_countries) && settings.data.available_countries.length) countryCodes.value = settings.data.available_countries
    countryCatalog.value = catalog.data
  } catch { /* Paraguay por defecto */ }
})
</script>

<style scoped>
/* Título arriba y preguntas en dos columnas (una en el celular), compactas.
   align-items: start: al abrir una, la de al lado no se estira. */
.kx-faq { padding: clamp(48px, 6vw, 80px) 0; }
.kx-faq-grid { display: grid; gap: clamp(22px, 3vw, 34px); }
.kx-faq-head { display: grid; gap: 12px; justify-items: center; text-align: center; }
.kx-faq-head .kx-h2 { font-size: clamp(1.7rem, 3.2vw, 2.5rem); }
.kx-faq-head .kx-lead { font-size: 1rem; }
.kx-faq-head a { color: var(--kx-text); border-bottom: 1px solid var(--kx-orange); }
.kx-faq-list, .kx-faq-col { display: grid; gap: 10px 14px; align-content: start; }
@media (min-width: 820px) { .kx-faq-list { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.kx-faq-item { border-radius: 14px; background: rgba(255, 255, 255, 0.04); border: 1px solid var(--kx-line); transition: background-color 0.3s, border-color 0.3s; }
.kx-faq-item[open] { background: rgba(241, 91, 40, 0.08); border-color: rgba(241, 91, 40, 0.45); }
.kx-faq-item summary {
  list-style: none; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 13px 16px; font-weight: 700; font-size: 0.95rem; line-height: 1.35;
}
.kx-faq-item summary::-webkit-details-marker { display: none; }
.kx-faq-icon { position: relative; flex: none; width: 24px; height: 24px; border-radius: 50%; background: rgba(255, 255, 255, 0.08); transition: transform 0.35s, background 0.35s; }
.kx-faq-icon::before, .kx-faq-icon::after { content: ''; position: absolute; left: 50%; top: 50%; width: 10px; height: 2px; background: currentColor; border-radius: 2px; transform: translate(-50%, -50%); }
.kx-faq-icon::after { transform: translate(-50%, -50%) rotate(90deg); transition: transform 0.35s; }
.kx-faq-item[open] .kx-faq-icon { background: var(--kx-grad); transform: rotate(180deg); }
.kx-faq-item[open] .kx-faq-icon::after { transform: translate(-50%, -50%) rotate(0deg); }
.kx-faq-item p { margin: 0; padding: 0 16px 15px; color: var(--kx-dim); font-size: 0.9rem; line-height: 1.55; }
</style>
