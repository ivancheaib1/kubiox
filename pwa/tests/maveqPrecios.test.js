import { describe, it, expect } from 'vitest'
import { computeBudgetRows } from '../src/engine/Budget.js'
import { generateBOM } from '../src/engine/BOM.js'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { normalizeDefaults } from '../src/stores/catalog.js'
import { defaultBoardPrice, cantoTone } from '../src/engine/maveqPrices.js'

const mats = [
  { code: 'MEL-BLA-15', name: 'Melamina Blanca 15mm', thickness_mm: '15.00', type: 'melamina', has_grain: false },
  { code: 'MEL-BLA-18', name: 'Melamina Blanca 18mm', thickness_mm: '18.00', type: 'melamina', has_grain: false },
  { code: 'MEL-ROB-18', name: 'Melamina Roble Natural 18mm', thickness_mm: '18.00', type: 'melamina', has_grain: true },
  { code: 'CUSTOM-NOGAL-15', name: 'Nogal 15mm', thickness_mm: 15, type: 'melamina', has_grain: false },
  { code: 'MEL-NEG-18', name: 'Melamina Negra 18mm', thickness_mm: '18.00', type: 'melamina', has_grain: false },
  { code: 'MDF-CRU-18', name: 'MDF Crudo 18mm', thickness_mm: '18.00', type: 'mdf', has_grain: false }
]
const cost = (rows, key) => rows.find((r) => r.key === key)?.cost

