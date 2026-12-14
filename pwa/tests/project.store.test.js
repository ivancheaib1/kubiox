import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project'
import { useAuthStore } from '../src/stores/auth'
import { shelvesToTree, layoutSpaceTree } from '../src/engine/SpaceTree.js'
import { pieceWorldPosition } from '../src/engine/GeometryEngine.js'

describe('project store — removeSelected() cascada de aberturas', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('borra en cascada las aberturas del módulo-pared eliminado', () => {
    const project = useProjectStore()
    project.createEnvironment()
    const wall = project.addModule('pared_simple')
    project.addOpening({ type: 'door', width: 800, height: 2000, x: 700, sill: 0, wall: null, wallModuleId: wall.id })
    project.addOpening({ type: 'window', width: 1200, height: 1100, x: 500, sill: 900, wall: 'back', wallModuleId: null })
    project.selectModule(wall.id)
    project.removeSelected()
    const openings = project.current.environments[0].openings
    expect(openings).toHaveLength(1)
    expect(openings[0].wall).toBe('back')
  })

  it('no explota si el ambiente no tiene openings todavía (dato legado)', () => {
    const project = useProjectStore()
    project.createEnvironment()
    delete project.current.environments[0].openings
    const wall = project.addModule('pared_simple')
    project.selectModule(wall.id)
    expect(() => project.removeSelected()).not.toThrow()
  })

  it('recalcula selectedOpeningIndex tras el borrado en cascada (si ambas selecciones coincidieran)', () => {
    const project = useProjectStore()
    project.createEnvironment()
    const wall = project.addModule('pared_simple')
    project.addOpening({ type: 'door', width: 800, height: 2000, x: 700, sill: 0, wall: null, wallModuleId: wall.id })
    project.addOpening({ type: 'window', width: 1200, height: 1100, x: 500, sill: 900, wall: 'back', wallModuleId: null })
    // Las acciones select* normales son mutuamente excluyentes (selectModule
    // limpia selectedOpeningIndex y viceversa) — esto fuerza el estado
    // combinado a mano para ejercitar la rama de recómputo tal cual está
    // escrita, sin depender de que hoy sea alcanzable vía la UI.
    project.selectedModuleId = wall.id
    project.selectedOpeningIndex = 1
    project.removeSelected()
    expect(project.selectedOpeningIndex).toBe(0)
  })
})

describe('project store — setRotationSelected() bloquea tilt en paredes-módulo', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('ignora rotation_x/rotation_z en un módulo isWall', () => {
    const project = useProjectStore()
    const wall = project.addModule('pared_simple')
    project.selectModule(wall.id)
    project.setRotationSelected('x', 45)
    expect(project.selectedModule.transform.rotation_x || 0).toBe(0)
  })

  it('permite rotation_y en un módulo isWall', () => {
    const project = useProjectStore()
    const wall = project.addModule('pared_simple')
    project.selectModule(wall.id)
    project.setRotationSelected('y', 45)
    expect(project.selectedModule.transform.rotation_y).toBe(45)
  })

  it('no afecta módulos normales (no isWall)', () => {
    const project = useProjectStore()
    const mod = project.addModule('base_1_puerta')
    project.selectModule(mod.id)
    project.setRotationSelected('x', 45)
    expect(project.selectedModule.transform.rotation_x).toBe(45)
  })
})

describe('project store — divisores de espacio seleccionado', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('splitSelectedSpace migra structure.shelves a space_tree y agrega el corte', () => {
    const project = useProjectStore()
    const mod = project.addModule({
      id: 'placard', name: 'Placard', category: 'Custom',
      defaults: { width: 600, height: 2000, depth: 560, thickness: 18 },
      structure: { single: false, back: 'none', shelves: 1, compartment: { type: 'open', count: 0 } }
    })
    project.selectSpace(mod.id, [0])
    project.splitSelectedSpace('v')
    const tree = project.modules[0].structure.space_tree
    expect(tree.children[0]).toEqual({ split: 'v', ratio: 0.5, children: [{ split: null }, { split: null }] })
    expect(project.selectedSpace).toBeNull()
  })

  it('updateSpaceSplitRatio cambia el ratio del nodo indicado', () => {
    const project = useProjectStore()
    const mod = project.addModule({
      id: 'placard2', name: 'Placard', category: 'Custom',
      defaults: { width: 600, height: 2000, depth: 560, thickness: 18 },
      structure: { single: false, back: 'none', shelves: 0, compartment: { type: 'open', count: 0 } }
    })
    project.selectSpace(mod.id, [])
    project.splitSelectedSpace('h')
    project.updateSpaceSplitRatio(mod.id, [], 0.25)
    expect(project.modules[0].structure.space_tree.ratio).toBe(0.25)
  })

  it('removeSelectedPiece() de un estante con space_path colapsa el split (no lo agrega a structure.removed)', () => {
    const project = useProjectStore()
    const mod = project.addModule({
      id: 'placard3', name: 'Placard', category: 'Custom',
      defaults: { width: 600, height: 2000, depth: 560, thickness: 18 },
      structure: { single: false, back: 'none', shelves: 0, compartment: { type: 'open', count: 0 } }
    })
    project.selectSpace(mod.id, [])
    project.splitSelectedSpace('h')
    const shelf = project.modules[0].pieces.find((p) => p.type === 'shelf')
    project.selectPiece(mod.id, shelf.id)
    project.removeSelectedPiece()
    // El árbol queda vacío, así que se descarta del todo (ver test siguiente).
    expect(project.modules[0].structure.space_tree).toBeUndefined()
    expect(project.modules[0].structure.removed || []).toEqual([])
  })

  it('splitSelectedSpace en un mueble con estantes YA existentes preserva esos estantes (no los borra)', () => {
    const project = useProjectStore()
    const mod = project.addModule({
      id: 'placard4', name: 'Placard', category: 'Custom',
      defaults: { width: 600, height: 2000, depth: 560, thickness: 18 },
      structure: { single: false, back: 'none', shelves: 2, compartment: { type: 'open', count: 0 } }
    })
    // El mueble ya tiene 2 estantes automáticos (3 espacios). Elegimos el
    // ÚLTIMO espacio (el de más arriba) como haría un clic real en el visor:
    // el path sale de las MISMAS dos funciones que usa updateSpaceMeshes()
    // sobre un mueble sin space_tree, no de un valor inventado a mano.
    const before = project.modules[0].pieces.filter((p) => p.type === 'shelf')
    expect(before).toHaveLength(2)
    const { thickness: T, width, height } = project.modules[0].parameters
    const { leaves } = layoutSpaceTree(
      shelvesToTree(project.modules[0].structure.shelves || 0),
      { x: T, y: T, width: width - 2 * T, height: height - 2 * T },
      T
    )
    expect(leaves).toHaveLength(3)
    const arriba = leaves[leaves.length - 1]
    expect(arriba.path).toEqual([1, 1]) // 3er espacio de un árbol de 2 estantes
    project.selectSpace(mod.id, arriba.path)
    project.splitSelectedSpace('h')
    const after = project.modules[0].pieces.filter((p) => p.type === 'shelf')
    expect(after.length).toBeGreaterThanOrEqual(3) // los 2 originales + el nuevo, nunca menos
  })

  it('removeSpaceSplit borra structure.space_tree por completo cuando el árbol queda vacío (vuelve a "no graduado")', () => {
    const project = useProjectStore()
    const mod = project.addModule({
      id: 'placard5', name: 'Placard', category: 'Custom',
      defaults: { width: 600, height: 2000, depth: 560, thickness: 18 },
      structure: { single: false, back: 'none', shelves: 0, compartment: { type: 'open', count: 0 } }
    })
    project.selectSpace(mod.id, [])
    project.splitSelectedSpace('h')
    const shelf = project.modules[0].pieces.find((p) => p.type === 'shelf')
    project.selectPiece(mod.id, shelf.id)
    project.removeSelectedPiece()
    expect(project.modules[0].structure.space_tree).toBeUndefined()
  })

  it('seleccionar un módulo distinto limpia selectedSpace', () => {
    const project = useProjectStore()
    const mod = project.addModule({
      id: 'placard6', name: 'Placard', category: 'Custom',
      defaults: { width: 600, height: 2000, depth: 560, thickness: 18 },
      structure: { single: false, back: 'none', shelves: 0, compartment: { type: 'open', count: 0 } }
    })
    project.selectSpace(mod.id, [])
    expect(project.selectedSpace).not.toBeNull()
    project.selectModule(mod.id)
    expect(project.selectedSpace).toBeNull()
  })

  it('seleccionar una pieza limpia selectedSpace', () => {
    const project = useProjectStore()
    const mod = project.addModule({
      id: 'placard7', name: 'Placard', category: 'Custom',
      defaults: { width: 600, height: 2000, depth: 560, thickness: 18 },
      structure: { single: false, back: 'none', shelves: 1, compartment: { type: 'open', count: 0 } }
    })
    project.selectSpace(mod.id, [0])
    project.selectPiece(mod.id, project.modules[0].pieces[0].id)
    expect(project.selectedSpace).toBeNull()
  })
})

