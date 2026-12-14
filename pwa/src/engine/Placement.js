// Posicionamiento de módulos en el ambiente: snap a vecinos, apilado, tope
// contra las paredes y anti-superposición. Puro (sin THREE.js ni Pinia) para
// poder testearlo y compartirlo entre el visor 3D (arrastre/gizmo) y el store
// (alta de un módulo nuevo por click, sin arrastre).
const SNAP_MM = 30

// Semiancho/semiprofundidad del rectángulo que ocupa en el mundo un módulo de
// w×d rotado rotationY grados alrededor de su propio centro (AABB rotado).
// Con rotación 0 da exactamente w/2, d/2 — el caso de siempre no cambia.
export function rotatedHalfExtents(w, d, rotationY = 0) {
  const rad = ((rotationY || 0) * Math.PI) / 180
  const c = Math.abs(Math.cos(rad))
  const s = Math.abs(Math.sin(rad))
  return { hw: (w * c + d * s) / 2, hd: (w * s + d * c) / 2 }
}

function clampToEnv(x, z, aw, ad, rotationY, env) {
  if (!env) return { x, z }
  const { hw, hd } = rotatedHalfExtents(aw, ad, rotationY)
  const cx = x + aw / 2
  const cz = z + ad / 2
  const clampedCx = Math.min(Math.max(cx, hw), Math.max(env.dimensions.length - hw, hw))
  const clampedCz = Math.min(Math.max(cz, hd), Math.max(env.dimensions.width - hd, hd))
  return { x: clampedCx - aw / 2, z: clampedCz - ad / 2 }
}

// Imán x/z: pega el rectángulo (dims, esquina nx/nz, girado rotationY) a las
// aristas de los vecinos CERCANOS (a menos de snapMm en los dos ejes: antes se
// alineaba con muebles del otro lado del ambiente). Usa la huella real girada
// de los dos módulos. Sin clamp, sin anti-superposición, sin apilado. Las
// paredes (isWall) no son objetivo (para eso está wallEdgeFlushSnap).
export function neighborEdgeSnap(modules, excludeId, dims, nx, nz, snapMm = SNAP_MM, rotationY = 0) {
  const r = neighborEdgeSnapDetail(modules, excludeId, dims, nx, nz, snapMm, rotationY)
  return { x: r.x, z: r.z }
}

// Igual que neighborEdgeSnap, pero además devuelve las guías para dibujar la
// "línea fantasma" donde va a quedar el mueble:
//   guides: [{ axis: 'x'|'z', at, from, to, y0, y1, engaged }]
//   - axis 'x': plano vertical x = at (mm), de z = from a z = to; 'z' al revés.
//   - engaged: el imán enganchó (el mueble queda ahí); si no, es la guía tenue
//     de "te estás acercando" (dentro de approachMm).
// El imán es con umbral (no bloqueo): pasado snapMm del objetivo se suelta y
// el mueble sigue al puntero mm a mm.
export function neighborEdgeSnapDetail(modules, excludeId, dims, nx, nz, snapMm = SNAP_MM, rotationY = 0, approachMm = 0, y = null) {
  const { width: aw, depth: ad } = dims
  const { hw: aHw, hd: aHd } = rotatedHalfExtents(aw, ad, rotationY)
  let cx = nx + aw / 2, cz = nz + ad / 2
  const reach = Math.max(snapMm, approachMm)
  let bestX = null, bestZ = null, nearX = null, nearZ = null
  for (const B of modules) {
    if (B.id === excludeId || B.isWall) continue
    const { width: bw, depth: bd } = B.parameters
    const { hw: bHw, hd: bHd } = rotatedHalfExtents(bw, bd, B.transform.rotation_y || 0)
    const bCx = B.transform.x + bw / 2, bCz = B.transform.z + bd / 2
    const gapX = Math.abs(cx - bCx) - aHw - bHw
    const gapZ = Math.abs(cz - bCz) - aHd - bHd
    if (gapX > reach || gapZ > reach) continue // lejos: no imanta
    // [centro objetivo, cara donde se dibuja la guía]
    const tx = [[bCx + bHw + aHw, bCx + bHw], [bCx - bHw - aHw, bCx - bHw], [bCx - bHw + aHw, bCx - bHw], [bCx + bHw - aHw, bCx + bHw]]
    // Frentes alineados antes que fondos: si coinciden los dos (misma
    // profundidad), la guía se dibuja en el frente, que es lo que se mira.
    const tz = [[bCz + bHd + aHd, bCz + bHd], [bCz - bHd - aHd, bCz - bHd], [bCz + bHd - aHd, bCz + bHd], [bCz - bHd + aHd, bCz - bHd]]
    for (const [t, face] of tx) {
      const dd = Math.abs(cx - t)
      const c = { t, face, d: dd, B, bC: bCz, bH: bHd }
      if (dd < snapMm && (!bestX || dd < bestX.d)) bestX = c
      else if (dd < approachMm && (!nearX || dd < nearX.d)) nearX = c
    }
    for (const [t, face] of tz) {
      const dd = Math.abs(cz - t)
      const c = { t, face, d: dd, B, bC: bCx, bH: bHw }
      if (dd < snapMm && (!bestZ || dd < bestZ.d)) bestZ = c
      else if (dd < approachMm && (!nearZ || dd < nearZ.d)) nearZ = c
    }
  }
  if (bestX) cx = bestX.t
  if (bestZ) cz = bestZ.t
  const guides = []
  const ay0 = y ?? 0, ay1 = ay0 + (dims.height || 0)
  const mk = (axis, c, engaged) => {
    const by0 = c.B.transform.y || 0, by1 = by0 + (c.B.parameters.height || 0)
    const aC = axis === 'x' ? cz : cx, aH = axis === 'x' ? aHd : aHw
    guides.push({
      axis, at: c.face, engaged,
      from: Math.min(aC - aH, c.bC - c.bH), to: Math.max(aC + aH, c.bC + c.bH),
      y0: Math.min(ay0, by0), y1: Math.max(ay1, by1, ay0 + 1)
    })
  }
  if (bestX) mk('x', bestX, true); else if (nearX) mk('x', nearX, false)
  if (bestZ) mk('z', bestZ, true); else if (nearZ) mk('z', nearZ, false)
  return { x: cx - aw / 2, z: cz - ad / 2, guides }
}

