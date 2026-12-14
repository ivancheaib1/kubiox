<!-- Quiénes lo hacen: desarrollo, diseño de interiores y carpintería. Fotos con
     fondo desenfocado que se enfocan (y se inclinan) al pasar el mouse; el título
     va arriba y abajo de él se despliega la explicación. Arriba,
     un texto que se va encendiendo palabra por palabra al bajar. -->
<template>
  <section class="kx-section kx-experts" aria-labelledby="kx-experts-title">
    <div class="kx-wrap">
      <p class="kx-words" data-scroll data-start="0.95" data-span="0.75" :style="{ '--n': words.length }" aria-label="Menos clics. Menos errores. Más muebles vendidos.">
        <span v-for="(w, i) in words" :key="i" :style="{ '--i': i }" :class="{ hot: w.hot }" aria-hidden="true">{{ w.t }}</span>
      </p>

      <div class="kx-experts-head" data-reveal>
        <span class="kx-eyebrow"><i></i>Hecho por expertos</span>
        <h2 id="kx-experts-title" class="kx-h2">software de muebles <span class="kx-grad kx-it">hecho por los que saben</span></h2>
      </div>

      <div class="kx-experts-grid">
        <article v-for="(e, i) in EXPERTS" :key="e.title" class="kx-expert kx-photo" data-tilt="9" data-reveal :style="{ '--d': `${i * 0.1}s` }" tabindex="0">
          <img class="bg" :src="e.img" alt="" loading="lazy" />
          <div class="kx-expert-body">
            <span class="kx-expert-num">0{{ i + 1 }}</span>
            <h3 class="kx-h3">{{ e.title }}</h3>
            <p>{{ e.text }}</p>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<script setup>
import { EXPERTS } from '../../../content/landing.js'

// Texto que se enciende al bajar; las palabras "hot" quedan con el degradé.
const HOT = new Set(['clics.', 'errores.', 'vendidos.'])
const words = 'Menos clics. Menos errores. Más muebles vendidos.'
  .split(' ').map((t) => ({ t, hot: HOT.has(t) }))
</script>

<style scoped>
.kx-experts { background: var(--kx-bg); }
.kx-words {
  margin: 0 0 clamp(70px, 10vw, 140px); font-weight: 900; letter-spacing: -0.035em; line-height: 1.04;
  font-size: clamp(2rem, 5.4vw, 4.4rem); max-width: 1100px;
}
.kx-words span {
  display: inline-block; margin-right: 0.24em;
  /* Cada palabra se enciende cuando el avance (--p) pasa su turno */
  opacity: clamp(0.14, calc(var(--p, 0) * (var(--n) + 4) - var(--i)), 1);
  transition: opacity 0.2s linear;
}
.kx-words span.hot { background: var(--kx-grad); -webkit-background-clip: text; background-clip: text; color: transparent; font-style: italic; }
.kx-experts-head { display: grid; gap: 18px; max-width: 860px; margin-bottom: clamp(30px, 4vw, 52px); }
.kx-experts-grid { display: grid; gap: 18px; }
.kx-expert { min-height: clamp(360px, 42vw, 480px); display: flex; align-items: flex-start; outline: none; }
/* Texto arriba: el oscurecido de la foto también va arriba para que se lea */
.kx-expert::after { background: linear-gradient(0deg, rgba(13, 11, 10, 0) 35%, rgba(13, 11, 10, 0.9) 100%); transition: opacity 0.5s; }
.kx-expert:hover::after, .kx-expert:focus-within::after { background: linear-gradient(0deg, rgba(13, 11, 10, 0.1) 20%, rgba(13, 11, 10, 0.95) 100%); }
.kx-expert:focus-visible { box-shadow: 0 0 0 3px var(--kx-orange); }
.kx-expert-body { display: grid; gap: 10px; padding: clamp(22px, 3vw, 32px); transform: translateZ(40px); }
.kx-expert-num { font-weight: 900; font-size: 0.9rem; letter-spacing: 0.1em; color: var(--kx-amber); }
.kx-expert-body p { margin: 0; color: rgba(255, 255, 255, 0.88); text-shadow: 0 1px 8px rgba(0, 0, 0, 0.8); line-height: 1.55; max-height: 0; opacity: 0; overflow: hidden; transition: max-height 0.5s ease, opacity 0.5s ease; }
.kx-expert:hover .kx-expert-body p, .kx-expert:focus-within .kx-expert-body p { max-height: 14em; opacity: 1; }
@media (hover: none) { .kx-expert-body p { max-height: none; opacity: 1; } }
@media (min-width: 860px) { .kx-experts-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
</style>
