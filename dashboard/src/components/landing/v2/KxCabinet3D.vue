<!-- Cocina en 3D hecha solo con CSS (sin WebGL), en proporciones reales
     (1 mm = 0,257 px): bajo de 1 puerta + cajonera (600 × 700 × 550) con mesada,
     dos alacenas (350 de fondo, colgadas a 1450 mm) con puertas que se levantan
     y una torre de 2150 con estantes. Todo en la misma escena (misma perspectiva):
     gira con el scroll (--p, del contenedor con data-scroll) y un poco con el
     mouse (--mx / --my). Al bajar se abren en orden: cajones, puerta del bajo,
     alacenas y torre. Decorativo: aria-hidden. -->
<template>
  <div ref="scene" class="kx-cab-scene" aria-hidden="true">
    <div class="kx-cab-shadow"></div>
    <div class="kx-cab">
      <div v-for="m in MODS" :key="m.id" class="mod" :class="`mod-${m.kind}`" :style="modStyle(m)">
        <div class="f back"></div>
        <div class="f left"></div>
        <div class="f right"></div>
        <div class="f top"></div>
        <div class="f bottom"></div>
        <div v-for="(sy, i) in m.shelves || []" :key="`s${i}`" class="f shelf" :style="{ '--sy': `${sy}px` }"></div>

        <template v-if="m.kind === 'drawers'">
          <div v-for="k in 3" :key="k" class="drawer" :style="{ '--k': k - 1, '--row': k - 1 }">
            <div class="d side l"></div>
            <div class="d side r"></div>
            <div class="d floor"></div>
            <div class="d rear"></div>
            <div class="d front"><span class="handle"></span></div>
          </div>
        </template>
        <div v-else-if="m.door === 'left'" class="hinge l"><div class="leaf"><span class="vhandle"></span></div></div>
        <div v-else-if="m.door === 'right'" class="hinge r"><div class="leaf"><span class="vhandle"></span></div></div>
        <div v-else-if="m.door === 'flap'" class="flap"><div class="leaf"><span class="hhandle"></span></div></div>
      </div>

      <!-- Mesada sobre los dos bajos (1200 × 600 × 30) -->
      <div class="counter">
        <div class="c-top"></div>
        <div class="c-front"></div>
        <div class="c-side"></div>
      </div>

      <!-- Cotas -->
      <div class="dim dim-w"><span>1800 mm</span></div>
      <div class="dim dim-h"><span>2150</span></div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'

// Centrado real: el giro 3D y la perspectiva corren el mueble hacia un lado.
// Se mide dónde quedó en pantalla y se corrige (--cx) para que su centro visual
// coincida con el del contenedor — al cargar, al cambiar el tamaño y al girar con el scroll.
const scene = ref(null)
let raf = 0
let cx = 0
function recenter() {
  raf = 0
  const el = scene.value
  if (!el) return
  const host = el.parentElement.getBoundingClientRect()
  if (host.bottom < 0 || host.top > window.innerHeight) return // fuera de pantalla: no hace falta
  let l = Infinity, r = -Infinity
  for (const f of el.querySelectorAll('.f, .leaf, .front, .c-top')) {
    const b = f.getBoundingClientRect()
    if (!b.width) continue
    if (b.left < l) l = b.left
    if (b.right > r) r = b.right
  }
  if (!Number.isFinite(l)) return
  const err = host.left + host.width / 2 - (l + r) / 2
  if (Math.abs(err) < 0.5) return
  cx += err
  el.style.setProperty('--cx', `${cx.toFixed(1)}px`)
}
let settle = 0, settle2 = 0
// Además, mediciones finales cuando terminan el giro y las aperturas (tienen
// transiciones de 0,25–0,3 s que siguen después del último scroll).
const later = () => { if (!raf) raf = requestAnimationFrame(recenter) }
const queue = () => {
  if (!raf) raf = requestAnimationFrame(recenter)
  clearTimeout(settle); clearTimeout(settle2)
  settle = setTimeout(later, 400)
  settle2 = setTimeout(later, 900)
}
onMounted(() => {
  // Dos pasadas: la primera después del primer pintado (fuentes y escala ya aplicadas).
  requestAnimationFrame(() => { recenter(); setTimeout(queue, 400) })
  window.addEventListener('resize', queue, { passive: true })
  window.addEventListener('scroll', queue, { passive: true })
})
onBeforeUnmount(() => {
  if (raf) cancelAnimationFrame(raf)
  clearTimeout(settle); clearTimeout(settle2)
  window.removeEventListener('resize', queue)
  window.removeEventListener('scroll', queue)
})

