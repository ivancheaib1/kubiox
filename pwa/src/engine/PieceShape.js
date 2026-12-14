// Contorno 2D (en el plano perpendicular al eje delgado de la pieza) con
// esquinas redondeadas. Sin THREE.js — devuelve el contorno como lista de
// segmentos que ThreeViewer.vue traduce a llamadas THREE.Shape (moveTo/
// lineTo/quadraticCurveTo). Mismo patrón que WavyBand.js: la matemática
// pura vive acá, la construcción del THREE.Shape en el visor.
//
// u/v: las dos dimensiones de la pieza en el plano del contorno (mismas
// unidades que llame quien invoque — el motor usa metros vía
// GeometryEngine). corners: {uv00,uv10,uv01,uv11} en 0-100 (%, faltantes
// = 0) — el radio real de cada esquina es pct% × la mitad del lado más
// corto entre u y v. Como el radio de CUALQUIER esquina nunca supera la
// mitad del lado más corto, dos esquinas contiguas nunca pueden
// superponerse (su suma nunca supera el lado más corto, que a su vez
// nunca supera ningún lado real de la pieza).
export function roundedRectContour(u, v, corners = {}) {
  const c = { uv00: 0, uv10: 0, uv01: 0, uv11: 0, ...corners }
  const shortSide = Math.min(u, v)
  const radius = (pct) => (pct / 100) * (shortSide / 2)
  const r00 = radius(c.uv00)
  const r10 = radius(c.uv10)
  const r01 = radius(c.uv01)
  const r11 = radius(c.uv11)
  const hu = u / 2
  const hv = v / 2
  const segs = []
  segs.push({ type: 'move', to: { u: -hu + r00, v: -hv } })
  segs.push({ type: 'line', to: { u: hu - r10, v: -hv } })
  if (r10 > 0) segs.push({ type: 'quadratic', control: { u: hu, v: -hv }, to: { u: hu, v: -hv + r10 } })
  segs.push({ type: 'line', to: { u: hu, v: hv - r11 } })
  if (r11 > 0) segs.push({ type: 'quadratic', control: { u: hu, v: hv }, to: { u: hu - r11, v: hv } })
  segs.push({ type: 'line', to: { u: -hu + r01, v: hv } })
  if (r01 > 0) segs.push({ type: 'quadratic', control: { u: -hu, v: hv }, to: { u: -hu, v: hv - r01 } })
  segs.push({ type: 'line', to: { u: -hu, v: -hv + r00 } })
  if (r00 > 0) segs.push({ type: 'quadratic', control: { u: -hu, v: -hv }, to: { u: -hu + r00, v: -hv } })
  return segs
}

// Contorno de un rectángulo con UNA esquina cortada por una diagonal recta de
// punta a punta (sin porcentaje: a diferencia de roundedRectContour, siempre
// usa el ancho/profundidad completos — hace falta para cerrar el hueco
// triangular del esquinero diamante, ver generateCorner en ModuleTemplate.js).
// Resultado: un triángulo (3 de las 4 esquinas del rectángulo; la cortada
// desaparece y sus dos aristas se reemplazan por la hipotenusa entre sus
// vecinas). corner: 'uv00'|'uv10'|'uv11'|'uv01', la esquina a eliminar.
export function cornerCutRectContour(u, v, corner = 'uv11') {
  const hu = u / 2
  const hv = v / 2
  const points = {
    uv00: { u: -hu, v: -hv },
    uv10: { u: hu, v: -hv },
    uv11: { u: hu, v: hv },
    uv01: { u: -hu, v: hv }
  }
  const order = ['uv00', 'uv10', 'uv11', 'uv01'] // sentido antihorario
  const kept = order.filter((k) => k !== corner)
  return [
    { type: 'move', to: points[kept[0]] },
    { type: 'line', to: points[kept[1]] },
    { type: 'line', to: points[kept[2]] }
  ]
}

// Placa con corte en L (base/tapa/estantes del esquinero, generateCorner): el
// rectángulo u×v con un rectángulo nu×nv sacado en la esquina `corner`; con
// diagonal, en vez del escalón va una recta entre las dos puntas del corte
// (esquinero diamante). Mismo plano u,v y nombres de esquina que
// cornerCutRectContour ('uvAB': A = signo en u, B = signo en v).
export function lNotchRectContour(u, v, nu, nv, corner = 'uv11', diagonal = false) {
  const hu = u / 2, hv = v / 2
  // Para uv11 (antihorario); las otras esquinas se espejan.
  let pts = [
    { u: -hu, v: -hv }, { u: hu, v: -hv }, { u: hu, v: hv - nv },
    ...(diagonal ? [] : [{ u: hu - nu, v: hv - nv }]),
    { u: hu - nu, v: hv }, { u: -hu, v: hv }
  ]
  const su = corner[2] === '1' ? 1 : -1, sv = corner[3] === '1' ? 1 : -1
  pts = pts.map((p) => ({ u: p.u * su, v: p.v * sv }))
  if (su * sv < 0) pts.reverse() // un solo espejo invierte el sentido de giro
  return pts.map((to, i) => ({ type: i ? 'line' : 'move', to }))
}

