// Geometría pura del corte (E2b — herramienta Hueco). Sin Three, sin Vue.
// Ver docs/superpowers/specs/2026-09-09-aberturas-e2b-hueco-csg-design.md
const MM = 1 / 1000
const CUT_THROUGH_MM = 100000

const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

// Vértices del frente (en el plano) y del fondo (desplazado sobre -normal),
// en metros. depthMm número = nicho ciego; 'through' = pasante centrado.
function prismVerts(plane, profile, depthMm) {
  const { origin, normal, xAxis } = plane
  const yAxis = cross3(normal, xAxis)
  const through = depthMm === 'through'
  const D = through ? CUT_THROUGH_MM : depthMm
  // frente: si 'through', se corre CUT_THROUGH_MM/2 hacia +normal para centrar
  const shift = through ? CUT_THROUGH_MM / 2 : 0
  const front = profile.map(([u, v]) => [
    (origin[0] + u * xAxis[0] + v * yAxis[0] + shift * normal[0]) * MM,
    (origin[1] + u * xAxis[1] + v * yAxis[1] + shift * normal[1]) * MM,
    (origin[2] + u * xAxis[2] + v * yAxis[2] + shift * normal[2]) * MM,
  ])
  const back = front.map((p) => [
    p[0] - D * MM * normal[0],
    p[1] - D * MM * normal[1],
    p[2] - D * MM * normal[2],
  ])
  return { front, back }
}

export function cutPrism(plane, profile, depthMm) {
  if (!profile || profile.length < 3) return { positions: [], indices: [], uvs: [] }
  const { front, back } = prismVerts(plane, profile, depthMm)
  const N = front.length
  const positions = []
  const push = (p) => positions.push(p[0], p[1], p[2])
  // 0..N-1 = front, N..2N-1 = back
  front.forEach(push)
  back.forEach(push)
  // UV planares del perfil (en metros), iguales para el anillo frontal y el
  // trasero. three-bvh-csg EXIGE que ambos brushes declaren los mismos
  // atributos: sin 'uv' el Evaluator tira "Attribute uv not available on
  // geometry." contra cualquier BoxGeometry/ExtrudeGeometry (que sí lo trae).
  const uvs = []
  for (let r = 0; r < 2; r++) for (const [u, v] of profile) uvs.push(u * MM, v * MM)
  const indices = []
  // tapa frontal (fan) — mirando hacia +normal
  for (let i = 1; i < N - 1; i++) indices.push(0, i, i + 1)
  // tapa trasera (fan invertido)
  for (let i = 1; i < N - 1; i++) indices.push(N, N + i + 1, N + i)
  // laterales: por cada arista (i, i+1) del perfil, un quad front→back.
  // Orden (i, N+j, j) / (i, N+i, N+j) — NO (i, j, N+j) / (i, N+j, N+i): con
  // un perfil CCW (visto desde +normal) ese orden daba la normal de las
  // caras laterales apuntando HACIA ADENTRO del prisma (verificado con
  // cross product a mano y con una resta CSG de control contra un
  // BoxGeometry de referencia en la misma posición: con el orden viejo la
  // pared GANABA volumen al "restarle" el hueco en vez de perderlo).
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N
    // front[i], front[j], back[j], back[i]
    indices.push(i, N + j, j)
    indices.push(i, N + i, N + j)
  }
  return { positions, indices, uvs }
}

export function bboxIntersects(a, b) {
  return a.min[0] <= b.max[0] && a.max[0] >= b.min[0] &&
    a.min[1] <= b.max[1] && a.max[1] >= b.min[1] &&
    a.min[2] <= b.max[2] && a.max[2] >= b.min[2]
}

// Cuánto (en mm) tiene que medir un corte 'through' CENTRADO en plane.origin
// para cubrir por completo una malla puntual (su bbox de mundo, en METROS,
// mismo sistema que Three.js) a lo largo de plane.normal, sin alcanzar nada
// más lejos. Reemplaza el CUT_THROUGH_MM fijo de 100 m cuando se conoce
// exactamente qué pieza/pared toca el corte (ver ThreeViewer.vue,
// boundedThroughDepth()) — así un corte "pasante" atraviesa SOLO esa pieza en
// vez de cualquier otra cosa alineada a cualquier distancia en esa dirección.
export function throughDepthForBBox(plane, bboxM, marginMm = 20) {
  const { origin, normal } = plane
  const originM = [origin[0] * MM, origin[1] * MM, origin[2] * MM]
  let maxAbsM = 0
  for (const x of [bboxM.min[0], bboxM.max[0]]) {
    for (const y of [bboxM.min[1], bboxM.max[1]]) {
      for (const z of [bboxM.min[2], bboxM.max[2]]) {
        const d = (x - originM[0]) * normal[0] + (y - originM[1]) * normal[1] + (z - originM[2]) * normal[2]
        maxAbsM = Math.max(maxAbsM, Math.abs(d))
      }
    }
  }
  return maxAbsM / MM * 2 + marginMm
}

export function cutWorldBBox(plane, profile, depthMm) {
  if (!profile || profile.length < 3) return { min: [0, 0, 0], max: [0, 0, 0] }
  const { front, back } = prismVerts(plane, profile, depthMm)
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const p of [...front, ...back]) {
    for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]) }
  }
  return { min, max }
}
