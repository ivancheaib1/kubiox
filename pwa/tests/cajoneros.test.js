import { describe, it, expect } from 'vitest'
import { generateModule, drawerWeights } from '../src/engine/ModuleTemplate.js'
import { getTemplate, MODULE_TEMPLATES } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES as C } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'

const gen = (id, over = {}) => {
  const t = getTemplate(id)
  return generateModule({ structure: { ...t.structure, front: { mount: 'inside' }, ...over } }, { ...t.defaults, material_id: 'MEL-BLA-18' }, C)
}
const fronts = (m) => m.pieces.filter((p) => p.type === 'drawer_front')
const handles = (m) => m.pieces.filter((p) => p.type === 'handle')

describe('Cajoneros: 1 a 5 cajones', () => {
  it.each([1, 2, 3, 4, 5])('cajonero_%i genera esa cantidad de frentes, cajas y guías', (n) => {
    const m = gen(`cajonero_${n}`)
    expect(fronts(m)).toHaveLength(n)
    expect(m.pieces.filter((p) => p.name.startsWith('Fondo cajón'))).toHaveLength(n)
    expect(handles(m)).toHaveLength(n)
  })
  it('todos son categoría Cajoneros', () => {
    const cat = MODULE_TEMPLATES.filter((t) => t.category === 'Cajoneros')
    expect(cat.length).toBe(7)
  })
  it('cambiar la cantidad regenera (se puede modificar todo)', () => {
    expect(fronts(gen('cajonero_3', { compartment: { type: 'drawers', count: 5 } }))).toHaveLength(5)
  })
})

describe('proporción de alto de los cajones', () => {
  it('drawerWeights: arriba->abajo se invierte al orden del motor; inválido -> iguales', () => {
    expect(drawerWeights([1, 1, 2], 3)).toEqual([2, 1, 1])
    expect(drawerWeights(null, 3)).toEqual([1, 1, 1])
    expect(drawerWeights([1, 2], 3)).toEqual([1, 1, 1])
    expect(drawerWeights([1, 0, 2], 3)).toEqual([1, 1, 1])
  })
  it('2 chicos arriba + 1 grande abajo: el de abajo mide el doble', () => {
    const f = fronts(gen('cajonero_2p_1g')).sort((a, b) => a.box.cy - b.box.cy) // [abajo, medio, arriba]
    // mm enteros: hasta 1mm de diferencia por el reparto del sobrante
    expect(Math.abs(f[0].box.sy - 2 * f[1].box.sy)).toBeLessThanOrEqual(1)
    expect(Math.abs(f[1].box.sy - f[2].box.sy)).toBeLessThanOrEqual(1)
    expect(f.every((p) => Number.isInteger(p.box.sy))).toBe(true)
  })
  it('los frentes llenan el mismo alto total que con cajones iguales', () => {
    const tot = (m) => fronts(m).reduce((s, p) => s + p.box.sy, 0)
    expect(tot(gen('cajonero_2p_1g'))).toBeCloseTo(tot(gen('cajonero_3')), 0)
  })
})

describe('push open y cubertero interno', () => {
  const m = gen('cajonero_cubertero_push')
  it('push open: sin tiradores y frentes marcados', () => {
    expect(handles(m)).toHaveLength(0)
    expect(fronts(m).every((f) => f.push_open)).toBe(true)
  })
  it('sin cubertero no hay cajón extra; con tirador vuelven los tiradores', () => {
    const m2 = gen('cajonero_cubertero_push', { drawer_cutlery: false, drawer_push_open: false })
    expect(m2.pieces.some((p) => p.name.includes('(cubertero)'))).toBe(false)
    expect(handles(m2)).toHaveLength(3)
  })
  it('BOM: push open reemplaza al tirador por el sistema push open', () => {
    const t = getTemplate('cajonero_cubertero_push')
    const mod = { id: 'm', name: 'x', pieces: m.pieces, structure: t.structure, parameters: t.defaults, transform: { x: 0, y: 0, z: 0 } }
    const bom = JSON.stringify(generateBOM([mod]))
    expect(bom).toContain('push open')
    expect(bom).not.toContain('Tirador barra')
  })
})

import { openFraction, drawerFullTravel, drawerPieceOffset } from '../src/engine/Fronts.js'
import { toRenderObjects } from '../src/engine/GeometryEngine.js'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project.js'

