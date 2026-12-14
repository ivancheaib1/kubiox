import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'
import { optimizeCutting } from '../src/engine/CutOptimizer.js'
import { assemblyPlan, cutNumbers, placeLabels, drawerSpans, railSpans, isoView, placeIsoLabels, backPanels } from '../src/engine/Assembly.js'
import { buildProjectPDF } from '../src/exporters/PDFExporter.js'

function mod(id, name) {
  const t = getTemplate(id)
  return { id, name, parameters: { ...t.defaults }, structure: t.structure, ...generateModule({ structure: t.structure }, { ...t.defaults }, DEFAULT_CLEARANCES) }
}

describe('plano de ensamblaje', () => {
  it('numera cada pieza con el número de su fila de corte (el de su etiqueta)', () => {
    const m = mod('base_2_puertas', 'Bajo mesada')
    const bom = generateBOM([m])
    const plan = assemblyPlan(m, cutNumbers(bom))
    const cutRows = bom.filter((r) => r.category === 'Corte')
    // La tabla del mueble trae todas las filas de corte con la misma cantidad que el BOM.
    expect(plan.parts.map((p) => `P-${String(p.num).padStart(3, '0')}`)).toEqual(cutRows.map((r) => r.code))
    expect(plan.parts.map((p) => p.qty)).toEqual(cutRows.map((r) => r.qty))
  })

  it('separa la estructura de las puertas: cada número va en la vista donde se ve la pieza', () => {
    const m = mod('base_2_puertas', 'Bajo mesada')
    const plan = assemblyPlan(m, cutNumbers(generateBOM([m])))
    expect(plan.views.map((v) => v.title)).toEqual(['Estructura (sin puertas ni frentes)', 'Frente (puertas y frentes)'])
    const [structure, front] = plan.views
    expect(structure.rects.some((r) => r.type === 'door')).toBe(false)
    expect(front.rects.filter((r) => r.label).every((r) => r.type === 'door' || r.type === 'drawer_front')).toBe(true)
    expect(structure.width).toBe(front.width)
  })

  it('un mueble sin puertas tiene una sola vista', () => {
    const m = mod('base_2_puertas', 'Abierto')
    m.pieces = m.pieces.filter((p) => p.type !== 'door' && p.type !== 'handle')
    const plan = assemblyPlan(m, cutNumbers(generateBOM([m])))
    expect(plan.views.map((v) => v.title)).toEqual(['Vista frontal'])
  })

  it('las piezas marcadas "No pedir" quedan sin número', () => {
    const m = mod('base_2_puertas', 'Bajo mesada')
    const bom = generateBOM([m])
    const numbers = cutNumbers(bom.filter((r) => r.code !== 'P-001'))
    const plan = assemblyPlan(m, numbers)
    expect(plan.parts.some((p) => p.num === 1)).toBe(false)
  })
})

describe('placeLabels', () => {
  const view = (rects) => ({ width: 100, height: 100, rects })
  it('pone el número en la parte visible, no debajo de la pieza de adelante', () => {
    const { placed } = placeLabels(view([
      { x: 0, y: 0, w: 100, h: 100, label: '1' },
      { x: 0, y: 0, w: 60, h: 100, label: '2' } // tapa la mitad izquierda de la 1
    ]))
    const one = placed.find((p) => p.label === '1')
    expect(one.x).toBeGreaterThan(60)
  })
  it('una pieza totalmente tapada se informa como oculta', () => {
    const { placed, hidden } = placeLabels(view([
      { x: 10, y: 10, w: 20, h: 20, label: '5' },
      { x: 0, y: 0, w: 100, h: 100, label: '1' }
    ]))
    expect(placed.map((p) => p.label)).toEqual(['1'])
    expect(hidden).toEqual(['5'])
  })
  it('se corre de las líneas guía si tiene lugar', () => {
    const v = view([{ x: 0, y: 0, w: 100, h: 100, label: '1' }])
    const centro = placeLabels(v).placed[0]
    expect(centro.y).toBe(50)
    const p = placeLabels(v, 0, 9, { avoidY: [50], avoidDist: 10 }).placed[0]
    expect(Math.abs(p.y - 50)).toBeGreaterThanOrEqual(10)
  })
  it('no encima dos números si hay lugar', () => {
    const { placed } = placeLabels(view([
      { x: 0, y: 0, w: 100, h: 100, label: '1' },
      { x: 40, y: 40, w: 20, h: 20, label: '2' }
    ]), 15)
    const [a, b] = placed
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(15)
  })
})