// Medidas en px (1 mm = 0,257 px). Origen en el centro de la escena; el piso está
// en y = +276,5 (CSS: y hacia abajo). x / y / z: centro de cada mueble.
const MODS = [
  { id: 'base-door', kind: 'door', door: 'left', w: 154, h: 180, d: 141, x: -154.5, y: 186.5, z: 0, shelves: [0] },
  { id: 'base-drawers', kind: 'drawers', w: 154, h: 180, d: 141, x: 0, y: 186.5, z: 0 },
  { id: 'upper-a', kind: 'upper', door: 'flap', w: 154, h: 180, d: 90, x: -154.5, y: -186, z: -25.5, shelves: [0] },
  { id: 'upper-b', kind: 'upper', door: 'flap', w: 154, h: 180, d: 90, x: 0, y: -186, z: -25.5, shelves: [0], late: 1 },
  { id: 'tower', kind: 'tower', door: 'right', w: 154, h: 553, d: 141, x: 154, y: 0, z: 0, shelves: [-170, -60, 60, 170] }
]
const modStyle = (m) => ({ '--w': `${m.w}px`, '--h': `${m.h}px`, '--d': `${m.d}px`, '--x': `${m.x}px`, '--y': `${m.y}px`, '--z': `${m.z}px`, '--late': m.late || 0 })
</script>

<style scoped>
.kx-cab-scene {
  --t: 4px;
  position: relative; width: 463px; height: 553px; perspective: 1700px; perspective-origin: 50% 40%;
  transform: scale(var(--s, 1)); transform-origin: center;
  translate: var(--cx, 0px) 0;
}
.kx-cab {
  position: absolute; inset: 0; transform-style: preserve-3d;
  transform: rotateX(calc(-12deg + var(--my, 0) * -6deg)) rotateY(calc(-28deg + var(--p, 0) * 16deg + var(--mx, 0) * 14deg));
  transition: transform 0.25s cubic-bezier(.2, .8, .2, 1);
}
.mod {
  --dh: calc((var(--h) - 2 * var(--t)) / 3);
  position: absolute; left: 50%; top: 50%; width: 0; height: 0; transform-style: preserve-3d;
  transform: translate3d(var(--x), var(--y), var(--z));
}
.f, .drawer, .hinge, .flap { position: absolute; left: 0; top: 0; transform-style: preserve-3d; }

