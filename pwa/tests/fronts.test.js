import { describe, it, expect } from 'vitest'
import { generateModule, frontArea } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES as C } from '../src/engine/AssemblyRules.js'
import { toRenderObjects } from '../src/engine/GeometryEngine.js'
import { toggleAllDoorFronts } from '../src/engine/Fronts.js'

const P = { width: 800, height: 720, depth: 560, thickness: 18 }
const structWith = (front) => ({ ...getTemplate('base_2_puertas').structure, front })

describe('frentes interior/exterior', () => {
  it('exterior al ras: la puerta cubre todo el frente menos 1.5mm por lateral (bisagra recta)', () => {
    const mod = generateModule({ structure: structWith({ mount: 'outside', overlay: 'flush' }) }, P, C)
    const doors = mod.pieces.filter((p) => p.type === 'door')
    expect(doors[0].dimensions.width).toBeCloseTo((800 - 3 - C.door_door) / 2)
    const sinHolgura = generateModule({ structure: structWith({ mount: 'outside', overlay: 'flush', side_gap: 0 }) }, P, C)
    expect(sinHolgura.pieces.find((p) => p.type === 'door').dimensions.width).toBeCloseTo((800 - C.door_door) / 2)
    expect(doors[0].dimensions.height).toBeCloseTo(717) // 1,5 mm arriba y abajo: no toca los bordes
    // Queda por delante de la estructura
    expect(doors[0].box.cz).toBeCloseTo(560 + 9)
  })

  it('exterior media placa: cubre la mitad del espesor del lateral (bisagra curva)', () => {
    const mod = generateModule({ structure: structWith({ mount: 'outside', overlay: 'half' }) }, P, C)
    const doors = mod.pieces.filter((p) => p.type === 'door')
    expect(doors[0].dimensions.width).toBeCloseTo((800 - 18 - C.door_door) / 2)
    expect(doors[0].dimensions.height).toBeCloseTo(720 - 18)
  })

  it('exterior custom: separación configurable del borde (ej. 3mm)', () => {
    const a = frontArea(structWith({ mount: 'outside', overlay: 'custom', gap: 3 }), P, C)
    expect(a.w).toBe(794)
    expect(a.h).toBe(714)
  })

  it('interior: 1.5mm de holgura por lado dentro del hueco', () => {
    const mod = generateModule({ structure: structWith({ mount: 'inside' }) }, P, C)
    const doors = mod.pieces.filter((p) => p.type === 'door')
    expect(doors[0].dimensions.width).toBeCloseTo((764 - 3 - 2) / 2)
    expect(doors[0].box.cz).toBeCloseTo(560 - 9)
  })
})

describe('cantos (tapacanto)', () => {
  it('el canto NO modifica la medida asignada de la pieza', () => {
    const structure = structWith({ mount: 'inside' })
    structure.banding_overrides = { 'Puerta 1': { sides: ['top', 'bottom', 'left', 'right'], thickness: 2 } }
    const mod = generateModule({ structure }, P, C)
    const door = mod.pieces.find((p) => p.name === 'Puerta 1')
    expect(door.dimensions.width).toBeCloseTo(379.5)
    expect(door.dimensions.height).toBeCloseTo(681)
    expect(door.banding_thickness).toBe(2)
  })
})

describe('piezas eliminadas y pieza suelta', () => {
  it('structure.removed filtra piezas del módulo', () => {
    const structure = { ...getTemplate('base_2_puertas').structure, removed: ['Estante 1', 'Puerta 2'] }
    const mod = generateModule({ structure }, P, C)
    expect(mod.pieces.find((p) => p.name === 'Estante 1')).toBeUndefined()
    expect(mod.pieces.filter((p) => p.type === 'door')).toHaveLength(1)
  })

  it('pieza suelta: una sola placa con medidas libres', () => {
    const mod = generateModule({ structure: { single: true } }, { width: 600, height: 400, depth: 18, thickness: 18 }, C)
    expect(mod.pieces).toHaveLength(1)
    expect(mod.pieces[0].dimensions).toMatchObject({ width: 600, height: 400, depth: 18 })
  })
})