// --- Zócalos ---
// Zócalos de la biblioteca (zocalo_armado_*, zocalo_frente, zocalo_cocina): los
// muebles de piso que se ponen encima apoyan en su borde superior, no lo atraviesan.
export const isPlinth = (m) => /^zocalo_/.test(m?.template_id || '')
// ¿Este módulo apoya sobre zócalos? (mueble de piso; no paredes, alacenas ni zócalos)
export const restsOnPlinths = (m) => !!m && !m.isWall && !isPlinth(m) && m.structure?.mount !== 'wall'

// Altura (mm) del borde superior del zócalo más alto que queda debajo de la
// huella del módulo (dims, esquina x/z, girado rotationY). 0 si no hay ninguno.
export function plinthTopUnder(modules, excludeId, dims, x, z, rotationY = 0) {
  const { hw: aHw, hd: aHd } = rotatedHalfExtents(dims.width, dims.depth, rotationY)
  const aCx = x + dims.width / 2, aCz = z + dims.depth / 2
  let top = 0
  for (const B of modules) {
    if (B.id === excludeId || !isPlinth(B)) continue
    const { width: bw, depth: bd, height: bh } = B.parameters
    const { hw: bHw, hd: bHd } = rotatedHalfExtents(bw, bd, B.transform.rotation_y || 0)
    const bCx = B.transform.x + bw / 2, bCz = B.transform.z + bd / 2
    const ovX = Math.min(aCx + aHw, bCx + bHw) - Math.max(aCx - aHw, bCx - bHw)
    const ovZ = Math.min(aCz + aHd, bCz + bHd) - Math.max(aCz - aHd, bCz - bHd)
    if (ovX > 1 && ovZ > 1) top = Math.max(top, (B.transform.y || 0) + bh)
  }
  return top
}

// Altura final de un mueble de piso que se mueve de `from` ({x,z,y}) a x/z con
// altura pedida y: si queda sobre un zócalo, sube hasta su borde superior (nunca
// queda metido adentro); si estaba apoyado en uno y la altura no se cambió a
// mano, sigue al zócalo nuevo (o baja al piso al salir de arriba).
export function settleOnPlinths(modules, m, x, z, y) {
  if (!restsOnPlinths(m)) return y
  const rot = m.transform.rotation_y || 0
  const top = plinthTopUnder(modules, m.id, m.parameters, x, z, rot)
  if (top > y + 0.5) return top
  const fromY = m.transform.y || 0
  const prev = plinthTopUnder(modules, m.id, m.parameters, m.transform.x, m.transform.z, rot)
  if (prev > 0 && Math.abs(fromY - prev) < 1 && Math.abs(y - fromY) < 1) return top
  return y
}

