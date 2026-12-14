<!-- Línea de estado contextual (B1): hint de una línea según la herramienta
     activa, arriba-centro, debajo de la topbar. Se oculta con Seleccionar
     (nada especial que decir) — ver spec B1 "Línea de estado contextual". -->
<template>
  <div v-if="text" class="status-line">{{ text }}</div>
</template>

<script setup>
import { computed } from 'vue'
import { useProjectStore } from '../../stores/project'

const project = useProjectStore()

// Claves = valores reales de project.tool (ver Ruling de la Task 2: 'ruler'
// es el nombre interno, aunque el spec lo llame 'measure').
const HINTS = {
  orbit: 'Arrastrá para girar la cámara',
  pan: 'Arrastrá para desplazar la vista',
  zoom: 'Arrastrá arriba/abajo para acercar o alejar · doble toque para ver todo',
  move: 'Agarrá el mueble cerca de una esquina y llevala a otra esquina: se pega sola',
  rotate: 'Tocá una cara para elegir el eje, después arrastrá para rotar',
  push: 'Tocá una cara para elegir dónde empujar, después arrastrá',
  ruler: 'Tocá dos puntos para medir',
  tape: 'Tocá un punto y arrastrá para trazar una guía',
  section: 'Tocá una cara para cortar ahí',
  hole: 'Elegí una cara y dibujá el hueco · Pasante o profundidad en la barra'
}

// Con el dedo, las herramientas de precisión usan una mira arriba del dedo
// (ver PRECISE_TOOLS en ThreeViewer): el punto se marca al levantar.
const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
const TOUCH_HINTS = {
  ruler: 'Apoyá el dedo, llevá la mira al punto y levantá · dos puntos = una cota',
  tape: 'Apoyá el dedo, llevá la mira al punto y levantá para empezar la guía',
  hole: 'Elegí una cara · apoyá, llevá la mira y levantá para marcar cada punto',
  sketch: 'Apoyá el dedo, llevá la mira y levantá para marcar cada punto'
}

const text = computed(() => {
  // Mueble desagrupado: se eligen y mueven sus piezas de a una.
  const open = project.openModuleId && project.modules.find((m) => m.id === project.openModuleId)
  if (open && !project.tool) return `Piezas de «${open.name}»: clic elige · arrastrá o usá las flechas para mover · Esc o doble clic afuera para agrupar`
  if (coarse && TOUCH_HINTS[project.tool]) return TOUCH_HINTS[project.tool]
  if (project.tool === 'paint') {
    return project.activeMaterial
      ? 'Tocá una pieza para pintarla'
      : 'Elegí un material antes de pintar'
  }
  return HINTS[project.tool] || ''
})
</script>

<style scoped>
.status-line {
  position: absolute;
  top: calc(var(--tt, 0px) + 56px); /* debajo del selector 3D/2D (antes lo tapaba) */
  left: 50%;
  transform: translateX(-50%);
  z-index: var(--su-z-overlay);
  background: var(--su-panel);
  color: var(--su-text-dim);
  border: 1px solid var(--su-border);
  border-radius: var(--su-radius);
  box-shadow: var(--su-shadow-float);
  padding: 6px 14px;
  font-size: 0.82rem;
  white-space: normal;
  max-width: calc(100% - 120px);
  text-align: center;
  pointer-events: none;
}
</style>
