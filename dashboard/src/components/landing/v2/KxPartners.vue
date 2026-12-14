<!-- Partners oficiales: MAVEQ S.A. destacado (logo, link y descripción de Admin →
     Partners si está cargado; si no, sus datos por defecto) y el resto de los
     partners en una fila de logos. -->
<template>
  <section id="partners" class="kx-section kx-partners" aria-labelledby="kx-partners-title">
    <div class="kx-wrap">
      <div class="kx-partners-head" data-reveal>
        <span class="kx-eyebrow"><i></i>Partners oficiales</span>
        <h2 id="kx-partners-title" class="kx-h2">de kubiox <span class="kx-grad kx-it">a tu taller</span>, sin vueltas</h2>
      </div>

      <article class="kx-maveq kx-photo" data-tilt="5" data-reveal>
        <img class="bg" :src="IMG.taller" alt="" loading="lazy" />
        <div class="kx-maveq-body">
          <div class="kx-maveq-brand">
            <span class="kx-maveq-badge">Partner oficial</span>
            <img :src="MAVEQ_LOGO" alt="MAVEQ S.A." class="kx-maveq-logo own" width="166" height="152" loading="lazy" />
          </div>
          <div class="kx-maveq-copy">
            <p class="kx-h3">Placas, corte y canteado: cortes listos para retirar en 24 hs.</p>
            <ul class="kx-maveq-list">
              <li>Catálogo de placas MAVEQ con precios en el diseñador</li>
              <li>Pedido de corte en el formato de Corte Certo</li>
            </ul>
            <a v-if="maveq.url" :href="maveq.url" target="_blank" rel="noopener" class="kx-btn kx-btn-ghost">Conocé MAVEQ →</a>
          </div>
        </div>
      </article>

      <!-- Para los partners: su panel conectado a las máquinas -->
      <article class="kx-forpartner" data-reveal data-tilt="3">
        <div class="kx-forpartner-text">
          <span class="kx-forpartner-tag">¿Tenés una empresa de placas o de corte?</span>
          <h3 class="kx-h3">un panel para partners, <span class="kx-grad kx-it">conectado a tus máquinas</span></h3>
          <a href="mailto:ventas@kubiox.com?subject=Quiero%20ser%20partner%20de%20Kubiox" class="kx-btn kx-btn-ghost">Quiero ser partner →</a>
        </div>
        <ul class="kx-forpartner-list">
          <li v-for="(f, i) in PARTNER_FEATURES" :key="f"><span>{{ String(i + 1).padStart(2, '0') }}</span>{{ f }}</li>
        </ul>
      </article>

      <ul v-if="others.length" class="kx-logos" data-reveal>
        <li v-for="p in others" :key="p.id">
          <component :is="p.url ? 'a' : 'div'" class="kx-logo-card" :href="p.url || undefined" :target="p.url ? '_blank' : undefined" :rel="p.url ? 'noopener' : undefined" :title="p.name">
            <img v-if="p.logo_url" :src="p.logo_url" :alt="p.name" loading="lazy" />
            <span v-else>{{ p.name }}</span>
          </component>
        </li>
      </ul>
      <p class="kx-partners-more" data-reveal><router-link :to="{ name: 'partners' }">Ver todos los partners →</router-link></p>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { usePartners } from '../../../composables/usePartners.js'
import { IMG, PARTNER_FEATURES } from '../../../content/landing.js'

// Logo oficial (public/partners/maveq.png, negro): se muestra en blanco y grande sobre el
// fondo oscuro, siempre (no el logo subido en Admin → Partners, que trae su propio fondo)
const MAVEQ_LOGO = '/partners/maveq.png'
const { partners, load } = usePartners()
onMounted(load)
const maveq = computed(() => partners.value.find((p) => /maveq/i.test(p.name)) || { name: 'MAVEQ S.A.', url: '', description: '', logo_url: '' })
const others = computed(() => partners.value.filter((p) => !/maveq/i.test(p.name)))
</script>