// Saca al módulo (esquina x/z, altura y) de cualquier otro con el que se
// superponga (también paredes): lo corre por el lado de menor penetración
// hasta quedar al ras, y repite (al salir de uno puede entrar en otro). Los que
// quedan arriba o abajo sin tocarse en altura (alacena sobre bajo) no chocan.
// Huella real en planta (mm, mundo) de un mueble: el rectángulo ancho × fondo y, en
// los esquineros, el brazo B entero (llega a corner.arm de fondo, no al fondo del
// mueble). Mismo giro alrededor del centro de ancho × fondo que el visor.
export function footprintDepth(params, structure) {
  const arm = structure?.corner ? (+structure.corner.arm || params.width) : 0
  return Math.max(params.depth, arm || 0)
}
// Rectángulo en planta (coords del mueble) que ocupa: ancho × fondo, el brazo B de
// los esquineros y los separadores del diamante (van por fuera de los laterales).
export function footprintRect(params, structure) {
  const r = { x0: 0, x1: params.width, z0: 0, z1: footprintDepth(params, structure) }
  const c = structure?.corner
  if (c?.type === 'diamond' && c.fillers !== false && structure.compartment?.type === 'doors' && c.doors !== 'none') {
    // Lo que ocupa al costado: el ancho del listón, o solo su espesor si va de canto.
    const fw = c.filler_face === 'narrow' ? (+params.thickness || 18) : Math.max(20, Math.min(150, +c.filler_width > 0 ? +c.filler_width : 50))
    const removed = structure.removed || []
    if (!removed.includes('Separador lateral A')) {
      if (c.side === 'left') r.x0 -= fw
      else r.x1 += fw
    }
    if (!removed.includes('Separador lateral B')) r.z1 += fw
  }
  return r
}
export function worldBox(x, z, params, structure, rotationY = 0) {
  const fr = footprintRect(params, structure)
  const dims = { width: params.width, depth: params.depth }
  const pts = [[fr.x0, fr.z0], [fr.x1, fr.z0], [fr.x0, fr.z1], [fr.x1, fr.z1]].map(([cx, cz]) => cornerWorldPosition(x, z, dims, rotationY, { cx, cz }))
  const xs = pts.map((q) => q.x), zs = pts.map((q) => q.z)
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
}

export function resolveOverlaps(modules, excludeId, dims, x, z, y = 0, rotationY = 0, maxIter = 8) {
  const ah = dims.height
  const A = modules.find((m) => m.id === excludeId)
  // Si el que se mueve es un esquinero, su huella incluye el brazo B entero.
  const aStruct = A?.structure || dims.structure || null
  // Un mueble de piso no se empuja fuera de un zócalo: se sube encima (settleOnPlinths).
  const onPlinth = restsOnPlinths(A)
  const others = modules.filter((m) => m.id !== excludeId && !(onPlinth && isPlinth(m)))
  for (let it = 0; it < maxIter; it++) {
    let moved = false
    for (const B of others) {
      const by = B.transform.y || 0
      const bh = B.parameters.height
      const ovY = Math.min(y + ah, by + bh) - Math.max(y, by)
      if (ovY <= 1) continue
      const a = worldBox(x, z, dims, aStruct, rotationY)
      const b = worldBox(B.transform.x, B.transform.z, B.parameters, B.structure, B.transform.rotation_y || 0)
      const ovX = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)
      const ovZ = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0)
      if (ovX > 1 && ovZ > 1) {
        // Se corre por el lado de menor penetración hasta quedar al ras.
        if (ovX < ovZ) x += (a.x0 + a.x1 < b.x0 + b.x1) ? b.x0 - a.x1 : b.x1 - a.x0
        else z += (a.z0 + a.z1 < b.z0 + b.z1) ? b.z0 - a.z1 : b.z1 - a.z0
        moved = true
      }
    }
    if (!moved) break
  }
  return { x, z }
}

// Imán a las paredes del ambiente: si el mueble queda a menos de wallMm de una
// pared (interior x = 0..largo, z = 0..ancho), se pega al ras.
export function envWallMagnet(x, z, aw, ad, rotationY, env, wallMm = 100) {
  if (!env) return { x, z }
  const { hw, hd } = rotatedHalfExtents(aw, ad, rotationY)
  let cx = x + aw / 2, cz = z + ad / 2
  const L = env.dimensions.length, W = env.dimensions.width
  if (Math.abs(cx - hw) < wallMm) cx = hw
  else if (Math.abs(L - (cx + hw)) < wallMm) cx = L - hw
  if (Math.abs(cz - hd) < wallMm) cz = hd
  else if (Math.abs(W - (cz + hd)) < wallMm) cz = W - hd
  return { x: cx - aw / 2, z: cz - ad / 2 }
}

