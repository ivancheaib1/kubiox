// Dónde va cada tornillo de armado (confirmat 7×50) en cualquier mueble: en cada unión
// a tope —el canto de una placa contra la cara de otra (base y tapa contra los
// laterales, parante entre base y tapa, travesaños, cajas de cajón…)— el tornillo entra
// por la cara de afuera de la placa que recibe la unión, centrado en el espesor de la
// otra. Van a 40 mm de cada punta de la unión (3 si es más larga que 600 mm).
// Se marcan como machining { type: 'screw' } en la pieza por la que entran: se ven en el
// 3D, salen en el CSV de mecanizado y en la lista de la pieza.

const AX = ['x', 'y', 'z']
const SIZE = { x: 'sx', y: 'sy', z: 'sz' }
const C = { x: 'cx', y: 'cy', z: 'cz' }
const EPS = 0.6 // mm: se considera "a tope" si las caras están a menos de esto
const EDGE = 40 // mm desde cada punta de la unión
const MIN_JOINT = 60 // mm: uniones más cortas no llevan tornillo
const r1 = (v) => Math.round(v * 10) / 10

// Piezas que se atornillan entre sí (placas del cuerpo y de las cajas de cajón).
const JOINS = new Set(['panel', 'drawer_part'])
// Las que no: el fondo de cajón va clavado y las piezas del zócalo interno ya traen
// sus tornillos (ver generateModule).
const SKIP = /^(Fondo cajón|Zócalo|Lateral zócalo|Travesaño zócalo|Faja|Separador)/

const lo = (b, a) => b[C[a]] - b[SIZE[a]] / 2
const hi = (b, a) => b[C[a]] + b[SIZE[a]] / 2
const thinAxis = (b) => AX.reduce((m, a) => (b[SIZE[a]] < b[SIZE[m]] ? a : m), 'x')

export function jointScrews(pieces) {
  // Las fajas de arriba de los bajos de cocina (top_rail) sí se atornillan, como la tapa.
  const list = pieces.filter((p) => p.box && JOINS.has(p.type) && (p.top_rail || !SKIP.test(p.name)) && !p.box.ry && !p.box.rx)
  const added = new Map() // pieza que recibe -> tornillos
  for (const B of list) {
    // Tapa de escritorio por encima: se fija con escuadras por debajo, no se atornilla desde arriba.
    if (B.fixing === 'brackets') continue
    const k = thinAxis(B.box) // B es una placa: su cara está sobre el eje k
    for (const A of list) {
      if (A === B) continue
      const ta = thinAxis(A.box)
      if (ta === k) continue // paralelas: no es una unión a tope
      // A tiene que llegar con su canto (sobre k) a una cara de B.
      let side = 0
      if (Math.abs(hi(A.box, k) - lo(B.box, k)) < EPS) side = 1 // B está "después" de A: entra por la cara de arriba de B
      else if (Math.abs(lo(A.box, k) - hi(B.box, k)) < EPS) side = -1
      if (!side) continue
      // Se tienen que superponer en los otros dos ejes.
      const others = AX.filter((a) => a !== k)
      const ov = others.map((a) => [Math.max(lo(A.box, a), lo(B.box, a)), Math.min(hi(A.box, a), hi(B.box, a))])
      if (ov.some(([a0, a1]) => a1 - a0 <= 1)) continue
      // m: a lo largo de la unión (el eje de A que no es su espesor); j: el espesor de A.
      const j = ta
      const m = others.find((a) => a !== j)
      const [m0, m1] = ov[others.indexOf(m)]
      const len = m1 - m0
      if (len < MIN_JOINT) continue
      const n = len > 600 ? 3 : 2
      const pts = n === 2 ? [m0 + Math.min(EDGE, len / 4), m1 - Math.min(EDGE, len / 4)] : [m0 + EDGE, (m0 + m1) / 2, m1 - EDGE]
      const jc = A.box[C[j]]
      // Entra por la cara de B opuesta a A.
      const faceK = side === 1 ? hi(B.box, k) : lo(B.box, k)
      const normal = [0, 0, 0]
      normal[AX.indexOf(k)] = side
      const arr = added.get(B) || []
      for (const pm of pts) {
        const w = { [k]: faceK, [j]: jc, [m]: pm }
        arr.push({
          type: 'screw', diameter: 7, length: 50, into: A.name, normal,
          pos: { x: r1(w.x - B.box.cx), y: r1(w.y - B.box.cy), z: r1(w.z - B.box.cz) }
        })
      }
      added.set(B, arr)
    }
  }
  for (const [B, arr] of added) B.machining = [...(B.machining || []).filter((x) => !(x.type === 'screw' && x.joint)), ...arr.map((x) => ({ ...x, joint: true }))]
  return pieces
}