/* Cuerpo: melamina clara con cantos naranjas */
.f {
  background: linear-gradient(160deg, #f4ede6, #d8cdc2);
  outline: 1.5px solid rgba(241, 91, 40, 0.75); outline-offset: -1.5px;
  box-shadow: inset 0 0 30px rgba(0, 0, 0, 0.16);
}
.back { width: var(--w); height: var(--h); transform: translate(-50%, -50%) translateZ(calc(var(--d) / -2)); background: linear-gradient(160deg, #b9aa9b, #8f8072); }
.left { width: var(--d); height: var(--h); transform: translate(-50%, -50%) rotateY(-90deg) translateZ(calc(var(--w) / 2)); background: linear-gradient(160deg, #e9e0d7, #bfb1a3); }
.right { width: var(--d); height: var(--h); transform: translate(-50%, -50%) rotateY(90deg) translateZ(calc(var(--w) / 2)); }
.top { width: var(--w); height: var(--d); transform: translate(-50%, -50%) rotateX(90deg) translateZ(calc(var(--h) / 2)); background: linear-gradient(120deg, #fffaf5, #e2d6ca); }
.bottom { width: var(--w); height: var(--d); transform: translate(-50%, -50%) rotateX(-90deg) translateZ(calc(var(--h) / 2)); background: #8a7b6d; }
.shelf { width: calc(var(--w) - 2 * var(--t)); height: calc(var(--d) - 8px); transform: translate(-50%, -50%) translateY(var(--sy, 0px)) translateZ(-4px) rotateX(90deg); background: linear-gradient(120deg, #f2e9e0, #cfc2b4); }

/* Cajones: se abren de a uno */
.drawer {
  --open: clamp(0, calc(var(--p, 0) * 2.6 - var(--k) * 0.55), 1);
  --iw: calc(var(--w) - 2 * var(--t) - 6px);
  --sd: calc(var(--d) * 0.82);
  --bh: calc(var(--dh) * 0.66);
  width: 0; height: 0;
  transform: translateY(calc(var(--h) / -2 + var(--t) + var(--dh) * (var(--row) + 0.5))) translateZ(calc(var(--d) / 2 + var(--open) * var(--d) * 0.62));
  transition: transform 0.3s cubic-bezier(.2, .8, .2, 1);
}
.d { position: absolute; left: 0; top: 0; transform-style: preserve-3d; background: linear-gradient(160deg, #efe6dc, #c9bba9); outline: 1px solid rgba(241, 91, 40, 0.55); outline-offset: -1px; }
.front {
  width: calc(var(--w) - 4px); height: calc(var(--dh) - 4px); transform: translate(-50%, -50%) translateZ(3px);
  background: linear-gradient(135deg, #3a2a20, #1f1612); outline: 1.5px solid rgba(255, 140, 70, 0.85); outline-offset: -1.5px;
  box-shadow: inset 0 0 24px rgba(0, 0, 0, 0.5);
}
.handle { position: absolute; left: 50%; top: 22%; width: 34%; height: 4px; border-radius: 3px; transform: translateX(-50%); background: var(--kx-grad); box-shadow: 0 0 12px rgba(241, 91, 40, 0.9); }
.side { width: var(--sd); height: var(--bh); }
.side.l { transform: translate(-50%, -50%) translateY(calc(var(--dh) * 0.08)) translateX(calc(var(--iw) / -2)) translateZ(calc(var(--sd) / -2)) rotateY(90deg); }
.side.r { transform: translate(-50%, -50%) translateY(calc(var(--dh) * 0.08)) translateX(calc(var(--iw) / 2)) translateZ(calc(var(--sd) / -2)) rotateY(90deg); }
.floor { width: var(--iw); height: var(--sd); transform: translate(-50%, -50%) translateY(calc(var(--dh) * 0.08 + var(--bh) / 2)) translateZ(calc(var(--sd) / -2)) rotateX(90deg); background: #b3a493; }
.rear { width: var(--iw); height: var(--bh); transform: translate(-50%, -50%) translateY(calc(var(--dh) * 0.08)) translateZ(calc(var(--sd) * -1)); }

/* Hojas: frente oscuro con canto naranja */
.leaf {
  position: absolute; width: calc(var(--w) - 4px); height: calc(var(--h) - 4px);
  background: linear-gradient(135deg, #3a2a20, #1f1612); outline: 1.5px solid rgba(255, 140, 70, 0.85); outline-offset: -1.5px;
  box-shadow: inset 0 0 24px rgba(0, 0, 0, 0.5);
}
.vhandle { position: absolute; top: 12%; width: 4px; height: 24%; border-radius: 3px; background: var(--kx-grad); box-shadow: 0 0 12px rgba(241, 91, 40, 0.9); }
.hhandle { position: absolute; left: 50%; bottom: 10%; width: 36%; height: 4px; border-radius: 3px; transform: translateX(-50%); background: var(--kx-grad); box-shadow: 0 0 12px rgba(241, 91, 40, 0.9); }
/* Puerta batiente: entreabierta (más abierta se vería de canto desde la cámara) */
.hinge { width: 0; height: 0; transition: transform 0.3s cubic-bezier(.2, .8, .2, 1); }
.mod-door .hinge { --door: clamp(0, calc(var(--p, 0) * 2.4 - 1.1), 1); }
.mod-tower .hinge { --door: clamp(0, calc(var(--p, 0) * 2 - 0.95), 1); }
.hinge .leaf { top: calc(var(--h) / -2 + 2px); }
.hinge.l { transform: translateX(calc(var(--w) / -2 + 2px)) translateZ(calc(var(--d) / 2 + 2px)) rotateY(calc(var(--door) * -40deg)); }
.hinge.l .leaf { left: 0; }
.hinge.l .vhandle { right: 10px; }
.hinge.r { transform: translateX(calc(var(--w) / 2 - 2px)) translateZ(calc(var(--d) / 2 + 2px)) rotateY(calc(var(--door) * 40deg)); }
.hinge.r .leaf { left: calc((var(--w) - 4px) * -1); }
.hinge.r .vhandle { left: 10px; top: 44%; height: 14%; }
/* Alacena: puerta que se levanta (bisagra arriba) */
.flap {
  --flap: clamp(0, calc(var(--p, 0) * 2.2 - 0.95 - var(--late) * 0.12), 1);
  width: 0; height: 0; transition: transform 0.3s cubic-bezier(.2, .8, .2, 1);
  transform: translateY(calc(var(--h) / -2 + 2px)) translateZ(calc(var(--d) / 2 + 2px)) rotateX(calc(var(--flap) * 72deg));
}
.flap .leaf { top: 0; left: calc((var(--w) - 4px) / -2); }

/* Mesada: piedra oscura, 1200 × 600 × 30 sobre los bajos */
.counter { position: absolute; left: 50%; top: 50%; width: 0; height: 0; transform-style: preserve-3d; transform: translate3d(-77.5px, 92.5px, 6.4px); }
.counter > div { position: absolute; left: 0; top: 0; }
.c-top { width: 312px; height: 154px; transform: translate(-50%, -50%) rotateX(90deg) translateZ(4px); background: linear-gradient(120deg, #3b3532, #1c1917 60%, #4a423d); box-shadow: inset 0 0 30px rgba(255, 160, 67, 0.12); outline: 1px solid rgba(255, 160, 67, 0.4); }
.c-front { width: 312px; height: 8px; transform: translate(-50%, -50%) translateZ(77px); background: linear-gradient(90deg, #2a2421, #4a423d); outline: 1px solid rgba(255, 160, 67, 0.5); }
.c-side { width: 154px; height: 8px; transform: translate(-50%, -50%) rotateY(-90deg) translateZ(156px); background: #2a2421; }

/* Cotas */
.dim { position: absolute; left: 50%; top: 50%; transform-style: preserve-3d; color: #ffb37a; font: 800 12px/1 'Archivo', sans-serif; letter-spacing: 0.04em; }
.dim span { display: inline-block; padding: 3px 7px; border-radius: 6px; background: rgba(13, 11, 10, 0.8); border: 1px solid rgba(255, 160, 67, 0.6); white-space: nowrap; }
.dim-w { width: 463px; height: 0; border-top: 1.5px dashed rgba(255, 160, 67, 0.75); text-align: center; transform: translate(-50%, 0) translateY(296px) translateZ(72px); }
.dim-w span { transform: translateY(-50%); }
.dim-h { width: 0; height: 553px; border-left: 1.5px dashed rgba(255, 160, 67, 0.75); transform: translate(0, -50%) translateX(252px) translateZ(72px); }
.dim-h span { position: absolute; top: 50%; left: 6px; transform: translateY(-50%); }

.kx-cab-shadow {
  position: absolute; left: 50%; bottom: -40px; width: 120%; height: 70px; transform: translateX(-50%);
  background: radial-gradient(ellipse at center, rgba(241, 91, 40, 0.45), rgba(241, 91, 40, 0) 65%);
  filter: blur(10px); opacity: 0.8;
}
</style>