// modules: array de módulos existentes ({id, transform:{x,z,y,rotation_y}, parameters:{width,depth,height}}).
// excludeId: módulo a ignorar (el que se está moviendo); null si dims es de un
// módulo nuevo que todavía no existe en el proyecto.
// dims: {width, depth, height} en mm del módulo que se está ubicando.
// rotationY: rotación actual (grados) del módulo que se está ubicando — el
// anti-superposición y el tope de pared usan su huella real rotada, no solo
// su ancho/profundidad "de fábrica" (si no, un mueble rotado 90° nunca llega
// a quedar al ras contra una pared lateral, y puede atravesar otros muebles).
export function computeSnap(modules, excludeId, dims, nx, nz, env, rotationY = 0, currentY = 0, mount = 'floor') {
  const { width: aw, depth: ad, height: ah } = dims
  let x = nx, z = nz, y = mount === 'wall' ? currentY : 0
  const others = modules.filter((m) => m.id !== excludeId)

  // Paso 1a: imán de aristas de vecinos (compartido con la herramienta Mover) y de paredes.
  ;({ x, z } = neighborEdgeSnap(others, null, dims, nx, nz, SNAP_MM, rotationY))
  ;({ x, z } = envWallMagnet(x, z, aw, ad, rotationY, env))
  // Paso 1b: apilado en Y si el que se mueve queda mayormente sobre otro módulo.
  for (const B of others) {
    if (B.isWall) continue
    const { x: bx, z: bz } = B.transform
    const by = B.transform.y || 0
    const { width: bw, depth: bd, height: bh } = B.parameters
    const ovX = Math.min(x + aw, bx + bw) - Math.max(x, bx)
    const ovZ = Math.min(z + ad, bz + bd) - Math.max(z, bz)
    if (ovX > 0.6 * aw && ovZ > 0.6 * ad) y = Math.max(y, by + bh)
  }
  // Sobre un zócalo apoya en su borde superior aunque lo pise solo en parte.
  const moving = excludeId === null ? null : modules.find((m) => m.id === excludeId)
  if (mount !== 'wall' && (!moving || restsOnPlinths(moving))) y = Math.max(y, plinthTopUnder(others, null, dims, x, z, rotationY))

  // Sin tope al rectángulo del ambiente: se puede sacar un mueble afuera para
  // acomodar. Lo que no se puede es atravesar una pared (blockByWalls, en el
  // store al mover). Un mueble nuevo (excludeId null) sí arranca adentro.
  if (excludeId === null) ({ x, z } = clampToEnv(x, z, aw, ad, rotationY, env))

  // No superponer muebles: empujar hacia afuera por el eje de menor penetración,
  // usando el rectángulo rotado real de ambos, hasta que no choque con ninguno.
  ;({ x, z } = resolveOverlaps(others, null, dims, x, z, y, rotationY))

  if (excludeId === null) ({ x, z } = clampToEnv(x, z, aw, ad, rotationY, env))
  return { x, y, z }
}

// --- Paredes sólidas ---
// Huella real (girada) de un módulo: 4 esquinas en orden.
function footprintPolygon(x, z, dims, rotationY) {
  return [[0, 0], [dims.width, 0], [dims.width, dims.depth], [0, dims.depth]]
    .map(([cx, cz]) => cornerWorldPosition(x, z, dims, rotationY, { cx, cz }))
}
// ¿Se meten una en otra? (SAT entre dos rectángulos girados; tocarse al ras no cuenta)
function polygonsPenetrate(A, B, tol = 0.5) {
  for (const poly of [A, B]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length]
      const nx = -(q.z - p.z), nz = q.x - p.x
      const len = Math.hypot(nx, nz) || 1
      const proj = (P) => P.map((v) => (v.x * nx + v.z * nz) / len)
      const a = proj(A), b = proj(B)
      if (Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b)) <= tol) return false
    }
  }
  return true
}

// Mueve un módulo de from a to (esquina x/z) sin dejarlo atravesar ninguna
// pared (walls: módulos isWall): avanza por eje (así se desliza a lo largo de
// la pared) y frena al ras en la primera que toca. Adentro o afuera del
// ambiente se mueve libre; si ya estaba metido en una pared, no se lo traba.
export function blockByWalls(walls, dims, rotationY, y, from, to) {
  const h = dims.height || 0
  const solid = walls.filter((W) => {
    const wy = W.transform.y || 0
    return Math.min(y + h, wy + W.parameters.height) - Math.max(y, wy) > 1
  }).map((W) => footprintPolygon(W.transform.x, W.transform.z, W.parameters, W.transform.rotation_y || 0))
  if (!solid.length) return { x: to.x, z: to.z }
  const hits = (x, z) => { const P = footprintPolygon(x, z, dims, rotationY); return solid.some((S) => polygonsPenetrate(P, S)) }
  if (hits(from.x, from.z)) return { x: to.x, z: to.z }
  const advance = (a, b, hitAt) => {
    const n = Math.ceil(Math.abs(b - a) / 20)
    let prev = a
    for (let i = 1; i <= n; i++) {
      const v = a + ((b - a) * i) / n
      if (hitAt(v)) {
        let lo = prev, hi = v
        for (let k = 0; k < 16 && Math.abs(hi - lo) > 0.1; k++) {
          const mid = (lo + hi) / 2
          if (hitAt(mid)) hi = mid
          else lo = mid
        }
        return lo
      }
      prev = v
    }
    return b
  }
  const x = advance(from.x, to.x, (v) => hits(v, from.z))
  const z = advance(from.z, to.z, (v) => hits(x, v))
  return { x, z }
}

