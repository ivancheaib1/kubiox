import { describe, it, expect } from 'vitest'
import { DEFAULT_CLEARANCES, doorSizes, distributeDrawers, distributeShelves, backPanelBox, occupiedBackDepth, frenchCleatBoxes, FRENCH_CLEAT } from '../src/engine/AssemblyRules.js'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { toRenderObjects, pieceWorldPosition } from '../src/engine/GeometryEngine.js'

const C = DEFAULT_CLEARANCES

describe('AssemblyRules', () => {
  it('puerta batiente única: comp - 2×holgura por lado', () => {
    const d = doorSizes(764, 684, 1, C)
    expect(d.width).toBeCloseTo(764 - 2 * C.door_edge)
    expect(d.height).toBeCloseTo(684 - 2 * C.door_edge)
  })

  it('dos batientes: reparte ancho con holgura central', () => {
    const d = doorSizes(764, 684, 2, C)
    expect(d.width).toBeCloseTo((764 - 2 * C.door_edge - C.door_door) / 2)
  })

  it('distributeDrawers: n frentes que llenan el alto disponible', () => {
    const drawers = distributeDrawers({ width: 364, height: 684, depth: 542 }, 3, C)
    expect(drawers).toHaveLength(3)
    const totalHeight = drawers.reduce((s, d) => s + d.front.height, 0)
      + 2 * C.front_top + (3 - 1) * C.front_top
    expect(totalHeight).toBeCloseTo(684)
    // Caja más angosta que el frente por las guías
    expect(drawers[0].box.width).toBeCloseTo(364 - 2 * C.drawer_side)
    expect(drawers[0].box.depth).toBeCloseTo(542 - C.drawer_back)
  })

  it('distributeShelves: posiciones y equidistantes dentro del interior', () => {
    const ys = distributeShelves(100, 684, 2, 18)
    expect(ys).toHaveLength(2)
    expect(ys[1]).toBeGreaterThan(ys[0])
  })

  it('backPanelBox grooved (sin recess): igual que el fondo ranurado de siempre', () => {
    const b = backPanelBox('grooved', { width: 800, height: 720, thickness: 18 })
    expect(b.width).toBe(770)
    expect(b.height).toBe(690)
    expect(b.thickness).toBe(3)
    expect(b.cz).toBeCloseTo(16.5)
    expect(b.groove).toEqual({ from_edge: 15, width: 3, depth: 10 })
  })

  it('backPanelBox inside: tamaño interior, sin ranura, cz = mitad del espesor del fondo', () => {
    const b = backPanelBox('inside', { width: 800, height: 720, thickness: 18 })
    expect(b.width).toBe(764) // 800 - 2*18
    expect(b.height).toBe(684) // 720 - 2*18
    expect(b.thickness).toBe(3)
    expect(b.cz).toBeCloseTo(1.5)
    expect(b.groove).toBeNull()
  })

  it('backPanelBox outside: tamaño exterior completo, cz negativo (sobresale por detrás)', () => {
    const b = backPanelBox('outside', { width: 800, height: 720, thickness: 18 })
    expect(b.width).toBe(800)
    expect(b.height).toBe(720)
    expect(b.thickness).toBe(3)
    expect(b.cz).toBeCloseTo(-1.5)
    expect(b.groove).toBeNull()
  })

  it('backPanelBox: modo inválido o ausente da null', () => {
    expect(backPanelBox('none', { width: 800, height: 720, thickness: 18 })).toBeNull()
    expect(backPanelBox(undefined, { width: 800, height: 720, thickness: 18 })).toBeNull()
  })

  it('backPanelBox con recess: el fondo se corre hacia adelante (Z más grande) en los 3 modos', () => {
    const p = { width: 800, height: 720, thickness: 18 }
    const grooved = backPanelBox('grooved', p, 15)
    expect(grooved.cz).toBeCloseTo(31.5) // 16.5 + 15
    expect(grooved.width).toBe(740) // from_edge efectivo 30 → 800-60
    expect(grooved.groove.from_edge).toBe(30)
    const inside = backPanelBox('inside', p, 15)
    expect(inside.cz).toBeCloseTo(16.5) // 1.5 + 15
    expect(inside.width).toBe(764) // tamaño sin cambios, solo se corre en Z
    const outside = backPanelBox('outside', p, 15)
    expect(outside.cz).toBeCloseTo(13.5) // -1.5 + 15
    expect(outside.width).toBe(800) // sin cambios
  })

  it('occupiedBackDepth: grooved=espesor de placa, inside=3mm, outside=0, + recess en los 3', () => {
    expect(occupiedBackDepth('grooved', 18)).toBe(18)
    expect(occupiedBackDepth('inside', 18)).toBe(3)
    expect(occupiedBackDepth('outside', 18)).toBe(0)
    expect(occupiedBackDepth('grooved', 18, 15)).toBe(33)
    expect(occupiedBackDepth('inside', 18, 15)).toBe(18)
    expect(occupiedBackDepth('outside', 18, 15)).toBe(15)
    expect(occupiedBackDepth('none', 18, 15)).toBe(0)
  })

  it('frenchCleatBoxes: largo/posición X-Y fijos, cz del listón pared = Tc/2 (Tc = recess elegido)', () => {
    const p = { width: 800, height: 720, thickness: 18 }
    const c = frenchCleatBoxes('inside', p, 15)
    expect(c.length).toBe(764) // todo el ancho interior: 800 - 2*18
    expect(c.cx).toBe(400)
    expect(c.cy).toBeCloseTo(667) // canto superior (702) contra la cara de abajo de la tapa
    expect(c.stripWidth).toBe(70)
    expect(c.thickness).toBe(15) // = recessMm, ya no 18 fijo
    expect(c.wall.cz).toBeCloseTo(7.5) // Tc/2 = 15/2
    expect(c.module.cz).toBeCloseTo(7.5) // ajuste EXACTO en modo inside: coincide con wall.cz
  })

  it('frenchCleatBoxes: cz del listón mueble varía por modo (sigue la cara trasera real del fondo)', () => {
    const p = { width: 800, height: 720, thickness: 18 }
    expect(frenchCleatBoxes('grooved', p, 15).module.cz).toBeCloseTo(22.5) // backRearFaceZ=30, -7.5
    expect(frenchCleatBoxes('outside', p, 15).module.cz).toBeCloseTo(4.5) // backRearFaceZ=12, -7.5
  })

  it('frenchCleatBoxes: sin fondo (back inválido) da null — no hay bolsillo sin plano de referencia', () => {
    expect(frenchCleatBoxes('none', { width: 800, height: 720, thickness: 18 }, 15)).toBeNull()
  })
})