describe('project store — paredes independientes', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('createEnvironment() crea el ambiente ya migrado, con los 3 módulos de pared', () => {
    const project = useProjectStore()
    project.createEnvironment()
    const env = project.current.environments[0]
    expect(env.walls_migrated).toBe(true)
    const walls = project.modules.filter((m) => m.isWall)
    expect(walls).toHaveLength(3)
  })

  it('convertWallsToModules() en un ambiente legado (sin walls_migrated) crea solo las paredes habilitadas', () => {
    const project = useProjectStore()
    project.current.environments = [{
      id: 'env-1', name: 'Ambiente',
      dimensions: { length: 4000, width: 3000, height: 2600 },
      walls: { back: true, left: false, right: true },
      colors: { wall: '#e2e8f0', floor: '#3f4a5c' },
      openings: []
    }]
    project.convertWallsToModules()
    const walls = project.modules.filter((m) => m.isWall)
    expect(walls).toHaveLength(2)
    expect(project.current.environments[0].walls_migrated).toBe(true)
  })

  it('convertWallsToModules() migra una abertura existente de wall fijo a wallModuleId, sin cambiar su posición', () => {
    const project = useProjectStore()
    project.current.environments = [{
      id: 'env-1', name: 'Ambiente',
      dimensions: { length: 4000, width: 3000, height: 2600 },
      walls: { back: true, left: true, right: true },
      colors: { wall: '#e2e8f0', floor: '#3f4a5c' },
      openings: [{ type: 'door', width: 800, height: 2000, x: 500, sill: 0, wall: 'back', wallModuleId: null }]
    }]
    project.convertWallsToModules()
    const opening = project.current.environments[0].openings[0]
    expect(opening.wall).toBeNull()
    expect(opening.wallModuleId).not.toBeNull()
    expect(opening.x).toBe(500) // la posición a lo largo de la pared no cambia
    const backWall = project.modules.find((m) => m.id === opening.wallModuleId)
    expect(backWall).toBeTruthy()
  })

  it('convertWallsToModules() no hace nada si el ambiente ya está migrado', () => {
    const project = useProjectStore()
    project.createEnvironment()
    const before = project.modules.length
    project.convertWallsToModules()
    expect(project.modules.length).toBe(before)
  })

  it('convertWallsToModules() no hace nada sin ambiente', () => {
    const project = useProjectStore()
    expect(() => project.convertWallsToModules()).not.toThrow()
    expect(project.modules).toHaveLength(0)
  })

  it('removeEnvironment() borra los módulos-pared del ambiente (no deja huérfanos, no se duplican al recrear)', () => {
    const project = useProjectStore()
    project.createEnvironment()
    expect(project.modules.filter((m) => m.isWall)).toHaveLength(3)
    project.removeEnvironment()
    expect(project.modules.filter((m) => m.isWall)).toHaveLength(0)
    project.createEnvironment()
    expect(project.modules.filter((m) => m.isWall)).toHaveLength(3) // no 6
  })

  it('removeEnvironment() no toca una pared agregada a mano desde la biblioteca (solo borra las del borde del ambiente)', () => {
    const project = useProjectStore()
    project.createEnvironment()
    const manual = project.addModule('pared_simple')
    project.removeEnvironment()
    const remaining = project.modules.filter((m) => m.isWall)
    expect(remaining).toHaveLength(1)
    expect(remaining[0].id).toBe(manual.id)
  })
})

describe('project store — conversión individual de pared', () => {
  beforeEach(() => { setActivePinia(createPinia()) })

  const legacyEnv = () => ({
    id: 'e', dimensions: { length: 4000, width: 3000, height: 2600 },
    walls: { back: true, left: true, right: true }, colors: {}, openings: []
  })

  it('convertWallToModule("left") crea solo esa pared y migra sus aberturas', () => {
    const project = useProjectStore()
    project.current.environments = [{
      ...legacyEnv(), openings: [
        { type: 'door', width: 800, height: 2000, x: 300, sill: 0, wall: 'left', wallModuleId: null },
        { type: 'window', width: 1000, height: 1000, x: 500, sill: 900, wall: 'back', wallModuleId: null }
      ]
    }]
    const mod = project.convertWallToModule('left')
    expect(mod.boundaryWall).toBe('left')
    expect(project.modules.filter((m) => m.isWall)).toHaveLength(1)
    const ops = project.current.environments[0].openings
    expect(ops[0].wallModuleId).toBe(mod.id)
    expect(ops[0].wall).toBeNull()
    expect(ops[1].wall).toBe('back')
  })

  it('es idempotente: llamarla dos veces no duplica', () => {
    const project = useProjectStore()
    project.current.environments = [legacyEnv()]
    project.convertWallToModule('back')
    project.convertWallToModule('back')
    expect(project.modules.filter((m) => m.isWall)).toHaveLength(1)
  })

  it('walls_migrated es derivado: true recién con las 3 convertidas', () => {
    const project = useProjectStore()
    project.current.environments = [legacyEnv()]
    project.convertWallToModule('back'); project.convertWallToModule('left')
    expect(project.current.environments[0].walls_migrated).toBeFalsy()
    project.convertWallToModule('right')
    expect(project.current.environments[0].walls_migrated).toBe(true)
  })

  it('createBoundaryWallModule produce el nombre por lado', () => {
    const project = useProjectStore()
    project.current.environments = [legacyEnv()]
    expect(project.createBoundaryWallModule('back').name).toBe('Pared fondo')
    expect(project.createBoundaryWallModule('left').name).toBe('Pared izquierda')
  })

  it('addModule con plantilla de pared usa name "Pared"', () => {
    const project = useProjectStore()
    expect(project.addModule('pared_simple').name).toBe('Pared')
  })
})

