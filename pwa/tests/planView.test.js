import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project'
import { resizeFromEdge, cornerWorldPosition, boundaryWallTransform } from '../src/engine/Placement.js'

describe('plano 2D: estirar el ancho desde un lado', () => {
  it('resizeFromEdge: el lado fijo no se corre (derecho y girado)', () => {
    const dims = { width: 600, depth: 550, height: 720 }
    for (const rot of [0, 90, -90, 180, 30]) {
      const t = { x: 1000, z: 200, rotation_y: rot }
      for (const [edge, fixed] of [['right', 0], ['left', 600]]) {
        const before = cornerWorldPosition(t.x, t.z, dims, rot, { cx: fixed, cz: 0 })
        const n = resizeFromEdge(t, dims, 900, edge)
        const after = cornerWorldPosition(n.x, n.z, { ...dims, width: 900 }, rot, { cx: edge === 'left' ? 900 : 0, cz: 0 })
        expect(after.x).toBeCloseTo(before.x)
        expect(after.z).toBeCloseTo(before.z)
      }
    }
  })
})

describe('plano 2D: acciones del store', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('resizeModuleWidth regenera las piezas y respeta el lado', () => {
    const project = useProjectStore()
    const m = project.addModule('base_2_puertas')
    const x0 = m.transform.x
    project.resizeModuleWidth(m.id, 1000, 'left')
    expect(m.parameters.width).toBe(1000)
    expect(m.transform.x).toBe(x0 - 200)
    expect(Math.max(...m.pieces.map((p) => p.box.cx + p.box.sx / 2))).toBeLessThanOrEqual(1000 + 1)
    project.resizeModuleWidth(m.id, 900, 'right')
    expect(m.transform.x).toBe(x0 - 200)
    expect(m.parameters.width).toBe(900)
  })

  it('no estira un mueble bloqueado ni una pared', () => {
    const project = useProjectStore()
    const m = project.addModule('base_2_puertas')
    m.locked = true
    project.resizeModuleWidth(m.id, 1000)
    expect(m.parameters.width).toBe(800)
    project.createEnvironment()
    const wall = project.modules.find((w) => w.boundaryWall === 'back')
    project.resizeModuleWidth(wall.id, 1000)
    expect(wall.parameters.width).toBe(4000)
  })

  it('resizeRoom reubica las paredes del borde y deja las aberturas adentro', () => {
    const project = useProjectStore()
    project.createEnvironment()
    const back = project.modules.find((w) => w.boundaryWall === 'back')
    project.addOpening({ type: 'window', width: 1200, height: 1100, x: 2500, sill: 900, wall: null, wallModuleId: back.id })
    project.resizeRoom({ length: 3000, width: 2500 })
    const env = project.current.environments[0]
    expect(env.dimensions).toMatchObject({ length: 3000, width: 2500 })
    expect(back.parameters.width).toBe(3000)
    const right = project.modules.find((w) => w.boundaryWall === 'right')
    expect(right.transform).toMatchObject({ x: boundaryWallTransform('right', env.dimensions).x, rotation_y: -90 })
    expect(right.parameters.width).toBe(2500)
    expect(env.openings[0].x).toBe(3000 - 1200)
  })

  it('planView es de la sesión (no se guarda en el proyecto)', () => {
    const project = useProjectStore()
    project.setPlanView(true)
    expect(project.planView).toBe(true)
    expect(JSON.stringify(project.current)).not.toContain('planView')
  })
})

describe('plano 2D: dibujar el ambiente', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('roomPolygonToWalls: paredes por fuera del contorno, esquinas cerradas (también en L)', async () => {
    const { roomPolygonToWalls } = await import('../src/engine/planImport.js')
    const t = 100
    // L: 4000 × 3000 con un entrante de 1000 × 1000 en la esquina de abajo a la derecha
    const P = [[0, 0], [4000, 0], [4000, 2000], [3000, 2000], [3000, 3000], [0, 3000]]
    const walls = roomPolygonToWalls(P, 2600, t)
    expect(walls).toHaveLength(6)
    // pared del fondo: por fuera (z de -100 a 0), alarga hasta cerrar la esquina de afuera
    expect(walls[0]).toMatchObject({ cz: -50, length: 4100 })
    // lados que llegan a la esquina de adentro (L) se acortan
    expect(walls[2].length).toBe(1000 - t)
    // ninguna pared se mete en el ambiente: su centro queda afuera del contorno
    for (const w of walls) {
      const inside = (w.cx > 0 && w.cx < 4000 && w.cz > 0 && w.cz < 2000) || (w.cx > 0 && w.cx < 3000 && w.cz > 0 && w.cz < 3000)
      expect(inside).toBe(false)
    }
  })

  it('drawRoom: crea las paredes, pone el ambiente en 0,0 y corre lo demás igual', () => {
    const project = useProjectStore()
    const m = project.addModule('base_2_puertas', { x: 1500, z: 1000 })
    project.drawRoom([[1000, 1000], [4000, 1000], [4000, 3500], [1000, 3500]], { height: 2500, thickness: 120 })
    const env = project.current.environments[0]
    expect(env.dimensions).toMatchObject({ length: 3000, width: 2500, height: 2500 })
    expect(env.floor_polygon).toHaveLength(4)
    expect(project.modules.filter((w) => w.isWall)).toHaveLength(4)
    expect(project.modules.filter((w) => w.isWall).every((w) => w.parameters.depth === 120)).toBe(true)
    expect(m.transform).toMatchObject({ x: 500, z: 0 })
  })

  it('drawRoom reemplaza las paredes del borde y saca sus aberturas', () => {
    const project = useProjectStore()
    project.createEnvironment()
    const back = project.modules.find((w) => w.boundaryWall === 'back')
    project.addOpening({ type: 'window', width: 1000, height: 1000, x: 500, sill: 900, wall: null, wallModuleId: back.id })
    project.drawRoom([[0, 0], [3000, 0], [3000, 3000], [0, 3000]])
    expect(project.modules.some((w) => w.id === back.id)).toBe(false)
    expect(project.current.environments[0].openings).toHaveLength(0)
  })
})

