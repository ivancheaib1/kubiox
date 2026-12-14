import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project.js'
import {
  rotatedHalfExtents, computeSnap, centerInEnvironment,
  footprintCorners, cornerWorldPosition, moveByCorner, boundaryWallTransform,
  wallEdgeFlushSnap, wallEdgeSnapDetail, edgeMidpoint, edgeWorldNormal, neighborEdgeSnap, resolveOverlaps, envWallMagnet
} from '../src/engine/Placement.js'

const ROOM = { dimensions: { length: 3000, width: 2000, height: 2400 } }

describe('rotatedHalfExtents', () => {
  it('sin rotación: mitad de ancho/profundidad tal cual', () => {
    expect(rotatedHalfExtents(800, 200, 0)).toMatchObject({ hw: 400, hd: 100 })
  })

  it('rotado 90°: ancho y profundidad se intercambian', () => {
    const { hw, hd } = rotatedHalfExtents(800, 200, 90)
    expect(hw).toBeCloseTo(100)
    expect(hd).toBeCloseTo(400)
  })
})

describe('computeSnap: tope contra las paredes', () => {
  const dims = { width: 800, depth: 200, height: 250 } // estante flotante

  it('sin rotación: se comporta como el clamp de siempre (regresión)', () => {
    const { x, z } = computeSnap([], null, dims, -500, -500, ROOM, 0)
    expect(x).toBe(0)
    expect(z).toBe(0)
  })

  it('rotado 90°: al empujarlo contra la pared de fondo, el rectángulo ROTADO queda al ras (no atraviesa la pared)', () => {
    const { x, z } = computeSnap([], null, dims, 1000, -500, ROOM, 90)
    const { hd } = rotatedHalfExtents(dims.width, dims.depth, 90)
    const cz = z + dims.depth / 2
    // El borde más cercano del rectángulo rotado no debe quedar del otro lado de la pared (z mundo < 0)
    expect(cz - hd).toBeGreaterThanOrEqual(-0.01)
  })

  it('rotado 90°: con el clamp viejo (sin rotación) el mismo caso SÍ atravesaría la pared', () => {
    // Reproduce la fórmula anterior (buggy): clamp usando ancho/profundidad sin rotar.
    const buggyZ = Math.min(Math.max(-500, 0), Math.max(ROOM.dimensions.width - dims.depth, 0))
    const { hd } = rotatedHalfExtents(dims.width, dims.depth, 90)
    const buggyCz = buggyZ + dims.depth / 2
    expect(buggyCz - hd).toBeLessThan(0) // confirma que el bug era real
  })
})

describe('computeSnap: anti-superposición con módulos rotados', () => {
  it('un módulo rotado 90° empuja a un vecino usando su huella real (no la de fábrica)', () => {
    // Vecino fijo: 800×600 sin rotar, ocupando x:[0,800] z:[0,600]
    const neighbor = {
      id: 'b1',
      transform: { x: 0, z: 0, y: 0, rotation_y: 0 },
      parameters: { width: 800, depth: 600, height: 720 }
    }
    // Módulo nuevo: 800×200 rotado 90° → huella real 200(ancho)×800(profundidad).
    // Intento ubicarlo pegado al vecino en X (x=800), su huella rotada de 800mm
    // en Z sí se solaparía con el vecino (z:[0,600] vs el nuevo z:[0,800]).
    const dims = { width: 800, depth: 200, height: 250 }
    const { x, z } = computeSnap([neighbor], null, dims, 800, 0, null, 90)
    const { hw, hd } = rotatedHalfExtents(dims.width, dims.depth, 90)
    const cx = x + dims.width / 2, cz = z + dims.depth / 2
    const ovX = Math.min(cx + hw, neighbor.transform.x + neighbor.parameters.width) - Math.max(cx - hw, neighbor.transform.x)
    const ovZ = Math.min(cz + hd, neighbor.transform.z + neighbor.parameters.depth) - Math.max(cz - hd, neighbor.transform.z)
    // Después del anti-superposición, no debe quedar solapamiento real en ambos ejes a la vez
    expect(ovX > 1 && ovZ > 1).toBe(false)
  })
})