describe('generateModule base_2_puertas 800×720×560×18', () => {
  // Medidas de puertas EMBUTIDAS (el montaje por defecto ahora es exterior a media placa).
  const base = getTemplate('base_2_puertas')
  const template = { ...base, structure: { ...base.structure, front: { mount: 'inside' } } }
  const mod = generateModule(template, { width: 800, height: 720, depth: 560, thickness: 18 }, C)

  it('genera laterales de alto completo (ensamble inside)', () => {
    const lat = mod.pieces.find((p) => p.name === 'Lateral izquierdo')
    expect(lat.dimensions).toMatchObject({ width: 18, height: 720, depth: 560 })
  })

  it('estante interior: ancho = W - 2T, prof = D - holgura puerta interior (min 25mm); el fondo va por fuera', () => {
    const shelf = mod.pieces.find((p) => p.type === 'shelf')
    expect(shelf.dimensions.width).toBe(800 - 36)
    // Con puerta "inside" el estante no debe invadir el espacio donde cierra la
    // puerta: se descuenta la holgura de puerta (máx(T, 25) = 25 acá, porque
    // T=18 < 25). El fondo de 3 mm va clavado por fuera: no ocupa profundidad.
    expect(shelf.dimensions.depth).toBe(560 - 25)
  })

  it('dos puertas con formula de dos batientes', () => {
    const doors = mod.pieces.filter((p) => p.type === 'door')
    expect(doors).toHaveLength(2)
    expect(doors[0].dimensions.width).toBeCloseTo((764 - 2 * C.door_edge - C.door_door) / 2)
  })

  it('las piezas no exceden el volumen del módulo', () => {
    for (const p of mod.pieces) {
      expect(p.box.cx + p.box.sx / 2).toBeLessThanOrEqual(800.01)
      expect(p.box.cy + p.box.sy / 2).toBeLessThanOrEqual(720.01)
    }
  })
})