describe('puertas corredizas', () => {
  const t2 = getTemplate('placard_corredizo_2')
  const t3 = getTemplate('placard_corredizo_3')

  it('2 hojas: se solapan (ancho de cada hoja > mitad del hueco) y corren en rieles paralelos', () => {
    const mod = generateModule(t2, { ...t2.defaults }, C)
    const doors = mod.pieces.filter((p) => p.type === 'door' && p.sliding)
    expect(doors).toHaveLength(2)
    const area = frontArea(t2.structure, t2.defaults, C)
    // cada hoja es más ancha que la mitad del hueco (hay overlap)
    for (const d of doors) expect(d.dimensions.width).toBeGreaterThan(area.w / 2)
    // están en dos planos de profundidad distintos (rieles separados)
    expect(doors[0].box.cz).not.toBeCloseTo(doors[1].box.cz)
  })

  it('3 hojas: cada una ronda un tercio del hueco + solape', () => {
    const mod = generateModule(t3, { ...t3.defaults }, C)
    const doors = mod.pieces.filter((p) => p.type === 'door' && p.sliding)
    expect(doors).toHaveLength(3)
    const area = frontArea(t3.structure, t3.defaults, C)
    for (const d of doors) {
      expect(d.dimensions.width).toBeGreaterThan(area.w / 3)
      expect(d.dimensions.width).toBeLessThan(area.w / 2)
    }
  })

  it('el estante no invade el espacio de las corredizas (profundidad reducida)', () => {
    const mod = generateModule(t2, { ...t2.defaults }, C)
    const shelf = mod.pieces.find((p) => p.type === 'shelf')
    const frontDoors = mod.pieces.filter((p) => p.type === 'door' && p.sliding)
    const shelfFrontZ = shelf.box.cz + shelf.box.sz / 2
    for (const d of frontDoors) {
      // el borde trasero de cada hoja (la que queda más al fondo) no debe quedar delante del estante
      expect(shelfFrontZ).toBeLessThanOrEqual(d.box.cz - d.box.sz / 2 + 0.01)
    }
  })

  it('tirador por defecto: perfil U vertical, alto = alto de la puerta, uno por hoja', () => {
    const mod = generateModule(t2, { ...t2.defaults }, C)
    const doors = mod.pieces.filter((p) => p.type === 'door' && p.sliding)
    const handles = mod.pieces.filter((p) => p.type === 'handle')
    expect(handles).toHaveLength(2)
    for (const h of handles) {
      expect(h.dimensions.width).toBeCloseTo(32)
      expect(h.dimensions.height).toBeCloseTo(doors[0].dimensions.height)
    }
  })

  it('tirador configurable: se puede cambiar a barra en vez de gola vertical', () => {
    const structure = { ...t2.structure, front: { ...t2.structure.front, handle: { type: 'barra', size: 128 } } }
    const mod = generateModule({ structure }, { ...t2.defaults }, C)
    const handles = mod.pieces.filter((p) => p.type === 'handle')
    expect(handles).toHaveLength(2)
    expect(handles[0].dimensions.width).toBe(14) // barra vertical: ancho 14mm, alto = tamaño elegido
  })

  it('tirador en el borde EXTERIOR de cada hoja, nunca en el medio (bug reportado)', () => {
    const mod = generateModule(t2, { ...t2.defaults }, C)
    const handles = mod.pieces.filter((p) => p.type === 'handle')
    const { width: W } = t2.defaults
    const xs = handles.map((h) => h.box.cx).sort((a, b) => a - b)
    expect(xs[0]).toBeLessThan(W * 0.3) // el de la izquierda, cerca del lateral izquierdo
    expect(xs[1]).toBeGreaterThan(W * 0.7) // el de la derecha, cerca del lateral derecho
  })

  it('alto de la puerta descuenta el espacio del riel superior/inferior (25-50mm)', () => {
    const mod = generateModule(t2, { ...t2.defaults }, C)
    const door = mod.pieces.find((p) => p.type === 'door' && p.sliding)
    // el cuerpo del placar va sobre el zócalo interno (100 mm): el frente es el del cuerpo
    const area = frontArea(t2.structure, { ...t2.defaults, height: t2.defaults.height - 100 }, C)
    const discount = area.h - door.dimensions.height
    expect(discount).toBeGreaterThanOrEqual(25)
    expect(discount).toBeLessThanOrEqual(50)
  })

  it('placard: hojas dentro del hueco, sin chocar, con riel arriba y abajo y luz correcta', () => {
    for (const t of [t2, t3]) {
      const params = { ...t.defaults }
      const { width: W, height: H, depth: D, thickness: T } = params
      const mod = generateModule(t, params, C)
      const doors = mod.pieces.filter((p) => p.type === 'door' && p.sliding)
      const n = doors.length
      for (const d of doors) {
        expect(d.box.cx - d.box.sx / 2).toBeGreaterThanOrEqual(T) // no se mete en el lateral
        expect(d.box.cx + d.box.sx / 2).toBeLessThanOrEqual(W - T)
        expect(d.box.cy - d.box.sy / 2).toBeCloseTo(100 + T + 10) // 10 mm sobre la base (arriba del zócalo de 100)
        expect(d.box.cy + d.box.sy / 2).toBeCloseTo(H - T - 20) // 20 mm hasta la tapa
        expect(d.box.cz + d.box.sz / 2).toBeLessThanOrEqual(D) // no sale del frente
      }
      // vías separadas espesor + 4 mm de luz: las hojas no se cruzan
      const zs = doors.map((d) => d.box.cz).sort((a, b) => a - b)
      for (let i = 1; i < n; i++) expect(zs[i] - zs[i - 1]).toBeCloseTo(T + 4)
      // el tirador de aluminio (perfil U) queda dentro del mueble
      for (const h of mod.pieces.filter((p) => p.type === 'handle')) {
        expect(h.box.cx - h.box.sx / 2).toBeGreaterThanOrEqual(T)
        expect(h.box.cx + h.box.sx / 2).toBeLessThanOrEqual(W - T)
        expect(h.box.cz + h.box.sz / 2).toBeLessThanOrEqual(D)
      }
      // terminación: riel superior bajo la tapa (tapa la parte alta de las hojas) e inferior sobre la base
      const top = mod.pieces.find((p) => p.name === 'Riel superior corrediza')
      const bottom = mod.pieces.find((p) => p.name === 'Riel inferior corrediza')
      expect(top.box.cy + top.box.sy / 2).toBeCloseTo(H - T)
      expect(top.box.cy - top.box.sy / 2).toBeLessThan(H - T - 20)
      expect(bottom.box.cy - bottom.box.sy / 2).toBeCloseTo(100 + T)
      // estantes y parante central terminan antes del riel
      const railBack = D - top.box.sz
      for (const p of mod.pieces.filter((x) => x.type === 'shelf' || x.name === 'Parante central')) {
        expect(p.box.cz + p.box.sz / 2).toBeLessThanOrEqual(railBack - 4.9)
      }
    }
  })

  it('placard: la luz entre hojas y las vías se adaptan al espesor de la placa', () => {
    const params = { ...t2.defaults, thickness: 25 }
    const mod = generateModule({ structure: { ...t2.structure, slide_gap: 6 } }, params, C)
    const zs = mod.pieces.filter((p) => p.type === 'door' && p.sliding).map((d) => d.box.cz)
    expect(Math.abs(zs[1] - zs[0])).toBeCloseTo(25 + 6)
  })

  it('recorrido de deslizamiento (slideDistance) permite tapar del todo a la otra hoja', () => {
    const mod = generateModule(t2, { ...t2.defaults }, C)
    mod.id = 'mod-slide'
    const door = toRenderObjects(mod).find((o) => o.type === 'door')
    const area = frontArea(t2.structure, t2.defaults, C)
    // El recorrido (en metros) debe rondar la mitad del hueco, suficiente para
    // que una hoja termine tapando por completo el espacio de la otra.
    expect(door.slideDistance).toBeCloseTo((area.w / 2) / 1000, 1)
  })

  it('el visor sabe que debe deslizar (no girar) al abrir: puerta y su tirador llevan sliding=true', () => {
    const mod = generateModule(t2, { ...t2.defaults }, C)
    mod.id = 'mod-test'
    const objs = toRenderObjects(mod)
    const doors = objs.filter((o) => o.type === 'door')
    const handles = objs.filter((o) => o.type === 'handle')
    expect(doors).toHaveLength(2)
    for (const d of doors) expect(d.sliding).toBe(true)
    for (const h of handles) expect(h.sliding).toBe(true)
    // Puertas batientes normales NO deben llevar sliding
    const hinged = generateModule(getTemplate('base_2_puertas'), P, C)
    hinged.id = 'mod-test-2'
    for (const d of toRenderObjects(hinged).filter((o) => o.type === 'door')) expect(d.sliding).toBe(false)
  })
})

