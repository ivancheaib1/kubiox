// Matemática pura del corte en ángulo (bisel real) de una "Pieza suelta"
// (structure.single, cut_angle_start/cut_angle_end). Sin dependencias de
// Three.js para ser testeable — mismo patrón que PushPullTool.js/RotateTool.js.

const DEG = Math.PI / 180
const rawOffset = (w, angle) => (angle === 90 ? 0 : w / Math.tan(angle * DEG))

// Desplazamiento vertical del borde X+ en cada extremo (inferior/superior)
// respecto al borde X-, para tallar el bisel — ver beveledPieceGeometry en
// ThreeViewer.vue. Un ángulo de 45° hace que el corte "suba" (o "baje") una
// distancia igual al ancho completo de la pieza — correcto para una moldura
// angosta (ancho chico frente al alto), pero si la pieza es más ancha que
// alta ese desplazamiento supera el alto entero: el vértice del corte de un
// extremo termina más allá del extremo opuesto, cruzando la geometría sobre
// sí misma (bug reportado: "corta arriba y abajo" cuando solo se pidió un
// extremo). Acá se acota la SUMA de ambos desplazamientos a un margen del
// alto real de la pieza, escalando ambos por igual si hace falta, para que
// el corte de un extremo nunca invada al del otro.
export function clampedBevelOffsets(w, h, angleStart, angleEnd, margin = 0.95) {
  let offB = rawOffset(w, angleStart)
  let offT = rawOffset(w, angleEnd)
  const sum = offB + offT
  const maxSum = h * margin
  if (sum > maxSum) {
    const scale = maxSum / sum
    offB *= scale
    offT *= scale
  }
  return { offB, offT }
}
