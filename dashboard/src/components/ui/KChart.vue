<!-- Gráfico liviano con Chart.js: la librería se carga recién cuando hace falta
     (import dinámico, va en un archivo aparte) y solo con los tipos usados
     (línea, barras, dona). Se dibuja al entrar en pantalla, con animación, y toma
     el color de acento del panel (--k-accent). Props: type ('line' | 'bar' |
     'doughnut'), labels, series [{ label, data, color?, colors? }], money (formato $). -->
<template>
  <div ref="box" class="k-chart" :style="{ height }">
    <canvas ref="canvas" role="img" :aria-label="ariaLabel"></canvas>
    <p v-if="empty" class="k-chart-empty"><KIcon name="chart" :size="26" />{{ emptyText }}</p>
  </div>
</template>

<script>
// Carga única de Chart.js (compartida por todos los gráficos de la página).
let chartLib = null
function loadChart() {
  if (!chartLib) {
    // chartSetup.js importa solo las piezas usadas (el resto de Chart.js no se descarga).
    chartLib = import('./chartSetup.js').then((m) => m.Chart)
  }
  return chartLib
}
</script>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import KIcon from './KIcon.vue'

const props = defineProps({
  type: { type: String, default: 'line' },
  labels: { type: Array, default: () => [] },
  series: { type: Array, default: () => [] },
  money: Boolean,
  height: { type: String, default: '240px' },
  emptyText: { type: String, default: 'Todavía no hay datos' },
  ariaLabel: { type: String, default: 'Gráfico' }
})
const box = ref(null)
const canvas = ref(null)
let chart = null
let io = null
const empty = computed(() => !props.series.some((s) => (s.data || []).some((v) => Number(v) > 0)))

const cssVar = (name, fallback) => (box.value && getComputedStyle(box.value).getPropertyValue(name).trim()) || fallback
const fmt = (v) => (props.money ? `$${Number(v).toLocaleString('es-PY', { maximumFractionDigits: 0 })}` : Number(v).toLocaleString('es-PY'))
// Paleta para la dona: acento del panel + tonos que combinan.
const PALETTE = ['#f15b28', '#7c3aed', '#0d9488', '#2563eb', '#eab308', '#db2777', '#64748b']

function config() {
  const accent = cssVar('--k-accent', '#f15b28')
  const grid = 'rgba(26, 26, 26, 0.06)'
  const faint = 'rgba(26, 26, 26, 0.45)'
  const isDonut = props.type === 'doughnut'
  const datasets = props.series.map((s, i) => {
    const color = s.color || (i === 0 ? accent : PALETTE[(i + 1) % PALETTE.length])
    if (isDonut) {
      return { label: s.label, data: s.data, backgroundColor: s.colors || PALETTE.map((c, j) => (j === 0 ? accent : c)), borderWidth: 3, borderColor: '#fff', hoverOffset: 8 }
    }
    if (props.type === 'bar') {
      return { label: s.label, data: s.data, backgroundColor: s.colors || color, hoverBackgroundColor: s.colors || color, borderRadius: 8, borderSkipped: false, maxBarThickness: 34 }
    }
    return {
      label: s.label, data: s.data, borderColor: color, borderWidth: 2.5, cubicInterpolationMode: 'monotone', pointRadius: 0, pointHoverRadius: 5,
      pointBackgroundColor: color, fill: true,
      // Degradado vertical del color hacia transparente.
      backgroundColor: (ctx) => {
        const { chartArea, ctx: c } = ctx.chart
        if (!chartArea) return 'transparent'
        const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom)
        g.addColorStop(0, color + '55')
        g.addColorStop(1, color + '00')
        return g
      }
    }
  })
  return {
    type: props.type,
    data: { labels: props.labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 1100, easing: 'easeOutQuart' },
      interaction: { mode: isDonut ? 'nearest' : 'index', intersect: false },
      cutout: isDonut ? '68%' : undefined,
      plugins: {
        legend: { display: isDonut || props.series.length > 1, position: 'bottom', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, padding: 14, color: faint } },
        tooltip: {
          backgroundColor: '#15110f', padding: 10, cornerRadius: 10, titleFont: { weight: '700' },
          callbacks: { label: (c) => ` ${c.dataset.label || c.label}: ${fmt(c.parsed?.y ?? c.parsed)}` }
        }
      },
      scales: isDonut ? {} : {
        x: { grid: { display: false }, ticks: { color: faint, maxRotation: 0, autoSkip: true, autoSkipPadding: 12 }, border: { display: false } },
        y: { beginAtZero: true, grid: { color: grid }, border: { display: false }, ticks: { color: faint, precision: 0, callback: (v) => fmt(v) } }
      }
    }
  }
}

async function draw() {
  if (!canvas.value) return
  const Chart = await loadChart()
  if (chart) { chart.destroy(); chart = null }
  chart = new Chart(canvas.value, config())
}
onMounted(() => {
  // Recién al entrar en pantalla: no carga la librería ni anima de más.
  io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); io = null; draw() } }, { threshold: 0.2 })
  io.observe(box.value)
})
watch(() => [props.labels, props.series], () => { if (chart) draw() }, { deep: true })
onBeforeUnmount(() => { io?.disconnect(); chart?.destroy() })
</script>

<style scoped>
.k-chart { position: relative; width: 100%; }
.k-chart-empty { position: absolute; inset: 0; margin: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; font-size: 0.85rem; color: var(--k-faint); pointer-events: none; }
.k-chart-empty .k-icon { color: var(--k-accent); opacity: 0.6; }
</style>