describe('generateModule base_cajonera_3', () => {
  const template = getTemplate('base_cajonera_3')
  const mod = generateModule(template, { ...template.defaults }, C)

  it('genera 3 frentes y el despiece real de cada cajón (5 piezas: 2 laterales, frente int., trasero, fondo)', () => {
    expect(mod.pieces.filter((p) => p.type === 'drawer_front')).toHaveLength(3)
    expect(mod.pieces.filter((p) => p.type === 'drawer_part')).toHaveLength(15)
  })
})

describe('GeometryEngine', () => {
  it('convierte mm a metros y aplica transform del módulo', () => {
    const template = getTemplate('base_1_puerta')
    const mod = {
      id: 'm1',
      transform: { x: 1000, y: 0, z: 0, rotation_y: 0 },
      ...generateModule(template, { ...template.defaults }, C)
    }
    const objs = toRenderObjects(mod, {})
    expect(objs.length).toBeGreaterThan(4)
    const lat = objs.find((o) => o.name === 'Lateral izquierdo')
    expect(lat.size[1]).toBeCloseTo(0.70)
    expect(lat.position[0]).toBeCloseTo(1 + 0.009) // 1m offset + T/2
  })

  it('p.custom_color (color por pieza) gana sobre el color de material y sobre parameters.custom_color', () => {
    const template = getTemplate('base_1_puerta')
    const params = { ...template.defaults, custom_color: '#00ff00' }
    const mod = {
      id: 'm1',
      transform: { x: 0, y: 0, z: 0, rotation_y: 0 },
      parameters: params,
      ...generateModule(template, params, C)
    }
    const puerta = mod.pieces.find((p) => p.type === 'door')
    puerta.custom_color = '#ff0000'
    const objs = toRenderObjects(mod, { 'MEL-BLA-18': '#ffffff' })
    const rp = objs.find((o) => o.name === puerta.name)
    expect(rp.color).toBe(parseInt('ff0000', 16))
    // una pieza sin custom_color propio sigue tomando el color de módulo
    const lat = objs.find((o) => o.name === 'Lateral izquierdo')
    expect(lat.color).toBe(parseInt('00ff00', 16))
  })

  it('p.custom_color también gana sobre la textura de módulo (no se pierde el color)', () => {
    const template = getTemplate('base_1_puerta')
    const params = { ...template.defaults, custom_texture: 'madera-clara' }
    const mod = {
      id: 'm1',
      transform: { x: 0, y: 0, z: 0, rotation_y: 0 },
      parameters: params,
      ...generateModule(template, params, C)
    }
    const puerta = mod.pieces.find((p) => p.type === 'door')
    puerta.custom_color = '#ff0000'
    const objs = toRenderObjects(mod, {})
    const rp = objs.find((o) => o.name === puerta.name)
    expect(rp.texture).toBe(null)
    expect(rp.color).toBe(parseInt('ff0000', 16))
    // una pieza sin color propio sigue tomando la textura del módulo
    const lat = objs.find((o) => o.name === 'Lateral izquierdo')
    expect(lat.texture).toBe('madera-clara')
  })

  describe('pieceWorldPosition (anclaje del push/pull — ver ThreeViewer.vue)', () => {
    it('sin rotación: el punto local (0,0,0) coincide con transform.x/y/z', () => {
      const p = pieceWorldPosition({ cx: 0, cy: 0, cz: 0, width: 900, depth: 560, transform: { x: 1000, y: 200, z: 500, rotation_y: 0 } })
      expect(p).toEqual({ x: 1000, y: 200, z: 500 })
    })

    it('sin rotación: el punto local (width,0,depth) cae en transform + width/depth', () => {
      const p = pieceWorldPosition({ cx: 900, cy: 0, cz: 560, width: 900, depth: 560, transform: { x: 1000, y: 0, z: 500, rotation_y: 0 } })
      expect(p).toEqual({ x: 1900, y: 0, z: 1060 })
    })

    it('pared rotada -90°: el ancho local pasa a moverse en Z del mundo, no en X — mismo caso que el bug reportado (push de una pared no anclaba el extremo correcto)', () => {
      const transform = { x: 2541, y: 0, z: 1460, rotation_y: -90 }
      const origin = pieceWorldPosition({ cx: 0, cy: 0, cz: 0, width: 3000, depth: 80, transform })
      const far = pieceWorldPosition({ cx: 3000, cy: 0, cz: 0, width: 3000, depth: 80, transform })
      // ambos extremos del ancho quedan en el mismo X (el ancho no mueve X acá)…
      expect(origin.x).toBeCloseTo(far.x)
      // …y se separan en Z exactamente `width` (3000mm), no en X
      expect(Math.abs(far.z - origin.z)).toBeCloseTo(3000)
    })

    it('estirar el ancho de una pieza `single` (pared) simétrica en Z: el extremo 0 se mueve entero si no se corrige transform — este test documenta el bug de raíz, no el fix (el fix vive en ThreeViewer.vue, que sí recalcula transform)', () => {
      // Geometría de una pieza `single`: box.cx == width/2 siempre (ocupa TODO
      // el ancho) — a diferencia de un módulo multi-pieza donde el lateral
      // izquierdo tiene cx fijo (T/2) independiente de `width`. Por eso acá,
      // sin corregir transform, el extremo 0 SÍ se mueve al cambiar `width`.
      const transformOld = { x: 2462, y: 0, z: 1460, rotation_y: -90 }
      const before = pieceWorldPosition({ cx: 0, cy: 0, cz: 0, width: 3000, depth: 400, transform: transformOld })
      const after = pieceWorldPosition({ cx: 0, cy: 0, cz: 0, width: 3485, depth: 400, transform: transformOld })
      expect(before.z).not.toBeCloseTo(after.z) // con el mismo transform, el extremo 0 igual se corre
    })
  })
})