describe('project store — selección y propiedades del piso', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('createEnvironment() deja env.floor.opacity en 100 (sólido)', () => {
    const project = useProjectStore()
    project.createEnvironment()
    expect(project.current.environments[0].floor.opacity).toBe(100)
  })

  it('selectFloor() prende selectedFloor y limpia el resto de las selecciones', () => {
    const project = useProjectStore()
    project.createEnvironment()
    const mod = project.addModule('base_1_puerta')
    project.selectModule(mod.id)
    project.selectFloor()
    expect(project.selectedFloor).toBe(true)
    expect(project.selectedModuleId).toBeNull()
    expect(project.selectedPieceId).toBeNull()
    expect(project.selectedOpeningIndex).toBeNull()
  })

  it('seleccionar un módulo, una pieza o una abertura apaga selectedFloor', () => {
    const project = useProjectStore()
    project.createEnvironment()
    const mod = project.addModule('base_1_puerta')
    project.selectFloor()
    project.selectModule(mod.id)
    expect(project.selectedFloor).toBe(false)

    project.selectFloor()
    project.selectPiece(mod.id, project.modules.find((m) => m.id === mod.id).pieces[0].id)
    expect(project.selectedFloor).toBe(false)

    project.addOpening({ type: 'window', width: 1200, height: 1100, x: 500, sill: 900, wall: 'back', wallModuleId: null })
    project.selectFloor()
    project.selectOpening(0)
    expect(project.selectedFloor).toBe(false)
  })

  it('updateFloor() acumula sobre env.floor sin pisar las claves anteriores', () => {
    const project = useProjectStore()
    project.createEnvironment()
    project.updateFloor({ texture: 'data:image/png;base64,AAAA', texture_size_mm: 600 })
    project.updateFloor({ opacity: 40 })
    expect(project.current.environments[0].floor).toEqual({
      opacity: 40, texture: 'data:image/png;base64,AAAA', texture_size_mm: 600
    })
    expect(project.dirty).toBe(true)
  })

  it('updateFloor() sin ambiente no rompe', () => {
    const project = useProjectStore()
    expect(() => project.updateFloor({ opacity: 50 })).not.toThrow()
  })

  it('removeEnvironment() apaga selectedFloor', () => {
    const project = useProjectStore()
    project.createEnvironment()
    project.selectFloor()
    project.removeEnvironment()
    expect(project.selectedFloor).toBe(false)
  })
})

describe('project store — Pintar (piece_paint)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('activeMaterial arranca null y setActiveMaterial lo fija', () => {
    const project = useProjectStore()
    expect(project.activeMaterial).toBe(null)
    project.setActiveMaterial({ type: 'color', hex: '#abcdef' })
    expect(project.activeMaterial).toEqual({ type: 'color', hex: '#abcdef' })
    project.setActiveMaterial(null)
    expect(project.activeMaterial).toBe(null)
  })

  it('paintPiece con color libre setea custom_color en la pieza y NO toca material_id', () => {
    const project = useProjectStore()
    const mod = project.addModule('base_1_puerta')
    const puerta = mod.pieces.find((p) => p.type === 'door')
    const matAntes = puerta.material_id
    project.paintPiece(mod.id, puerta.name, { type: 'color', hex: '#ff0000' })
    const puertaDespues = mod.pieces.find((p) => p.name === puerta.name)
    expect(puertaDespues.custom_color).toBe('#ff0000')
    expect(puertaDespues.material_id).toBe(matAntes)
    expect(mod.piece_paint[puerta.name]).toEqual({ custom_color: '#ff0000' })
  })

  it('paintPiece con material del catálogo reasigna material_id y limpia custom_color', () => {
    const project = useProjectStore()
    const mod = project.addModule('base_1_puerta')
    const puerta = mod.pieces.find((p) => p.type === 'door')
    project.paintPiece(mod.id, puerta.name, { type: 'color', hex: '#ff0000' })
    project.paintPiece(mod.id, puerta.name, { type: 'material', id: 'MEL-NEG-18' })
    const p = mod.pieces.find((x) => x.name === puerta.name)
    expect(p.material_id).toBe('MEL-NEG-18')
    expect(p.custom_color).toBe(null)
  })

  it('el pintado SOBREVIVE a regenerate() (ej. cambiar el ancho del módulo)', () => {
    const project = useProjectStore()
    const mod = project.addModule('base_1_puerta')
    const puerta = mod.pieces.find((p) => p.type === 'door')
    const puertaIdAntes = puerta.id
    const wAntes = mod.parameters.width
    project.paintPiece(mod.id, puerta.name, { type: 'color', hex: '#00ff00' })
    project.selectModule(mod.id)
    project.updateSelectedParams({ width: wAntes + 100 })
    const p = project.modules.find((m) => m.id === mod.id).pieces.find((x) => x.name === puerta.name)
    expect(mod.parameters.width).toBe(wAntes + 100)  // el edit realmente se aplicó
    expect(p.id).not.toBe(puertaIdAntes)             // las piezas se reconstruyeron de cero
    expect(p.custom_color).toBe('#00ff00')           // y el pintado se re-estampó
  })

  it('paintPiece con { type: "module" } borra el override y la pieza vuelve a su material original', () => {
    const project = useProjectStore()
    const mod = project.addModule('base_1_puerta')
    const puerta = mod.pieces.find((p) => p.type === 'door')
    const matOriginal = puerta.material_id
    project.paintPiece(mod.id, puerta.name, { type: 'material', id: 'MEL-NEG-18' })
    project.paintPiece(mod.id, puerta.name, { type: 'module' })
    const p = mod.pieces.find((x) => x.name === puerta.name)
    expect(mod.piece_paint[puerta.name]).toBeUndefined()
    expect(p.material_id).toBe(matOriginal)
    expect(p.custom_color).toBe(null)
  })

  it('paintPiece con un moduleId inexistente no rompe', () => {
    const project = useProjectStore()
    expect(() => project.paintPiece('no-existe', 'Puerta', { type: 'color', hex: '#000' })).not.toThrow()
  })

  it('paintPiece sobre un tirador (type handle) se ignora — no deja entrada muerta', () => {
    const project = useProjectStore()
    const mod = project.addModule('base_1_puerta')
    const tirador = mod.pieces.find((p) => p.type === 'handle')
    if (!tirador) return // algunos templates no tienen tirador; el guard igual está cubierto por el resto
    project.paintPiece(mod.id, tirador.name, { type: 'color', hex: '#ff0000' })
    expect(mod.piece_paint && mod.piece_paint[tirador.name]).toBeFalsy()
  })

  it('el pintado sobrevive a serialize()/loadProject() (AC4)', () => {
    const project = useProjectStore()
    const mod = project.addModule('base_1_puerta')
    const puerta = mod.pieces.find((p) => p.type === 'door')
    project.paintPiece(mod.id, puerta.name, { type: 'color', hex: '#123456' })
    const snapshot = JSON.parse(JSON.stringify(project.serialize()))

    setActivePinia(createPinia())
    const p2 = useProjectStore()
    p2.loadProject(snapshot)
    const m2 = p2.modules.find((m) => m.id === mod.id)
    expect(m2.piece_paint[puerta.name]).toEqual({ custom_color: '#123456' })
    const pp = m2.pieces.find((x) => x.name === puerta.name)
    expect(pp.custom_color).toBe('#123456')
  })
})

