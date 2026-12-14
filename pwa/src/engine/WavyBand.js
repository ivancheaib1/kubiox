// Contorno de un tapacanto "rizado": una tira ondulada, simétrica respecto a
// su eje central, en un espacio abstracto (pos = a lo largo del canto,
// off = desplazamiento en la dimensión delgada). ThreeViewer.vue mapea
// (pos, off) a coordenadas XY reales según qué eje sea el delgado en cada
// lado de la pieza (top/bottom vs left/right) — ver addBandingStrips.
//
// Un solo patrón fijo (sin amplitud/frecuencia configurable, YAGNI): ~1 onda
// cada 5cm de largo, acotado entre 3 y 12 ondas para que piezas muy cortas o
// muy largas no den un rizado ilegible ni carguen geometría de más.
export function wavyBandOutline(length, thin, { steps = 64 } = {}) {
  const amp = thin * 0.35
  const waves = Math.min(12, Math.max(3, Math.round(length / 0.05)))
  const half = length / 2
  const outer = []
  const inner = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const pos = -half + t * length
    const off = thin / 2 + amp * Math.sin(2 * Math.PI * waves * t)
    outer.push([pos, off])
    inner.push([pos, -off])
  }
  return { outer, inner, waves, amp }
}