describe('generateModule mesa (structure.table): tapa + 4 patas', () => {
  it('patas de madera: mismo material que la tapa, altura = H - T', () => {
    const template = getTemplate('mesa_rect_madera')
    const mod = generateModule(template, { ...template.defaults, material_id: 'MEL-BLA-18' }, C)
    const top = mod.pieces.find((p) => p.type === 'panel' && p.name === 'Tapa mesa')
    expect(top.dimensions).toMatchObject({ width: 1400, height: 25, depth: 800 })
    const legs = mod.pieces.filter((p) => p.type === 'leg_wood')
    expect(legs).toHaveLength(4)
    expect(legs[0].dimensions.height).toBe(750 - 25)
    expect(legs[0].material_id).toBe('MEL-BLA-18')
  })

  it('patas de caño cuadrado: sin material de catálogo, tipo leg_square_tube', () => {
    const template = getTemplate('mesa_rect_cano_cuadrado')
    const mod = generateModule(template, { ...template.defaults }, C)
    const legs = mod.pieces.filter((p) => p.type === 'leg_square_tube')
    expect(legs).toHaveLength(4)
    expect(legs[0].material_id).toBeNull()
    expect(legs[0].dimensions.width).toBe(30)
  })

  it('patas de caño redondo: tipo leg_round_tube', () => {
    const template = getTemplate('mesa_rect_cano_redondo')
    const mod = generateModule(template, { ...template.defaults }, C)
    const legs = mod.pieces.filter((p) => p.type === 'leg_round_tube')
    expect(legs).toHaveLength(4)
  })

  it('las 4 patas quedan dentro del área de la tapa (una en cada esquina)', () => {
    const template = getTemplate('mesa_cuadrada_madera')
    const mod = generateModule(template, { ...template.defaults }, C)
    const legs = mod.pieces.filter((p) => p.type === 'leg_wood')
    for (const leg of legs) {
      expect(leg.box.cx).toBeGreaterThan(0)
      expect(leg.box.cx).toBeLessThan(900)
      expect(leg.box.cz).toBeGreaterThan(0)
      expect(leg.box.cz).toBeLessThan(900)
    }
  })
})