describe('apertura parcial del cajón y del cubertero', () => {
  it('openFraction: true = 100%, número acotado 0..1, resto = 0', () => {
    expect(openFraction(true)).toBe(1)
    expect(openFraction(0.4)).toBe(0.4)
    expect(openFraction(5)).toBe(1)
    expect(openFraction(-1)).toBe(0)
    expect(openFraction(undefined)).toBe(0)
    expect(openFraction(false)).toBe(0)
  })
  it('abierto al 100% recorre lo mismo que antes (compatibilidad)', () => {
    expect(drawerPieceOffset({ depthM: 0.5, idx0: 0, drawerOpen: true })).toBeCloseTo(drawerFullTravel(0.5, 0))
  })
  it('al 50% recorre la mitad', () => {
    expect(drawerPieceOffset({ depthM: 0.5, idx0: 0, drawerOpen: 0.5 })).toBeCloseTo(drawerFullTravel(0.5, 0) / 2)
  })
  it('el cubertero sale con su recorrido pero NUNCA más que el cajón de abajo', () => {
    const full = drawerFullTravel(0.5, 2)
    expect(drawerPieceOffset({ depthM: 0.5, idx0: 2, drawerOpen: 1, trayOpen: 1, isTray: true })).toBeCloseTo(full)
    expect(drawerPieceOffset({ depthM: 0.5, idx0: 2, drawerOpen: 1, trayOpen: 0.5, isTray: true })).toBeCloseTo(full / 2)
    expect(drawerPieceOffset({ depthM: 0.5, idx0: 2, drawerOpen: 0.4, trayOpen: 1, isTray: true })).toBeCloseTo(full * 0.4)
    expect(drawerPieceOffset({ depthM: 0.5, idx0: 2, drawerOpen: 0, trayOpen: 1, isTray: true })).toBe(0)
  })
  it('el cubertero es independiente: no acompaña al cajón de abajo si está en 0%', () => {
    expect(drawerPieceOffset({ depthM: 0.5, idx0: 2, drawerOpen: 1, trayOpen: 0, isTray: true })).toBe(0)
    expect(drawerPieceOffset({ depthM: 0.5, idx0: 2, drawerOpen: 1, trayOpen: 0, isTray: false })).toBeGreaterThan(0)
  })
  it('las piezas del cubertero llegan marcadas al render y las del cajón no', () => {
    const m = gen('cajonero_cubertero_push')
    const objs = toRenderObjects({ id: 'm1', parameters: getTemplate('cajonero_cubertero_push').defaults, transform: { x: 0, y: 0, z: 0, rotation_y: 0 }, pieces: m.pieces })
    expect(objs.filter((o) => o.tray && o.type !== 'drawer_slide')).toHaveLength(5) // la caja; + la parte móvil de sus 2 guías
    expect(objs.filter((o) => o.tray && o.type === 'drawer_slide')).toHaveLength(2)
    expect(objs.find((o) => o.name === 'Frente cajón 3').tray).toBe(false)
  })
  it('store: setFrontOpen guarda la fracción y 0 cierra', () => {
    setActivePinia(createPinia())
    const s = useProjectStore()
    s.setFrontOpen('m1', 'Frente cajón 3', 0.5)
    expect(s.openFronts['m1|Frente cajón 3']).toBe(0.5)
    s.setFrontOpen('m1', 'Frente cajón 3', 0)
    expect(s.openFronts['m1|Frente cajón 3']).toBeUndefined()
  })
})

