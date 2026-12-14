<!-- "De tu diseño a la máquina": tarjetas grandes que se apilan al bajar (sticky)
     y se inclinan en 3D a medida que la siguiente las tapa. -->
<template>
  <section id="maquinas" class="kx-section kx-machines" aria-labelledby="kx-machines-title">
    <div class="kx-wrap">
      <div class="kx-machines-head" data-reveal>
        <span class="kx-eyebrow"><i></i>CNC · Corte · Canteado</span>
        <h2 id="kx-machines-title" class="kx-h2">de tu diseño <span class="kx-grad kx-it">a la máquina</span></h2>
      </div>

      <div class="kx-stack">
        <article v-for="(c, i) in MACHINE_FLOW" :key="c.title" class="kx-stack-item" :style="{ '--i': i }" data-scroll data-next data-start="1" data-span="0.8">
          <div class="kx-stack-card" :class="`tone-${i}`">
            <div class="kx-stack-text">
              <span class="kx-stack-num">0{{ i + 1 }}</span>
              <span class="kx-stack-tag">{{ c.tag }}</span>
              <h3 class="kx-h3 kx-stack-title">{{ c.title }}</h3>
              <p class="kx-stack-p">{{ c.text }}</p>
            </div>
            <div class="kx-stack-media kx-photo" data-tilt="7">
              <img class="bg" :src="c.img" :alt="''" loading="lazy" />
              <img class="kx-stack-shot" :src="c.img" :alt="c.title" loading="lazy" />
            </div>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<script setup>
import { MACHINE_FLOW } from '../../../content/landing.js'
</script>

<style scoped>
.kx-machines-head { display: grid; gap: 18px; max-width: 820px; margin-bottom: clamp(30px, 5vw, 60px); }
.kx-stack { display: grid; gap: clamp(24px, 4vw, 40px); }
.kx-stack-item { position: sticky; top: calc(96px + var(--i) * 18px); perspective: 1400px; }
.kx-stack-card {
  display: grid; gap: clamp(18px, 3vw, 40px); align-items: center; padding: clamp(20px, 3.5vw, 44px);
  border-radius: clamp(24px, 3vw, 36px); border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 40px 80px -40px rgba(0, 0, 0, 0.9);
  /* Al pasar la siguiente encima, esta se achica y se inclina hacia atrás */
  transform-origin: 50% 0%;
  transform: rotateX(calc(var(--p, 0) * 9deg)) scale(calc(1 - var(--p, 0) * 0.06));
  filter: brightness(calc(1 - var(--p, 0) * 0.35));
  will-change: transform;
}
.tone-0 { background: #c8361d; }
.tone-1 { background: #d24c1c; }
.tone-2 { background: #e8772f; color: #1a0f08; }
.kx-stack-text { display: grid; gap: 12px; justify-items: start; }
.kx-stack-num { font-weight: 900; font-size: clamp(3rem, 7vw, 5.5rem); line-height: 0.8; letter-spacing: -0.05em; opacity: 0.35; }
.kx-stack-tag { padding: 6px 12px; border-radius: 999px; font-size: 0.78rem; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; background: rgba(0, 0, 0, 0.22); }
.tone-2 .kx-stack-tag { background: rgba(0, 0, 0, 0.12); }
.kx-stack-title { font-size: clamp(1.7rem, 3.6vw, 2.8rem); letter-spacing: -0.035em; }
.kx-stack-p { margin: 0; font-size: clamp(1rem, 1.4vw, 1.15rem); line-height: 1.55; opacity: 0.9; max-width: 520px; }
.kx-stack-media { aspect-ratio: 4 / 3; border-radius: clamp(18px, 2.5vw, 26px); display: grid; place-items: center; padding: clamp(14px, 2.5vw, 26px); }
.kx-stack-shot { width: 100%; height: 100%; object-fit: cover; border-radius: 14px; box-shadow: 0 24px 50px -20px rgba(0, 0, 0, 0.9); transform: translateZ(30px); transition: transform 0.6s cubic-bezier(.2, .8, .2, 1); }
.kx-stack-media:hover .kx-stack-shot { transform: translateZ(30px) scale(1.03); }
@media (min-width: 900px) {
  .kx-stack-card { grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr); min-height: 460px; }
}
@media (max-width: 640px) {
  .kx-stack-item { top: calc(84px + var(--i) * 12px); }
}
</style>