describe('generateModule pieza suelta: bisel real (cutAngleStart/End)', () => {
  it('default 90° (sin bisel) cuando no se especifica ángulo', () => {
    const template = getTemplate('estante_flotante')
    const single = { structure: { single: true } }
    const mod = generateModule({ ...template, structure: single.structure }, { width: 600, height: 40, depth: 18 }, C)
    expect(mod.pieces[0].cutAngleStart).toBe(90)
    expect(mod.pieces[0].cutAngleEnd).toBe(90)
  })

  it('ángulo 45° se guarda en la pieza y se propaga a toRenderObjects', () => {
    const structure = { single: true, cut_angle_start: 45, cut_angle_end: 45 }
    const mod = {
      id: 'm2',
      transform: { x: 0, y: 0, z: 0, rotation_y: 0 },
      ...generateModule({ structure }, { width: 600, height: 100, depth: 18 }, C)
    }
    expect(mod.pieces[0].cutAngleStart).toBe(45)
    const objs = toRenderObjects(mod, {})
    expect(objs[0].cutAngleStart).toBe(45)
    expect(objs[0].cutAngleEnd).toBe(45)
  })

  it('shape se propaga a toRenderObjects', () => {
    const structure = {
      ...getTemplate('base_1_puerta').structure,
      shape_overrides: { Puerta: { corner_radii: { uv10: 50 } } }
    }
    const mod = {
      id: 'm4',
      transform: { x: 0, y: 0, z: 0, rotation_y: 0 },
      ...generateModule({ structure }, { width: 400, height: 720, depth: 560, thickness: 18 }, C)
    }
    const objs = toRenderObjects(mod, {})
    const door = objs.find((o) => o.name === 'Puerta')
    expect(door.shape.corner_radii.uv10).toBe(50)
  })

  it('banding_profile se propaga a toRenderObjects como banding.profile', () => {
    const structure = {
      ...getTemplate('base_1_puerta').structure,
      banding_overrides: { Puerta: { sides: ['left'], canto_id: 'c1' } }
    }
    const cantos = { c1: { id: 'c1', name: 'Test', thickness: 1, color: '#ff0000', profile: 'wavy' } }
    const mod = {
      id: 'm3',
      transform: { x: 0, y: 0, z: 0, rotation_y: 0 },
      ...generateModule({ structure }, { width: 400, height: 720, depth: 560, thickness: 18 }, C, cantos)
    }
    const objs = toRenderObjects(mod, {})
    const door = objs.find((o) => o.name === 'Puerta')
    expect(door.banding.profile).toBe('wavy')
  })

  it('ángulos fuera de rango se acotan a [5, 175]', () => {
    const structure = { single: true, cut_angle_start: 0, cut_angle_end: 180 }
    const mod = generateModule({ structure }, { width: 600, height: 100, depth: 18 }, C)
    expect(mod.pieces[0].cutAngleStart).toBe(5)
    expect(mod.pieces[0].cutAngleEnd).toBe(175)
  })
})

describe('Template "Agregar Pared"', () => {
  it('genera un único panel, con isWall y categoría "Estructura" en el template', () => {
    const t = getTemplate('pared_simple')
    expect(t.category).toBe('Estructura')
    expect(t.isWall).toBe(true)
    const { pieces } = generateModule(t, { width: 2400, height: 2600, depth: 18 }, C)
    expect(pieces).toHaveLength(1)
    expect(pieces[0].type).toBe('panel')
    expect(pieces[0].dimensions).toEqual({ width: 2400, height: 2600, depth: 18 })
  })
})

