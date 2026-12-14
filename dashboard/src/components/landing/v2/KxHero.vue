<!-- Portada: título grande y, al lado, el mueble 3D que gira con el scroll y el
     mouse. En el celular: título → texto → mueble. -->
<template>
  <section class="kx-hero" data-scroll data-start="0" data-span="0.9" @pointermove="onPointer" @pointerleave="resetPointer">
    <div class="kx-hero-grid-bg" aria-hidden="true"></div>

    <div class="kx-wrap kx-hero-grid">
      <div class="kx-hero-text">
        <span class="kx-eyebrow" data-reveal><i></i>Diseño de muebles · Paraguay</span>
        <h1 class="kx-h1" data-reveal style="--d: .08s">
          diseñá muebles<br />a medida<br />
          <span class="kx-grad kx-it">y cortá sin errores</span>
        </h1>
      </div>

      <div class="kx-hero-more">
        <p class="kx-lead kx-hero-lead" data-reveal style="--d: .16s">
          Presupuesto en <b>menos de 1 hora</b>. Cortes, cantos y archivos para tu <b>CNC</b>, automáticos.
        </p>
        <div class="kx-hero-actions" data-reveal style="--d: .24s">
          <router-link :to="{ name: 'register' }" class="kx-btn kx-btn-primary">Crear cuenta</router-link>
          <a href="#video" class="kx-btn kx-btn-ghost">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
            Ver el video
          </a>
        </div>
        <a href="#partners" class="kx-hero-partner" data-reveal style="--d: .3s">
          <span>Partner oficial</span>
          <img src="/partners/maveq.png" alt="MAVEQ S.A." width="166" height="152" />
        </a>
      </div>

      <div class="kx-hero-cab">
        <div class="kx-hero-cab-box">
          <KxCabinet3D />
          <span class="kx-hero-cab-tag kx-tag-a">Lista de corte ✓</span>
          <span class="kx-hero-cab-tag kx-tag-b">Archivo CNC ✓</span>
          <span class="kx-hero-cab-tag kx-tag-c">Presupuesto ✓</span>
        </div>
      </div>
    </div>

  </section>
</template>

<script setup>
import KxCabinet3D from './KxCabinet3D.vue'

let raf = 0
function onPointer(e) {
  if (e.pointerType !== 'mouse') return
  const el = e.currentTarget
  const x = e.clientX / window.innerWidth - 0.5, y = e.clientY / window.innerHeight - 0.5
  if (raf) return
  raf = requestAnimationFrame(() => {
    raf = 0
    el.style.setProperty('--mx', x.toFixed(3))
    el.style.setProperty('--my', y.toFixed(3))
  })
}
function resetPointer(e) {
  e.currentTarget.style.setProperty('--mx', '0')
  e.currentTarget.style.setProperty('--my', '0')
}
</script>

<style scoped>
.kx-hero { position: relative; padding: calc(72px + clamp(28px, 6vw, 70px)) 0 clamp(40px, 6vw, 70px); overflow: hidden; isolation: isolate; }
.kx-hero-grid-bg {
  position: absolute; inset: 0; z-index: -1; pointer-events: none; opacity: 0.35;
  background-image: linear-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.05) 1px, transparent 1px);
  background-size: 56px 56px;
  -webkit-mask-image: radial-gradient(ellipse 80% 60% at 50% 30%, #000, transparent 75%); mask-image: radial-gradient(ellipse 80% 60% at 50% 30%, #000, transparent 75%);
}
.kx-hero-grid { display: grid; gap: clamp(26px, 4vw, 40px); grid-template-columns: minmax(0, 1fr); grid-template-areas: 'text' 'more' 'cab'; align-items: start; }
.kx-hero-text { grid-area: text; display: grid; gap: 22px; justify-items: start; }
.kx-hero-more { grid-area: more; display: grid; gap: 22px; justify-items: start; }
.kx-hero-cab { grid-area: cab; position: relative; z-index: 1; pointer-events: none; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; min-height: 360px; min-width: 0; }
/* Caja del tamaño del mueble, centrada: las etiquetas quedan pegadas a él */
.kx-hero-cab-box { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; width: min(100%, 560px); min-width: 0; min-height: inherit; }
.kx-hero-lead { max-width: 620px; }
.kx-hero-lead b { color: var(--kx-text); }
.kx-hero-partner { display: inline-flex; align-items: center; gap: 12px; padding-top: 6px; color: var(--kx-faint); font-size: 0.78rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
.kx-hero-partner img { height: 76px; width: auto; filter: invert(1); }
.kx-hero-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 20px; }
.kx-hero-cab :deep(.kx-cab-scene) { --s: 0.56; }
.kx-hero-cab-tag {
  position: absolute; padding: 8px 14px; border-radius: 999px; font-weight: 800; font-size: 0.82rem; white-space: nowrap;
  background: rgba(20, 16, 14, 0.78); border: 1px solid rgba(255, 160, 67, 0.45); color: #ffd2ad;
  backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  box-shadow: 0 10px 30px -12px rgba(0, 0, 0, 0.8);
}
.kx-tag-a { left: 2%; top: 18%; }
.kx-tag-b { right: 0; top: 44%; }
.kx-tag-c { left: 10%; bottom: 8%; }


@media (min-width: 640px) {
  .kx-hero-cab :deep(.kx-cab-scene) { --s: 0.82; }
  .kx-hero-cab { min-height: 500px; }
}
@media (min-width: 1000px) {
  .kx-hero-grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-areas: 'text cab' 'more cab'; row-gap: 22px; align-items: center; }
  .kx-hero-text { align-self: end; }
  .kx-hero-more { align-self: start; }
  .kx-hero-cab { min-height: 520px; }
  .kx-hero-cab :deep(.kx-cab-scene) { --s: 0.82; }
}
@media (max-width: 420px) {
  .kx-hero-cab :deep(.kx-cab-scene) { --s: 0.5; }
  .kx-hero-cab { min-height: 330px; }
  .kx-hero-cab-tag { font-size: 0.74rem; padding: 6px 10px; }
}
</style>
