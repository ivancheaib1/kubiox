import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES as C } from '../src/engine/AssemblyRules.js'
import { toRenderObjects } from '../src/engine/GeometryEngine.js'

describe('escritorio con cajonera lateral', () => {
  const t = getTemplate('escritorio_cajonera')
  const mod = generateModule(t, { ...t.defaults }, C)

  it('genera divisor + cajones dentro de la zona de la cajonera', () => {
    expect(mod.pieces.find((p) => p.name === 'Divisor cajonera')).toBeTruthy()
    expect(mod.pieces.filter((p) => p.type === 'drawer_front')).toHaveLength(3)
    // Los frentes quedan en la zona izquierda (pedestal width 400)
    const front = mod.pieces.find((p) => p.type === 'drawer_front')
    expect(front.box.cx + front.box.sx / 2).toBeLessThanOrEqual(18 + 400 + 1)
  })

  it('cajonera del lado derecho', () => {
    const structure = { ...t.structure, pedestal: { side: 'right', drawers: 2, width: 380 } }
    const mod2 = generateModule({ structure }, { ...t.defaults }, C)
    const front = mod2.pieces.find((p) => p.type === 'drawer_front')
    expect(front.box.cx - front.box.sx / 2).toBeGreaterThanOrEqual(1400 - 18 - 380 - 1)
  })
})

describe('holgura de guías telescópicas y despiece del cajón', () => {
  const t = getTemplate('base_cajonera_3')

  it('frente interior = ancho caja − 2×espesor; caja = interior − 2×holgura (13mm default, 12 elegible)', () => {
    const d13 = generateModule(t, { ...t.defaults }, C)
    // boxW = 364 - 26 - 2 (holgura de montaje) = 336 → frente interior = 336 - 36 = 300
    expect(d13.pieces.find((p) => p.name === 'Frente interior cajón 1').dimensions.width).toBe(300)
    const d12 = generateModule({ structure: { ...t.structure, slide_clearance: 12 } }, { ...t.defaults }, C)
    expect(d12.pieces.find((p) => p.name === 'Frente interior cajón 1').dimensions.width).toBe(302)
  })

  it('fondo por defecto: la placa del mueble (18mm), por dentro de la caja', () => {
    const mod = generateModule(t, { ...t.defaults }, C)
    const fondo = mod.pieces.find((p) => p.name === 'Fondo cajón 1')
    expect(fondo.dimensions).toMatchObject({ width: 300, height: 18, depth: 494 })
    expect(fondo.material_id).toBe(t.defaults.material_id || 'MEL-BLA-18')
  })

  it('fondo ranurado (MDF 3mm): medida interna + 10mm embutido en los 4 lados', () => {
    const mod = generateModule({ structure: { ...t.structure, drawer_bottom_material_id: 'MDF-BLA-3', drawer_bottom_thickness: 3 } }, { ...t.defaults }, C)
    const fondo = mod.pieces.find((p) => p.name === 'Fondo cajón 1')
    // interna 300 + 20 = 320; profundidad interna (530-36) + 20 = 514 (fondo del mueble por fuera)
    expect(fondo.dimensions).toMatchObject({ width: 320, height: 3, depth: 514 })
    expect(fondo.material_id).toBe('MDF-BLA-3')
  })

  it('fondo por fuera: mismo tamaño del cajón; por dentro: medida interna', () => {
    const out = generateModule({ structure: { ...t.structure, drawer_bottom: 'outside' } }, { ...t.defaults }, C)
    expect(out.pieces.find((p) => p.name === 'Fondo cajón 1').dimensions.width).toBe(336)
    const ins = generateModule({ structure: { ...t.structure, drawer_bottom: 'inside' } }, { ...t.defaults }, C)
    expect(ins.pieces.find((p) => p.name === 'Fondo cajón 1').dimensions.width).toBe(300)
  })
})

describe('escritorio: sin base, faja trasera y tapa exterior', () => {
  const t = getTemplate('escritorio_simple')
  const mod = generateModule(t, { ...t.defaults }, C)

  it('no tiene base inferior y la faja mide 40% del alto × ancho interior', () => {
    expect(mod.pieces.find((p) => p.name === 'Base')).toBeUndefined()
    const faja = mod.pieces.find((p) => p.name === 'Faja trasera')
    expect(faja.dimensions).toMatchObject({ width: 1400 - 36, height: 300, depth: 18 })
  })

  it('tapa exterior cubre el largo total; interna queda entre laterales', () => {
    expect(mod.pieces.find((p) => p.name === 'Tapa').dimensions.width).toBe(1400)
    const inner = generateModule({ structure: { ...t.structure, top_mount: 'inside' } }, { ...t.defaults }, C)
    expect(inner.pieces.find((p) => p.name === 'Tapa').dimensions.width).toBe(1400 - 36)
  })
})