describe('computeSnap: las paredes no generan imanes fantasma', () => {
  it('computeSnap ignora las paredes (isWall) para el imán de vecinos, pero las respeta para anti-superposición', () => {
    // Pared izquierda del ambiente por defecto (4000×3000): rotada -90°, así que
    // su borde "sin rotar" bx+bw cae en x≈1459 — en el medio del piso.
    const wall = {
      id: 'w1', isWall: true,
      transform: { x: -1541, y: 0, z: 1460, rotation_y: -90 },
      parameters: { width: 3000, height: 2600, depth: 80 }
    }
    const dims = { width: 800, height: 720, depth: 560 }
    // Un mueble movido cerca del imán fantasma (antes del fix, x≈1459 lo hubiera enganchado)
    const { x } = computeSnap([wall], null, dims, 1450, 100, null, 0)
    expect(x).toBe(1450) // no debe engancharse a ningún borde fantasma de la pared
  })

  it('el anti-superposición sigue empujando el mueble fuera de la pared', () => {
    const wall = {
      id: 'w1', isWall: true,
      transform: { x: -1541, y: 0, z: 1460, rotation_y: -90 },
      parameters: { width: 3000, height: 2600, depth: 80 }
    }
    // Huella real de la pared (rotada -90°): x:[-81, -1], 80mm de grosor contra
    // el borde izquierdo del ambiente.
    const dims = { width: 800, height: 720, depth: 560 }
    const { x } = computeSnap([wall], null, dims, -40, 1000, null, 0)
    expect(x).toBeCloseTo(-1, 3) // empujado justo fuera de la cara interna de la pared
  })
})

describe('centerInEnvironment', () => {
  it('ambiente vacío: centra el módulo en la habitación', () => {
    const dims = { width: 800, depth: 200, height: 250 }
    const { x, z } = centerInEnvironment([], dims, ROOM)
    expect(x).toBe(Math.round((3000 - 800) / 2))
    expect(z).toBe(Math.round((2000 - 200) / 2))
  })

  it('sin ambiente: devuelve el origen', () => {
    expect(centerInEnvironment([], { width: 800, depth: 200, height: 250 }, null)).toEqual({ x: 0, y: 0, z: 0 })
  })

  it('con un módulo ya en el centro, el nuevo va AL LADO (misma fila, +ancho+gap) en vez de apilarse encima', () => {
    // Pedido en vivo: agregar módulos siempre los pone al lado, nunca encima.
    const existing = {
      id: 'a1',
      transform: { x: Math.round((3000 - 800) / 2), z: Math.round((2000 - 200) / 2), y: 0, rotation_y: 0 },
      parameters: { width: 800, depth: 200, height: 250 }
    }
    const dims = { width: 800, depth: 200, height: 250 }
    const { x, y, z } = centerInEnvironment([existing], dims, ROOM)
    expect(y).toBe(0) // al lado, nunca apilado
    expect(z).toBe(existing.transform.z) // misma fila
    expect(x).toBe(existing.transform.x + existing.parameters.width + 50) // al lado, con el gap
  })

  it('con 3 módulos ya puestos (en fila), el 4to sigue yendo al lado — no vuelve a apilarse (regresión reportada en vivo)', () => {
    const dims = { width: 800, depth: 200, height: 250 }
    const modules = []
    for (let i = 0; i < 3; i++) {
      const pos = centerInEnvironment(modules, dims, ROOM)
      modules.push({ id: `m${i}`, transform: { ...pos, rotation_y: 0 }, parameters: dims })
    }
    const fourth = centerInEnvironment(modules, dims, ROOM)
    expect(fourth.y).toBe(0)
    const overlapsAny = modules.some((m) =>
      fourth.x < m.transform.x + m.parameters.width && fourth.x + dims.width > m.transform.x &&
      fourth.z < m.transform.z + m.parameters.depth && fourth.z + dims.depth > m.transform.z
    )
    expect(overlapsAny).toBe(false)
  })

  it('módulo demasiado ancho para compartir fila: pasa a la fila siguiente (Z), nunca se apila', () => {
    // Módulo de 1400mm en una habitación de 3000mm: al lado del primero (mismo
    // centro de arranque) no queda hueco en la misma fila (el algoritmo crece
    // desde el centro, nunca a la izquierda) — el 2do debe pasar a la fila
    // siguiente en vez de apilarse en Y.
    const dims = { width: 1400, depth: 200, height: 250 }
    const first = centerInEnvironment([], dims, ROOM)
    const existing = [{ id: 'w0', transform: { ...first, rotation_y: 0 }, parameters: dims }]
    const second = centerInEnvironment(existing, dims, ROOM)
    expect(second.y).toBe(0)
    expect(second.z).toBeGreaterThan(first.z) // fila siguiente, no apilado
    const overlaps = second.x < first.x + dims.width && second.x + dims.width > first.x &&
      second.z < first.z + dims.depth && second.z + dims.depth > first.z
    expect(overlaps).toBe(false)
  })
})

