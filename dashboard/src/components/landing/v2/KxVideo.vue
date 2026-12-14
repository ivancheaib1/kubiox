<!-- Video de presentación: llega inclinado en 3D y se endereza al bajar. El
     link del video está en src/content/landing.js (PRESENTATION_VIDEO). -->
<template>
  <section id="video" class="kx-section kx-video" aria-labelledby="kx-video-title">
    <div class="kx-wrap">
      <div class="kx-video-head" data-reveal>
        <span class="kx-eyebrow"><i></i>Video de presentación</span>
        <h2 id="kx-video-title" class="kx-h2">mirá kubiox <span class="kx-grad kx-it">en acción</span></h2>
      </div>
      <div class="kx-video-stage" data-scroll data-start="1" data-span="0.75">
        <div class="kx-video-frame">
          <video ref="vid" class="kx-video-el" :poster="PRESENTATION_VIDEO.poster || undefined" muted loop playsinline preload="metadata"
            :controls="showControls" @click="toggle">
            <source :src="PRESENTATION_VIDEO.src" :type="PRESENTATION_VIDEO.type" />
          </video>
          <button v-if="!playing" type="button" class="kx-video-play" aria-label="Reproducir el video" @click="toggle">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
          </button>
          <button v-if="playing && muted" type="button" class="kx-video-sound" @click="unmute">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></svg>
            Activar sonido
          </button>
          <div class="kx-video-bar" aria-hidden="true"><i></i><i></i><i></i><span>kubiox · editor 3D</span></div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { PRESENTATION_VIDEO } from '../../../content/landing.js'

const vid = ref(null)
const playing = ref(false)
const showControls = ref(false)
const muted = ref(true)
function unmute() {
  const v = vid.value
  if (!v) return
  v.muted = false
  muted.value = false
  showControls.value = true
}
let io = null

function toggle() {
  const v = vid.value
  if (!v) return
  if (v.paused) {
    v.muted = false // con un toque la persona lo quiere ver con sonido
    muted.value = false
    v.play().then(() => { playing.value = true; showControls.value = true }).catch(() => {})
  } else { v.pause(); playing.value = false }
}

onMounted(() => {
  const v = vid.value
  if (!v) return
  v.addEventListener('play', () => { playing.value = true })
  v.addEventListener('pause', () => { playing.value = false })
  // Vista previa muda que arranca sola al verse (si el sistema no pide menos movimiento).
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting && v.muted && v.paused) v.play().catch(() => {})
    else if (!e.isIntersecting && v.muted && !v.paused) v.pause()
  }, { threshold: 0.35 })
  io.observe(v)
})
onBeforeUnmount(() => io?.disconnect())
</script>

<style scoped>
.kx-video { background: var(--kx-bg); }
.kx-video-head { display: grid; gap: 18px; justify-items: center; text-align: center; max-width: 760px; margin: 0 auto clamp(30px, 5vw, 56px); }
.kx-video-stage { perspective: 1600px; }
.kx-video-frame {
  position: relative; border-radius: clamp(18px, 3vw, 32px); overflow: hidden; background: #000;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 60px 120px -40px rgba(232, 50, 30, 0.55), 0 30px 60px -30px rgba(0, 0, 0, 0.9);
  transform: rotateX(calc((1 - var(--p, 1)) * 26deg)) scale(calc(0.84 + var(--p, 1) * 0.16)) translateY(calc((1 - var(--p, 1)) * 40px));
  transform-origin: 50% 100%; will-change: transform;
}
.kx-video-bar { position: absolute; top: 0; left: 0; right: 0; display: flex; align-items: center; gap: 6px; padding: 12px 16px; background: linear-gradient(180deg, rgba(0, 0, 0, 0.6), transparent); pointer-events: none; }
.kx-video-bar i { width: 10px; height: 10px; border-radius: 50%; background: rgba(255, 255, 255, 0.35); }
.kx-video-bar i:first-child { background: #ff5f57; } .kx-video-bar i:nth-child(2) { background: #febc2e; } .kx-video-bar i:nth-child(3) { background: #28c840; }
.kx-video-bar span { margin-left: 8px; font-size: 0.8rem; font-weight: 700; color: rgba(255, 255, 255, 0.7); }
.kx-video-el { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: cover; background: linear-gradient(135deg, #2a140d, #0d0b0a); cursor: pointer; }
.kx-video-sound {
  position: absolute; right: clamp(10px, 2vw, 20px); bottom: clamp(10px, 2vw, 20px); display: inline-flex; align-items: center; gap: 8px;
  min-height: 42px; padding: 0 16px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.25); cursor: pointer;
  font: inherit; font-weight: 800; font-size: 0.9rem; color: #fff; background: rgba(13, 11, 10, 0.6);
  backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); transition: background-color 0.2s;
}
.kx-video-sound:hover { background: rgba(241, 91, 40, 0.85); }
.kx-video-sound svg { width: 18px; height: 18px; }
.kx-video-play {
  position: absolute; left: 50%; top: 50%; width: clamp(64px, 9vw, 96px); height: clamp(64px, 9vw, 96px); transform: translate(-50%, -50%);
  border-radius: 50%; border: 0; cursor: pointer; display: grid; place-items: center; color: #fff;
  background: var(--kx-grad); box-shadow: 0 0 0 10px rgba(241, 91, 40, 0.18), 0 20px 50px -10px rgba(241, 91, 40, 0.8);
  transition: transform 0.25s;
  animation: kx-pulse 2.4s ease-in-out infinite;
}
.kx-video-play:hover { transform: translate(-50%, -50%) scale(1.08); }
.kx-video-play svg { width: 40%; height: 40%; margin-left: 6%; }
@keyframes kx-pulse { 50% { box-shadow: 0 0 0 22px rgba(241, 91, 40, 0.06), 0 20px 50px -10px rgba(241, 91, 40, 0.8); } }
</style>