describe('cubertero: cajón separado, encima del cajón de abajo, con un solo frente', () => {
  const m = gen('cajonero_cubertero_push')
  const top = fronts(m).sort((a, b) => b.box.cy - a.box.cy)[0]
  const idx = top.drawer_index
  const main = (n) => m.pieces.find((p) => p.name === `${n} cajón ${idx}`)
  const cut = (n) => m.pieces.find((p) => p.name === `${n} cajón ${idx} (cubertero)`)
  const top_ = (p) => p.box.cy + p.box.sy / 2
  const bot_ = (p) => p.box.cy - p.box.sy / 2

  it('tiene su armado completo propio (laterales, frente, trasero y fondo)', () => {
    for (const n of ['Lateral izq', 'Lateral der', 'Frente interior', 'Trasero', 'Fondo']) expect(cut(n)).toBeTruthy()
  })
  it('un solo frente para los dos: no hay frente propio del cubertero', () => {
    expect(fronts(m)).toHaveLength(3)
    expect(m.pieces.filter((p) => p.type === 'drawer_front' && p.name.includes('cubertero'))).toHaveLength(0)
  })
  it('el cubertero va ENCIMA del cajón de abajo, sin superponerse, y ambos quedan detrás del frente', () => {
    expect(bot_(cut('Lateral izq'))).toBeGreaterThanOrEqual(top_(main('Lateral izq')))
    expect(top_(cut('Lateral izq'))).toBeLessThanOrEqual(top_(top))
    expect(bot_(main('Lateral izq'))).toBeGreaterThanOrEqual(bot_(top))
  })
  it('con cubertero el cajón de abajo es más bajo que sin él', () => {
    const sin = gen('cajonero_cubertero_push', { drawer_cutlery: false })
    const lat = sin.pieces.find((p) => p.name === `Lateral izq cajón ${idx}`)
    expect(main('Lateral izq').box.sy).toBeLessThan(lat.box.sy)
  })
  it('cada uno lleva sus guías: mismo ancho, con la holgura elegible (13 mm por defecto) al cuerpo', () => {
    const w = (f) => (f('Lateral der').box.cx + f('Lateral der').box.sx / 2) - (f('Lateral izq').box.cx - f('Lateral izq').box.sx / 2)
    expect(w(cut)).toBeCloseTo(w(main), 1)
    const t = getTemplate('cajonero_cubertero_push')
    const inner = t.defaults.width - 2 * t.defaults.thickness
    expect((inner - w(cut)) / 2).toBeCloseTo(13 + 1, 0) // + 1mm por lado de holgura de montaje
  })
  it('la holgura sigue el selector de 12 mm', () => {
    const m12 = gen('cajonero_cubertero_push', { slide_clearance: 12 })
    const p = (n) => m12.pieces.find((x) => x.name === n)
    const w = (sfx) => (p(`Lateral der cajón ${idx}${sfx}`).box.cx + p(`Lateral der cajón ${idx}${sfx}`).box.sx / 2) - (p(`Lateral izq cajón ${idx}${sfx}`).box.cx - p(`Lateral izq cajón ${idx}${sfx}`).box.sx / 2)
    const t = getTemplate('cajonero_cubertero_push')
    expect((t.defaults.width - 2 * t.defaults.thickness - w(' (cubertero)')) / 2).toBeCloseTo(12 + 1, 0)
  })
  it('las piezas del cubertero están marcadas y las del cajón de abajo no', () => {
    expect(m.pieces.filter((p) => p.tray && p.type !== 'drawer_slide')).toHaveLength(5)
    expect(main('Lateral izq').tray).toBeUndefined()
  })
  it('BOM: el cubertero suma su par de guías telescópicas', () => {
    const t = getTemplate('cajonero_cubertero_push')
    const mod = (pieces) => ({ id: 'm', name: 'x', pieces, structure: t.structure, parameters: t.defaults, transform: { x: 0, y: 0, z: 0 } })
    const guias = (pieces) => JSON.stringify(generateBOM([mod(pieces)])).match(/Guía telescópica[^}]*"qty":(\d+)/)?.[1]
    expect(Number(guias(m.pieces)) - Number(guias(m.pieces.filter((p) => !p.tray)))).toBe(1)
  })
})

describe('cajones: abren al 100% (todos, sin cascada)', () => {
  it('al 100% cada cajón recorre el largo de su guía, el de arriba igual que el de abajo', () => {
    expect(drawerPieceOffset({ depthM: 0.55, idx0: 0, drawerOpen: true, travelM: 0.45 })).toBeCloseTo(0.45)
    expect(drawerPieceOffset({ depthM: 0.55, idx0: 3, drawerOpen: true, travelM: 0.45 })).toBeCloseTo(0.45)
    expect(drawerFullTravel(0.5, 3)).toBeCloseTo(0.45) // sin guía: 90% de la profundidad
  })
  it('Abrir: un cajón a medio abrir se termina de abrir; toggleAllDrawers abre todos y después cierra', () => {
    setActivePinia(createPinia())
    const s = useProjectStore()
    const m = s.addModule('cajonero_4')
    s.setFrontOpen(m.id, 'Frente cajón 2', 0.4)
    s.toggleFront(m.id, 'Frente cajón 2')
    expect(s.openFronts[`${m.id}|Frente cajón 2`]).toBe(true)
    s.toggleAllDrawers(m.id)
    for (let i = 1; i <= 4; i++) expect(s.openFronts[`${m.id}|Frente cajón ${i}`]).toBe(true)
    s.toggleAllDrawers(m.id)
    for (let i = 1; i <= 4; i++) expect(s.openFronts[`${m.id}|Frente cajón ${i}`]).toBeUndefined()
  })
})