describe('plano 2D: medidas internas de las paredes', () => {
  beforeEach(() => setActivePinia(createPinia()))
  const room = (project, pts = [[0, 0], [4000, 0], [4000, 3000], [0, 3000]]) => {
    project.drawRoom(pts, { height: 2600, thickness: 150 })
    return project.current.environments[0]
  }
  const edgeLens = (env) => env.floor_polygon.map((a, i) => {
    const b = env.floor_polygon[(i + 1) % env.floor_polygon.length]
    return Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))
  }).sort((x, y) => x - y)

  it('escribir 3500 en una pared deja 3500 por dentro (y el ambiente a escuadra)', () => {
    const project = useProjectStore()
    const env = room(project)
    const wall = project.modules.find((m) => m.isWall && project.wallInnerLength(m) === 4000)
    project.selectModule(wall.id)
    project.updateSelectedParams({ width: 3500 })
    expect(project.wallInnerLength(wall)).toBe(3500)
    expect(edgeLens(env)).toEqual([3000, 3000, 3500, 3500])
    expect(env.dimensions).toMatchObject({ length: 3500, width: 3000 })
    // las paredes siguen siendo las mismas (ids) y la pared de afuera mide interno + esquina
    expect(wall.parameters.width).toBe(3500 + 150)
  })

  it('setRoomEdge en un lado que va hacia -x/-z también agranda hacia +x/+z', () => {
    const project = useProjectStore()
    const env = room(project)
    const i = env.floor_polygon.findIndex((a, j) => { const b = env.floor_polygon[(j + 1) % 4]; return b[0] < a[0] })
    expect(project.setRoomEdge(i, 5000)).toBe(true)
    expect(Math.min(...env.floor_polygon.map((p) => p[0]))).toBe(0)
    expect(env.dimensions.length).toBe(5000)
  })

  it('las aberturas siguen en su pared y dentro de la medida', () => {
    const project = useProjectStore()
    room(project)
    const wall = project.modules.find((m) => m.isWall && project.wallInnerLength(m) === 4000)
    project.addOpening({ type: 'window', width: 1000, height: 1000, x: 2800, sill: 900, wall: null, wallModuleId: wall.id })
    project.setWallInnerLength(wall.id, 3000)
    const o = project.current.environments[0].openings[0]
    expect(o.wallModuleId).toBe(wall.id)
    expect(o.x + o.width).toBeLessThanOrEqual(3000)
  })

  it('el espesor crece hacia afuera: la medida interna no cambia', () => {
    const project = useProjectStore()
    const env = room(project)
    const wall = project.modules.find((m) => m.isWall && project.wallInnerLength(m) === 4000)
    project.selectModule(wall.id)
    project.updateSelectedParams({ depth: 250 })
    expect(wall.parameters.depth).toBe(250)
    expect(edgeLens(env)).toEqual([3000, 3000, 4000, 4000])
  })

  it('ambiente rectangular: el largo de la pared del fondo es el largo del ambiente', () => {
    const project = useProjectStore()
    project.createEnvironment()
    const back = project.modules.find((m) => m.boundaryWall === 'back')
    project.selectModule(back.id)
    project.updateSelectedParams({ width: 3500 })
    expect(project.current.environments[0].dimensions.length).toBe(3500)
    expect(project.wallInnerLength(back)).toBe(3500)
  })

  it('no deja lados de menos de 10 cm', () => {
    const project = useProjectStore()
    const env = room(project, [[0, 0], [4000, 0], [4000, 2000], [3000, 2000], [3000, 3000], [0, 3000]])
    const P = env.floor_polygon
    const i = P.findIndex((a, j) => { const b = P[(j + 1) % P.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]) === 4000 })
    expect(project.setRoomEdge(i, 900)).toBe(false) // el entrante de la L quedaría del otro lado
    expect(project.setRoomEdge(i, 3200)).toBe(true)
  })
})