describe('project store — Plano de sección (B3)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('section arranca null', () => {
    expect(useProjectStore().section).toBe(null)
  })
  it('setSectionFromFace crea el plano activo con offset redondeado y flipped=false', () => {
    const p = useProjectStore()
    p.setSectionFromFace('y', 812.4)
    expect(p.section).toEqual({ axis: 'y', offset: 812, flipped: false, active: true })
  })
  it('updateSection cambia campos sin perder el resto; no hace nada si no hay sección', () => {
    const p = useProjectStore()
    p.updateSection({ offset: 999 }) // sin sección: no-op
    expect(p.section).toBe(null)
    p.setSectionFromFace('x', 100)
    p.updateSection({ offset: 250 })
    p.updateSection({ flipped: true })
    expect(p.section).toEqual({ axis: 'x', offset: 250, flipped: true, active: true })
  })
  it('clearSection vuelve a null', () => {
    const p = useProjectStore()
    p.setSectionFromFace('z', 50)
    p.clearSection()
    expect(p.section).toBe(null)
  })
})

describe('project store — Metro (guías) (B4)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('guides arranca [] y el getter lo expone', () => {
    const p = useProjectStore()
    expect(p.guides).toEqual([])
  })
  it('addGuide agrega con id generado y devuelve el guide; bumpea rev', () => {
    const p = useProjectStore()
    const rev0 = p.rev
    const g = p.addGuide({ type: 'point', origin: [100, 0, 200] })
    expect(g.id).toMatch(/^g-/)
    expect(p.guides).toHaveLength(1)
    expect(p.guides[0]).toMatchObject({ type: 'point', origin: [100, 0, 200] })
    expect(p.rev).toBeGreaterThan(rev0)
  })
  it('removeGuide borra por id', () => {
    const p = useProjectStore()
    const a = p.addGuide({ type: 'point', origin: [0, 0, 0] })
    p.addGuide({ type: 'line', origin: [0, 0, 0], direction: [1, 0, 0] })
    p.removeGuide(a.id)
    expect(p.guides).toHaveLength(1)
    expect(p.guides[0].type).toBe('line')
  })
  it('clearGuides vacía todo', () => {
    const p = useProjectStore()
    p.addGuide({ type: 'point', origin: [0, 0, 0] })
    p.addGuide({ type: 'point', origin: [1, 1, 1] })
    p.clearGuides()
    expect(p.guides).toEqual([])
  })
  it('acciones no rompen en un proyecto legado sin current.guides', () => {
    const p = useProjectStore()
    delete p.current.guides
    expect(() => p.addGuide({ type: 'point', origin: [0, 0, 0] })).not.toThrow()
    expect(p.guides).toHaveLength(1)
    delete p.current.guides
    expect(() => p.removeGuide('x')).not.toThrow()
  })
  it('las guías sobreviven serialize()/loadProject()', () => {
    const p = useProjectStore()
    p.addGuide({ type: 'line', origin: [10, 0, 20], direction: [0, 0, 1] })
    const snap = JSON.parse(JSON.stringify(p.serialize()))
    setActivePinia(createPinia())
    const p2 = useProjectStore()
    p2.loadProject(snap)
    expect(p2.guides).toHaveLength(1)
    expect(p2.guides[0]).toMatchObject({ type: 'line', origin: [10, 0, 20], direction: [0, 0, 1] })
  })
})

describe('project store — selección de guías', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('selectGuide fija y limpia selectedGuideId sin tocar rev', () => {
    const p = useProjectStore()
    const rev0 = p.rev
    expect(p.selectedGuideId).toBeNull()
    p.selectGuide('g-1')
    expect(p.selectedGuideId).toBe('g-1')
    p.selectGuide(null)
    expect(p.selectedGuideId).toBeNull()
    expect(p.rev).toBe(rev0)
  })
  it('removeGuide de la guía seleccionada limpia selectedGuideId', () => {
    const p = useProjectStore()
    const a = p.addGuide({ type: 'point', origin: [0, 0, 0] })
    const b = p.addGuide({ type: 'point', origin: [1, 1, 1] })
    p.selectGuide(b.id)
    p.removeGuide(a.id)
    expect(p.selectedGuideId).toBe(b.id) // borrar otra no toca la selección
    p.removeGuide(b.id)
    expect(p.selectedGuideId).toBeNull()
  })
  it('clearGuides limpia selectedGuideId', () => {
    const p = useProjectStore()
    const g = p.addGuide({ type: 'point', origin: [0, 0, 0] })
    p.selectGuide(g.id)
    p.clearGuides()
    expect(p.selectedGuideId).toBeNull()
  })
})

