import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'
import { optimizeCutting } from '../src/engine/CutOptimizer.js'
import { computeBudgetRows, budgetTotals, marginMultiplier } from '../src/engine/Budget.js'

function makeModule(tid) {
  const t = getTemplate(tid)
  return {
    id: tid,
    parameters: { ...t.defaults },
    structure: t.structure,
    ...generateModule(t, { ...t.defaults }, DEFAULT_CLEARANCES)
  }
}

describe('marginMultiplier', () => {
  it('modo factor: usa el factor directo', () => {
    expect(marginMultiplier({ mode: 'factor', factor: 2.5 })).toBe(2.5)
  })
  it('modo percent: 100% => ×2', () => {
    expect(marginMultiplier({ mode: 'percent', percent: 100 })).toBe(2)
  })
  it('sin margen: no rompe, cae a ×1', () => {
    expect(marginMultiplier()).toBe(1)
  })
})

describe('computeBudgetRows', () => {
  const mod = makeModule('base_2_puertas')
  const bom = generateBOM([mod])
  const cut = optimizeCutting(bom, {})
  const materialsCat = [{ code: 'MEL-BLA-18', price: 350000 }]

  it('genera una fila por placa usada, con venta = costo × margen', () => {
    const rows = computeBudgetRows({
      bom, boards: cut.boards, pricing: { margin: { mode: 'factor', factor: 2 } },
      catalogMaterials: materialsCat
    })
    const boardRow = rows.find((r) => r.key.startsWith('board:'))
    expect(boardRow.cost).toBe(350000)
    expect(boardRow.sale).toBe(700000)
  })

  it('precio de venta manual (sale override) pisa el cálculo automático', () => {
    const rows = computeBudgetRows({
      bom, boards: cut.boards,
      pricing: { margin: { mode: 'factor', factor: 2 }, sale: { 'board:MEL-BLA-18': 999999 } },
      catalogMaterials: materialsCat
    })
    const boardRow = rows.find((r) => r.key === 'board:MEL-BLA-18')
    expect(boardRow.sale).toBe(999999)
    expect(boardRow.autoSale).toBe(700000) // el automático se conserva aparte, no se pierde
  })

  it('incluye ferretería (bisagras/tirador) como filas propias', () => {
    const rows = computeBudgetRows({ bom, boards: cut.boards, pricing: {} })
    expect(rows.find((r) => r.label.includes('Bisagra'))).toBeTruthy()
  })

  it('budgetTotals suma costo y venta de todas las filas por cantidad', () => {
    const rows = computeBudgetRows({ bom, boards: cut.boards, pricing: { margin: { mode: 'factor', factor: 1 } }, catalogMaterials: materialsCat })
    const { costTotal, saleTotal } = budgetTotals(rows)
    expect(costTotal).toBeGreaterThan(0)
    expect(saleTotal).toBe(costTotal) // margen ×1 => venta = costo
  })
})