const PLACEMENT_GAP_MM = 50

function footprintsOverlap(x, z, aw, ad, m) {
  const { x: bx, z: bz } = m.transform
  const { width: bw, depth: bd } = m.parameters
  return x < bx + bw && x + aw > bx && z < bz + bd && z + ad > bz
}

// Punto (corner, mm) para ubicar un módulo nuevo (recién agregado, sin
// arrastrar) en el ambiente. El primero cae en el centro de la habitación;
// cada uno de los siguientes busca el primer lugar SIN superposición al lado
// de lo que ya hay — nunca apilado en Y. Recorre una grilla creciente a
// partir del centro (filas hacia +Z, columnas hacia +X dentro de cada fila,
// separadas por PLACEMENT_GAP_MM) hasta encontrar un hueco libre. Sin
// ambiente, cae al origen (comportamiento previo).
// Reportado en vivo: la versión anterior reusaba el push-out de un solo paso
// de computeSnap (pensado para el arrastre interactivo), que solo separa del
// PRIMER vecino que choca — a partir del 3er módulo agregado por click volvía
// a apilarse en Y encima de alguno de los anteriores en vez de seguir
// ubicándose al lado. Este scan es independiente de computeSnap (que sigue
// intacto para el arrastre con el mouse/gizmo).
export function centerInEnvironment(modules, dims, env) {
  if (!env) return { x: 0, y: 0, z: 0 }
  const { width: aw, depth: ad } = dims
  const others = modules.filter((m) => !m.isWall)
  const cx0 = Math.round((env.dimensions.length - aw) / 2)
  const cz0 = Math.round((env.dimensions.width - ad) / 2)
  const free = (x, z) => !others.some((m) => footprintsOverlap(x, z, aw, ad, m))

  if (free(cx0, cz0)) return { x: cx0, y: 0, z: cz0 }

  const maxCols = Math.max(1, Math.ceil(env.dimensions.length / (aw + PLACEMENT_GAP_MM)) + 1)
  const maxRows = Math.max(1, Math.ceil(env.dimensions.width / (ad + PLACEMENT_GAP_MM)) + 1)
  for (let row = 0; row < maxRows; row++) {
    const z = cz0 + row * (ad + PLACEMENT_GAP_MM)
    for (let col = 0; col < maxCols; col++) {
      if (row === 0 && col === 0) continue // el centro ya se probó arriba
      const x = cx0 + col * (aw + PLACEMENT_GAP_MM)
      const { x: cx, z: cz } = clampToEnv(x, z, aw, ad, 0, env)
      if (free(cx, cz)) return { x: cx, y: 0, z: cz }
    }
  }
  // Habitación llena (caso extremo, sin hueco en toda la grilla): apilar
  // arriba de lo que haya en el centro, mejor que devolver una posición
  // fuera de la búsqueda.
  const { x, z } = clampToEnv(cx0, cz0, aw, ad, 0, env)
  const stackY = others.reduce(
    (y, m) => (footprintsOverlap(x, z, aw, ad, m) ? Math.max(y, (m.transform.y || 0) + m.parameters.height) : y),
    0
  )
  return { x, y: stackY, z }
}

// Las 4 esquinas del pie de un módulo, en coordenadas locales (mm) previas a
// rotación — mismo origen que transform.x/z (esquina "de fábrica").
export function footprintCorners(dims) {
  return [
    { cx: 0, cz: 0 },
    { cx: dims.width, cz: 0 },
    { cx: 0, cz: dims.depth },
    { cx: dims.width, cz: dims.depth }
  ]
}

// Posición mundial (mm) de una esquina del módulo, dado su corner "de
// fábrica" (x/z), rotación (grados) y dims — misma convención de rotación
// alrededor del centro que engine/GeometryEngine.js (toRenderObjects) y
// engine/WallOpenings.js.
export function cornerWorldPosition(x, z, dims, rotationY, corner) {
  const theta = ((rotationY || 0) * Math.PI) / 180
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  const WC = dims.width / 2
  const DC = dims.depth / 2
  const centerX = x + WC
  const centerZ = z + DC
  const ox = corner.cx - WC
  const oz = corner.cz - DC
  return { x: centerX + ox * cos + oz * sin, z: centerZ - ox * sin + oz * cos }
}

