import { describe, it, expect } from 'vitest'
import { normalizeDoor, pathKey, nodeBox, spaceDoorLayout, pruneSpaceDoors, spaceDoorShelfClearance, GLASS_THICKNESSES } from '../src/engine/SpaceDoors.js'
import { layoutSpaceTree } from '../src/engine/SpaceTree.js'

const CL = { door_edge: 1.5, door_door: 2 }
const T = 18, D = 400
const box = { x: 18, y: 18, width: 564, height: 864 }

describe('normalizeDoor', () => {
  it('completa defaults y acota valores', () => {
    const d = normalizeDoor({})
    expect(d).toMatchObject({ kind: 'hinged', material: 'panel', mount: 'outside', leaves: 1, hinge: 'left', hanging: true, up: 0 })
  })
  it('vidrio: grosor válido o 6 por defecto', () => {
    for (const g of GLASS_THICKNESSES) expect(normalizeDoor({ material: 'glass', glassThickness: g }).glassThickness).toBe(g)
    expect(normalizeDoor({ glassThickness: 7 }).glassThickness).toBe(6)
  })
  it('hojas: batiente 1-2, corrediza 2-3', () => {
    expect(normalizeDoor({ kind: 'hinged', leaves: 9 }).leaves).toBe(6)
    expect(normalizeDoor({ kind: 'hinged', leaves: 3 }).leaves).toBe(3)
    expect(normalizeDoor({ kind: 'sliding', leaves: 1 }).leaves).toBe(2)
    expect(normalizeDoor({ kind: 'sliding', leaves: 9 }).leaves).toBe(3)
  })
  it('valores raros caen a defaults', () => {
    const d = normalizeDoor({ kind: 'x', mount: 'y', hinge: 'z', tint: 'q', handle: '??', up: -3 })
    expect(d).toMatchObject({ kind: 'hinged', mount: 'inside', hinge: 'left', tint: 'clear', handle: 'auto', up: 0, edgeGap: 1.5, doorGap: 3 })
    expect(normalizeDoor({ mount: 'custom', edgeGap: 999, doorGap: -5 })).toMatchObject({ mount: 'custom', edgeGap: 50, doorGap: 0 })
  })
})