describe('esquinero: lado, estantes en L y diamante', () => {
  it('lado izquierdo espeja las piezas', () => {
    const t = getTemplate('esquinero_inferior')
    const right = generateModule(t, { ...t.defaults }, C)
    const left = generateModule(
      { structure: { ...t.structure, corner: { ...t.structure.corner, side: 'left' } } }, { ...t.defaults }, C
    )
    const latR = right.pieces.find((p) => p.name === 'Lateral extremo A')
    const latL = left.pieces.find((p) => p.name === 'Lateral extremo A')
    expect(latL.box.cx).toBeCloseTo(900 - latR.box.cx)
  })

  it('estante con corte en L: una sola placa por nivel', () => {
    const t = getTemplate('esquinero_inferior')
    const mod = generateModule(t, { ...t.defaults }, C)
    const shelves = mod.pieces.filter((p) => p.type === 'shelf')
    expect(shelves).toHaveLength(1)
    expect(shelves[0].shape.l_notch).toBeTruthy()
  })

  it('diamante: puerta diagonal a 45°', () => {
    const t = getTemplate('esquinero_diamante')
    const mod = generateModule(t, { ...t.defaults }, C)
    const door = mod.pieces.find((p) => p.type === 'door')
    expect(door.name).toBe('Puerta diamante')
    expect(door.box.ry).toBeCloseTo(Math.PI / 4)
    // Siempre por fuera; cada punta deja la holgura del frente (sin elegir: media tapa,
    // 9 mm): span = √2 × (900 − 550) − 18
    expect(door.dimensions.width).toBe(Math.round(Math.SQRT2 * 350 - 18))
  })
})

describe('esquinero en L', () => {
  const t = getTemplate('esquinero_inferior')
  const mod = generateModule(t, { ...t.defaults }, C)

  it('genera dos puertas en ángulo de 90° con medidas correctas', () => {
    const doors = mod.pieces.filter((p) => p.type === 'door')
    expect(doors).toHaveLength(2)
    // Puerta A: WA - T - D - 2×gap = 900 - 18 - 560 - 3 = 319
    expect(doors[0].dimensions.width).toBeCloseTo(329)
    // Puerta B perpendicular: caja con sx = espesor
    expect(doors[1].box.sx).toBe(18)
  })

  it('base en L (una placa), listones arriba y traseras contra ambas paredes', () => {
    expect(mod.pieces.filter((p) => p.name.startsWith('Base'))).toHaveLength(1)
    expect(mod.pieces.filter((p) => p.top_rail)).toHaveLength(4)
    expect(mod.pieces.filter((p) => p.name.startsWith('Trasera'))).toHaveLength(2)
  })
})

describe('tiradores', () => {
  it('posición lateral izquierda explícita', () => {
    const t = getTemplate('base_1_puerta')
    const structure = { ...t.structure, front: { handle: { type: 'barra', position: 'side-left' } } }
    const mod = generateModule({ structure }, { ...t.defaults }, C)
    const handle = mod.pieces.find((p) => p.type === 'handle')
    const door = mod.pieces.find((p) => p.type === 'door')
    expect(handle.box.cx).toBeLessThan(door.box.cx)
    expect(handle.box.sy).toBeGreaterThan(handle.box.sx)
  })

  it('puerta: barra lateral vertical del lado opuesto a la bisagra', () => {
    const t = getTemplate('base_1_puerta')
    const mod = generateModule(t, { ...t.defaults }, C)
    const handle = mod.pieces.find((p) => p.type === 'handle')
    const door = mod.pieces.find((p) => p.type === 'door')
    expect(handle).toBeTruthy()
    expect(handle.box.sy).toBeGreaterThan(handle.box.sx) // vertical
    expect(handle.box.cx).toBeGreaterThan(door.box.cx) // lado derecho (bisagra izq)
  })

  it('cajón: barra horizontal centrada arriba; tipo none no genera tirador', () => {
    const t = getTemplate('base_cajonera_3')
    const mod = generateModule(t, { ...t.defaults }, C)
    const handle = mod.pieces.find((p) => p.type === 'handle')
    expect(handle.box.sx).toBeGreaterThan(handle.box.sy) // horizontal
    const none = generateModule(
      { structure: { ...t.structure, front: { handle: { type: 'none' } } } }, { ...t.defaults }, C
    )
    expect(none.pieces.find((p) => p.type === 'handle')).toBeUndefined()
  })
})