describe('PDF de ensamblaje', () => {
  it('un bloque por mueble, con su nombre, y no aparece si no se pide', () => {
    const mods = [mod('base_2_puertas', 'Bajo mesada'), mod('cajonero_3', 'Cajonero')]
    const bom = generateBOM(mods)
    const cut = optimizeCutting(bom)
    const doc = buildProjectPDF({ projectName: 'Cocina', bom, cut, modules: mods, sections: { assembly: true } })
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1)
    const pdf = doc.output()
    expect(pdf).toContain('Ensamblaje')
    expect(pdf).toContain('Bajo mesada')
    expect(pdf).toContain('Cajonero')
    const only = buildProjectPDF({ projectName: 'Cocina', bom, cut, modules: mods, sections: { cutlist: true } })
    expect(only.output()).not.toContain('Ensamblaje')
  })
})

describe('PDF de ensamblaje compacto', () => {
  it('varios muebles chicos comparten hoja (menos hojas que muebles)', () => {
    const mods = ['placard_2_puertas_bat', 'base_2_puertas', 'alto_2_puertas', 'biblioteca_modulo', 'cajonero_3', 'escritorio_cajonera']
      .map((id) => mod(id, id))
    const bom = generateBOM(mods)
    const doc = buildProjectPDF({ projectName: 'X', bom, cut: optimizeCutting(bom), modules: mods, sections: { assembly: true } })
    expect(doc.getNumberOfPages()).toBeLessThan(mods.length)
    const pdf = doc.output()
    for (const m of mods) expect(pdf).toContain(m.name)
  })
})

describe('líneas guía de los cajones', () => {
  it('dónde empieza y termina cada caja, desde abajo del lateral, de abajo hacia arriba', () => {
    const t = getTemplate('cajonero_3')
    const structure = { ...t.structure, drawer_cutlery: true }
    const m = { parameters: { ...t.defaults }, structure, ...generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES) }
    const spans = drawerSpans(m.pieces)
    expect(spans.map((s) => s.label)).toEqual(['Cajón 1', 'Cajón 2', 'Cajón 3', 'Cubertero (cajón 3)'])
    for (let i = 1; i < spans.length; i++) expect(spans[i].y0).toBeGreaterThan(spans[i - 1].y1)
    expect(spans[0].y0).toBeCloseTo(m.parameters.thickness + 18, 5) // 18mm sobre la cara de arriba de la base
    expect(spans.every((s) => Math.abs(s.height - (s.y1 - s.y0)) < 0.11)).toBe(true)
    expect(assemblyPlan(m, cutNumbers(generateBOM([m]))).drawers).toEqual(spans)
  })
  it('un mueble sin cajones no tiene guías', () => {
    const m = mod('placard_2_puertas_bat', 'Placard')
    expect(drawerSpans(m.pieces)).toEqual([])
  })
})