describe('spaceDoorLayout', () => {
  it('batiente embutida: holgura de 1.5 mm por lado, al ras del frente', () => {
    const L = spaceDoorLayout(box, { kind: 'hinged', mount: 'inside' }, { T, D, clearances: CL })
    const d = L.doors[0]
    expect(d.w).toBeCloseTo(564 - 3); expect(d.h).toBeCloseTo(864 - 3)
    expect(d.z).toBeCloseTo(D - T / 2)
    expect(d.cx - d.w / 2).toBeCloseTo(18 + 1.5)
  })
  it('batiente exterior: cubre el hueco + media placa y va por delante', () => {
    const L = spaceDoorLayout(box, { kind: 'hinged', mount: 'outside' }, { T, D, clearances: CL })
    const d = L.doors[0]
    expect(d.w).toBeGreaterThan(564)
    expect(d.z).toBeCloseTo(D + T / 2)
  })
  it('2 hojas batientes: bisagras a los lados opuestos y separación door_door', () => {
    const L = spaceDoorLayout(box, { kind: 'hinged', leaves: 2 }, { T, D, clearances: CL })
    expect(L.doors.map((d) => d.hinge)).toEqual(['left', 'right'])
    const gap = (L.doors[1].cx - L.doors[1].w / 2) - (L.doors[0].cx + L.doors[0].w / 2)
    expect(gap).toBeCloseTo(3) // 3 mm por defecto
  })
  it('separación entre puertas configurable', () => {
    const L = spaceDoorLayout(box, { kind: 'hinged', leaves: 2, doorGap: 5 }, { T, D, clearances: CL })
    expect((L.doors[1].cx - L.doors[1].w / 2) - (L.doors[0].cx + L.doors[0].w / 2)).toBeCloseTo(5)
    const L0 = spaceDoorLayout(box, { kind: 'hinged', leaves: 2, doorGap: 0 }, { T, D, clearances: CL })
    expect((L0.doors[1].cx - L0.doors[1].w / 2) - (L0.doors[0].cx + L0.doors[0].w / 2)).toBeCloseTo(0)
  })
  it('exterior a medida: en los lados del mueble la puerta queda a `edgeGap` del borde exterior', () => {
    const dims = { T, D, W: 600, H: 900, clearances: CL }
    const L = spaceDoorLayout(box, { mount: 'custom', edgeGap: 1.5 }, dims) // el hueco ocupa todo el frente
    const d = L.doors[0]
    expect(d.cx - d.w / 2).toBeCloseTo(1.5)
    expect(d.cx + d.w / 2).toBeCloseTo(600 - 1.5)
    expect(d.cy - d.h / 2).toBeCloseTo(1.5)
    expect(d.cy + d.h / 2).toBeCloseTo(900 - 1.5)
    expect(d.z).toBeCloseTo(D + T / 2) // por delante
  })
  it('exterior a medida con 0 mm: al ras del borde; con 10 mm: a 10 mm', () => {
    const dims = { T, D, W: 600, H: 900, clearances: CL }
    expect(spaceDoorLayout(box, { mount: 'custom', edgeGap: 0 }, dims).doors[0].cx - spaceDoorLayout(box, { mount: 'custom', edgeGap: 0 }, dims).doors[0].w / 2).toBeCloseTo(0)
    const d10 = spaceDoorLayout(box, { mount: 'custom', edgeGap: 10 }, dims).doors[0]
    expect(d10.cx - d10.w / 2).toBeCloseTo(10)
  })
  it('exterior a medida: el lado que da a otro espacio se queda a mitad de placa menos media separación', () => {
    // hueco de la izquierda de un mueble de 600 con un divisor central: su lado derecho da al divisor
    const izq = { x: 18, y: 18, width: 273, height: 864 }
    const d = spaceDoorLayout(izq, { mount: 'custom', edgeGap: 1.5, doorGap: 3 }, { T, D, W: 600, H: 900, clearances: CL }).doors[0]
    expect(d.cx - d.w / 2).toBeCloseTo(1.5) // borde exterior del mueble
    expect(d.cx + d.w / 2).toBeCloseTo(18 + 273 + (T / 2 - 1.5)) // hacia el divisor
  })
  it('embutida: `edgeGap` reemplaza la holgura', () => {
    const d = spaceDoorLayout(box, { mount: 'inside', edgeGap: 3 }, { T, D, clearances: CL }).doors[0]
    expect(d.w).toBeCloseTo(564 - 6)
  })
  it('vidrio usa su grosor real y el plano queda al ras', () => {
    const L = spaceDoorLayout(box, { material: 'glass', glassThickness: 8, mount: 'inside' }, { T, D, clearances: CL })
    expect(L.t).toBe(8)
    expect(L.doors[0].z).toBeCloseTo(D - 4)
    // exterior (por defecto): por delante del mueble
    expect(spaceDoorLayout(box, { material: 'glass', glassThickness: 8 }, { T, D, clearances: CL }).doors[0].z).toBeCloseTo(D + 4)
  })
  it('corrediza colgante: sin riel inferior (queda 10 mm sobre el piso) y hojas solapadas', () => {
    const L = spaceDoorLayout(box, { kind: 'sliding', leaves: 2, hanging: true, mount: 'outside' }, { T, D, clearances: CL })
    expect(L.doors).toHaveLength(2)
    const d = L.doors[0]
    expect(d.sliding).toBe(true)
    expect(d.cy - d.h / 2).toBeCloseTo(L.y0 + 10)
    expect(d.w).toBeCloseTo((L.w + 25) / 2) // se tapan 25 mm sin salirse del ancho
    expect(d.cx - d.w / 2).toBeCloseTo(L.x0)
    expect(L.doors[1].cx + L.doors[1].w / 2).toBeCloseTo(L.x0 + L.w)
    expect(L.doors[1].z - L.doors[0].z).toBeCloseTo(T + 4) // una vía por hoja: espesor + luz
    expect(d.slideDistance).toBeCloseTo(d.w - 25)
  })
  it('corrediza embutida con riel inferior: 10 mm sobre el piso, 20 mm hasta el techo, dentro del hueco', () => {
    const L = spaceDoorLayout(box, { kind: 'sliding', hanging: false, mount: 'inside', leaves: 2 }, { T, D, clearances: CL })
    const [a, b] = L.doors
    expect(a.cy - a.h / 2).toBeCloseTo(box.y + 10)
    expect(a.cy + a.h / 2).toBeCloseTo(box.y + box.height - 20)
    expect(a.cx - a.w / 2).toBeGreaterThanOrEqual(box.x)
    expect(b.cx + b.w / 2).toBeLessThanOrEqual(box.x + box.width)
    expect(b.z + T / 2).toBeLessThan(D) // no sobresale del frente
    expect(b.z - a.z).toBeCloseTo(T + 4) // sin chocar entre hojas
  })
})

