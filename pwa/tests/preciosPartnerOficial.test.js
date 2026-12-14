// Cuenta de un país con partner oficial (MAVEQ en Paraguay): el presupuesto usa SOLO
// la lista del partner y el editor ofrece solo lo que tiene precio.
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { computeBudgetRows } from '../src/engine/Budget.js'
import { normalizeDefaults, useCatalogStore } from '../src/stores/catalog.js'

const lock = { partner_id: 'p1', name: 'MAVEQ S.A.', country: 'PY', country_name: 'Paraguay', hardware_codes: ['BIS-CAZ-35'] }
const account = normalizeDefaults({
  price_source: lock,
  edging_by_thickness: { '0.45': 2000 },
  prices: {
    boards: { 'MV-1002': 310000 },
    canto: { 'Tapacanto blanco 0.45mm': 900, 'Tapacanto 1mm': 4500 },
    hardware: { 'Bisagra cazoleta 35mm': 8000 }
  }
})
const bom = [
  { category: 'Canto', name: 'Tapacanto blanco 0.45mm', thickness: 0.45, tone: 'blanco', qty: 10 },
  { category: 'Canto', name: 'Tapacanto maderado 1mm', thickness: 1, tone: 'maderado', qty: 5 },
  { category: 'Ferretería', name: 'Bisagra cazoleta 35mm', qty: 4, unit: 'unidad' },
  { category: 'Ferretería', name: 'Tirador barra 128mm', qty: 2, unit: 'unidad' }
]
const boards = [{ material: 'MV-1002', width: 2740, height: 1840 }, { material: 'MV-1003', width: 2740, height: 1840 }]
const cost = (rows, key) => rows.find((r) => r.key === key).cost

describe('precios del partner oficial', () => {
  it('el presupuesto usa solo la lista del partner (ni el proyecto ni los de referencia)', () => {
    const pricing = { boards: { 'MV-1002': 1 }, canto: { 'Tapacanto blanco 0.45mm': 1 }, edging_per_m: 1, margin: { mode: 'factor', factor: 2 } }
    const rows = computeBudgetRows({ bom, boards, pricing, account, catalogMaterials: [{ code: 'MV-1003', price: 999 }] })
    expect(cost(rows, 'board:MV-1002')).toBe(310000)
    expect(cost(rows, 'board:MV-1003')).toBe(0)
    expect(cost(rows, 'canto:Tapacanto blanco 0.45mm')).toBe(900)
    expect(cost(rows, 'canto:Tapacanto maderado 1mm')).toBe(4500) // sin precio por tono: el del espesor
    expect(cost(rows, 'edging')).toBe(2000)
    expect(cost(rows, 'edging:1')).toBe(0)
    expect(cost(rows, 'hw:Bisagra cazoleta 35mm')).toBe(8000)
    expect(cost(rows, 'hw:Tirador barra 128mm')).toBe(0)
    // El margen de venta sigue siendo del carpintero
    expect(rows.find((r) => r.key === 'board:MV-1002').sale).toBe(620000)
  })

  describe('lo que se ofrece en el editor', () => {
    beforeEach(() => setActivePinia(createPinia()))
    it('placas, tapacantos y herrajes sin precio no se ofrecen', () => {
      const c = useCatalogStore()
      c.materials = [
        { code: 'MV-1002', type: 'melamina' }, { code: 'MV-1003', type: 'melamina' }, { code: 'CUSTOM-X-18', type: 'melamina', custom: true }
      ]
      c.cantos = [
        { id: 'a', name: 'PVC Blanco 0.45mm', thickness: 0.45, color: '#f5f5f0' },
        { id: 'b', name: 'PVC Negro 0.45mm', thickness: 0.45, color: '#1a1a1a' },
        { id: 'c', name: 'PVC Verde 1mm', thickness: 1, color: '#84cc16' }
      ]
      c.hardware = [{ code: 'BIS-CAZ-35', name: 'Bisagra cazoleta 35mm' }, { code: 'X', name: 'Otro' }]
      c.defaults = account
      expect(c.priceLock.name).toBe('MAVEQ S.A.')
      expect(c.boardChoices.map((m) => m.code)).toEqual(['MV-1002'])
      expect(c.cantoChoices.map((x) => x.id)).toEqual(['a', 'c'])
      expect(c.hardwareChoices.map((h) => h.code)).toEqual(['BIS-CAZ-35'])
      // Sin partner oficial, todo como antes
      c.defaults = normalizeDefaults({})
      expect(c.priceLock).toBe(null)
      expect(c.boardChoices.map((m) => m.code)).toEqual(['MV-1002', 'MV-1003', 'CUSTOM-X-18'])
      expect(c.cantoChoices).toHaveLength(3)
    })
    it('las placas y herrajes que creó el partner se suman al catálogo y se ofrecen', () => {
      const c = useCatalogStore()
      c.materials = [{ code: 'MV-1002', type: 'melamina', name: 'Viejo' }]
      c.hardware = []
      c.defaults = normalizeDefaults({
        ...account,
        prices: { ...account.prices, boards: { ...account.prices.boards, 'MV-9001': 500000 }, hardware: { 'Bisagra cierre suave': 12000 } },
        price_source: { ...lock, hardware_codes: ['BISA-X'] },
        partner_items: {
          materials: [{ id: 'partner-mat-9001', code: 'MV-9001', name: 'MDP Gris Grafito 18mm', thickness_mm: 18, type: 'melamina', board_w: 2750, board_h: 1830 },
            { id: 'partner-mat-1002', code: 'MV-1002', name: 'MDP Blanco Tx 18mm', thickness_mm: 18, type: 'melamina' }],
          hardware: [{ id: 'partner-hw-BISA-X', code: 'BISA-X', name: 'Bisagra cierre suave', unit: 'unidad' }]
        }
      })
      c.addPartnerItems()
      expect(c.boardChoices.map((m) => [m.code, m.name])).toEqual([['MV-9001', 'MDP Gris Grafito 18mm'], ['MV-1002', 'MDP Blanco Tx 18mm']])
      expect(c.hardwareChoices.map((h) => h.code)).toEqual(['BISA-X'])
    })
  })
})