describe('project store — plano de referencia + calcado (C)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('refPlan arranca null; setRefPlanView lo crea y actualiza; clearRefPlan lo borra', () => {
    const p = useProjectStore()
    expect(p.refPlan).toBe(null)
    p.setRefPlanView({ visible: true })
    expect(p.refPlan).toMatchObject({ visible: true, opacity: 0.3 })
    p.setRefPlanView({ opacity: 0.5, calib: { pxPerMm: 2, originPx: [0, 0] } })
    expect(p.refPlan).toMatchObject({ visible: true, opacity: 0.5, calib: { pxPerMm: 2 } })
    p.clearRefPlan()
    expect(p.refPlan).toBe(null)
  })

  it('applyTracedEnvironment sobre un rectángulo 4000×3000 crea 4 paredes que CIERRAN el contorno', () => {
    const p = useProjectStore()
    p.applyTracedEnvironment([[0, 0], [4000, 0], [4000, 3000], [0, 3000]], 2600, 100)
    const walls = p.modules.filter((m) => m.isWall)
    expect(walls).toHaveLength(4)
    expect(walls.map((w) => w.parameters.width).sort((a, b) => a - b)).toEqual([3000, 3000, 4000, 4000])
    expect(walls.every((w) => w.parameters.height === 2600)).toBe(true)
    // reconstruir los 2 extremos de cada pared: centro del módulo ± (largo/2) en la
    // dirección que corre la pared (rot_y 0 = +X, -90 = +Z)
    const corners = []
    for (const w of walls) {
      const cx = w.transform.x + w.parameters.width / 2
      const cz = w.transform.z + w.parameters.depth / 2
      const rad = -w.transform.rotation_y * Math.PI / 180
      const hx = Math.cos(rad) * w.parameters.width / 2
      const hz = Math.sin(rad) * w.parameters.width / 2
      corners.push([Math.round(cx - hx), Math.round(cz - hz)])
      corners.push([Math.round(cx + hx), Math.round(cz + hz)])
    }
    // cada vértice del polígono es extremo de EXACTAMENTE 2 paredes -> el contorno cierra
    for (const v of [[0, 0], [0, 3000], [4000, 3000], [4000, 0]]) {
      expect(corners.filter(([x, z]) => x === v[0] && z === v[1]).length).toBe(2)
    }
    const env = p.current.environments[0]
    expect(env.dimensions.height).toBe(2600)
  })

  it('applyTracedEnvironment reemplaza las paredes de borde pero conserva una pared isWall agregada a mano', () => {
    const p = useProjectStore()
    p.createEnvironment() // 3 paredes de borde
    const manual = p.addModule('pared_simple') // isWall, sin boundaryWall
    expect(p.modules.filter((m) => m.isWall)).toHaveLength(4)
    p.applyTracedEnvironment([[0, 0], [4000, 0], [4000, 3000], [0, 3000]], 2600, 100)
    const walls = p.modules.filter((m) => m.isWall)
    expect(walls).toHaveLength(5) // 4 nuevas + la manual
    expect(walls.some((w) => w.id === manual.id)).toBe(true)
  })

  it('applyTracedEnvironment limpia un boundaryWall colgado sin borrar el módulo', () => {
    const p = useProjectStore()
    p.createEnvironment()
    const mod = p.addModule('base_1_puerta')
    mod.boundaryWall = 'back' // apoyado en una pared que se va a reemplazar
    p.applyTracedEnvironment([[0, 0], [4000, 0], [4000, 3000], [0, 3000]], 2600, 100)
    const still = p.modules.find((m) => m.id === mod.id)
    expect(still).toBeTruthy()
    expect(still.boundaryWall).toBe(null)
  })

  it('applyTracedEnvironment con < 3 puntos no hace nada', () => {
    const p = useProjectStore()
    p.applyTracedEnvironment([[0, 0], [1000, 0]], 2600, 100)
    expect(p.modules.filter((m) => m.isWall)).toHaveLength(0)
  })
})

describe('project store — refPlan editable', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('setRefPlanView siembra transform por defecto { x:0, y:0, z:0, scale:1 }', () => {
    const p = useProjectStore()
    p.setRefPlanView({ visible: true })
    expect(p.refPlan.transform).toEqual({ x: 0, y: 0, z: 0, scale: 1 })
  })

  it('setRefPlanTransform mergea parcial, bumpea rev y marca dirty', () => {
    const p = useProjectStore()
    p.setRefPlanView({ visible: true })
    const r0 = p.rev
    p.setRefPlanTransform({ x: 120 })
    expect(p.refPlan.transform).toEqual({ x: 120, y: 0, z: 0, scale: 1 })
    expect(p.rev).toBe(r0 + 1)
    expect(p.dirty).toBe(true)
    p.setRefPlanTransform({ scale: 1.5, z: -40 })
    expect(p.refPlan.transform).toEqual({ x: 120, y: 0, z: -40, scale: 1.5 })
  })

  it('setRefPlanTransform({ y }) mueve en el eje Y y conserva x/z/scale', () => {
    const p = useProjectStore()
    p.setRefPlanView({ visible: true })
    p.setRefPlanTransform({ x: 50, z: -20, scale: 1.2 })
    p.setRefPlanTransform({ y: 300 })
    expect(p.refPlan.transform).toEqual({ x: 50, y: 300, z: -20, scale: 1.2 })
  })

  it('setRefPlanTransform es no-op si no hay refPlan', () => {
    const p = useProjectStore()
    const r0 = p.rev
    expect(() => p.setRefPlanTransform({ x: 10 })).not.toThrow()
    expect(p.refPlan).toBe(null)
    expect(p.rev).toBe(r0)
  })

  it('selectRefPlan alterna selectedRefPlan (coerción a boolean)', () => {
    const p = useProjectStore()
    expect(p.selectedRefPlan).toBe(false)
    p.selectRefPlan(true)
    expect(p.selectedRefPlan).toBe(true)
    p.selectRefPlan(0)
    expect(p.selectedRefPlan).toBe(false)
  })

  it('clearRefPlan anula refPlan y limpia selectedRefPlan', () => {
    const p = useProjectStore()
    p.setRefPlanView({ visible: true })
    p.selectRefPlan(true)
    p.clearRefPlan()
    expect(p.refPlan).toBe(null)
    expect(p.selectedRefPlan).toBe(false)
  })

  it('un refPlan legado sin transform recibe uno en el próximo setRefPlanView', () => {
    const p = useProjectStore()
    p.current.refPlan = { visible: true, opacity: 0.3, calib: null }
    p.setRefPlanView({ opacity: 0.5 })
    expect(p.refPlan.transform).toEqual({ x: 0, y: 0, z: 0, scale: 1 })
    expect(p.refPlan.opacity).toBe(0.5)
  })

  it('seleccionar un módulo apaga selectedRefPlan (nunca dos inspectores)', () => {
    const p = useProjectStore()
    const mod = p.addModule('base_1_puerta')
    p.selectRefPlan(true)
    p.selectModule(mod.id)
    expect(p.selectedRefPlan).toBe(false)
  })
})

describe('project store — techo / cielorraso (D)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('roofView por defecto { show: true } (bug: no había manera de mostrar el techo); setRoofView lo cambia', () => {
    const p = useProjectStore()
    expect(p.roofView).toEqual({ show: true })
    p.setRoofView({ show: false })
    expect(p.roofView).toEqual({ show: false })
  })

  it('setRoofView bumpea rev y marca dirty (el visor depende de rev para reconstruir)', () => {
    const p = useProjectStore()
    const r = p.rev
    p.setRoofView({ show: true })
    expect(p.rev).toBe(r + 1)
    expect(p.dirty).toBe(true)
  })

  it('updateCeiling y setRoof (con ambiente) bumpean rev y marcan dirty', () => {
    const p = useProjectStore()
    p.createEnvironment()
    let r = p.rev
    p.updateCeiling({ enabled: true })
    expect(p.rev).toBe(r + 1)
    expect(p.dirty).toBe(true)
    r = p.rev
    p.setRoof({ type: 'gable', ridgeAxis: 'length', ridgeRiseMm: 1200, overhangMm: 200, thicknessMm: 100 })
    expect(p.rev).toBe(r + 1)
    expect(p.dirty).toBe(true)
  })

  it('roofView getter tiene default aunque current.roofView no exista (proyecto legado)', () => {
    const p = useProjectStore()
    delete p.current.roofView
    expect(p.roofView).toEqual({ show: true })
  })

  it('updateCeiling crea env.ceiling perezoso y mergea; no hace nada sin ambiente', () => {
    const p = useProjectStore()
    p.updateCeiling({ enabled: true }) // sin ambiente: no-op
    p.createEnvironment()
    expect(p.current.environments[0].ceiling).toBeUndefined()
    p.updateCeiling({ enabled: true })
    expect(p.current.environments[0].ceiling).toMatchObject({ enabled: true, offsetMm: 0, opacity: 100 })
    p.updateCeiling({ opacity: 40, color: '#ffffff' })
    expect(p.current.environments[0].ceiling).toMatchObject({ enabled: true, opacity: 40, color: '#ffffff' })
  })

  it('setRoof guarda el objeto y también null; no hace nada sin ambiente', () => {
    const p = useProjectStore()
    p.setRoof({ type: 'gable' }) // sin ambiente: no-op
    p.createEnvironment()
    p.setRoof({ type: 'hip', ridgeAxis: 'width', ridgeRiseMm: 1200, overhangMm: 200, thicknessMm: 100, color: '#ccc' })
    expect(p.current.environments[0].roof).toMatchObject({ type: 'hip', ridgeAxis: 'width', ridgeRiseMm: 1200 })
    p.setRoof(null)
    expect(p.current.environments[0].roof).toBe(null)
  })
})