describe('parante central en muebles anchos', () => {
  it('más de 800mm de ancho: agrega parante central y separa los estantes en dos juegos', () => {
    const t = getTemplate('placard_2_puertas_bat') // 1600mm
    const mod = generateModule(t, { ...t.defaults }, C)
    const divider = mod.pieces.find((p) => p.name === 'Parante central')
    expect(divider).toBeTruthy()
    // laterales hasta el piso; el parante va entre base y tapa, arriba del zócalo interno (100)
    expect(divider.dimensions).toMatchObject({ width: 18, height: mod.pieces.find((p) => p.name === 'Lateral izquierdo').dimensions.height - 36 - 100 })
    const shelves = mod.pieces.filter((p) => p.type === 'shelf')
    // 4 niveles configurados × 2 lados = 8 estantes
    expect(shelves).toHaveLength(t.structure.shelves * 2)
    const innerW = t.defaults.width - 2 * t.defaults.thickness
    for (const s of shelves) expect(s.dimensions.width).toBeLessThan(innerW / 2)
  })

  it('800mm o menos: sin parante central, un solo juego de estantes de ancho completo', () => {
    const t = getTemplate('base_2_puertas') // 800mm exactos, no ">"
    const mod = generateModule(t, { ...t.defaults }, C)
    expect(mod.pieces.find((p) => p.name === 'Parante central')).toBeUndefined()
    const shelves = mod.pieces.filter((p) => p.type === 'shelf')
    expect(shelves).toHaveLength(t.structure.shelves)
    expect(shelves[0].dimensions.width).toBe(t.defaults.width - 2 * t.defaults.thickness)
  })
})

