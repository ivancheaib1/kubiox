import gsap from 'gsap'

const SPREAD = 0.8

// Centroide de los objetos de render de un módulo (en metros, coords de mundo)
export function computeCentroid(renderObjs) {
  const c = [0, 0, 0]
  for (const o of renderObjs) {
    c[0] += o.position[0]
    c[1] += o.position[1]
    c[2] += o.position[2]
  }
  const n = renderObjs.length || 1
  return [c[0] / n, c[1] / n, c[2] / n]
}

// Dirección de explosión de una pieza desde el centroide del módulo
export function explodeDir(position, centroid) {
  return [
    (position[0] - centroid[0]) * SPREAD,
    (position[1] - centroid[1]) * SPREAD,
    (position[2] - centroid[2]) * SPREAD
  ]
}

// Animación GSAP de 0.5s (spec §7.2). state = {value}; onUpdate re-posiciona las piezas.
export function animateExplode(state, target, onUpdate) {
  return gsap.to(state, { value: target, duration: 0.5, ease: 'power2.inOut', onUpdate })
}