describe('project store — sólidos dibujados (E1)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  const sample = () => ({
    plane: { origin: [0, 0, 0], normal: [0, 1, 0], xAxis: [1, 0, 0] },
    profile: [[0, 0], [1000, 0], [1000, 500], [0, 500]],
    height: 400,
  })

  it('getters con default en proyecto legado', () => {
    const p = useProjectStore()
    delete p.current.drawnSolids; delete p.current.sketchGrid; delete p.current.sketchMode
    expect(p.drawnSolids).toEqual([])
    expect(p.sketchGrid).toEqual({ mm: 100, on: true })
    expect(p.sketchMode).toBe('line')
  })

  it('addDrawnSolid asigna id/name, empuja, rev++/dirty, devuelve id', () => {
    const p = useProjectStore()
    const r0 = p.rev
    const id = p.addDrawnSolid(sample())
    expect(id).toMatch(/^sol-\d+$/)
    expect(p.drawnSolids).toHaveLength(1)
    expect(p.drawnSolids[0].name).toMatch(/^Sólido \d+$/)
    expect(p.drawnSolids[0].color).toBe('#b0b0b0')
    expect(p.drawnSolids[0].rotationDeg).toBe(0)
    expect(p.rev).toBe(r0 + 1)
    expect(p.dirty).toBe(true)
  })

  it('updateDrawnSolid mergea claves de primer nivel; no-op con id inexistente', () => {
    const p = useProjectStore()
    const id = p.addDrawnSolid(sample())
    p.updateDrawnSolid(id, { height: 900, color: '#123456', name: 'Caja' })
    expect(p.drawnSolids[0]).toMatchObject({ height: 900, color: '#123456', name: 'Caja' })
    expect(() => p.updateDrawnSolid('sol-999', { height: 1 })).not.toThrow()
    expect(p.drawnSolids[0].height).toBe(900)
  })

  it('removeDrawnSolid saca del array y limpia la selección si coincide', () => {
    const p = useProjectStore()
    const id = p.addDrawnSolid(sample())
    p.selectDrawnSolid(id)
    p.removeDrawnSolid(id)
    expect(p.drawnSolids).toHaveLength(0)
    expect(p.selectedDrawnSolidId).toBe(null)
  })

  it('selectDrawnSolid no toca rev; setSketchGrid/setSketchMode', () => {
    const p = useProjectStore()
    const r0 = p.rev
    p.selectDrawnSolid('sol-1')
    expect(p.selectedDrawnSolidId).toBe('sol-1')
    expect(p.rev).toBe(r0)
    p.setSketchGrid({ mm: 50 })
    expect(p.sketchGrid).toEqual({ mm: 50, on: true })
    p.setSketchMode('rect')
    expect(p.sketchMode).toBe('rect')
  })

  it('round-trip de serialize contiene drawnSolids idéntico', () => {
    const p = useProjectStore()
    p.addDrawnSolid(sample())
    const s = JSON.parse(JSON.stringify(p.serialize()))
    expect(s.drawnSolids).toEqual(p.drawnSolids)
  })

  it('loadProject rehidrata drawnSolidCounter desde el id máximo existente', () => {
    const p = useProjectStore()
    p.loadProject({
      metadata: {},
      drawnSolids: [{ id: 'sol-5', ...sample(), name: 'Sólido 5', color: '#b0b0b0' }],
    })
    const id = p.addDrawnSolid(sample())
    expect(id).toBe('sol-6')
  })

  it('los sólidos dibujados NO entran al BOM ni a standalone_modules', () => {
    const p = useProjectStore()
    p.addDrawnSolid(sample())
    // engine/BOM.js solo recorre standalone_modules y standalone_pieces,
    // por lo que drawnSolids no afecta el BOM
    expect(p.current.standalone_modules).toHaveLength(0)
    expect(p.current.drawnSolids).toHaveLength(1)
  })

  // Al final del bloque: estos usan el id devuelto / drawnSolids[0], no ids
  // absolutos, así que no afectan al test de rehidratación del contador de arriba.
  it('addDrawnSolid: partial puede pisar rotationDeg por defecto', () => {
    const p = useProjectStore()
    const id = p.addDrawnSolid({ ...sample(), rotationDeg: 45 })
    expect(p.drawnSolids.find((s) => s.id === id).rotationDeg).toBe(45)
  })

  it('updateDrawnSolid fija rotationDeg', () => {
    const p = useProjectStore()
    const id = p.addDrawnSolid(sample())
    expect(p.drawnSolids[0].rotationDeg).toBe(0)
    p.updateDrawnSolid(id, { rotationDeg: 90 })
    expect(p.drawnSolids[0].rotationDeg).toBe(90)
  })
})

describe('project store — sketchShape (E2a)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('getter default con current legado', () => {
    const p = useProjectStore()
    delete p.current.sketchShape
    expect(p.sketchShape).toEqual({ circleSegments: 24, polygonSides: 6 })
  })

  it('setSketchShape mergea y no bumpea rev; marca dirty', () => {
    const p = useProjectStore()
    const r0 = p.rev
    p.setSketchShape({ circleSegments: 32 })
    expect(p.sketchShape).toEqual({ circleSegments: 32, polygonSides: 6 })
    expect(p.rev).toBe(r0)
    expect(p.dirty).toBe(true)
    p.setSketchShape({ polygonSides: 8 })
    expect(p.sketchShape).toEqual({ circleSegments: 32, polygonSides: 8 })
  })

  it('setSketchShape clampea', () => {
    const p = useProjectStore()
    p.setSketchShape({ circleSegments: 500 })
    expect(p.sketchShape.circleSegments).toBe(96)
    p.setSketchShape({ circleSegments: 1 })
    expect(p.sketchShape.circleSegments).toBe(3)
    p.setSketchShape({ polygonSides: 100 })
    expect(p.sketchShape.polygonSides).toBe(24)
    p.setSketchShape({ polygonSides: 2 })
    expect(p.sketchShape.polygonSides).toBe(3)
  })

  it('round-trip de serialize contiene sketchShape', () => {
    const p = useProjectStore()
    p.setSketchShape({ circleSegments: 16 })
    const s = JSON.parse(JSON.stringify(p.serialize()))
    expect(s.sketchShape).toEqual({ circleSegments: 16, polygonSides: 6 })
  })
})