describe('computeSnap: muebles de pared conservan su altura al arrastrarlos', () => {
  const dims = { width: 800, depth: 350, height: 720 } // alto de cocina

  it('mount floor (default): sin apoyo debajo, siempre cae a y=0 (comportamiento de siempre)', () => {
    const { y } = computeSnap([], null, dims, 100, 100, ROOM, 0, 1400, 'floor')
    expect(y).toBe(0)
  })

  it('mount wall: sin apoyo debajo, conserva la altura actual (currentY) en vez de caer a 0', () => {
    const { y } = computeSnap([], null, dims, 100, 100, ROOM, 0, 1400, 'wall')
    expect(y).toBe(1400)
  })

  it('mount wall: si queda apoyado sobre otro módulo más alto que su currentY, se eleva igual que un mueble de piso', () => {
    const below = {
      id: 'base1',
      transform: { x: 100, z: 100, y: 0, rotation_y: 0 },
      parameters: { width: 800, depth: 350, height: 720 }
    }
    // currentY=0 (todavía no estaba montado en altura) y termina superpuesto en
    // planta con "below" → el apilado (Math.max) lo sube a 720 igual que a un
    // mueble de piso, la preservación de altura no bloquea el apilado hacia arriba.
    const { y } = computeSnap([below], null, dims, 100, 100, ROOM, 0, 0, 'wall')
    expect(y).toBe(720)
  })

  it('sin pasar currentY/mount (callers viejos): se comporta exactamente igual que antes', () => {
    const { y } = computeSnap([], null, dims, 100, 100, ROOM, 0)
    expect(y).toBe(0)
  })
})