describe('vista 3D', () => {
  const box = (cx, cy, cz, sx, sy, sz) => ({ sx, sy, sz, cx, cy, cz })
  it('dibuja primero lo de atrás: el fondo antes que el estante que tiene delante', () => {
    const v = isoView([
      { piece: { type: 'shelf', box: box(300, 300, 280, 564, 18, 500) }, label: '2' },
      { piece: { type: 'back', box: box(300, 360, 10, 600, 720, 3) }, label: '1' }
    ])
    expect(v.polys.map((p) => p.label)).toEqual(['1', '2'])
  })
  it('lo de arriba se dibuja después de lo de abajo cuando se pisan (se ve desde arriba)', () => {
    const v = isoView([
      { piece: { type: 'panel', box: box(300, 709, 250, 600, 18, 500) }, label: 'tapa' },
      { piece: { type: 'panel', box: box(300, 9, 250, 600, 18, 500) }, label: 'base' }
    ])
    expect(v.polys.map((p) => p.label)).toEqual(['base', 'tapa'])
  })
  it('una pieza encerrada detrás de otra queda como oculta', () => {
    const v = isoView([
      { piece: { type: 'panel', box: box(300, 300, 250, 100, 100, 100) }, label: '9' },
      { piece: { type: 'panel', box: box(300, 300, 450, 1000, 1000, 100) }, label: '1' }
    ])
    const { placed, hidden } = placeIsoLabels(v)
    expect(placed.map((p) => p.label)).toEqual(['1'])
    expect(hidden).toEqual(['9'])
  })
  it('el plan de un mueble trae su vista 3D con las piezas numeradas', () => {
    const m = mod('base_2_puertas', 'Bajo mesada')
    const plan = assemblyPlan(m, cutNumbers(generateBOM([m])))
    expect(plan.iso.polys.length).toBeGreaterThan(3)
    expect(plan.iso.polys.some((p) => p.type === 'door')).toBe(false) // sin puertas: se ve el interior
  })
})

describe('líneas guía de los travesaños', () => {
  it('dónde empieza y termina cada travesaño, y a cuánto de la base arranca el cajón de abajo', () => {
    const t = getTemplate('cajonero_3')
    const structure = { ...t.structure, drawer_bevel: true, drawer_first_gap: 36 }
    const m = { parameters: { ...t.defaults }, structure, ...generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES) }
    const plan = assemblyPlan(m, cutNumbers(generateBOM([m])))
    expect(plan.rails.map((r) => r.label)).toEqual(['Travesaño (entre cajón 1 y 2)', 'Travesaño (entre cajón 2 y 3)'])
    const d = plan.drawers
    plan.rails.forEach((r, i) => {
      expect(r.y0).toBeGreaterThan(d[i].y1) // entre la caja de abajo...
      expect(r.y1).toBeLessThan(d[i + 1].y0) // ...y la de arriba
      expect(r.height).toBeCloseTo(r.y1 - r.y0, 1)
    })
    expect(plan.baseTop).toBe(m.parameters.thickness)
    expect(d[0].y0 - plan.baseTop).toBeCloseTo(36, 5)
  })
  it('sin corte a 45° no hay travesaños', () => {
    expect(railSpans(mod('cajonero_3', 'C').pieces)).toEqual([])
  })
  it('el PDF lleva la tabla de cajones y travesaños', () => {
    const t = getTemplate('cajonero_3')
    const structure = { ...t.structure, drawer_bevel: true, drawer_first_gap: 18 }
    const m = { name: 'Cajonero', parameters: { ...t.defaults }, structure, ...generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES) }
    const bom = generateBOM([m])
    const pdf = buildProjectPDF({ projectName: 'X', bom, cut: optimizeCutting(bom), modules: [m], sections: { assembly: true } }).output()
    expect(pdf).toContain('Cajones y travesa')
    expect(pdf).toContain('Medidas desde la cara de arriba de la base')
  })
})

describe('vista 3D: orden de dibujo en un mueble real', () => {
  // Si A queda del lado del observador (x, y o z mayores) en un eje que las separa y
  // sus siluetas se pisan, A tiene que dibujarse DESPUÉS que B.
  function checkOrder(m) {
    const plan = assemblyPlan(m, cutNumbers(generateBOM([m])))
    const polys = plan.iso.polys
    const pieces = m.pieces.filter((p) => p.box && !['door', 'drawer_front', 'handle', 'groove'].includes(p.type))
    expect(polys.length).toBe(pieces.length)
    return plan
  }
  it('los laterales de las cajas quedan detrás del lateral derecho del mueble', () => {
    const t = getTemplate('cajonero_4')
    const structure = { ...t.structure, drawer_bevel: true, drawer_bevel_gap: 25, drawer_first_gap: 36, front: { mount: 'outside', overlay: 'flush' } }
    const m = { parameters: { ...t.defaults }, structure, ...generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES) }
    const plan = checkOrder(m)
    const order = plan.iso.polys.map((p) => p.label)
    const bom = generateBOM([m])
    const num = (name) => String(bom.find((r) => r.category === 'Corte' && r.name.includes(name)).code.slice(2) * 1)
    const lateral = order.lastIndexOf(num('Lateral izquierdo'))
    // Ningún lateral de caja de cajón se dibuja después del lateral derecho del mueble.
    const boxSides = bom.filter((r) => r.category === 'Corte' && r.name.startsWith('Lateral izq') && r.name.includes('cajón')).map((r) => String(r.code.slice(2) * 1))
    expect(boxSides.length).toBeGreaterThan(0)
    for (const n of boxSides) expect(order.lastIndexOf(n)).toBeLessThan(lateral)
  })
})