describe('árbol de espacios', () => {
  const tree = { split: 'h', ratio: 0.5, children: [{ split: null }, { split: 'v', ratio: 0.5, children: [{ split: null }, { split: null }] }] }
  it('pathKey', () => { expect(pathKey([])).toBe('root'); expect(pathKey([1, 0])).toBe('1.0') })
  it('nodeBox coincide con las hojas de layoutSpaceTree', () => {
    const { leaves } = layoutSpaceTree(tree, box, T)
    for (const l of leaves) expect(nodeBox(tree, box, T, l.path)).toEqual(l.box)
  })
  it('nodeBox de la raíz es la caja completa; de un nodo con hijos cubre a sus hijos', () => {
    expect(nodeBox(tree, box, T, [])).toEqual(box)
    const n = nodeBox(tree, box, T, [1])
    const { leaves } = layoutSpaceTree(tree, box, T)
    const kids = leaves.filter((l) => l.path[0] === 1)
    expect(n.x).toBeLessThanOrEqual(Math.min(...kids.map((k) => k.box.x)))
    expect(n.x + n.width).toBeGreaterThanOrEqual(Math.max(...kids.map((k) => k.box.x + k.box.width)))
  })
  it('pruneSpaceDoors quita puertas de espacios que ya no son hoja', () => {
    const map = { '0': { kind: 'hinged' }, '1': { kind: 'hinged' }, '1.0': { kind: 'sliding' }, 'root': { kind: 'hinged' } }
    const pruned = pruneSpaceDoors(map, tree)
    expect(Object.keys(pruned).sort()).toEqual(['0', '1.0'])
    expect(pruneSpaceDoors({ '1': {} }, tree)).toBeUndefined()
    expect(pruneSpaceDoors(map, undefined)).toBeUndefined()
  })
  it('spaceDoorShelfClearance: solo puertas embutidas retiran los estantes', () => {
    expect(spaceDoorShelfClearance({ a: { kind: 'hinged', mount: 'outside' } }, T)).toBe(0)
    expect(spaceDoorShelfClearance({ a: { kind: 'hinged', mount: 'inside' } }, T)).toBe(25)
    // riel de 3 vías (3 hojas + 2 luces de 4 mm + bordes 8/3) + 5 mm de luz
    expect(spaceDoorShelfClearance({ a: { kind: 'sliding', mount: 'inside', leaves: 3 } }, T)).toBe(3 * T + 2 * 4 + 8 + 3 + 5)
  })
})

import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate, MODULE_TEMPLATES } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES as C } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'
import { toRenderObjects } from '../src/engine/GeometryEngine.js'

const gen = (id, over = {}) => {
  const t = getTemplate(id)
  return generateModule({ structure: { ...t.structure, ...over } }, { ...t.defaults, material_id: 'MEL-BLA-18' }, C)
}
const doors = (m) => m.pieces.filter((p) => p.type === 'door')

