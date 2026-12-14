<!-- Todo lo que incluye: grilla tipo "bento" (el CRM grande). Brillo que sigue al
     mouse y leve inclinación 3D. Envíos y carpinteros marcados como costo adicional. -->
<template>
  <section id="funciones" class="kx-section kx-feat" aria-labelledby="kx-feat-title">
    <div class="kx-wrap">
      <div class="kx-feat-head" data-reveal>
        <span class="kx-eyebrow"><i></i>Todo en un solo lugar</span>
        <h2 id="kx-feat-title" class="kx-h2">mucho más que diseñar: <span class="kx-grad kx-it">tu taller entero</span></h2>
      </div>

      <div class="kx-bento">
        <article v-for="(f, i) in FEATURES" :key="f.key" class="kx-tile" :class="{ big: f.big }" data-tilt="4" data-reveal :style="{ '--d': `${(i % 3) * 0.08}s` }">
          <span class="kx-tile-ico" :class="`ico-${f.key}`" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path :d="ICONS[f.key]" /></svg>
          </span>
          <span v-if="f.extra" class="kx-tile-extra">Costo adicional</span>
          <h3 class="kx-h3">{{ f.title }}</h3>
          <p>{{ f.text }}</p>
          <!-- Mini tablero del CRM (decorativo) -->
          <div v-if="f.big" class="kx-crm" aria-hidden="true">
            <div v-for="col in CRM" :key="col.t" class="kx-crm-col">
              <span class="kx-crm-t">{{ col.t }}</span>
              <span v-for="c in col.cards" :key="c" class="kx-crm-card">{{ c }}</span>
            </div>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<script setup>
import { FEATURES } from '../../../content/landing.js'

const ICONS = {
  crm: 'M3 5h6v14H3z M10 5h5v9h-5z M16 5h5v6h-5z',
  quote: 'M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21z M10 8h4 M10 12h4 M10 16h2',
  ai: 'M12 3l1.8 4.7L18.5 9l-4.7 1.8L12 15.5l-1.8-4.7L5.5 9l4.7-1.3z M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  engine: 'M12 2l9 5v10l-9 5-9-5V7z M12 12l9-5 M12 12v10 M12 12L3 7',
  delivery: 'M3 7h11v9H3z M14 10h4l3 3v3h-7z M7 19a2 2 0 1 0 0-.01 M17 19a2 2 0 1 0 0-.01',
  carpenter: 'M14 4l6 6-3 3-6-6z M11 7L3 15l2 2 1-1 2 2-1 1 2 2 8-8'
}
const CRM = [
  { t: 'Contacto', cards: ['Cocina · Gómez', 'Placar · Ruiz'] },
  { t: 'Presupuesto', cards: ['Rack TV · Báez'] },
  { t: 'Cobrado', cards: ['Vestidor · Ortiz', 'Baño · Vera'] }
]
</script>

<style scoped>
.kx-feat { background: var(--kx-bg-2); border-block: 1px solid var(--kx-line); }
.kx-feat-head { display: grid; gap: 18px; max-width: 900px; margin-bottom: clamp(30px, 4vw, 52px); }
.kx-bento { display: grid; gap: 16px; grid-template-columns: 1fr; }
.kx-tile {
  position: relative; overflow: hidden; display: grid; gap: 12px; align-content: start; padding: clamp(22px, 3vw, 32px);
  border-radius: var(--kx-radius); background: rgba(255, 255, 255, 0.04); border: 1px solid var(--kx-line); isolation: isolate;
  transition: border-color 0.3s;
}
.kx-tile::before {
  content: ''; position: absolute; inset: 0; z-index: -1; opacity: 0; transition: opacity 0.35s;
  background: radial-gradient(420px circle at var(--gx, 50%) var(--gy, 0%), rgba(241, 91, 40, 0.22), transparent 60%);
}
.kx-tile:hover { border-color: rgba(241, 91, 40, 0.5); }
.kx-tile:hover::before { opacity: 1; }
.kx-tile p { margin: 0; color: var(--kx-dim); line-height: 1.55; }
.kx-tile-ico { width: 54px; height: 54px; border-radius: 16px; display: grid; place-items: center; color: #fff; }
.kx-tile-ico svg { width: 26px; height: 26px; }
.ico-crm { background: #e8321e; box-shadow: 0 10px 26px -10px #e8321e; }
.ico-quote { background: #f15b28; box-shadow: 0 10px 26px -10px #f15b28; }
.ico-ai { background: #ff3b25; box-shadow: 0 10px 26px -10px #ff5a3c; }
.ico-engine { background: #d93a00; box-shadow: 0 10px 26px -10px #d93a00; }
.ico-delivery { background: #ff9a3c; color: #2a1308; box-shadow: 0 10px 26px -10px #ff9a3c; }
.ico-carpenter { background: #b8240f; box-shadow: 0 10px 26px -10px #b8240f; }
.kx-tile-extra { position: absolute; top: clamp(22px, 3vw, 32px); right: clamp(22px, 3vw, 32px); padding: 5px 11px; border-radius: 999px; font-size: 0.74rem; font-weight: 800; color: #ffc38f; border: 1px solid rgba(255, 160, 67, 0.45); background: rgba(255, 154, 60, 0.1); }
.kx-tile.big { background: rgba(241, 91, 40, 0.08); border-color: rgba(241, 91, 40, 0.35); }
.kx-tile.big .kx-h3 { font-size: clamp(1.6rem, 3vw, 2.3rem); letter-spacing: -0.035em; }
.kx-crm { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 10px; }
.kx-crm-col { display: grid; gap: 8px; align-content: start; padding: 10px; border-radius: 14px; background: rgba(0, 0, 0, 0.28); }
.kx-crm-t { font-size: 0.72rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: var(--kx-amber); }
.kx-crm-card { padding: 8px 10px; border-radius: 10px; font-size: 0.8rem; font-weight: 700; background: rgba(255, 255, 255, 0.08); border-left: 3px solid var(--kx-orange); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@media (max-width: 520px) {
  .kx-crm { gap: 6px; }
  .kx-crm-col { padding: 7px; }
  .kx-crm-t { font-size: 0.6rem; letter-spacing: 0.03em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kx-crm-card { font-size: 0.7rem; padding: 6px 7px; }
}
@media (min-width: 720px) { .kx-bento { grid-template-columns: repeat(2, minmax(0, 1fr)); } .kx-tile.big { grid-column: 1 / -1; } }
@media (min-width: 720px) and (max-width: 1039px) { .kx-tile:last-child { grid-column: 1 / -1; } }
@media (min-width: 1040px) {
  .kx-bento { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .kx-tile.big { grid-column: span 2; grid-row: span 2; }
}
</style>