describe('structure.space_tree en generateModule', () => {
  it('sin space_tree: sigue generando exactamente igual que structure.shelves (no regresión)', () => {
    const structure = { back: 'none', shelves: 2 }
    const mod = generateModule({ structure }, { width: 600, height: 2000, depth: 560, thickness: 18 }, C)
    const shelfNames = mod.pieces.filter((p) => p.type === 'shelf').map((p) => p.name)
    expect(shelfNames).toEqual(['Estante 1', 'Estante 2'])
    mod.pieces.forEach((p) => expect(p.space_path).toBeUndefined())
  })

  it('con space_tree: genera un estante horizontal en la posición del árbol, en vez de usar structure.shelves', () => {
    const structure = {
      back: 'none', shelves: 5, // debe ignorarse
      space_tree: { split: 'h', ratio: 0.5, children: [{ split: null }, { split: null }] }
    }
    const mod = generateModule({ structure }, { width: 600, height: 2000, depth: 560, thickness: 18 }, C)
    const shelves = mod.pieces.filter((p) => p.type === 'shelf')
    expect(shelves).toHaveLength(1)
    expect(shelves[0].space_path).toEqual([])
    expect(shelves[0].name).toBe('Estante ()') // path [] = raíz
    expect(shelves[0].space_range).toMatchObject({ start: 18, size: 1964 }) // innerH = 2000 - 2*18
  })

  it('con space_tree anidado: un divisor vertical dentro de la mitad superior genera 1 estante + 1 divisor', () => {
    const structure = {
      back: 'none',
      space_tree: {
        split: 'h', ratio: 0.5,
        children: [{ split: null }, { split: 'v', ratio: 0.5, children: [{ split: null }, { split: null }] }]
      }
    }
    const mod = generateModule({ structure }, { width: 600, height: 2000, depth: 560, thickness: 18 }, C)
    const shelves = mod.pieces.filter((p) => p.type === 'shelf')
    const dividers = mod.pieces.filter((p) => p.name.startsWith('Divisor'))
    expect(shelves).toHaveLength(1)
    expect(dividers).toHaveLength(1)
    expect(dividers[0].space_path).toEqual([1])
    expect(shelves[0].name).toBe('Estante ()')
    expect(dividers[0].name).toBe('Divisor (1)')
    // El divisor anidado descuenta T/2 contra el estante padre: no mide la
    // mitad entera del interior (982) sino 982 - 9 = 973.
    expect(dividers[0].dimensions.height).toBe(973)
  })

  it('los nombres del árbol no colisionan con structure.removed del camino legado', () => {
    const structure = {
      back: 'none',
      removed: ['Estante 1', 'Divisor 1'], // borrados con el mecanismo viejo
      space_tree: {
        split: 'h', ratio: 0.5,
        children: [{ split: null }, { split: 'v', ratio: 0.5, children: [{ split: null }, { split: null }] }]
      }
    }
    const mod = generateModule({ structure }, { width: 600, height: 2000, depth: 560, thickness: 18 }, C)
    // Ninguna pieza del árbol se filtra por nombre: siguen las 2.
    expect(mod.pieces.filter((p) => p.space_path).map((p) => p.name)).toEqual(['Estante ()', 'Divisor (1)'])
  })

  it('mueble ancho (>800mm) con space_tree: el Parante central sigue apareciendo', () => {
    const structure = { back: 'none', space_tree: { split: null } }
    const mod = generateModule({ structure }, { width: 1000, height: 2000, depth: 560, thickness: 18 }, C)
    expect(mod.pieces.some((p) => p.name === 'Parante central')).toBe(true)
  })
})