// Las dos cajas rectangulares de una placa con corte en L (para dibujos que
// trabajan con cajas, como la vista 3D del armado). Con corte en diagonal o
// pieza girada: la caja entera.
export function lNotchBoxes(p) {
  const n = p.shape?.l_notch
  const b = p.box
  if (!n || n.diagonal || b.ry) return [b]
  const us = n.corner[2] === '1' ? 1 : -1, vs = n.corner[3] === '1' ? 1 : -1
  return [
    { ...b, sz: b.sz - n.u, cz: b.cz - us * n.u / 2 },
    { ...b, sx: b.sx - n.v, cx: b.cx - vs * n.v / 2, sz: n.u, cz: b.cz + us * (b.sz - n.u) / 2 }
  ]
}

// Aplica el mismo valor de una esquina a varias piezas a la vez (selección
// múltiple, Fase 5): dado el shape_overrides ya existente de un módulo y la
// lista de nombres de pieza a modificar, devuelve un objeto NUEVO (no muta
// el original) con esa esquina seteada en todas ellas, preservando el resto
// de los datos de cada pieza (otras esquinas, y las piezas no listadas).
export function applyCornerRadiusToOverrides(existingOverrides, pieceNames, cornerKey, value) {
  const result = { ...existingOverrides }
  for (const name of pieceNames) {
    const prev = result[name]?.corner_radii || {}
    result[name] = { corner_radii: { ...prev, [cornerKey]: value } }
  }
  return result
}

// Contorno 2D del corte a 45° del anclaje francés (spec 2026-09-11 §5, corregido
// tras la revisión final): el corte pasa por el CENTRO del rectángulo (línea
// v=u por el origen), no anclado a una esquina existente — así la pieza
// "mueble" (rotada 180° en ThreeViewer.vue) es el complemento geométrico EXACTO
// de la pieza "pared", y ambas encajan sin superponerse. u = eje del ancho del
// listón (stripWidth), v = eje del espesor (thickness).
// Con el corte centrado, el desplazamiento en u y en v del lado diagonal es
// `cut` (= thickness, salvo que stripWidth sea menor — clamp). Los 4 puntos
// devueltos son la mitad "derecha" del rectángulo (P1→B→C→P2, cerrando de P2 a
// P1 por la diagonal); la mitad "izquierda" es su reflexión de 180°, aplicada
// en el visor, no acá.
export function frenchCleatContour(stripWidth, thickness) {
  const hu = stripWidth / 2
  const hv = thickness / 2
  const cut = Math.min(thickness, stripWidth) // clamp: el corte no puede superar el ancho
  return [
    { u: -cut / 2, v: -hv }, // P1: sobre el borde inferior, a mitad del corte del centro
    { u: hu, v: -hv }, // B: esquina inferior-derecha, intacta
    { u: hu, v: hv }, // C: esquina superior-derecha, intacta
    { u: cut / 2, v: hv } // P2: sobre el borde superior, a mitad del corte del centro
  ]
}