describe('módulos de la categoría Puertas', () => {
  it.each(MODULE_TEMPLATES.filter((t) => t.category === 'Puertas').map((t) => [t.id]))('%s genera al menos una puerta', (id) => {
    expect(doors(gen(id)).length).toBeGreaterThan(0)
  })
  it('hay 6 módulos de puertas', () => {
    expect(MODULE_TEMPLATES.filter((t) => t.category === 'Puertas')).toHaveLength(6)
  })
  it('1 puerta batiente: una hoja con tirador y bisagra', () => {
    const m = gen('mod_puerta_1')
    expect(doors(m)).toHaveLength(1)
    expect(doors(m)[0].hinge).toBe('left')
    expect(m.pieces.filter((p) => p.type === 'handle')).toHaveLength(1)
  })
  it('vitrina: 2 hojas de vidrio de 6 mm que cubren los dos espacios', () => {
    const m = gen('mod_vitrina_vidrio')
    const d = doors(m)
    expect(d).toHaveLength(2)
    expect(d.every((p) => p.glass && p.dimensions.depth === 6 && p.material_id === 'VID-TRA-6')).toBe(true)
    expect(d[0].dimensions.height).toBeGreaterThan(1100) // cubre todo el alto del mueble
  })
  it('corredizas de vidrio colgantes: hojas corredizas con recorrido y sin riel inferior', () => {
    const m = gen('mod_corredizas_vidrio')
    const d = doors(m)
    expect(d).toHaveLength(2)
    expect(d.every((p) => p.sliding && p.slideDistance > 0 && p.hanging)).toBe(true)
  })
  it('mixto: puerta de melamina + puerta de vidrio de 4 mm; el tercer espacio queda abierto', () => {
    const d = doors(gen('mod_puertas_mixto'))
    expect(d).toHaveLength(2)
    expect(d.filter((p) => p.glass)).toHaveLength(1)
    expect(d.find((p) => p.glass).dimensions.depth).toBe(4)
  })
  it('abajo: las puertas cubren solo el espacio de abajo (exterior, 2 hojas)', () => {
    const d = doors(gen('mod_puertas_abajo'))
    expect(d).toHaveLength(2)
    expect(d[0].box.cy + d[0].box.sy / 2).toBeLessThan(1000)
    expect(d[0].box.cz).toBeGreaterThan(400) // superpuesta: por delante del mueble
  })
  it('cambiar a puerta corrediza / sin puerta regenera bien', () => {
    expect(doors(gen('mod_puerta_1', { space_doors: undefined }))).toHaveLength(0)
    const m = gen('mod_puerta_1', { space_doors: { root: { kind: 'sliding', leaves: 3, hanging: false } } })
    expect(doors(m)).toHaveLength(3)
    expect(doors(m).every((p) => p.sliding && !p.hanging)).toBe(true)
  })
  it('las puertas embutidas retiran los estantes para no chocar', () => {
    const base = gen('mod_puerta_1', { space_doors: undefined, space_tree: { split: 'h', ratio: 0.5, children: [{ split: null }, { split: null }] } })
    const conPuerta = gen('mod_puerta_1', { space_tree: { split: 'h', ratio: 0.5, children: [{ split: null }, { split: null }] }, space_doors: { '0': { kind: 'hinged', mount: 'inside' } } })
    const shelf = (m) => m.pieces.find((p) => p.type === 'shelf')
    expect(shelf(conPuerta).box.sz).toBeLessThan(shelf(base).box.sz)
  })
  it('se renderiza el vidrio como translúcido', () => {
    const m = gen('mod_vitrina_vidrio')
    const t = getTemplate('mod_vitrina_vidrio')
    const objs = toRenderObjects({ id: 'm', parameters: t.defaults, transform: { x: 0, y: 0, z: 0, rotation_y: 0 }, pieces: m.pieces })
    expect(objs.filter((o) => o.glass)).toHaveLength(2)
  })
})