describe('generateModule — fondo (3 modos) + anclaje francés', () => {
  const P = { width: 800, height: 720, depth: 560, thickness: 18 }

  it('grooved sin anclaje francés: idéntico a hoy (regresión)', () => {
    const mod = generateModule({ structure: { back: 'grooved', shelves: 1 } }, P, C)
    const fondo = mod.pieces.find((p) => p.type === 'back')
    expect(fondo.box.cz).toBeCloseTo(16.5)
    expect(fondo.dimensions.width).toBe(770)
    const estante = mod.pieces.find((p) => p.type === 'shelf')
    expect(estante.box.cz).toBeCloseTo(18 + (560 - 18) / 2) // occupied=T=18
    expect(mod.pieces.some((p) => p.type === 'french_cleat')).toBe(false)
  })

  it('inside: fondo tamaño interior, estantes empiezan 3mm más adelante que grooved', () => {
    const mod = generateModule({ structure: { back: 'inside', shelves: 1 } }, P, C)
    const fondo = mod.pieces.find((p) => p.type === 'back')
    expect(fondo.dimensions.width).toBe(764)
    expect(fondo.box.cz).toBeCloseTo(1.5)
    const estante = mod.pieces.find((p) => p.type === 'shelf')
    expect(estante.box.cz).toBeCloseTo(3 + (560 - 3) / 2) // occupied=3
  })

  it('outside: fondo tamaño exterior completo, estantes usan toda la profundidad', () => {
    const mod = generateModule({ structure: { back: 'outside', shelves: 1 } }, P, C)
    const fondo = mod.pieces.find((p) => p.type === 'back')
    expect(fondo.dimensions.width).toBe(800)
    expect(fondo.box.cz).toBeCloseTo(-1.5)
    const estante = mod.pieces.find((p) => p.type === 'shelf')
    expect(estante.box.cz).toBeCloseTo(0 + 560 / 2) // occupied=0
  })

  it('back: "none" (templates de escritorio) sigue sin fondo, sin regresión', () => {
    const mod = generateModule({ structure: { back: 'none', shelves: 1 } }, P, C)
    expect(mod.pieces.some((p) => p.type === 'back')).toBe(false)
    const estante = mod.pieces.find((p) => p.type === 'shelf')
    expect(estante.box.cz).toBeCloseTo(0 + 560 / 2) // sin fondo, occupied=0
  })

  it('anclaje francés activado: el fondo se corre, aparecen 2 piezas french_cleat', () => {
    const mod = generateModule(
      { structure: { back: 'inside', shelves: 0, french_cleat: { enabled: true, recess: 15 } } },
      P, C
    )
    const fondo = mod.pieces.find((p) => p.type === 'back')
    expect(fondo.box.cz).toBeCloseTo(16.5) // 1.5 + 15
    const cleats = mod.pieces.filter((p) => p.type === 'french_cleat')
    expect(cleats).toHaveLength(2)
    const wall = cleats.find((p) => p.cleat_side === 'wall')
    const modulePiece = cleats.find((p) => p.cleat_side === 'module')
    expect(wall.box.cz).toBeCloseTo(7.5) // Tc/2 = 15/2 (antes 9, con Tc fijo en 18)
    expect(modulePiece.box.cz).toBeCloseTo(7.5) // ajuste exacto en modo inside (antes 6)
    expect(wall.box.sx).toBe(764) // largo = innerW (de lateral a lateral)
    expect(wall.box.cy + wall.box.sy / 2).toBeCloseTo(P.height - P.thickness) // pegado a la tapa
    expect(wall.box.sy).toBe(70) // stripWidth
    expect(wall.box.sz).toBe(15) // = recessMm (antes 18 fijo)
    expect(wall.material_id).toBe(modulePiece.material_id)
  })

  it('anclaje francés desactivado o ausente: nunca genera french_cleat, aunque back esté seteado', () => {
    const sinObjeto = generateModule({ structure: { back: 'grooved' } }, P, C)
    expect(sinObjeto.pieces.some((p) => p.type === 'french_cleat')).toBe(false)
    const desactivado = generateModule({ structure: { back: 'grooved', french_cleat: { enabled: false, recess: 15 } } }, P, C)
    expect(desactivado.pieces.some((p) => p.type === 'french_cleat')).toBe(false)
  })

  it('anclaje francés sin fondo (back: "none"): no genera listones — no hay plano de referencia', () => {
    const mod = generateModule({ structure: { back: 'none', french_cleat: { enabled: true, recess: 15 } } }, P, C)
    expect(mod.pieces.some((p) => p.type === 'french_cleat')).toBe(false)
  })
})

