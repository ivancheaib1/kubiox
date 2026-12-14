import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { DEFAULT_CLEARANCES, occupiedBackDepth, backBoard } from '../src/engine/AssemblyRules.js'

const P = { width: 800, height: 720, depth: 560, thickness: 18 }
const gen = (structure) => generateModule({ structure: { shelves: 1, ...structure } }, P, DEFAULT_CLEARANCES)
const back = (m) => m.pieces.find((p) => p.type === 'back')

describe('placa del fondo del mueble', () => {
  it('por defecto MDF blanco de 3mm', () => {
    const b = back(gen({ back: 'inside' }))
    expect(b.material_id).toBe('MDF-BLA-3')
    expect(b.dimensions.depth).toBe(3)
    expect(backBoard({})).toEqual({ material: 'MDF-BLA-3', thickness: 3 })
  })

  it('con placa elegida usa su material y espesor, y los estantes empiezan detrás', () => {
    const m = gen({ back: 'inside', back_material_id: 'MEL-BLA-15', back_thickness: 15 })
    expect(back(m).material_id).toBe('MEL-BLA-15')
    expect(back(m).dimensions.depth).toBe(15)
    expect(back(m).box.cz).toBeCloseTo(7.5)
    const shelf = m.pieces.find((p) => p.type === 'shelf')
    expect(shelf.box.cz - shelf.box.sz / 2).toBeCloseTo(15)
  })

  it('ranurado con fondo grueso: ranura del ancho de la placa y fondo útil más corto', () => {
    const m = gen({ back: 'grooved', back_material_id: 'MDF-CRU-5', back_thickness: 5.5 })
    const lat = m.pieces.find((p) => p.name === 'Lateral izquierdo')
    expect(lat.machining.find((g) => g.type === 'groove').width).toBe(5.5)
    expect(occupiedBackDepth('grooved', 18, 0, 5.5)).toBeCloseTo(20.5)
    expect(occupiedBackDepth('grooved', 18, 0)).toBe(18) // 3mm: sin cambios
  })

  it('el fondo del cajón por defecto es la placa del mueble, no la del fondo', () => {
    const m = gen({ back: 'inside', back_material_id: 'MDF-CRU-5', back_thickness: 5.5, compartment: { type: 'drawers', count: 2 }, drawer_bottom: 'inside' })
    const f = m.pieces.find((p) => p.name === 'Fondo cajón 1')
    expect(f.material_id).toBe('MEL-BLA-18')
    expect(f.dimensions.height).toBe(18)
  })
})