describe('listado de materiales con puertas por espacio', () => {
  const bom = (id) => {
    const t = getTemplate(id)
    const m = gen(id)
    return generateBOM([{ id: 'm', name: 'x', pieces: m.pieces, structure: t.structure, parameters: t.defaults, transform: { x: 0, y: 0, z: 0 } }])
  }
  const qty = (rows, name) => rows.find((r) => r.name.includes(name))?.qty
  it('batiente: 2 bisagras y 1 tirador', () => {
    const r = bom('mod_puerta_1')
    expect(qty(r, 'Bisagra')).toBe(2)
    expect(qty(r, 'Tirador barra')).toBe(1)
  })
  it('vitrina de 1200 mm de alto (2 hojas): 4 bisagras', () => {
    expect(qty(bom('mod_vitrina_vidrio'), 'Bisagra')).toBe(4)
  })
  it('corredizas colgantes: riel superior y rueditas, sin riel inferior', () => {
    const r = bom('mod_corredizas_vidrio')
    expect(qty(r, 'Riel superior')).toBeGreaterThan(1)
    expect(qty(r, 'Rodamiento')).toBe(4)
    expect(qty(r, 'Riel inferior')).toBeUndefined()
  })
  it('el vidrio entra a la lista de corte con su grosor', () => {
    const r = bom('mod_vitrina_vidrio')
    expect(r.some((x) => x.category === 'Corte' && x.material === 'VID-TRA-6' && x.t === 6)).toBe(true)
  })
})

import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project.js'

describe('store: puertas por espacio', () => {
  const mk = (id = 'base_1_puerta') => {
    setActivePinia(createPinia())
    const s = useProjectStore()
    const m = s.addModule(id)
    return { s, m }
  }
  it('poner una puerta en un espacio de un mueble sin árbol lo materializa y genera la hoja', () => {
    const { s, m } = mk('biblioteca_modulo')
    s.setSpaceDoor(m.id, [1, 0], { kind: 'hinged', hinge: 'right' }) // 2º espacio de abajo hacia arriba
    expect(m.structure.space_tree).toBeTruthy()
    expect(m.structure.space_doors['1.0'].hinge).toBe('right')
    expect(m.pieces.filter((p) => p.space_door_key === '1.0' && p.type === 'door')).toHaveLength(1)
  })
  it('quitar la puerta la elimina de las piezas y del mapa', () => {
    const { s, m } = mk('biblioteca_modulo')
    s.setSpaceDoor(m.id, [0], { kind: 'hinged' })
    s.setSpaceDoor(m.id, [0], null)
    expect(m.structure.space_doors).toBeUndefined()
    expect(m.pieces.some((p) => p.space_door_key)).toBe(false)
  })
  it('subdividir un espacio con puerta descarta esa puerta (ya no es un espacio simple)', () => {
    const { s, m } = mk('biblioteca_modulo')
    s.setSpaceDoor(m.id, [0], { kind: 'hinged' })
    s.selectedSpace = { moduleId: m.id, path: [0] }
    s.splitSelectedSpace('h')
    expect(m.structure.space_doors).toBeUndefined()
  })
  it('un mueble con puertas generales pide reemplazarlas: useSpaceDoors las pasa a abierto', () => {
    const { s, m } = mk('base_1_puerta')
    expect(m.pieces.some((p) => p.type === 'door')).toBe(true)
    const antes = m.pieces.filter((p) => p.type === 'door').length
    s.useSpaceDoors(m.id)
    expect(m.structure.compartment.type).toBe('open')
    // Las puertas generales se CONVIERTEN (no se pierden): mismas puertas, ahora por espacio.
    expect(m.pieces.filter((p) => p.type === 'door')).toHaveLength(antes)
    expect(m.pieces.filter((p) => p.type === 'door').every((p) => p.space_door_key)).toBe(true)
  })
  it('editar (mezclar) conserva lo ya elegido', () => {
    const { s, m } = mk('biblioteca_modulo')
    s.setSpaceDoor(m.id, [0], { kind: 'hinged', material: 'glass', glassThickness: 8 })
    s.setSpaceDoor(m.id, [0], { mount: 'outside' })
    expect(m.structure.space_doors['0']).toMatchObject({ material: 'glass', glassThickness: 8, mount: 'outside' })
  })
})


import { convertGeneralDoors } from '../src/engine/SpaceDoors.js'