// Inverso de cornerWorldPosition: dado dónde debería terminar una esquina
// concreta del módulo (targetX/Z, mm) y su rotación fija, devuelve el x/z
// "de fábrica" del módulo que la deja exactamente ahí — sin clamp al
// ambiente ni anti-superposición (movimiento libre, herramienta Mover).
export function moveByCorner(dims, rotationY, corner, targetX, targetZ) {
  const theta = ((rotationY || 0) * Math.PI) / 180
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  const WC = dims.width / 2
  const DC = dims.depth / 2
  const ox = corner.cx - WC
  const oz = corner.cz - DC
  const centerX = targetX - (ox * cos + oz * sin)
  const centerZ = targetZ + ox * sin - oz * cos
  return { x: centerX - WC, z: centerZ - DC }
}

// Nuevo x/z de un módulo al cambiarle el ancho desde un lado (plano 2D): edge
// 'right' deja quieto el lado izquierdo (x local 0), 'left' el derecho. Vale
// también con el mueble girado (el lado fijo no se corre).
export function resizeFromEdge(transform, dims, width, edge = 'right') {
  const rot = transform.rotation_y || 0
  const fixed = edge === 'left' ? { cx: dims.width, cz: 0 } : { cx: 0, cz: 0 }
  const p = cornerWorldPosition(transform.x, transform.z, dims, rot, fixed)
  const nd = { ...dims, width }
  return moveByCorner(nd, rot, edge === 'left' ? { cx: width, cz: 0 } : fixed, p.x, p.z)
}

// Posición/rotación/tamaño de la pared-módulo que reemplaza a una de las 3
// paredes fijas del ambiente (back/left/right) al convertirlas — ocupa
// EXACTAMENTE el mismo lugar donde ThreeViewer.vue dibujaba la pared fija
// (grosor 80mm, 1mm de separación hacia afuera del rectángulo del ambiente).
// rotation_y sigue la misma convención que engine/WallOpenings.js: en las
// paredes laterales, opening.x crece desde el fondo (z=0) hacia adelante.
const WALL_THICKNESS = 80
const WALL_GAP = 1

export function boundaryWallTransform(wallKey, envDimensions) {
  const { length: L, width: Wd, height: H } = envDimensions
  const half = WALL_THICKNESS / 2
  if (wallKey === 'back') {
    return { x: 0, y: 0, z: -WALL_THICKNESS - WALL_GAP, rotation_y: 0, width: L, height: H, depth: WALL_THICKNESS }
  }
  const x = wallKey === 'left'
    ? -half - WALL_GAP - Wd / 2
    : (L + half + WALL_GAP) - Wd / 2
  return { x, y: 0, z: Wd / 2 - half, rotation_y: -90, width: Wd, height: H, depth: WALL_THICKNESS }
}

// --- Acoplamiento de aristas entre paredes (herramienta Mover) ---

// Tolerancia angular (grados) para considerar dos bordes "paralelos" a fines
// de acoplamiento — incluye antiparalelos: dos paredes enfrentadas siempre
// tienen bordes que apuntan en sentidos opuestos.
const EDGE_PARALLEL_TOL_DEG = 5

function vecSub(a, b) { return { x: a.x - b.x, z: a.z - b.z } }
function vecLen(v) { return Math.hypot(v.x, v.z) }
function vecNormalize(v) { const l = vecLen(v) || 1; return { x: v.x / l, z: v.z / l } }
function vecDot(a, b) { return a.x * b.x + a.z * b.z }
// Convierte el -0 (sale de multiplicar por una componente 0 de la normal) en
// +0 — Object.is(-0, 0) es false y hace fallar toEqual en los tests.
function noNegZero(n) { return n === 0 ? 0 : n }

// Las 4 aristas, en orden poligonal (TL→TR→BR→BL→TL), de un rectángulo dado
// por sus 4 esquinas mundiales en el orden que devuelve footprintCorners
// (TL, TR, BL, BR).
function polygonEdges(corners) {
  const [tl, tr, bl, br] = corners
  return [[tl, tr], [tr, br], [br, bl], [bl, tl]]
}

function isNearParallel(dirA, dirB, tolDeg) {
  const cross = dirA.x * dirB.z - dirA.z * dirB.x
  return Math.abs(cross) < Math.sin((tolDeg * Math.PI) / 180)
}

// ¿Se solapan las proyecciones de ambos segmentos sobre la dirección dada?
function edgesOverlapAlongDirection(edgeA, edgeB, dir) {
  const proj = (p) => p.x * dir.x + p.z * dir.z
  const [a0, a1] = edgeA.map(proj).sort((x, y) => x - y)
  const [b0, b1] = edgeB.map(proj).sort((x, y) => x - y)
  return Math.max(a0, b0) < Math.min(a1, b1)
}