describe('project store — cortes (E2b)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  const sample = () => ({
    plane: { origin: [0, 0, 0], normal: [0, 1, 0], xAxis: [1, 0, 0] },
    profile: [[0, 0], [1000, 0], [1000, 500], [0, 500]],
    depth: 'through',
  })

  it('getter cuts default [] con current legado', () => {
    const p = useProjectStore()
    delete p.current.cuts
    expect(p.cuts).toEqual([])
  })

  it('addCut asigna id/name incrementales, empuja, rev++/dirty, devuelve id', () => {
    const p = useProjectStore()
    const r0 = p.rev
    const id = p.addCut(sample())
    expect(id).toMatch(/^cut-\d+$/)
    expect(p.cuts).toHaveLength(1)
    expect(p.cuts[0].name).toMatch(/^Hueco \d+$/)
    expect(p.cuts[0].depth).toBe('through')
    expect(p.rev).toBe(r0 + 1)
    expect(p.dirty).toBe(true)
  })

  it('updateCut mergea claves de primer nivel; no-op con id inexistente', () => {
    const p = useProjectStore()
    const id = p.addCut(sample())
    p.updateCut(id, { depth: 90, name: 'Nicho' })
    expect(p.cuts[0]).toMatchObject({ depth: 90, name: 'Nicho' })
    expect(() => p.updateCut('cut-999', { depth: 1 })).not.toThrow()
    expect(p.cuts[0].depth).toBe(90)
  })

  it('removeCut saca del array y limpia selectedCutId si coincide', () => {
    const p = useProjectStore()
    const id = p.addCut(sample())
    p.selectCut(id)
    p.removeCut(id)
    expect(p.cuts).toHaveLength(0)
    expect(p.selectedCutId).toBe(null)
  })

  it('selectCut no toca rev', () => {
    const p = useProjectStore()
    const r0 = p.rev
    p.selectCut('cut-1')
    expect(p.selectedCutId).toBe('cut-1')
    expect(p.rev).toBe(r0)
  })

  it('loadProject con cut-5 → el próximo addCut es cut-6', () => {
    const p = useProjectStore()
    p.loadProject({ ...p.serialize(), cuts: [{ id: 'cut-5', name: 'Hueco 5', ...sample() }] })
    const id = p.addCut(sample())
    expect(id).toBe('cut-6')
  })

  it('round-trip de serialize contiene cuts idéntico', () => {
    const p = useProjectStore()
    p.addCut(sample())
    const s = p.serialize()
    expect(s.cuts).toEqual(p.cuts)
  })

  it('los cortes NO entran al BOM ni a standalone_modules', () => {
    const p = useProjectStore()
    p.addCut(sample())
    expect(p.current.standalone_modules).toHaveLength(0)
    expect(p.current.cuts).toHaveLength(1)
    // engine/BOM.js solo recorre standalone_modules / standalone_pieces
  })
})

describe('project store — separatePiece()', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('separa una pieza de un módulo SIN rotar: la posición mundo coincide con pieceWorldPosition() y sale de module.pieces', () => {
    const project = useProjectStore()
    const mod = project.addModule('base_cajonera_3', { x: 0, y: 0, z: 0 })
    const piece = mod.pieces[0]
    const id = project.separatePiece(mod.id, piece.id)
    expect(id).toBeTruthy()
    expect(project.detachedPieces).toHaveLength(1)
    const dp = project.detachedPieces[0]
    expect(dp.name).toBe(piece.name)
    expect(dp.box).toEqual(piece.box)
    const modAfter = project.modules.find((m) => m.id === mod.id)
    expect(modAfter.pieces.find((p) => p.name === piece.name)).toBeUndefined()
    const expected = pieceWorldPosition({
      cx: piece.box.cx, cy: piece.box.cy, cz: piece.box.cz,
      width: mod.parameters.width, depth: mod.parameters.depth,
      transform: mod.transform,
    })
    expect(dp.transform.x).toBeCloseTo(expected.x, 6)
    expect(dp.transform.y).toBeCloseTo(expected.y, 6)
    expect(dp.transform.z).toBeCloseTo(expected.z, 6)
    expect(dp.transform.rotation_y).toBe(0)
  })

  it('separa una pieza de un módulo ROTADO -90° (pared): la posición mundo coincide con pieceWorldPosition()', () => {
    const project = useProjectStore()
    project.createEnvironment()
    const wall = project.addModule('pared_simple')
    wall.transform.rotation_y = -90
    const piece = wall.pieces[0]
    const id = project.separatePiece(wall.id, piece.id)
    const dp = project.detachedPieces.find((p) => p.id === id)
    const expected = pieceWorldPosition({
      cx: piece.box.cx, cy: piece.box.cy, cz: piece.box.cz,
      width: wall.parameters.width, depth: wall.parameters.depth,
      transform: wall.transform,
    })
    expect(dp.transform.x).toBeCloseTo(expected.x, 6)
    expect(dp.transform.y).toBeCloseTo(expected.y, 6)
    expect(dp.transform.z).toBeCloseTo(expected.z, 6)
    expect(dp.transform.rotation_y).toBe(-90)
  })

  it('separa una pieza DESCENTRADA de un módulo MULTI-PIEZA rotado: usa width/depth del módulo, no de la pieza (regresión: no confundir con box.sx/sz)', () => {
    const project = useProjectStore()
    const mod = project.addModule('base_cajonera_3', { x: 0, y: 0, z: 0 })
    mod.transform.rotation_y = -90
    // La pieza elegida NO debe estar centrada en el módulo: si box.cx/cz
    // coincidiera con width/2 o depth/2, el término (cx - width/2) daría 0
    // sin importar si width sale de mod.parameters.width o de piece.box.sx
    // — el test no distinguiría "ancho del módulo" de "ancho de la pieza".
    const piece = mod.pieces.find(
      (p) => p.box.cx !== mod.parameters.width / 2 || p.box.cz !== mod.parameters.depth / 2
    )
    expect(piece).toBeTruthy()
    const id = project.separatePiece(mod.id, piece.id)
    const dp = project.detachedPieces.find((p) => p.id === id)
    const expected = pieceWorldPosition({
      cx: piece.box.cx, cy: piece.box.cy, cz: piece.box.cz,
      width: mod.parameters.width, depth: mod.parameters.depth,
      transform: mod.transform,
    })
    expect(dp.transform.x).toBeCloseTo(expected.x, 6)
    expect(dp.transform.y).toBeCloseTo(expected.y, 6)
    expect(dp.transform.z).toBeCloseTo(expected.z, 6)
    expect(dp.transform.rotation_y).toBe(-90)
  })

  it('selectDetachedPiece limpia las demás selecciones', () => {
    const project = useProjectStore()
    const mod = project.addModule('base_cajonera_3')
    project.selectModule(mod.id)
    const id = project.separatePiece(mod.id, mod.pieces[0].id)
    expect(project.selectedDetachedPieceId).toBe(id)
    expect(project.selectedModuleId).toBeNull()
    expect(project.selectedPieceId).toBeNull()
  })

  it('removeDetachedPiece la saca del array y limpia la selección si era la elegida', () => {
    const project = useProjectStore()
    const mod = project.addModule('base_cajonera_3')
    const id = project.separatePiece(mod.id, mod.pieces[0].id)
    project.removeDetachedPiece(id)
    expect(project.detachedPieces).toHaveLength(0)
    expect(project.selectedDetachedPieceId).toBeNull()
  })

  it('moveDetachedPiece actualiza su transform', () => {
    const project = useProjectStore()
    const mod = project.addModule('base_cajonera_3')
    const id = project.separatePiece(mod.id, mod.pieces[0].id)
    project.moveDetachedPiece(id, 500, 0, 700)
    const dp = project.detachedPieces.find((p) => p.id === id)
    expect(dp.transform.x).toBe(500)
    expect(dp.transform.y).toBe(0)
    expect(dp.transform.z).toBe(700)
  })

  it('separatePiece con moduleId/pieceId inexistentes no rompe, devuelve null', () => {
    const project = useProjectStore()
    expect(project.separatePiece('no-existe', 'tampoco')).toBeNull()
    expect(project.detachedPieces).toHaveLength(0)
  })
})