describe('herramienta Mover: arrastre por esquina (sin clamp al ambiente)', () => {
  const wallDims = { width: 800, depth: 200 }

  it('footprintCorners da las 4 combinaciones (0/width, 0/depth)', () => {
    expect(footprintCorners(wallDims)).toEqual([
      { cx: 0, cz: 0 }, { cx: 800, cz: 0 }, { cx: 0, cz: 200 }, { cx: 800, cz: 200 }
    ])
  })

  it('cornerWorldPosition sin rotación: la esquina (0,0) coincide con x/z de fábrica', () => {
    const p = cornerWorldPosition(1000, 500, wallDims, 0, { cx: 0, cz: 0 })
    expect(p.x).toBeCloseTo(1000)
    expect(p.z).toBeCloseTo(500)
  })

  it('cornerWorldPosition sin rotación: la esquina opuesta suma ancho/profundidad', () => {
    const p = cornerWorldPosition(1000, 500, wallDims, 0, { cx: 800, cz: 200 })
    expect(p.x).toBeCloseTo(1800)
    expect(p.z).toBeCloseTo(700)
  })

  it('moveByCorner es el inverso exacto de cornerWorldPosition (rotación 0°)', () => {
    const corner = { cx: 800, cz: 0 }
    const world = cornerWorldPosition(1000, 500, wallDims, 0, corner)
    const back = moveByCorner(wallDims, 0, corner, world.x, world.z)
    expect(back.x).toBeCloseTo(1000)
    expect(back.z).toBeCloseTo(500)
  })

  it('moveByCorner es el inverso exacto de cornerWorldPosition (rotación 90°)', () => {
    const corner = { cx: 0, cz: 200 }
    const world = cornerWorldPosition(1000, 500, wallDims, 90, corner)
    const back = moveByCorner(wallDims, 90, corner, world.x, world.z)
    expect(back.x).toBeCloseTo(1000)
    expect(back.z).toBeCloseTo(500)
  })

  it('moveByCorner es el inverso exacto de cornerWorldPosition (rotación libre, 37°)', () => {
    const corner = { cx: 800, cz: 200 }
    const world = cornerWorldPosition(-300, 1400, wallDims, 37, corner)
    const back = moveByCorner(wallDims, 37, corner, world.x, world.z)
    expect(back.x).toBeCloseTo(-300)
    expect(back.z).toBeCloseTo(1400)
  })

  it('permite un target fuera de cualquier ambiente (sin clamp) — no lanza ni acota', () => {
    const { x, z } = moveByCorner(wallDims, 0, { cx: 0, cz: 0 }, -50000, 99000)
    expect(x).toBeCloseTo(-50000)
    expect(z).toBeCloseTo(99000)
  })
})

describe('boundaryWallTransform: reemplazo de pared fija por módulo', () => {
  const dims = { length: 4000, width: 3000, height: 2600 }

  it('back: sin rotar, ancho = length, centrada en x, 41mm detrás de z=0', () => {
    const t = boundaryWallTransform('back', dims)
    expect(t.rotation_y).toBe(0)
    expect(t.width).toBe(4000)
    expect(t.depth).toBe(80)
    const center = cornerWorldPosition(t.x, t.z, { width: t.width, depth: t.depth }, t.rotation_y, { cx: t.width / 2, cz: t.depth / 2 })
    expect(center.x).toBeCloseTo(2000) // mitad de length
    expect(center.z).toBeCloseTo(-41)
  })

  it('left: rotada -90°, ancho = width, 41mm a la izquierda de x=0', () => {
    const t = boundaryWallTransform('left', dims)
    expect(t.rotation_y).toBe(-90)
    expect(t.width).toBe(3000)
    expect(t.depth).toBe(80)
    // Centro mundial esperado: x=-41 (41mm afuera de x=0), z=1500 (mitad de width)
    // — se verifica indirectamente via cornerWorldPosition con corner {cx:width/2, cz:depth/2} (centro del módulo).
    const center = cornerWorldPosition(t.x, t.z, { width: t.width, depth: t.depth }, t.rotation_y, { cx: t.width / 2, cz: t.depth / 2 })
    expect(center.x).toBeCloseTo(-41)
    expect(center.z).toBeCloseTo(1500)
  })

  it('right: misma rotación que left, centrada 41mm a la derecha de x=length', () => {
    const t = boundaryWallTransform('right', dims)
    expect(t.rotation_y).toBe(-90)
    const center = cornerWorldPosition(t.x, t.z, { width: t.width, depth: t.depth }, t.rotation_y, { cx: t.width / 2, cz: t.depth / 2 })
    expect(center.x).toBeCloseTo(4041) // length + 41
    expect(center.z).toBeCloseTo(1500)
  })

  it('left y right dan el mismo ancho/alto/grosor (solo cambia la posición en X)', () => {
    const l = boundaryWallTransform('left', dims)
    const r = boundaryWallTransform('right', dims)
    expect(l.width).toBe(r.width)
    expect(l.height).toBe(r.height)
    expect(l.depth).toBe(r.depth)
    expect(l.z).toBe(r.z)
    expect(l.x).not.toBe(r.x)
  })
})

