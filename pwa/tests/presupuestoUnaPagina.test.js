import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'
import { optimizeCutting } from '../src/engine/CutOptimizer.js'
import { computeBudgetRows, budgetTotals } from '../src/engine/Budget.js'
import { buildProjectPDF, quoteItems } from '../src/exporters/PDFExporter.js'

function mod(id, tid, name) {
  const t = getTemplate(tid)
  const structure = { ...t.structure }
  return { id, name: name || t.name, parameters: { ...t.defaults }, structure, ...generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES) }
}
const profile = { businessName: 'Carpintería Ivan', phone: '0981 123456', address: 'Asunción', website: '', logoDataUrl: null }
const client = { name: 'Juan Pérez', phone: '0991 555000' }

function build(modules) {
  const bom = generateBOM(modules)
  const cut = optimizeCutting(bom)
  const pricing = { currency: 'Gs', boards: { 'MEL-BLA-18': 350000 }, margin: { mode: 'factor', factor: 2.5 } }
  const budgetRows = computeBudgetRows({ bom, boards: cut.boards, pricing })
  return { bom, cut, budgetRows }
}

describe('presupuesto cliente en una página (sin materiales)', () => {
  it('agrupa muebles iguales y no cotiza paredes', () => {
    const items = quoteItems([mod('a', 'base_2_puertas'), mod('b', 'base_2_puertas'), mod('c', 'cajonero_3'), { id: 'w', isWall: true, name: 'Pared', parameters: {} }])
    expect(items).toHaveLength(2)
    expect(items.find((i) => i.name === getTemplate('base_2_puertas').name).qty).toBe(2)
  })

  it('una sola página, con los muebles y el total, sin placas/cantos/ferretería', () => {
    const modules = [mod('a', 'base_2_puertas'), mod('c', 'cajonero_3')]
    const { bom, cut, budgetRows } = build(modules)
    const doc = buildProjectPDF({ projectName: 'Cocina', bom, cut, modules, sections: { quote: true }, budgetRows, currency: 'Gs', profile, client })
    expect(doc.getNumberOfPages()).toBe(1)
    const pdf = doc.output()
    expect(pdf).toContain('Presupuesto')
    expect(pdf).toContain('PRECIO TOTAL')
    expect(pdf).toContain(Math.round(budgetTotals(budgetRows).saleTotal).toLocaleString('es-PY'))
    expect(pdf).toContain('Cajonero 3 cajones')
    expect(pdf).not.toMatch(/Placa MEL|Tornillo|Bisagra|Servicio de canteado/)
  })

  it('con muchos muebles sigue entrando en una página', () => {
    const modules = Array.from({ length: 24 }, (_, i) => mod(`m${i}`, 'base_2_puertas', `Mueble ${i + 1}`))
    const { bom, cut, budgetRows } = build(modules)
    const doc = buildProjectPDF({ projectName: 'Casa', bom, cut, modules, sections: { quote: true }, budgetRows, currency: 'Gs', profile, client, notes: 'Entrega en 20 días.' })
    expect(doc.getNumberOfPages()).toBe(1)
  })
})

describe('presupuesto de una página con piezas que no son mueble', () => {
  it('lista también las piezas dibujadas con su medida y cantidad', () => {
    const extra = [
      { name: 'Repisa flotante', dimensions: { width: 900, height: 250, depth: 18 } },
      { name: 'Repisa flotante', dimensions: { width: 900, height: 250, depth: 18 } }
    ]
    const items = quoteItems([mod('a', 'base_2_puertas')], extra)
    expect(items.find((i) => i.name === 'Repisa flotante')).toEqual({ name: 'Repisa flotante', dims: '900 × 250 × 18', qty: 2 })
  })
})
