import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { computeBudgetRows } from '../src/engine/Budget.js'
import { useProjectStore } from '../src/stores/project.js'
import { normalizeDefaults } from '../src/stores/catalog.js'

const bom = [
  { category: 'Canto', name: 'Tapacanto 0.45mm', qty: 10 },
  { category: 'Ferretería', name: 'Bisagra cazoleta 35mm', qty: 4, unit: 'unidad' }
]
const boards = [{ material: 'MEL-BLA-18', width: 2750, height: 1830 }]
const cost = (rows, key) => rows.find((r) => r.key === key).cost

describe('precios de la cuenta en el presupuesto', () => {
  it('usa el precio de la cuenta cuando el proyecto no tiene uno propio', () => {
    const account = normalizeDefaults({
      edging_per_m: 1500,
      prices: { boards: { 'MEL-BLA-18': 350000 }, canto: { 'Tapacanto 0.45mm': 2000 }, hardware: { 'Bisagra cazoleta 35mm': 9000 } }
    })
    const rows = computeBudgetRows({ bom, boards, pricing: {}, account })
    expect(cost(rows, 'board:MEL-BLA-18')).toBe(350000)
    expect(cost(rows, 'canto:Tapacanto 0.45mm')).toBe(2000)
    expect(cost(rows, 'hw:Bisagra cazoleta 35mm')).toBe(9000)
    expect(cost(rows, 'edging')).toBe(1500)
  })

  it('el precio puesto en el proyecto gana sobre el de la cuenta', () => {
    const account = normalizeDefaults({ prices: { boards: { 'MEL-BLA-18': 350000 } } })
    const rows = computeBudgetRows({ bom, boards, pricing: { boards: { 'MEL-BLA-18': 400000 } }, account })
    expect(cost(rows, 'board:MEL-BLA-18')).toBe(400000)
  })

  it('sin precios en ningún lado queda en 0', () => {
    const rows = computeBudgetRows({ bom, boards, pricing: {} })
    expect(cost(rows, 'board:MEL-BLA-18')).toBe(0)
  })
})

describe('materiales por defecto de la cuenta en proyectos nuevos', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('copia moneda, margen y placa, y los muebles nuevos salen con tapacanto y fondos', () => {
    const s = useProjectStore()
    const canto = { canto_id: 'pvc-blanco-045', thickness: 0.45, color: '#fff', name: 'PVC Blanco 0.45mm', profile: 'flat' }
    s.applyAccountDefaults(normalizeDefaults({
      currency: 'USD', margin: { mode: 'percent', percent: 80 }, material_id: 'MEL-NEG-18',
      banding_all: canto, back_material_id: 'MDF-CRU-5', back_thickness: 5
    }))
    expect(s.current.config.pricing.currency).toBe('USD')
    expect(s.current.config.pricing.margin.percent).toBe(80)
    const m = s.addModule('base_cajonera_3')
    expect(m.parameters.material_id).toBe('MV-1048') // la genérica vieja pasa a su equivalente de MAVEQ
    expect(m.structure.banding_all).toEqual(canto)
    expect(m.structure.back_thickness).toBe(5)
    expect(m.pieces.some((p) => p.banding_thickness)).toBe(true)
    // la plantilla de la biblioteca no se modifica
    const otro = useProjectStore().addModule('base_cajonera_3')
    expect(otro.structure).not.toBe(m.structure)
  })

  it('las paredes no reciben tapacanto ni fondos', () => {
    const s = useProjectStore()
    s.applyAccountDefaults(normalizeDefaults({ banding_all: { canto_id: 'x', thickness: 1, name: 'x' } }))
    const wall = s.addModule({ id: 'pared', name: 'Pared', isWall: true, defaults: { width: 3000, height: 2600, depth: 150, thickness: 150 }, structure: { single: true } })
    expect(wall.structure.banding_all).toBeUndefined()
  })
})