describe('cantos desde catálogo', () => {
  it('canto_id resuelve espesor, color y nombre', () => {
    const cantos = { 'abs-2': { id: 'abs-2', name: 'ABS Rojo 2mm', thickness: 2, color: '#ff0000' } }
    const structure = {
      ...getTemplate('base_1_puerta').structure,
      front: { mount: 'inside' }, // puerta embutida: 400 - 2×18 - 2×1,5 = 361
      banding_overrides: { Puerta: { sides: ['left', 'right'], canto_id: 'abs-2' } }
    }
    const mod = generateModule({ structure }, { width: 400, height: 720, depth: 560, thickness: 18 }, C, cantos)
    const door = mod.pieces.find((p) => p.type === 'door')
    expect(door.banding_color).toBe('#ff0000')
    expect(door.banding_name).toBe('ABS Rojo 2mm')
    expect(door.dimensions.width).toBeCloseTo(361)
  })

  it('canto_id con profile wavy se propaga a la pieza', () => {
    const cantos = { 'abs-2': { id: 'abs-2', name: 'ABS Rojo 2mm', thickness: 2, color: '#ff0000', profile: 'wavy' } }
    const structure = {
      ...getTemplate('base_1_puerta').structure,
      banding_overrides: { Puerta: { sides: ['left', 'right'], canto_id: 'abs-2' } }
    }
    const mod = generateModule({ structure }, { width: 400, height: 720, depth: 560, thickness: 18 }, C, cantos)
    const door = mod.pieces.find((p) => p.type === 'door')
    expect(door.banding_profile).toBe('wavy')
  })

  it('canto sin campo profile (guardado antes de este cambio) cae a flat', () => {
    const cantos = { 'legacy-1': { id: 'legacy-1', name: 'Viejo', thickness: 1, color: '#000000' } }
    const structure = {
      ...getTemplate('base_1_puerta').structure,
      banding_overrides: { Puerta: { sides: ['left'], canto_id: 'legacy-1' } }
    }
    const mod = generateModule({ structure }, { width: 400, height: 720, depth: 560, thickness: 18 }, C, cantos)
    const door = mod.pieces.find((p) => p.type === 'door')
    expect(door.banding_profile).toBe('flat')
  })
})

describe('esquinas redondeadas (shape_overrides)', () => {
  it('shape_overrides con corner_radii se guarda en la pieza', () => {
    const structure = {
      ...getTemplate('base_1_puerta').structure,
      shape_overrides: { Puerta: { corner_radii: { uv10: 50 } } }
    }
    const mod = generateModule({ structure }, { width: 400, height: 720, depth: 560, thickness: 18 }, C)
    const door = mod.pieces.find((p) => p.type === 'door')
    expect(door.shape.corner_radii.uv10).toBe(50)
  })

  it('una pieza sin shape_overrides no tiene shape (sin cambios en el comportamiento actual)', () => {
    const t = getTemplate('base_1_puerta')
    const mod = generateModule(t, { ...t.defaults }, C)
    expect(mod.pieces[0].shape).toBeUndefined()
  })

  it('shape_overrides con corner_radii no cambia dimensions (el corte/BOM no se entera)', () => {
    const structureConShape = {
      ...getTemplate('base_1_puerta').structure,
      shape_overrides: { Puerta: { corner_radii: { uv00: 40, uv10: 60, uv01: 20, uv11: 80 } } }
    }
    const structureSinShape = getTemplate('base_1_puerta').structure
    const modConShape = generateModule({ structure: structureConShape }, { width: 400, height: 720, depth: 560, thickness: 18 }, C)
    const modSinShape = generateModule({ structure: structureSinShape }, { width: 400, height: 720, depth: 560, thickness: 18 }, C)
    const doorConShape = modConShape.pieces.find((p) => p.type === 'door')
    const doorSinShape = modSinShape.pieces.find((p) => p.type === 'door')
    expect(doorConShape.dimensions).toEqual(doorSinShape.dimensions)
  })
})

describe('bisagras y rotación', () => {
  it('con 2 puertas: bisagra izquierda y derecha', () => {
    const t = getTemplate('base_2_puertas')
    const mod = generateModule(t, { ...t.defaults }, C)
    const doors = mod.pieces.filter((p) => p.type === 'door')
    expect(doors[0].hinge).toBe('left')
    expect(doors[1].hinge).toBe('right')
  })

  it('rotation_y rota las piezas alrededor del centro del módulo', () => {
    const t = getTemplate('base_2_puertas')
    const mod = {
      id: 'm1',
      parameters: { ...t.defaults },
      transform: { x: 0, y: 0, z: 0, rotation_y: 90 },
      ...generateModule(t, { ...t.defaults }, C)
    }
    const lat = toRenderObjects(mod).find((o) => o.name === 'Lateral izquierdo')
    // offset x -391 desde el centro (400,275) → tras 90°: x'=0, z'=+391
    expect(lat.position[0]).toBeCloseTo(0.4)
    expect(lat.position[2]).toBeCloseTo(0.275 + 0.391)
    expect(lat.rotationY).toBeCloseTo(Math.PI / 2)
  })
})