describe('wallEdgeFlushSnap: acoplamiento de bordes entre paredes', () => {
  // Pared que se mueve: 1000×80, sin rotar, en el origen.
  // Esquinas en orden TL,TR,BL,BR (mismo orden de footprintCorners).
  const moving = [{ x: 0, z: 0 }, { x: 1000, z: 0 }, { x: 0, z: 80 }, { x: 1000, z: 80 }]

  it('borde paralelo y solapado, a menos del umbral: engancha con la corrección exacta', () => {
    // Otra pared paralela, su borde TL-TR queda 10mm después del borde
    // BR-BL de la que se mueve (z=90 vs z=80) — misma extensión en X.
    const other = [{ x: 0, z: 90 }, { x: 1000, z: 90 }, { x: 0, z: 170 }, { x: 1000, z: 170 }]
    const res = wallEdgeFlushSnap(moving, [other], 24)
    expect(res).toEqual({ dx: 0, dz: 10 })
  })

  it('borde paralelo pero a más del umbral: no engancha', () => {
    const other = [{ x: 0, z: 200 }, { x: 1000, z: 200 }, { x: 0, z: 280 }, { x: 1000, z: 280 }]
    expect(wallEdgeFlushSnap(moving, [other], 24)).toBeNull()
  })

  it('bordes paralelos pero sin solapamiento a lo largo de la recta: no engancha aunque estén cerca', () => {
    // Mismo gap de 10mm en Z, pero desplazada 2000mm en X — nunca se cruzan.
    const other = [{ x: 2000, z: 90 }, { x: 3000, z: 90 }, { x: 2000, z: 170 }, { x: 3000, z: 170 }]
    expect(wallEdgeFlushSnap(moving, [other], 24)).toBeNull()
  })

  it('borde perpendicular cerca: se ignora aunque cruce por la zona del borde', () => {
    // Segmento vertical (dirección Z) que atraviesa z:[-40,40] cerca de x=500..520 —
    // perpendicular a los bordes horizontales de "moving", con umbral chico (15)
    // para que sus otros bordes (horizontales, a 40mm) tampoco entren en rango.
    const other = [{ x: 500, z: 40 }, { x: 500, z: -40 }, { x: 520, z: 40 }, { x: 520, z: -40 }]
    expect(wallEdgeFlushSnap(moving, [other], 15)).toBeNull()
  })

  it('varias paredes candidatas: se queda con la corrección de la más cercana', () => {
    const far = [{ x: 0, z: 90 }, { x: 1000, z: 90 }, { x: 0, z: 170 }, { x: 1000, z: 170 }] // gap 10
    const near = [{ x: 0, z: 85 }, { x: 1000, z: 85 }, { x: 0, z: 165 }, { x: 1000, z: 165 }] // gap 5
    const res = wallEdgeFlushSnap(moving, [far, near], 24)
    expect(res).toEqual({ dx: 0, dz: 5 })
  })
})