// Vector {dx,dz} a sumar a cualquier punto del borde [a,b] para que quede
// exactamente sobre la recta que contiene al borde [c,d].
function perpendicularOffsetToLine(a, b, c, d) {
  const dir = vecNormalize(vecSub(d, c))
  const normal = { x: -dir.z, z: dir.x }
  const signedDist = vecDot(vecSub(a, c), normal)
  return { dx: -signedDist * normal.x, dz: -signedDist * normal.z }
}

// Corrección {dx, dz} en mm para que el borde más cercano de la pared que se
// mueve (movingCorners: sus 4 esquinas mundiales YA desplazadas a la posición
// candidata del arrastre, orden TL/TR/BL/BR) quede exactamente al ras de un
// borde paralelo de alguna otra pared (otherWallsCorners: array de arrays de
// 4 esquinas mundiales, mismo orden) — o null si ninguna combinación entra
// dentro de thresholdMm. "Al ras" = coincidente en la recta que contiene el
// borde, y con solapamiento real a lo largo de esa recta (evita enganchar
// bordes paralelos en extremos opuestos del ambiente).
export function wallEdgeFlushSnap(movingCorners, otherWallsCorners, thresholdMm) {
  let best = null
  for (const [a, b] of polygonEdges(movingCorners)) {
    const dir = vecNormalize(vecSub(b, a))
    for (const otherCorners of otherWallsCorners) {
      for (const [c, d] of polygonEdges(otherCorners)) {
        const otherDir = vecNormalize(vecSub(d, c))
        if (!isNearParallel(dir, otherDir, EDGE_PARALLEL_TOL_DEG)) continue
        if (!edgesOverlapAlongDirection([a, b], [c, d], dir)) continue
        const offset = perpendicularOffsetToLine(a, b, c, d)
        const dist = vecLen({ x: offset.dx, z: offset.dz })
        if (dist < thresholdMm && (!best || dist < best.dist)) best = { dx: offset.dx, dz: offset.dz, dist }
      }
    }
  }
  return best ? { dx: noNegZero(best.dx), dz: noNegZero(best.dz) } : null
}

// Como wallEdgeFlushSnap, pero además informa QUÉ aristas participan y el tramo
// coincidente (world mm), para dibujar la guía visual:
//  - snapMm: umbral para "enganchar" (devuelve `correction` y `engaged: true`).
//  - guideMm: umbral mayor; dentro de él (pero no de snapMm) devuelve el tramo
//    de la arista candidata más cercana con `engaged: false` (guía tenue previa).
// Devuelve null si ninguna arista candidata entra dentro de guideMm.
export function wallEdgeSnapDetail(movingCorners, otherWallsCorners, snapMm, guideMm) {
  let best = null
  let guide = null
  for (const [a, b] of polygonEdges(movingCorners)) {
    const dir = vecNormalize(vecSub(b, a))
    for (const otherCorners of otherWallsCorners) {
      for (const [c, d] of polygonEdges(otherCorners)) {
        const otherDir = vecNormalize(vecSub(d, c))
        if (!isNearParallel(dir, otherDir, EDGE_PARALLEL_TOL_DEG)) continue
        if (!edgesOverlapAlongDirection([a, b], [c, d], dir)) continue
        const offset = perpendicularOffsetToLine(a, b, c, d)
        const dist = vecLen({ x: offset.dx, z: offset.dz })
        if (dist < snapMm && (!best || dist < best.dist)) best = { dx: offset.dx, dz: offset.dz, dist, a, b, c, d, dir }
        if (dist < guideMm && (!guide || dist < guide.dist)) guide = { dist, a, b, c, d, dir }
      }
    }
  }
  const m = best || guide
  if (!m) return null
  // Tramo coincidente = solapamiento de [a,b] y [c,d] proyectado sobre `dir`,
  // llevado a la recta destino [c,d].
  const proj = (p) => p.x * m.dir.x + p.z * m.dir.z
  const [t0, t1] = [proj(m.a), proj(m.b)].sort((x, y) => x - y)
  const [s0, s1] = [proj(m.c), proj(m.d)].sort((x, y) => x - y)
  const lo = Math.max(t0, s0), hi = Math.min(t1, s1)
  const pc = proj(m.c)
  const pt = (p) => ({ x: m.c.x + (p - pc) * m.dir.x, z: m.c.z + (p - pc) * m.dir.z })
  return {
    engaged: !!best,
    correction: best ? { dx: noNegZero(best.dx), dz: noNegZero(best.dz) } : null,
    edge: [pt(lo), pt(hi)]
  }
}

