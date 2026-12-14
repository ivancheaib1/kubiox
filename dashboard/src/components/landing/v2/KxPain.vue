<!-- Argumento de venta: "No pelees más con softwares complicados". Antes vs con
     Kubiox (tiempos grandes) y los 4 pasos, con una línea que avanza al bajar. -->
<template>
  <section id="como-funciona" class="kx-section kx-pain" aria-labelledby="kx-pain-title">
    <div class="kx-wrap">
      <div class="kx-pain-head" data-reveal>
        <span class="kx-eyebrow"><i></i>Diseño y presupuesto en menos de 1 hora</span>
        <h2 id="kx-pain-title" class="kx-h2">
          no pelees más con <span class="kx-strike">softwares complicados</span><br />
          <span class="kx-grad kx-it">estirá, ajustá y enviá</span>
        </h2>
      </div>

      <div class="kx-vs">
        <article class="kx-vs-card before" data-reveal>
          <p class="kx-vs-label">Antes</p>
          <p class="kx-vs-time"><span>1–2</span> días<small>o más, para un presupuesto</small></p>
          <ul>
            <li v-for="b in BEFORE" :key="b">{{ b }}</li>
          </ul>
        </article>
        <div class="kx-vs-arrow" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </div>
        <article class="kx-vs-card after" data-tilt="5" data-reveal style="--d: .1s">
          <p class="kx-vs-label">Con Kubiox</p>
          <p class="kx-vs-time"><span>minutos</span><small>diseño + presupuesto, en menos de 1 hora</small></p>
          <ul>
            <li v-for="a in AFTER" :key="a">{{ a }}</li>
          </ul>
        </article>
      </div>

      <ol class="kx-steps" data-scroll data-start="0.9" data-span="0.7">
        <li v-for="(s, i) in STEPS" :key="s.t" :style="{ '--i': i }">
          <span class="kx-step-n">{{ i + 1 }}</span>
          <p class="kx-step-t">{{ s.t }}</p>
        </li>
      </ol>

      <div class="kx-pain-cta" data-reveal>
        <router-link :to="{ name: 'register' }" class="kx-btn kx-btn-primary">Crear mi cuenta</router-link>
        <span>Sin tarjeta · Se activa en el día</span>
      </div>
    </div>
  </section>
</template>

<script setup>
import { BEFORE, AFTER, STEPS } from '../../../content/landing.js'
</script>

<style scoped>
.kx-pain { background: var(--kx-bg); }
.kx-pain-head { display: grid; gap: 20px; max-width: 980px; margin-bottom: clamp(34px, 5vw, 64px); }
.kx-strike {
  color: var(--kx-faint);
  text-decoration: line-through; text-decoration-color: var(--kx-orange); text-decoration-thickness: 0.09em;
  -webkit-box-decoration-break: clone; box-decoration-break: clone;
}
.kx-vs { display: grid; gap: 16px; align-items: stretch; }
.kx-vs-card { position: relative; display: grid; gap: 16px; align-content: start; padding: clamp(24px, 3.5vw, 40px); border-radius: var(--kx-radius); }
.kx-vs-card.before { background: rgba(255, 255, 255, 0.035); border: 1px dashed rgba(255, 255, 255, 0.18); }
.kx-vs-card.after {
  background: #e2531f;
  box-shadow: 0 30px 70px -40px rgba(241, 91, 40, 0.6);
}
.kx-vs-label { margin: 0; font-size: 0.8rem; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; opacity: 0.8; }
.kx-vs-time { margin: 0; display: grid; font-weight: 900; letter-spacing: -0.04em; line-height: 0.95; font-size: clamp(1.4rem, 2.6vw, 2rem); }
.kx-vs-time span { font-size: clamp(3rem, 7vw, 5.4rem); }
.kx-vs-time small { margin-top: 8px; font-size: 0.95rem; font-weight: 600; letter-spacing: 0; opacity: 0.8; }
.before .kx-vs-time { color: var(--kx-faint); }
.kx-vs-card ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.kx-vs-card li { position: relative; padding-left: 30px; font-weight: 600; line-height: 1.4; }
.before li { color: var(--kx-dim); text-decoration: line-through; text-decoration-color: rgba(255, 90, 60, 0.6); }
.before li::before { content: '✕'; position: absolute; left: 0; top: 0; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; font-size: 11px; font-weight: 900; color: #ff8a73; background: rgba(255, 90, 60, 0.14); }
.after li::before { content: '✓'; position: absolute; left: 0; top: 0; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 900; color: var(--kx-red); background: #fff; }
.kx-vs-24 { margin: 6px 0 0; padding: 14px 16px; border-radius: 16px; background: rgba(0, 0, 0, 0.22); font-size: 1.02rem; line-height: 1.4; }
.kx-24 { display: inline-block; padding: 2px 10px; border-radius: 999px; background: #fff; color: var(--kx-red); font-weight: 900; }
.kx-vs-arrow { display: grid; place-items: center; color: var(--kx-orange); }
.kx-vs-arrow svg { width: 40px; height: 40px; transform: rotate(90deg); filter: drop-shadow(0 0 12px rgba(241, 91, 40, 0.7)); }

/* Pasos: la línea de progreso avanza con el scroll y cada número se enciende */
.kx-steps { position: relative; list-style: none; margin: clamp(46px, 6vw, 80px) 0 0; padding: 0; display: grid; gap: 22px; }
.kx-steps::before, .kx-steps::after { content: ''; position: absolute; left: 21px; top: 22px; bottom: 22px; width: 3px; border-radius: 3px; }
.kx-steps::before { background: rgba(255, 255, 255, 0.1); }
.kx-steps::after { background: var(--kx-grad); transform-origin: top; transform: scaleY(var(--p, 0)); }
.kx-steps li { position: relative; display: grid; gap: 6px; padding-left: 64px; }
.kx-step-n {
  position: absolute; left: 0; top: 0; width: 45px; height: 45px; border-radius: 50%; display: grid; place-items: center;
  font-weight: 900; font-size: 1.15rem; z-index: 1; border: 2px solid rgba(255, 255, 255, 0.18); background: var(--kx-bg);
  --on: clamp(0, calc(var(--p, 0) * 4.4 - var(--i)), 1);
  color: color-mix(in srgb, #fff calc(var(--on) * 100%), var(--kx-faint));
  box-shadow: 0 0 calc(var(--on) * 22px) rgba(241, 91, 40, calc(var(--on) * 0.8));
  border-color: color-mix(in srgb, var(--kx-orange) calc(var(--on) * 100%), rgba(255, 255, 255, 0.18));
}
.kx-step-t { margin: 8px 0 0; font-size: clamp(1.15rem, 1.8vw, 1.4rem); font-weight: 800; letter-spacing: -0.02em; }
.kx-step-d { margin: 0; color: var(--kx-dim); line-height: 1.5; max-width: 34ch; }
.kx-pain-cta { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 20px; margin-top: clamp(36px, 5vw, 56px); }
.kx-pain-cta span { color: var(--kx-faint); font-weight: 600; font-size: 0.92rem; }

@media (min-width: 900px) {
  .kx-vs { grid-template-columns: minmax(0, 1fr) 64px minmax(0, 1.15fr); }
  .kx-vs-arrow svg { transform: none; }
  .kx-steps { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px; }
  .kx-steps::before, .kx-steps::after { left: 22px; right: 22px; top: 21px; bottom: auto; width: auto; height: 3px; }
  .kx-steps::after { transform-origin: left; transform: scaleX(var(--p, 0)); }
  .kx-steps li { padding-left: 0; padding-top: 64px; }
}
</style>