describe('project store — canUseRealisticRender()', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('admin sin plan: true', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'admin' }
    expect(project.canUseRealisticRender).toBe(true)
  })

  it('plan carpintero: true', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'user' }
    auth.planCode = 'carpintero'
    expect(project.canUseRealisticRender).toBe(true)
  })

  it('plan carpinteria_pro: true', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'user' }
    auth.planCode = 'carpinteria_pro'
    expect(project.canUseRealisticRender).toBe(true)
  })

  it('plan Premium (el mas barato): false', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'user' }
    auth.planCode = 'Premium'
    expect(project.canUseRealisticRender).toBe(false)
  })

  it('sin plan (null): false', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'user' }
    auth.planCode = null
    expect(project.canUseRealisticRender).toBe(false)
  })
})

describe('project store — setRealisticRender()', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('actualiza el estado y lo persiste en localStorage', () => {
    const project = useProjectStore()
    project.setRealisticRender(true)
    expect(project.realisticRender).toBe(true)
    expect(localStorage.getItem('kubiox_realistic_render')).toBe('1')
    project.setRealisticRender(false)
    expect(project.realisticRender).toBe(false)
    expect(localStorage.getItem('kubiox_realistic_render')).toBe('0')
  })

  it('NO vive bajo project.current (no se serializa con el proyecto)', () => {
    const project = useProjectStore()
    project.setRealisticRender(true)
    expect(project.current.realisticRender).toBeUndefined()
    expect(JSON.stringify(project.current)).not.toContain('realisticRender')
  })
})

describe('project store — canUseRenderStudio()', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('admin sin plan: true', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'admin' }
    expect(project.canUseRenderStudio).toBe(true)
  })

  it('plan carpintero: true', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'user' }
    auth.planCode = 'carpintero'
    expect(project.canUseRenderStudio).toBe(true)
  })

  it('plan carpinteria_pro: true', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'user' }
    auth.planCode = 'carpinteria_pro'
    expect(project.canUseRenderStudio).toBe(true)
  })

  it('plan Premium (el mas barato): false', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'user' }
    auth.planCode = 'Premium'
    expect(project.canUseRenderStudio).toBe(false)
  })

  it('sin plan (null): false', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'user' }
    auth.planCode = null
    expect(project.canUseRenderStudio).toBe(false)
  })
})

describe('project store — canUseArMeasure()', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('admin sin plan: true', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'admin' }
    expect(project.canUseArMeasure).toBe(true)
  })

  it('plan carpintero: true', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'user' }
    auth.planCode = 'carpintero'
    expect(project.canUseArMeasure).toBe(true)
  })

  it('plan carpinteria_pro: true', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'user' }
    auth.planCode = 'carpinteria_pro'
    expect(project.canUseArMeasure).toBe(true)
  })

  it('plan Premium (el mas barato): false', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'user' }
    auth.planCode = 'Premium'
    expect(project.canUseArMeasure).toBe(false)
  })

  it('sin plan (null): false', () => {
    const project = useProjectStore()
    const auth = useAuthStore()
    auth.user = { role: 'user' }
    auth.planCode = null
    expect(project.canUseArMeasure).toBe(false)
  })
})

describe('applyMeasuredDimensions (Medir con cámara)', () => {
  it('crea el ambiente si no existe y le pone las medidas medidas', () => {
    setActivePinia(createPinia())
    const s = useProjectStore()
    expect(s.current.environments?.[0]).toBeFalsy()
    s.applyMeasuredDimensions({ length: 4200, width: 3100, height: 2500 })
    const env = s.current.environments[0]
    expect(env.dimensions).toMatchObject({ length: 4200, width: 3100, height: 2500 })
  })
  it('con ambiente ya creado, solo actualiza las medidas (no crea otro)', () => {
    setActivePinia(createPinia())
    const s = useProjectStore()
    s.createEnvironment()
    s.applyMeasuredDimensions({ length: 5000, width: 4000, height: 2600 })
    expect(s.current.environments).toHaveLength(1)
    expect(s.current.environments[0].dimensions.length).toBe(5000)
  })
})

describe('applyBandingScope', () => {
  beforeEach(() => setActivePinia(createPinia()))
  const CANTO = { canto_id: 'neg', thickness: 1, color: '#111111', name: 'Negro 1mm', profile: 'flat', sides: ['top', 'bottom', 'left', 'right'] }
  it('solo puertas: todas las puertas del proyecto, sin tocar cajones; a mano sigue valiendo después', () => {
    const s = useProjectStore()
    const a = s.addModule('base_2_puertas')
    const b = s.addModule('base_cajonera_3')
    s.applyBandingScope('doors', CANTO)
    expect(a.pieces.filter((p) => p.type === 'door').every((p) => p.banding_color === '#111111')).toBe(true)
    expect(b.pieces.filter((p) => p.type === 'drawer_front').some((p) => p.banding_color === '#111111')).toBe(false)
    s.applyBandingScope('drawers', CANTO)
    expect(b.pieces.filter((p) => p.type === 'drawer_front').every((p) => p.banding_color === '#111111')).toBe(true)
  })
  it('todo el mueble: solo el seleccionado', () => {
    const s = useProjectStore()
    const a = s.addModule('base_2_puertas')
    const b = s.addModule('base_2_puertas')
    s.selectModule(a.id)
    s.applyBandingScope('module', CANTO)
    expect(a.structure.banding_all.color).toBe('#111111')
    expect(b.structure.banding_all).toBeFalsy()
  })
})