describe('fondos del mueble y de los cajones', () => {
  const build = (id, patch) => {
    const t = getTemplate(id)
    const structure = { ...t.structure, ...patch }
    return { name: id, parameters: { ...t.defaults }, structure, ...generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES) }
  }
  const dimsOf = (p) => [p.dimensions.width, p.dimensions.height, p.dimensions.depth].sort((a, b) => b - a).map((v) => Math.round(v * 10) / 10).join('×')

  for (const [mode, mount, word] of [['grooved', 'Embutido (ranura)', 'Ranura'], ['inside', 'Por dentro', 'interior'], ['outside', 'Por fuera (clavado)', 'exterior']]) {
    it(`fondo del mueble ${mode}: su medida real, montaje y detalle`, () => {
      const m = build('cajonero_3', { back: mode })
      const row = backPanels(m).find((b) => b.label === 'Fondo del mueble')
      expect(row.dims).toBe(dimsOf(m.pieces.find((p) => p.name === 'Fondo')))
      expect(row.mount).toBe(mount)
      expect(row.detail).toContain(word)
    })
    it(`fondos de cajón ${mode}: una fila con la cantidad y su montaje`, () => {
      const m = build('cajonero_3', { drawer_bottom: mode })
      const rows = backPanels(m).filter((b) => b.label === 'Fondo de cajón')
      const pieces = m.pieces.filter((p) => /^Fondo cajón/.test(p.name))
      expect(rows.reduce((t, r) => t + r.qty, 0)).toBe(pieces.length)
      for (const r of rows) {
        expect(pieces.some((p) => dimsOf(p) === r.dims)).toBe(true)
        expect(r.mount).toBe(mount)
        expect(r.detail).toContain(word)
      }
    })
  }

  it('el cubertero tiene su propia fila', () => {
    const rows = backPanels(build('cajonero_3', { drawer_cutlery: true }))
    expect(rows.some((r) => r.label === 'Fondo del cubertero' && r.qty === 1)).toBe(true)
  })

  it('ranurado: la ranura es la misma que mecaniza el motor', () => {
    const m = build('cajonero_3', { back: 'grooved', drawer_bottom_material_id: 'MDF-BLA-3', drawer_bottom_thickness: 3 })
    const g = m.pieces.find((p) => p.name === 'Lateral izquierdo').machining.find((x) => x.type === 'groove')
    expect(backPanels(m)[0].detail).toContain(`a ${g.from_edge}mm del canto trasero`)
    const dg = m.pieces.find((p) => /^Lateral izq cajón/.test(p.name)).machining.find((x) => x.type === 'groove')
    expect(backPanels(m).find((b) => b.label === 'Fondo de cajón').detail).toContain(`a ${dg.from_edge}mm del borde de abajo`)
  })

  it('sin fondo ni cajones no hay filas; el PDF lleva la tabla cuando hay', () => {
    expect(backPanels(build('escritorio_simple', {}))).toEqual([])
    const m = build('cajonero_3', { back: 'inside' })
    const bom = generateBOM([m])
    const pdf = buildProjectPDF({ projectName: 'X', bom, cut: optimizeCutting(bom), modules: [m], sections: { assembly: true } }).output()
    expect(pdf).toContain('Fondos')
    expect(pdf).toContain('Por dentro')
  })
})