<style scoped>
.kx-partners { background: var(--kx-bg-2); border-block: 1px solid var(--kx-line); }
.kx-partners-head { display: grid; gap: 18px; margin-bottom: clamp(28px, 4vw, 48px); max-width: 860px; }
.kx-maveq { min-height: clamp(420px, 48vw, 540px); display: flex; align-items: flex-start; }
/* Título y texto arriba: el oscurecido del fondo también va arriba para que se lean */
.kx-maveq::after {
  background: radial-gradient(600px circle at var(--gx, 50%) var(--gy, 100%), rgba(241, 91, 40, 0.28), transparent 45%),
    linear-gradient(0deg, rgba(13, 11, 10, 0.15) 20%, rgba(13, 11, 10, 0.9) 100%);
}
.kx-maveq-body { display: grid; gap: clamp(20px, 3vw, 40px); width: 100%; padding: clamp(22px, 4vw, 52px); }
.kx-maveq-brand { display: flex; flex-direction: column; align-items: flex-start; gap: 14px; }
.kx-maveq-badge { padding: 6px 12px; border-radius: 999px; font-size: 0.74rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #fff; background: var(--kx-grad); }
.kx-maveq-logo.own { max-height: 170px; width: auto; background: none; padding: 0; filter: invert(1) drop-shadow(0 4px 14px rgba(0, 0, 0, 0.6)); }
.kx-maveq-logo { max-height: 90px; max-width: 260px; object-fit: contain; filter: drop-shadow(0 6px 20px rgba(0, 0, 0, 0.6)); background: rgba(255, 255, 255, 0.92); padding: 10px 16px; border-radius: 14px; }
.kx-maveq-copy { display: grid; gap: 14px; max-width: 620px; justify-items: start; }
.kx-maveq-list { list-style: none; margin: 4px 0 6px; padding: 0; display: grid; gap: 8px; }
.kx-maveq-list li { position: relative; padding-left: 26px; font-weight: 600; }
.kx-maveq-list li::before { content: ''; position: absolute; left: 0; top: 0.42em; width: 14px; height: 14px; border-radius: 50%; background: var(--kx-grad); }
.kx-forpartner {
  display: grid; gap: clamp(20px, 3vw, 36px); margin-top: 18px; padding: clamp(22px, 4vw, 44px); border-radius: var(--kx-radius);
  background: rgba(255, 255, 255, 0.04); border: 1px solid var(--kx-line);
}
.kx-forpartner-text { display: grid; gap: 14px; justify-items: start; }
.kx-forpartner-tag { font-size: 0.8rem; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: var(--kx-amber); }
.kx-forpartner-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; align-content: center; }
.kx-forpartner-list li { display: flex; gap: 14px; align-items: baseline; padding: 14px 16px; border-radius: 16px; background: rgba(0, 0, 0, 0.25); font-weight: 700; line-height: 1.4; }
.kx-forpartner-list span { flex: none; font-weight: 900; background: var(--kx-grad); -webkit-background-clip: text; background-clip: text; color: transparent; }
@media (min-width: 960px) { .kx-forpartner { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
.kx-logos { list-style: none; margin: 22px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
.kx-logo-card { display: grid; place-items: center; height: 92px; padding: 14px 18px; border-radius: 18px; background: rgba(255, 255, 255, 0.92); color: #1a1a1a; font-weight: 800; transition: transform 0.25s, box-shadow 0.25s; }
.kx-logo-card:hover { transform: translateY(-4px); box-shadow: 0 16px 34px -14px rgba(241, 91, 40, 0.6); }
.kx-logo-card img { max-height: 100%; max-width: 100%; object-fit: contain; }
.kx-partners-more { margin: 18px 0 0; }
.kx-partners-more a { font-weight: 700; color: var(--kx-dim); border-bottom: 1px solid rgba(255, 255, 255, 0.25); }
.kx-partners-more a:hover { color: var(--kx-text); border-color: var(--kx-orange); }
@media (min-width: 1100px) {
  .kx-maveq-body { grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr); align-items: start; }
  }
</style>