// Punto medio (local, pre-rotación) de un borde dado por dos esquinas locales
// — mismo formato {cx,cz} que footprintCorners, así que sirve directamente
// como "corner" para moveByCorner (que solo espera un punto local cualquiera,
// no necesariamente una esquina real del rectángulo).
export function edgeMidpoint(cornerA, cornerB) {
  return { cx: (cornerA.cx + cornerB.cx) / 2, cz: (cornerA.cz + cornerB.cz) / 2 }
}

// Normal unitaria (mundo) de un borde local, dada su rotación — para
// restringir el arrastre de una manija de borde-medio a 1 grado de libertad
// (perpendicular al borde). Misma convención de rotación que cornerWorldPosition.
export function edgeWorldNormal(rotationY, cornerA, cornerB) {
  const theta = ((rotationY || 0) * Math.PI) / 180
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  const dx = cornerB.cx - cornerA.cx
  const dz = cornerB.cz - cornerA.cz
  const wx = dx * cos + dz * sin
  const wz = -dx * sin + dz * cos
  const len = Math.hypot(wx, wz) || 1
  return { x: -wz / len, z: wx / len }
}

// Alacenas y muebles colgados (structure.mount 'wall'): van SIEMPRE a 1450mm del
// piso (medida estándar del carpintero), al lado de la última alacena, o alineados
// atrás con el primer bajo, sin superponerse con otra alacena. (WALL_ABOVE_BASE_MM
// queda como referencia: antes se calculaba 60cm arriba de los bajos.)
export const WALL_ABOVE_BASE_MM = 600
export const WALL_DEFAULT_Y_MM = 1450
const hung = (m) => m.structure?.mount === 'wall'
const overlap1 = (a0, a1, b0, b1) => a0 < b1 - 0.5 && b0 < a1 - 0.5
export function wallModulePlacement(modules, dims, env) {
  const real = modules.filter((m) => !m.isWall && !m.hidden)
  const bases = real.filter((m) => !hung(m) && ((m.transform.y || 0) < 50 || m.structure?.countertop) && m.parameters.height <= 1000)
  const uppers = real.filter(hung)
  const y = WALL_DEFAULT_Y_MM
  const W = dims.width, D = dims.depth
  const free = (x, z) => !uppers.some((m) => overlap1(x, x + W, m.transform.x, m.transform.x + m.parameters.width) &&
    overlap1(z, z + D, m.transform.z, m.transform.z + m.parameters.depth) &&
    overlap1(y, y + dims.height, m.transform.y || 0, (m.transform.y || 0) + m.parameters.height))
  const straight = (m) => !((m.transform.rotation_y || 0) % 360)
  let x, z
  const lastUp = [...uppers].reverse().find(straight)
  const firstBase = bases.filter(straight).sort((a, b) => a.transform.x - b.transform.x)[0]
  if (lastUp) { x = lastUp.transform.x + lastUp.parameters.width; z = lastUp.transform.z }
  else if (firstBase) {
    x = firstBase.transform.x
    // Alineada atrás con el bajo… salvo que el bajo esté suelto en medio del
    // ambiente: una alacena va siempre colgada, contra la pared del fondo.
    z = env && firstBase.transform.z > 50 ? 0 : firstBase.transform.z
  }
  else if (env) { x = Math.round((env.dimensions.length - W) / 2); z = 0 }
  else { x = real.reduce((a, m) => Math.max(a, m.transform.x + m.parameters.width), 0); z = 0 }
  for (let i = 0; i < 40 && !free(x, z); i++) x += W
  return { x, y, z, rotation_y: 0 }
}

// Copia de un mueble: pegada a su costado derecho (sobre su propio ancho, respetando el
// giro); si ahí hay otro mueble, a la izquierda; si tampoco, al lado del que estorba.
export function besidePlacement(m, modules) {
  const t = m.transform
  const W = m.parameters.width, D = m.parameters.depth, H = m.parameters.height
  const th = ((t.rotation_y || 0) * Math.PI) / 180
  const others = modules.filter((o) => o.id !== m.id && !o.isWall && !o.hidden)
  const y = t.y || 0
  const hits = (x, z) => others.some((o) => overlap1(x, x + W, o.transform.x, o.transform.x + o.parameters.width) &&
    overlap1(z, z + D, o.transform.z, o.transform.z + o.parameters.depth) &&
    overlap1(y, y + H, o.transform.y || 0, (o.transform.y || 0) + o.parameters.height))
  const at = (k) => ({ x: Math.round(t.x + k * W * Math.cos(th)), z: Math.round(t.z - k * W * Math.sin(th)) })
  for (const k of [1, -1, 2, 3, 4, 5, 6]) {
    const p = at(k)
    if (!hits(p.x, p.z)) return { ...t, ...p }
  }
  return { ...t, ...at(1) }
}