describe('wallEdgeSnapDetail: guía visual del snap de aristas', () => {
  const moving = [{ x: 0, z: 0 }, { x: 1000, z: 0 }, { x: 0, z: 80 }, { x: 1000, z: 80 }]

  it('dentro del umbral de snap: engaged + corrección + tramo coincidente', () => {
    const other = [{ x: 200, z: 90 }, { x: 1200, z: 90 }, { x: 200, z: 170 }, { x: 1200, z: 170 }]
    const r = wallEdgeSnapDetail(moving, [other], 24, 200)
    expect(r.engaged).toBe(true)
    expect(r.correction).toEqual({ dx: 0, dz: 10 })
    // el tramo es el solapamiento en X (200..1000) sobre la recta destino z=90
    // (el orden de los dos extremos no importa para dibujar la línea)
    const xs = r.edge.map((p) => p.x).sort((m, n) => m - n)
    expect(xs).toEqual([200, 1000])
    expect(r.edge.every((p) => p.z === 90)).toBe(true)
  })

  it('fuera del snap pero dentro de la guía: engaged false, sin corrección, con tramo', () => {
    const other = [{ x: 0, z: 150 }, { x: 1000, z: 150 }, { x: 0, z: 230 }, { x: 1000, z: 230 }]
    const r = wallEdgeSnapDetail(moving, [other], 24, 200)
    expect(r.engaged).toBe(false)
    expect(r.correction).toBeNull()
    expect(r.edge).toHaveLength(2)
  })

  it('fuera de la guía: null', () => {
    const other = [{ x: 0, z: 400 }, { x: 1000, z: 400 }, { x: 0, z: 480 }, { x: 1000, z: 480 }]
    expect(wallEdgeSnapDetail(moving, [other], 24, 200)).toBeNull()
  })
})

describe('edgeMidpoint y edgeWorldNormal', () => {
  it('edgeMidpoint: promedio de las dos esquinas locales', () => {
    expect(edgeMidpoint({ cx: 0, cz: 0 }, { cx: 1000, cz: 0 })).toEqual({ cx: 500, cz: 0 })
  })

  it('edgeWorldNormal sin rotación: perpendicular unitaria al borde horizontal', () => {
    const n = edgeWorldNormal(0, { cx: 0, cz: 0 }, { cx: 1000, cz: 0 })
    expect(n.x).toBeCloseTo(0)
    expect(n.z).toBeCloseTo(1)
  })

  it('edgeWorldNormal rotado 90°: la normal rota junto con el borde', () => {
    const n = edgeWorldNormal(90, { cx: 0, cz: 0 }, { cx: 1000, cz: 0 })
    expect(n.x).toBeCloseTo(1)
    expect(n.z).toBeCloseTo(0)
  })
})

describe('neighborEdgeSnap: imán de aristas de vecinos, sin clamp', () => {
  const mueble = { id: 'm1', transform: { x: 1000, z: 0, rotation_y: 0 }, parameters: { width: 800, depth: 500, height: 720 } }

  it('pega el borde derecho del que se mueve al borde izquierdo del vecino (dentro de SNAP_MM)', () => {
    const r = neighborEdgeSnap([mueble], 'x', { width: 600, depth: 400 }, 380, 0)
    expect(r.x).toBe(1000 - 600) // 400: bx - aw
  })

  it('no toca la posición si no hay vecino cerca', () => {
    const r = neighborEdgeSnap([mueble], 'x', { width: 600, depth: 400 }, 50, 50)
    expect(r).toEqual({ x: 50, z: 50 })
  })

  it('nunca hace clamp al ambiente (posición negativa se respeta)', () => {
    const r = neighborEdgeSnap([mueble], 'x', { width: 600, depth: 400 }, -900, -400)
    expect(r).toEqual({ x: -900, z: -400 })
  })

  it('ignora paredes (isWall) como objetivos del imán', () => {
    const pared = { id: 'w', isWall: true, transform: { x: 0, z: -81, rotation_y: 0 }, parameters: { width: 4000, depth: 80, height: 2600 } }
    const r = neighborEdgeSnap([pared], 'x', { width: 600, depth: 400 }, 5, 5)
    expect(r).toEqual({ x: 5, z: 5 })
  })
})

