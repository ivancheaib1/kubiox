<!-- Selector de color propio para los <input type="color"> del editor. El del
     navegador se abre a la derecha del control y desde la bandeja de la derecha
     quedaba afuera de la pantalla (y su lugar no se puede mover). Este se ubica
     siempre adentro de la ventana (abajo o arriba, corrido para el lado que
     haga falta): cuadro de saturación/brillo, barra de tono, colores rápidos y
     el código hex. Cada cambio dispara 'input' (y al cerrar 'change') en el
     control original, así los paneles no cambian nada. Con teclado sigue el nativo. -->
<template>
  <div v-if="st" class="tcm-back" @pointerdown.self="close" @wheel.passive="close">
    <div class="tcm" role="dialog" aria-label="Elegir color" :style="st.style" @keydown.esc.stop="close">
      <div ref="sv" class="tcm-sv" :style="{ background: `hsl(${st.h}, 100%, 50%)` }" @pointerdown="svDown">
        <div class="tcm-sv-w"></div><div class="tcm-sv-b"></div>
        <i class="tcm-dot" :style="{ left: st.s * 100 + '%', top: (1 - st.v) * 100 + '%', background: hex }"></i>
      </div>
      <input class="tcm-hue" type="range" min="0" max="360" step="1" :value="st.h" aria-label="Tono" @input="st.h = +$event.target.value; st.exact = null; emitInput()" />
      <div class="tcm-sw">
        <button v-for="c in SWATCHES" :key="c" :style="{ background: c }" :title="c" :aria-label="c" @click="setHex(c)"></button>
      </div>
      <div class="tcm-row">
        <span class="tcm-prev" :style="{ background: hex }"></span>
        <input class="tcm-hex" :value="hex" maxlength="7" aria-label="Código del color" @change="setHex($event.target.value)" @keydown.enter="setHex($event.target.value); close()" />
        <button class="tcm-ok" @click="close">Listo</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'

// Blancos y maderas de placas (MAVEQ), grises, negros y algunos colores vivos.
const SWATCHES = ['#ffffff', '#f5f5f0', '#f1f1ec', '#e5e1d8', '#c9a47a', '#d2b48c', '#b98e5e', '#a57b52', '#8b5e3c', '#7a5236', '#5e3f2a',
  '#8e9091', '#5f6368', '#333333', '#1a1a1a', '#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#16a085', '#2980b9', '#8e44ad']

const st = ref(null) // { h, s, v, style }
const sv = ref(null)
let target = null
let startValue = ''

const hex = computed(() => (st.value ? st.value.exact || hsvToHex(st.value.h, st.value.s, st.value.v) : '#000000'))

// Llamar desde un mousedown (captura) del contenedor.
function onMouseDown(e) {
  const inp = e.target.closest?.('input[type="color"]')
  if (!inp || inp.disabled || e.button !== 0) return
  e.preventDefault()
  target = inp
  startValue = inp.value
  const [h, s, v] = hexToHsv(inp.value || '#ffffff')
  const r = inp.getBoundingClientRect()
  const W = 236, H = 300
  const left = Math.max(8, Math.min(r.right - W, window.innerWidth - W - 8))
  const down = window.innerHeight - r.bottom - 8 >= H || r.top < H
  const top = down ? Math.min(r.bottom + 4, window.innerHeight - H - 8) : Math.max(8, r.top - H - 4)
  st.value = { h, s, v, exact: null, style: { left: `${left}px`, top: `${top}px`, width: `${W}px` } }
}
function emitInput() {
  if (!target) return
  target.value = hex.value
  target.dispatchEvent(new Event('input', { bubbles: true }))
}
function close() {
  if (target && target.value !== startValue) target.dispatchEvent(new Event('change', { bubbles: true }))
  target = null
  st.value = null
}
function setHex(v) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(v).trim())
  if (!m) return
  const [h, s, val] = hexToHsv(`#${m[1]}`)
  Object.assign(st.value, { h, s, v: val, exact: `#${m[1].toLowerCase()}` }) // el color tal cual, sin redondeo
  emitInput()
}
function svDown(e) {
  const el = sv.value
  const move = (ev) => {
    const r = el.getBoundingClientRect()
    st.value.s = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width))
    st.value.v = 1 - Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height))
    st.value.exact = null
    emitInput()
  }
  move(e)
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}

function hexToHsv(hx) {
  const n = parseInt(hx.replace('#', ''), 16) || 0
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  let h = 0
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [Math.round(((h * 60) + 360) % 360), max ? d / max : 0, max]
}
function hsvToHex(h, s, v) {
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)) }
  return '#' + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('')
}
defineExpose({ onMouseDown })
</script>

<style scoped>
.tcm-back { position: fixed; inset: 0; z-index: 120; }
.tcm { position: fixed; box-sizing: border-box; display: flex; flex-direction: column; gap: 8px; padding: 10px;
  background: var(--su-panel); color: var(--su-text); border: 1px solid var(--su-border-strong); border-radius: 6px; box-shadow: var(--su-shadow-float); }
.tcm-sv { position: relative; height: 130px; border-radius: 4px; cursor: crosshair; touch-action: none; overflow: hidden; }
.tcm-sv-w, .tcm-sv-b { position: absolute; inset: 0; }
.tcm-sv-w { background: linear-gradient(to right, #fff, rgba(255, 255, 255, 0)); }
.tcm-sv-b { background: linear-gradient(to top, #000, rgba(0, 0, 0, 0)); }
.tcm-dot { position: absolute; width: 12px; height: 12px; margin: -7px 0 0 -7px; border: 2px solid #fff; border-radius: 50%; box-shadow: 0 0 0 1px rgba(0, 0, 0, .5); pointer-events: none; }
.tcm-hue { width: 100%; margin: 0; height: 12px; appearance: none; -webkit-appearance: none; border-radius: 6px;
  background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00); }
.tcm-hue::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; border-radius: 50%; background: #fff; border: 1px solid #555; }
.tcm-hue::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; background: #fff; border: 1px solid #555; }
.tcm-sw { display: grid; grid-template-columns: repeat(11, 1fr); gap: 3px; }
.tcm-sw button { aspect-ratio: 1; padding: 0; border: 1px solid var(--su-border-strong); border-radius: 3px; cursor: pointer; }
.tcm-sw button:hover { outline: 2px solid var(--su-accent); }
.tcm-row { display: flex; align-items: center; gap: 6px; }
.tcm-prev { width: 26px; height: 26px; flex: none; border-radius: 4px; border: 1px solid var(--su-border-strong); }
.tcm-hex { flex: 1; min-width: 0; padding: 4px 6px; background: var(--su-panel-2); border: 1px solid var(--su-border-strong); border-radius: 4px; color: var(--su-text); font: 12.5px ui-monospace, monospace; }
.tcm-ok { padding: 5px 10px; border: 0; border-radius: 4px; background: var(--su-accent); color: #fff; cursor: pointer; font-size: 12.5px; }
</style>