// Calado (tirador "calado" de los frentes de cajón): rectángulo u×v con un
// corte en uno de sus bordes. cfg (mismas unidades que u/v):
//   width  ancho del corte en el borde (abertura)
//   height profundidad del corte hacia adentro del frente
//   edge   'top' | 'bottom' | 'left' | 'right' — borde donde va
//   align  'center' | 'start' | 'end' — centrado, o llegando hasta un costado
//          (start = izquierda en bordes horizontales, arriba en verticales)
//   slant  inclinación de los lados del corte en grados (0 = rectos)
//   radius curva de las esquinas del corte
// Se arma como si el corte estuviera arriba (a = a lo largo del borde, b =
// hacia afuera) y se rota al borde pedido con una rotación (conserva el
// sentido antihorario). Las esquinas del corte se redondean con curvas
// cuadráticas. Devuelve segmentos como roundedRectContour.
export function caladoContour(u, v, cfg) {
  const edge = cfg.edge || 'top'
  const horizontal = edge === 'top' || edge === 'bottom'
  const L = horizontal ? u : v // largo del borde
  const P = horizontal ? v : u // ancho perpendicular
  const hL = L / 2
  const hP = P / 2
  const h = Math.max(0, Math.min(cfg.height, P * 0.6))
  const w = Math.max(0, Math.min(cfg.width, L * 0.95))
  const align = cfg.align || 'center'
  // lado real del costado 'start' expresado en el eje a de cada borde
  const startSign = { top: -1, bottom: 1, left: 1, right: -1 }[edge]
  let x0, x1
  if (align === 'center') { x0 = -w / 2; x1 = w / 2 } else {
    const toPositive = (align === 'end' ? -startSign : startSign) > 0
    if (toPositive) { x1 = hL; x0 = hL - w } else { x0 = -hL; x1 = -hL + w }
  }
  const openLeft = x0 <= -hL + 1e-9 // el corte llega al costado izquierdo (a-)
  const openRight = x1 >= hL - 1e-9
  // Inclinación: los lados del corte se cierran hacia el fondo.
  const sides = (openLeft ? 0 : 1) + (openRight ? 0 : 1)
  let dx = h * Math.tan(Math.max(0, Math.min(cfg.slant || 0, 75)) * Math.PI / 180)
  if (sides) dx = Math.min(dx, Math.max(0, (x1 - x0 - 0.002) / sides))
  const bot = hP - h
  const r = Math.max(0, cfg.radius || 0)
  // Polígono (antihorario) con radio por vértice: solo se redondea el corte.
  const pts = [{ a: -hL, b: -hP, r: 0 }, { a: hL, b: -hP, r: 0 }]
  if (openRight) pts.push({ a: hL, b: bot, r: 0 })
  else pts.push({ a: hL, b: hP, r: 0 }, { a: x1, b: hP, r }, { a: x1 - dx, b: bot, r })
  if (openLeft) pts.push({ a: -hL, b: bot, r: 0 })
  else pts.push({ a: x0 + dx, b: bot, r }, { a: x0, b: hP, r }, { a: -hL, b: hP, r: 0 })
  const map = {
    top: (p) => ({ u: p.a, v: p.b }),
    bottom: (p) => ({ u: -p.a, v: -p.b }),
    left: (p) => ({ u: -p.b, v: p.a }),
    right: (p) => ({ u: p.b, v: -p.a })
  }[edge]
  return filletPolygon(pts).map((s) => ({
    ...s,
    to: map(s.to),
    ...(s.control ? { control: map(s.control) } : {})
  }))
}

// Polígono cerrado [{a,b,r}] → segmentos move/line/quadratic, redondeando cada
// vértice con su radio r (acotado a la mitad de los lados que lo tocan).
function filletPolygon(pts) {
  const n = pts.length
  const segs = []
  const dist = (p, q) => Math.hypot(q.a - p.a, q.b - p.b)
  const toward = (p, q, d) => {
    const len = dist(p, q) || 1
    return { a: p.a + (q.a - p.a) * d / len, b: p.b + (q.b - p.b) * d / len }
  }
  for (let i = 0; i < n; i++) {
    const p = pts[i]
    const prev = pts[(i - 1 + n) % n]
    const next = pts[(i + 1) % n]
    const d = Math.min(p.r || 0, dist(p, prev) / 2, dist(p, next) / 2)
    if (d <= 1e-9) {
      segs.push({ type: i === 0 ? 'move' : 'line', to: { a: p.a, b: p.b } })
      continue
    }
    const inPt = toward(p, prev, d)
    const outPt = toward(p, next, d)
    segs.push({ type: i === 0 ? 'move' : 'line', to: inPt })
    segs.push({ type: 'quadratic', control: { a: p.a, b: p.b }, to: outPt })
  }
  return segs
}

// Corte a 45° en un canto (agarre sin tirador de los frentes de cajón): contorno
// del perfil de la pieza, en el plano (u = a lo largo del lado cortado, v = espesor),
// con la esquina TRASERA (v = -thickness/2) del extremo u>0 (atPositive) o u<0
// biselada a 45°: `size` en u y en v (acotado al espesor, 0 = sin corte). Mismo
// sentido antihorario que frenchCleatContour, para extruirlo con la misma función.
export function edgeBevelContour(span, thickness, size, atPositive = true) {
  const hu = span / 2
  const hv = thickness / 2
  const s = Math.max(0, Math.min(size, thickness, span))
  const pts = [{ u: -hu, v: -hv }, { u: hu - s, v: -hv }]
  if (s < thickness) pts.push({ u: hu, v: -hv + s })
  pts.push({ u: hu, v: hv }, { u: -hu, v: hv })
  if (atPositive) return pts
  // Espejado en u (invierte el sentido): se recorre al revés para seguir antihorario.
  return pts.map((p) => ({ u: -p.u, v: p.v })).reverse()
}
