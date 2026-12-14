<!-- Miniatura (elevación frontal) de un mueble o accesorio de la biblioteca. Puro
     SVG: dibuja las piezas reales del motor; los accesorios, una caja a escala con
     su ícono. Decorativa: el nombre ya está en la tarjeta (aria-hidden). -->
<template>
  <svg class="thumb" :viewBox="`0 0 ${vbW} ${vbH}`" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <g :transform="`translate(${pad + offX} ${pad + offY}) scale(${k})`">
      <polygon v-if="shape.poly" :points="shape.poly" fill="var(--su-accent-soft, #dbeafe)" stroke="var(--su-accent, #2563eb)" :stroke-width="1.6 / k" stroke-linejoin="round" />
      <rect v-for="(r, i) in shape.rects" :key="i"
        :x="r.x" :y="r.y" :width="r.w" :height="r.h"
        :fill="fillOf(r.type)" class="part" />
    </g>
    <text v-if="icon" :x="vbW / 2" :y="vbH / 2" class="ico">{{ icon }}</text>
  </svg>
</template>

<script setup>
import { computed } from 'vue'
import { templateThumbnail, THUMB_FILL } from '../../engine/thumbnail.js'

const props = defineProps({
  template: { type: Object, required: true },
  view: { type: String, default: 'front' }
})

const vbW = 100, vbH = 84, pad = 6

const icon = computed(() => (props.template.isAccessory || props.template.isOpening ? props.template.icon : ''))

// Accesorios: caja proporcional a sus medidas (sin piezas de corte).
const shape = computed(() => {
  const t = props.template
  if (t.isShape) {
    // Figura: su perfil visto desde arriba.
    const d = t.defaults
    return { width: d.width, height: d.depth, rects: [], poly: t.profile.map(([u, v]) => `${u},${d.depth - v}`).join(' ') }
  }
  if (t.isAccessory || t.isOpening) {
    const d = t.defaults
    return { width: d.width, height: d.height, rects: [{ x: 0, y: 0, w: d.width, h: d.height, type: 'default' }] }
  }
  return templateThumbnail(t, props.view)
})

// Escala uniforme para que entre en el recuadro, centrada.
const k = computed(() => Math.min((vbW - 2 * pad) / shape.value.width, (vbH - 2 * pad) / shape.value.height))
const offX = computed(() => (vbW - 2 * pad - shape.value.width * k.value) / 2)
const offY = computed(() => (vbH - 2 * pad - shape.value.height * k.value) / 2)

const fillOf = (type) => THUMB_FILL[type] || THUMB_FILL.default
</script>

<style scoped>
.thumb { width: 100%; height: 100%; display: block; }
.part { stroke: #7d766a; stroke-width: 1; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
.ico { font-size: 26px; text-anchor: middle; dominant-baseline: central; }
</style>