// Esquinero diamante: base/tapa/estantes en UNA placa con el corte en diagonal
// (el cuadrado sin el triángulo que queda detrás de la puerta diagonal).
describe('generateModule esquinero diamante: placa con corte en diagonal', () => {
  const params = getTemplate('esquinero_diamante').defaults
  const structure = getTemplate('esquinero_diamante').structure

  it('una placa por nivel (Base, Tapa), con el corte en diagonal hasta la puerta', () => {
    const { width: WA, depth: D, thickness: T } = params
    const WB = structure.corner.arm
    const mod = generateModule({ structure }, params, C)
    const tapa = mod.pieces.find((p) => p.name === 'Tapa')
    expect(mod.pieces.filter((p) => /^(Base|Tapa)/.test(p.name)).map((p) => p.name)).toEqual(['Base', 'Tapa'])
    expect(tapa.box.cx + tapa.box.sx / 2).toBeCloseTo(WA - T)
    expect(tapa.box.cz + tapa.box.sz / 2).toBeCloseTo(WB - T)
    // El corte en diagonal va por las aristas de los cantos de los laterales
    expect(tapa.shape.l_notch).toMatchObject({ corner: 'uv11', diagonal: true, v: WA - T - D, u: WB - T - D })
  })

  it('side: "left" espeja el corte (uv11 -> uv10)', () => {
    const leftStructure = { ...structure, corner: { ...structure.corner, side: 'left' } }
    const mod = generateModule({ structure: leftStructure }, params, C)
    expect(mod.pieces.find((p) => p.name === 'Tapa').shape.l_notch.corner).toBe('uv10')
  })

  it('esquinero en L: corte en escalón, no en diagonal', () => {
    const t = getTemplate('esquinero_inferior')
    const mod = generateModule({ structure: t.structure }, t.defaults, C)
    expect(mod.pieces.find((p) => p.name === 'Base').shape.l_notch.diagonal).toBe(false)
  })
})

describe('alacena sin tirador: base elevada + faja inferior', () => {
  const tpl = getTemplate('alto_2_puertas')
  const P = { ...tpl.defaults }
  const gen = (extra) => generateModule({ structure: { ...tpl.structure, ...extra } }, P, DEFAULT_CLEARANCES)
  it('con tirador no cambia nada', () => {
    const m = gen({})
    expect(m.pieces.find((p) => p.name === 'Base').box.cy).toBe(9)
    expect(m.pieces.some((p) => p.name === 'Faja inferior')).toBe(false)
  })
  it('sin tirador: base sube 36 por defecto, faja del ancho de la base, puerta igual', () => {
    const doorsBefore = gen({}).pieces.filter((p) => p.type === 'door').map((p) => p.dimensions)
    const m = gen({ front: { handle: { type: 'none' } } })
    const base = m.pieces.find((p) => p.name === 'Base')
    expect(base.box.cy).toBe(9 + 36)
    const faja = m.pieces.find((p) => p.name === 'Faja inferior')
    expect(faja.dimensions).toMatchObject({ width: base.dimensions.width, height: 36, depth: 18 })
    expect(faja.box.cy).toBe(18)
    expect(faja.box.cz + 9).toBeCloseTo(base.box.cz + base.box.sz / 2 - 30)
    expect(m.pieces.filter((p) => p.type === 'door').map((p) => p.dimensions)).toEqual(doorsBefore)
  })
  it('medida elegida (18) o apagado (0)', () => {
    expect(gen({ front: { handle: { type: 'none' } }, base_raise: 18 }).pieces.find((p) => p.name === 'Faja inferior').dimensions.height).toBe(18)
    expect(gen({ front: { handle: { type: 'none' } }, base_raise: 0 }).pieces.some((p) => p.name === 'Faja inferior')).toBe(false)
  })
  it('los bajos y torres salen de 550 de profundidad', () => {
    expect(getTemplate('base_1_puerta').defaults.depth).toBe(550)
    expect(getTemplate('torre_horno').defaults.depth).toBe(550)
  })
})