describe('cajones dentro del módulo', () => {
  it('ninguna pieza del cajón sale por el frente del módulo', () => {
    const t = getTemplate('base_cajonera_3')
    const mod = generateModule(t, { ...t.defaults }, C)
    for (const part of mod.pieces.filter((p) => p.type === 'drawer_part')) {
      expect(part.box.cz + part.box.sz / 2).toBeLessThanOrEqual(t.defaults.depth)
      expect(part.box.cz - part.box.sz / 2).toBeGreaterThanOrEqual(0)
    }
  })

  it('largo de cajón elegible sin tocar la estructura exterior', () => {
    const t = getTemplate('base_cajonera_3')
    const structure = { ...t.structure, drawer_depth: 300 }
    const mod = generateModule({ structure }, { ...t.defaults }, C)
    const lat = mod.pieces.find((p) => p.name === 'Lateral izq cajón 1')
    expect(lat.dimensions.depth).toBe(300)
    const latMod = mod.pieces.find((p) => p.name === 'Lateral izquierdo')
    expect(latMod.dimensions.depth).toBe(550)
  })
})

describe('toggleAllDoorFronts', () => {
  it('si ninguna puerta está abierta, abre todas', () => {
    const result = toggleAllDoorFronts({}, 'mod-1', ['Puerta corrediza 1', 'Puerta corrediza 2'])
    expect(result).toEqual({ 'mod-1|Puerta corrediza 1': true, 'mod-1|Puerta corrediza 2': true })
  })

  it('si TODAS las puertas ya están abiertas, cierra todas', () => {
    const open = { 'mod-1|Puerta corrediza 1': true, 'mod-1|Puerta corrediza 2': true }
    const result = toggleAllDoorFronts(open, 'mod-1', ['Puerta corrediza 1', 'Puerta corrediza 2'])
    expect(result).toEqual({ 'mod-1|Puerta corrediza 1': false, 'mod-1|Puerta corrediza 2': false })
  })

  it('si solo ALGUNAS están abiertas, la acción abre las que faltan (trata el estado mixto como "no todo abierto")', () => {
    const open = { 'mod-1|Puerta corrediza 1': true }
    const result = toggleAllDoorFronts(open, 'mod-1', ['Puerta corrediza 1', 'Puerta corrediza 2'])
    expect(result).toEqual({ 'mod-1|Puerta corrediza 1': true, 'mod-1|Puerta corrediza 2': true })
  })

  it('no muta el openFronts original (immutable)', () => {
    const open = {}
    toggleAllDoorFronts(open, 'mod-1', ['Puerta corrediza 1'])
    expect(open).toEqual({})
  })

  it('no toca las entradas de OTROS módulos', () => {
    const open = { 'mod-2|Puerta corrediza 1': true }
    const result = toggleAllDoorFronts(open, 'mod-1', ['Puerta corrediza 1'])
    expect(result).toEqual({ 'mod-2|Puerta corrediza 1': true, 'mod-1|Puerta corrediza 1': true })
  })
})

describe('luces mínimas de los frentes', () => {
  it('a medida con 0 mm: arriba y abajo igual quedan 1,5 mm (también en alacena)', () => {
    const mod = generateModule({ structure: structWith({ mount: 'outside', overlay: 'custom', gap: 0 }) }, P, C)
    const d = mod.pieces.find((p) => p.type === 'door')
    expect(d.box.cy + d.box.sy / 2).toBeCloseTo(P.height - 1.5)
    expect(d.box.cy - d.box.sy / 2).toBeCloseTo(1.5)
  })
  it('aunque el proyecto tenga guardada una luz de 2 mm entre cajones, se usan 3', () => {
    const t = getTemplate('cajonero_3')
    const m = generateModule({ structure: JSON.parse(JSON.stringify(t.structure)) }, { ...t.defaults }, { ...C, front_top: 2 })
    const f = m.pieces.filter((p) => p.type === 'drawer_front').sort((a, b) => a.box.cy - b.box.cy)
    for (let i = 1; i < f.length; i++) expect((f[i].box.cy - f[i].box.sy / 2) - (f[i - 1].box.cy + f[i - 1].box.sy / 2)).toBeGreaterThanOrEqual(3 - 1e-6)
  })
})
