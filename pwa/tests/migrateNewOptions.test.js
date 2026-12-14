import { describe, it, expect } from 'vitest'
import { migrateModule } from '../src/engine/migrate.js'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'
import { optimizeCutting } from '../src/engine/CutOptimizer.js'
import { buildProjectPDF } from '../src/exporters/PDFExporter.js'

// Módulos tal como quedaron guardados antes de estas opciones: sin drawer_bevel,
// drawer_box_gap, drawer_first_gap, drawer_bevel_gap, faja_setback ni leg_inset,
// y con piezas viejas grabadas.
const oldCajonero = () => ({
  id: 'm1', name: 'Cajonero viejo',
  parameters: { width: 600, height: 720, depth: 500, thickness: 18 },
  structure: { back: 'grooved', shelves: 0, compartment: { type: 'drawers', count: 3 } },
  pieces: [{ name: 'pieza vieja', type: 'panel', dimensions: { width: 1, height: 1, depth: 1 }, box: { sx: 1, sy: 1, sz: 1, cx: 0, cy: 0, cz: 0 } }]
})
const oldDesk = () => ({
  id: 'm2', name: 'Escritorio viejo',
  parameters: { width: 1400, height: 750, depth: 600, thickness: 18 },
  structure: { back: 'none', shelves: 0, desk: true, faja: 0.4, top_mount: 'outside', compartment: { type: 'open', count: 0 }, pedestal: { side: 'left', drawers: 3, width: 400 } },
  pieces: []
})

describe('proyectos guardados antes de las opciones nuevas', () => {
  it('se abren igual que siempre (mismas piezas que el motor sin opciones)', () => {
    for (const m of [oldCajonero(), oldDesk()]) {
      const structure = JSON.parse(JSON.stringify(m.structure))
      expect(migrateModule(m, DEFAULT_CLEARANCES)).toBe(true)
      // Guardado antes de que los frentes fueran exteriores por defecto: queda embutido, como estaba.
      // El fondo de 3 mm pasa a ir por fuera (clavado) y el de los cajones a la placa del mueble, por dentro.
      const back = structure.back === 'grooved' ? 'outside' : structure.back
      const expected = generateModule({ structure: { ...structure, back, front: { mount: 'inside', ...(structure.front || {}) }, drawer_bottom: 'inside', drawer_box_fit: 0, drawer_rail_top_lap: 5, drawer_first_gap: 'auto' } }, m.parameters, DEFAULT_CLEARANCES).pieces
      const strip = (ps) => ps.map((p) => ({ name: p.name, box: p.box, dimensions: p.dimensions }))
      expect(strip(m.pieces)).toEqual(strip(expected))
      expect(m.pieces.some((p) => p.name === 'Travesaño cajón 1')).toBe(false)
    }
  })

  it('después de abrirlos se les pueden activar las opciones nuevas', () => {
    const c = oldCajonero()
    migrateModule(c, DEFAULT_CLEARANCES)
    Object.assign(c.structure, { drawer_bevel: true, drawer_bevel_gap: 25, drawer_first_gap: 36 })
    migrateModule(c, DEFAULT_CLEARANCES)
    expect(c.pieces.filter((p) => p.edge_bevel).length).toBe(3)
    expect(c.pieces.filter((p) => p.name.startsWith('Travesaño')).length).toBe(2)

    const d = oldDesk()
    migrateModule(d, DEFAULT_CLEARANCES)
    Object.assign(d.structure, { leg_inset: 30, faja_setback: 50 })
    migrateModule(d, DEFAULT_CLEARANCES)
    const lat = d.pieces.find((p) => p.name === 'Lateral izquierdo')
    expect(lat.box.cx - lat.box.sx / 2).toBeCloseTo(30, 5)

    // y exportan el ensamblaje con guías y vista 3D
    const bom = generateBOM([c, d])
    const pdf = buildProjectPDF({ projectName: 'Viejo', bom, cut: optimizeCutting(bom), modules: [c, d], sections: { assembly: true, labels: true } }).output()
    expect(pdf).toContain('Ensamblaje')
    expect(pdf).toContain('Vista 3D')
  })
})

describe('fondos por fuera y cajones con la placa del mueble (backs_v3)', () => {
  it('fondo de 3 mm ranurado → por fuera; cajón con fondo de 3 mm → placa del mueble por dentro', () => {
    const m = oldCajonero()
    m.structure.drawer_bottom = 'grooved'
    m.structure.drawer_bottom_material_id = 'MDF-BLA-3'
    m.structure.drawer_bottom_thickness = 3
    m.structure.backs_v2 = true
    m.structure.drawers_v2 = true
    migrateModule(m, DEFAULT_CLEARANCES)
    expect(m.structure.back).toBe('outside')
    expect(m.structure.drawer_bottom).toBe('inside')
    const bottom = m.pieces.find((p) => p.name === 'Fondo cajón 1')
    expect(bottom.dimensions.height).toBe(18)
    const back = m.pieces.find((p) => p.type === 'back')
    // por fuera: del tamaño exterior del mueble
    expect(back.dimensions.width).toBe(600)
  })
  it('un fondo grueso (15 mm) elegido a mano no se toca', () => {
    const m = oldCajonero()
    Object.assign(m.structure, { backs_v2: true, back_material_id: 'MEL-BLA-15', back_thickness: 15 })
    migrateModule(m, DEFAULT_CLEARANCES)
    expect(m.structure.back).toBe('grooved')
  })
})