describe('precios de MAVEQ precargados', () => {
  it('placas blanco / maderado de 15 y 18 mm', () => {
    const byCode = Object.fromEntries(mats.map((m) => [m.code, m]))
    expect(defaultBoardPrice('MEL-BLA-15', byCode['MEL-BLA-15'])).toBe(279000)
    expect(defaultBoardPrice('MEL-BLA-18', byCode['MEL-BLA-18'])).toBe(310000)
    expect(defaultBoardPrice('MEL-ROB-18', byCode['MEL-ROB-18'])).toBe(445000)
    expect(defaultBoardPrice('CUSTOM-NOGAL-15', byCode['CUSTOM-NOGAL-15'])).toBe(390000)
    expect(defaultBoardPrice('MV-1002', { name: 'MDP Blanco Tx 18mm (Berneck) · MAVEQ 1002', thickness_mm: 18 })).toBe(310000)
    expect(defaultBoardPrice('MEL-NEG-18', byCode['MEL-NEG-18'])).toBeNull()
    expect(defaultBoardPrice('MDF-CRU-18', byCode['MDF-CRU-18'])).toBeNull() // MDF grueso: no es la tabla de MDP
    expect(defaultBoardPrice('MDF-CRU-3', { name: 'MDF Crudo 3mm (fondos)', thickness_mm: '3.00', type: 'mdf' })).toBe(77000)
    expect(defaultBoardPrice('MDF-BLA-3', { name: 'MDF Blanco 3mm (fondos)', thickness_mm: '3.00', type: 'mdf' })).toBe(125000)
    expect(defaultBoardPrice('MV-1009', { name: 'HDF Natural 6mm (Berneck) · MAVEQ 1009', thickness_mm: 6, type: 'mdf' })).toBe(124000)
    expect(defaultBoardPrice('MV-1031', { name: 'MDP Blanco 25mm (Egger) · MAVEQ 1031', thickness_mm: 25 })).toBe(430000)
    expect(defaultBoardPrice('X', { name: 'MDP Negro Tx 25mm', thickness_mm: 25 })).toBe(519000)
    expect(defaultBoardPrice('X', { name: 'MDP Italian Noce Tx 25mm', thickness_mm: 25 })).toBe(595000)
  })

  it('tono del tapacanto por nombre o color', () => {
    expect(cantoTone('PVC Blanco 0.45mm', '#f5f5f0')).toBe('blanco')
    expect(cantoTone('PVC Roble 0.45mm', '#c8a165')).toBe('maderado')
    expect(cantoTone('Mi canto', '#8b5e3c')).toBe('maderado')
    expect(cantoTone('PVC Negro 1mm', '#1a1a1a')).toBe('negro')
    expect(cantoTone('PVC Verde Lima 1mm', '#84cc16')).toBeNull()
  })

  it('el presupuesto usa los precios de MAVEQ si no hay otro', () => {
    const bom = [
      { category: 'Canto', name: 'Tapacanto blanco 0.45mm', tone: 'blanco', thickness: 0.45, qty: 10 },
      { category: 'Canto', name: 'Tapacanto maderado 0.45mm', tone: 'maderado', thickness: 0.45, qty: 4 },
      { category: 'Canto', name: 'Tapacanto negro 1mm', tone: 'negro', thickness: 1, qty: 3 },
      { category: 'Canto', name: 'Tapacanto maderado 2mm', tone: 'maderado', thickness: 2, qty: 2 }
    ]
    const boards = [{ material: 'MEL-BLA-18', width: 2750, height: 1830 }, { material: 'MEL-ROB-18', width: 2750, height: 1830 }]
    const rows = computeBudgetRows({ bom, boards, pricing: {}, catalogMaterials: mats, account: normalizeDefaults({}) })
    expect(cost(rows, 'board:MEL-BLA-18')).toBe(310000)
    expect(cost(rows, 'board:MEL-ROB-18')).toBe(445000)
    expect(cost(rows, 'canto:Tapacanto blanco 0.45mm')).toBe(900)
    expect(cost(rows, 'canto:Tapacanto maderado 0.45mm')).toBe(2500)
    expect(cost(rows, 'canto:Tapacanto negro 1mm')).toBe(3500)
    expect(cost(rows, 'canto:Tapacanto maderado 2mm')).toBe(5000)
    // canteado por espesor: 0.45 → 14 m a 2000, 1mm → 3 m a 2600, 2mm → 2 m a 3000
    expect(rows.find((r) => r.key === 'edging')).toMatchObject({ qty: 14, cost: 2000 })
    expect(rows.find((r) => r.key === 'edging:1')).toMatchObject({ qty: 3, cost: 2600 })
    expect(rows.find((r) => r.key === 'edging:2')).toMatchObject({ qty: 2, cost: 3000 })
  })

  it('el precio de la cuenta sigue ganando', () => {
    const bom = [{ category: 'Canto', name: 'Tapacanto blanco 0.45mm', tone: 'blanco', thickness: 0.45, qty: 10 }]
    const account = normalizeDefaults({ edging_per_m: 1800, prices: { boards: { 'MEL-BLA-18': 300000 }, canto: { 'Tapacanto blanco 0.45mm': 1000 } } })
    const rows = computeBudgetRows({ bom, boards: [{ material: 'MEL-BLA-18', width: 2750, height: 1830 }], pricing: {}, catalogMaterials: mats, account })
    expect(cost(rows, 'board:MEL-BLA-18')).toBe(300000)
    expect(cost(rows, 'canto:Tapacanto blanco 0.45mm')).toBe(1000)
    expect(cost(rows, 'edging')).toBe(1800)
  })

  it('materiales: el tapacanto 0.45mm blanco y el maderado salen en filas separadas', () => {
    const P = { width: 600, height: 720, depth: 560, thickness: 18 }
    const mod = (canto) => {
      const structure = { back: 'none', shelves: 1, compartment: { type: 'open', count: 0 }, banding_all: canto }
      return { id: canto.name, parameters: { ...P }, structure, ...generateModule({ structure }, P, DEFAULT_CLEARANCES) }
    }
    const blanco = mod({ thickness: 0.45, color: '#f5f5f0', name: 'PVC Blanco 0.45mm', profile: 'flat' })
    const roble = mod({ thickness: 0.45, color: '#c8a165', name: 'PVC Roble 0.45mm', profile: 'flat' })
    const cantos = generateBOM([blanco, roble]).filter((r) => r.category === 'Canto')
    expect(cantos.map((r) => r.name).sort()).toEqual(['Tapacanto blanco 0.45mm', 'Tapacanto maderado 0.45mm'])
    expect(cantos.every((r) => r.qty > 0)).toBe(true)
  })
})