describe('mover sin atravesar (resolveOverlaps) e imanes nuevos', () => {
  const A = { width: 600, depth: 560, height: 720 }
  const base = (id, x, z, rot = 0, w = 800, y = 0, h = 720) => ({ id, transform: { x, z, y, rotation_y: rot }, parameters: { width: w, depth: 560, height: h } })

  it('si queda metido en un mueble, sale por el lado más corto y queda al ras', () => {
    const r = resolveOverlaps([base('b', 1000, 0)], 'a', A, 900, 0)
    expect(r.x).toBe(1000 - 600)
  })
  it('al salir de uno entra en otro: lo resuelve igual (varias pasadas)', () => {
    const mods = [base('b', 1000, 0), base('c', 300, 0, 0, 100)]
    const r = resolveOverlaps(mods, 'a', A, 900, 0)
    const ov = (m) => Math.min(r.x + 600, m.transform.x + m.parameters.width) - Math.max(r.x, m.transform.x)
    expect(mods.every((m) => ov(m) <= 1)).toBe(true)
  })
  it('una alacena encima de un bajo no choca (otra altura)', () => {
    const r = resolveOverlaps([base('b', 0, 0)], 'a', { width: 800, depth: 350, height: 720 }, 0, 0, 1450)
    expect(r).toEqual({ x: 0, z: 0 })
  })
  it('imán de vecinos con giro: un bajo girado 90° se pega a la cara real', () => {
    // vecino girado 90°: huella 560 (x) × 800 (z), centro en (400, 400)
    const b = base('b', 0, 0, 90)
    const r = neighborEdgeSnap([b], 'a', A, 400 + 280 + 10, 120, 30, 0)
    expect(r.x).toBeCloseTo(400 + 280) // borde derecho real del vecino = 680
  })
  it('el imán de vecinos no alinea con muebles lejanos', () => {
    const r = neighborEdgeSnap([base('b', 0, 3000)], 'a', A, 10, 0, 30, 0)
    expect(r).toEqual({ x: 10, z: 0 })
  })
  it('imán de pared del ambiente: a 8 cm se pega al ras', () => {
    expect(envWallMagnet(80, 60, 600, 560, 0, ROOM)).toEqual({ x: 0, z: 0 })
    expect(envWallMagnet(3000 - 600 - 70, 500, 600, 560, 0, ROOM).x).toBe(3000 - 600)
  })
})

describe('paredes sólidas (blockByWalls / moveModule)', () => {
  beforeEach(() => setActivePinia(createPinia()))
  const setup = () => {
    const s = useProjectStore()
    s.createEnvironment()
    Object.assign(s.current.environments[0].dimensions, { length: 3000, width: 2500, height: 2600 })
    s.current.standalone_modules = s.current.standalone_modules.filter((m) => !m.boundaryWall)
    for (const k of ['back', 'left', 'right']) s.createBoundaryWallModule(k)
    const m = s.addModule('base_1_puerta')
    s.moveModule(m.id, 1000, 0, 500)
    return { s, m }
  }
  it('no atraviesa la pared del fondo ni la lateral: frena al ras', () => {
    const { s, m } = setup()
    s.moveModule(m.id, 1000, 0, -2000)
    expect(m.transform.z).toBeGreaterThanOrEqual(-2)
    expect(m.transform.z).toBeLessThanOrEqual(0)
    s.moveModule(m.id, -3000, 0, m.transform.z)
    expect(m.transform.x).toBeGreaterThanOrEqual(-2)
  })
  it('se desliza a lo largo de la pared y sale por el lado abierto; afuera se mueve libre', () => {
    const { s, m } = setup()
    s.moveModule(m.id, 1500, 0, -500) // diagonal contra el fondo: x avanza, z frena
    expect(m.transform.x).toBe(1500)
    s.moveModule(m.id, 1500, 0, 4000) // por el frente (sin pared) sale del ambiente
    expect(m.transform.z).toBe(4000)
    s.moveModule(m.id, 5000, 0, 4000)
    expect(m.transform.x).toBe(5000)
    // y desde afuera tampoco entra atravesando la pared derecha
    s.moveModule(m.id, 5000, 0, 1000)
    s.moveModule(m.id, 1000, 0, 1000)
    expect(m.transform.x).toBeGreaterThan(3000)
  })
})