describe('convertir las puertas generales de un mueble viejo (mismo aspecto)', () => {
  const build = (id, over = {}) => {
    const t = getTemplate(id)
    const structure = { ...JSON.parse(JSON.stringify(t.structure)), ...over }
    const params = { ...t.defaults, material_id: 'MEL-BLA-18' }
    return { t, structure, params, orig: generateModule({ structure }, params, C) }
  }
  const doorBoxes = (m) => m.pieces.filter((p) => p.type === 'door').map((p) => [p.box.cx, p.box.cy, p.box.cz, p.box.sx, p.box.sy].map((v) => Math.round(v * 10) / 10)).sort((a, b) => a[0] - b[0])
  const convertida = (id, over = {}) => {
    const { t, structure, params, orig } = build(id, over)
    const conv = convertGeneralDoors(structure, C, params.thickness)
    const s2 = { ...structure, compartment: { type: 'open', count: 0 }, space_tree: conv.tree, space_doors: { [pathKey(conv.path)]: conv.cfg } }
    return { orig, nueva: generateModule({ structure: s2 }, params, C) }
  }
  it('sin puertas generales devuelve null', () => {
    expect(convertGeneralDoors({ compartment: { type: 'drawers', count: 3 } })).toBeNull()
    expect(convertGeneralDoors({ compartment: { type: 'open', count: 0 } })).toBeNull()
  })
  it.each(['base_1_puerta', 'base_2_puertas', 'placard_2_puertas_bat', 'placard_3_puertas_bat'])('%s: las puertas convertidas tienen las MISMAS medidas y posición', (id) => {
    const { orig, nueva } = convertida(id)
    expect(doorBoxes(nueva)).toEqual(doorBoxes(orig))
  })
  it('exterior media placa y al ras se conservan', () => {
    for (const overlay of ['half', 'flush']) {
      const { orig, nueva } = convertida('base_2_puertas', { front: { mount: 'outside', overlay } })
      expect(doorBoxes(nueva)).toEqual(doorBoxes(orig))
    }
  })
  it('exterior con separación personalizada se conserva', () => {
    const { orig, nueva } = convertida('base_2_puertas', { front: { mount: 'outside', overlay: 'custom', gap: 4 } })
    expect(doorBoxes(nueva)).toEqual(doorBoxes(orig))
  })
  it('bisagra derecha de una sola puerta se conserva', () => {
    const { orig, nueva } = convertida('base_1_puerta', { door_hinge: 'right' })
    expect(nueva.pieces.find((p) => p.type === 'door').hinge).toBe('right')
    expect(orig.pieces.find((p) => p.type === 'door').hinge).toBe('right')
  })
  it('corredizas: mismas medidas y recorrido', () => {
    const { orig, nueva } = convertida('placard_corredizo_2')
    expect(doorBoxes(nueva)).toEqual(doorBoxes(orig))
    expect(nueva.pieces.filter((p) => p.sliding && p.type === 'door').map((p) => p.slideDistance)).toEqual(orig.pieces.filter((p) => p.sliding && p.type === 'door').map((p) => p.slideDistance))
  })
  it('los estantes conservan su profundidad (mismo retiro del frente)', () => {
    const { orig, nueva } = convertida('base_2_puertas')
    const sh = (m) => m.pieces.filter((p) => p.type === 'shelf').map((p) => p.box.sz)
    expect(sh(nueva)).toEqual(sh(orig))
  })
  it('store: useSpaceDoors convierte y queda editable con vidrio', () => {
    setActivePinia(createPinia())
    const s = useProjectStore()
    const m = s.addModule('base_2_puertas')
    const antes = doorBoxes(m)
    s.useSpaceDoors(m.id)
    expect(doorBoxes(m)).toEqual(antes)
    const key = Object.keys(m.structure.space_doors)[0]
    s.setSpaceDoor(m.id, key === 'root' ? [] : key.split('.').map(Number), { material: 'glass', glassThickness: 5 })
    expect(m.pieces.filter((p) => p.type === 'door').every((p) => p.glass)).toBe(true)
  })
})
