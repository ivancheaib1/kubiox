import { describe, it, expect } from 'vitest'
import * as XLSX from 'xlsx'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'
import { optimizeCutting } from '../src/engine/CutOptimizer.js'
import { buildProjectPDF } from '../src/exporters/PDFExporter.js'
import { buildCutListSheet } from '../src/exporters/ExcelExporter.js'

// Módulo con fondo ranurado: sus laterales llevan mecanizado (planos de pieza)
function project() {
  const t = getTemplate('base_2_puertas')
  const structure = { ...t.structure, back: 'grooved' }
  const mod = { id: 'm', parameters: { ...t.defaults }, structure, ...generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES) }
  const bom = generateBOM([mod])
  return { modules: [mod], bom, cut: optimizeCutting(bom) }
}
const profile = { businessName: 'Carpintería Ivan', phone: '0981 123456', address: 'Asunción', website: 'kubiox.com', logoDataUrl: null }
const client = { name: 'Juan Pérez', phone: '0991 555000', email: 'juan@mail.com', address: 'Luque' }

describe('exportar solo la lista de cortes', () => {
  it('PDF: una sola página, sin planos ni etiquetas, con marca y cliente arriba', () => {
    const { modules, bom, cut } = project()
    expect(modules[0].pieces.some((p) => p.machining?.length)).toBe(true)
    const doc = buildProjectPDF({ projectName: 'Cocina', bom, cut, modules, sections: { cutlist: true }, profile, client })
    expect(doc.getNumberOfPages()).toBe(1)
    const pdf = doc.output()
    for (const txt of ['Carpintería Ivan', 'Cliente: Juan Pérez', 'Tel: 0991 555000', 'juan@mail.com', 'Lista de cortes']) {
      expect(pdf).toContain(txt)
    }
    expect(pdf).not.toContain('Plano de pieza')
    expect(pdf).not.toContain('Etiquetas de piezas')
  })

  it('PDF: los planos de pieza salen al pedirlos (y en "Todo")', () => {
    const { modules, bom, cut } = project()
    const doc = buildProjectPDF({ projectName: 'Cocina', bom, cut, modules, sections: { cutlist: true, plans: true }, profile, client })
    expect(doc.getNumberOfPages()).toBeGreaterThan(1)
    expect(doc.output()).toContain('Plano de pieza')
  })

  it('Excel: marca y cliente arriba, y solo las piezas de corte', () => {
    const { bom } = project()
    const ws = buildCutListSheet({ projectName: 'Cocina', bom, profile, client })
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1 })
    const flat = rows.map((r) => r.join('|'))
    expect(flat[0]).toBe('Carpintería Ivan')
    expect(flat).toContain('Cliente|Juan Pérez')
    expect(flat).toContain('Email|juan@mail.com')
    const headIdx = flat.findIndex((r) => r.startsWith('Código|Nombre'))
    const body = rows.slice(headIdx + 1)
    expect(body.length).toBe(bom.filter((r) => r.category === 'Corte').length)
    expect(body.every((r) => r[0].startsWith('P-'))).toBe(true)
  })

  it('Excel sin cliente asignado no rompe', () => {
    const { bom } = project()
    const rows = XLSX.utils.sheet_to_json(buildCutListSheet({ projectName: 'Cocina', bom, profile: null, client: null }), { header: 1 })
    expect(rows.map((r) => r.join('|'))).toContain('Cliente|—')
  })
})

describe('RUC, ciudad y observaciones en la exportación', () => {
  const p2 = { ...profile, ruc: '80012345-6', city: 'Asunción' }
  const c2 = { ...client, ruc: '4567890-1', city: 'Luque' }

  it('PDF: RUC y ciudad de empresa y cliente, y observaciones', () => {
    const { modules, bom, cut } = project()
    const pdf = buildProjectPDF({ projectName: 'Cocina', bom, cut, modules, sections: { cutlist: true }, profile: p2, client: c2, notes: 'Entrega en 15 días' }).output()
    for (const txt of ['RUC: 80012345-6', 'RUC: 4567890-1', 'Luque', 'Observaciones:', 'Entrega en 15 d']) expect(pdf).toContain(txt)
  })

  it('Excel: RUC del cliente, ciudad y observaciones', () => {
    const { bom } = project()
    const flat = XLSX.utils.sheet_to_json(buildCutListSheet({ projectName: 'Cocina', bom, profile: p2, client: c2, notes: 'Entrega en 15 días' }), { header: 1 }).map((r) => r.join('|'))
    expect(flat).toContain('RUC: 80012345-6')
    expect(flat).toContain('RUC|4567890-1')
    expect(flat).toContain('Dirección|Luque, Luque')
    expect(flat).toContain('Observaciones|Entrega en 15 días')
  })
})

describe('medida del canto sin repetir', () => {
  it('lados de igual medida van en una línea con su cantidad', async () => {
    const { bandSidesText } = await import('../src/exporters/cutlistText.js')
    const r = { w: 1400, h: 600, bandName: 'Linho Fendi 0.45mm', bandSides: ['top', 'bottom', 'left', 'right'] }
    expect(bandSidesText(r)).toBe('2 × 1400mm (Linho Fendi 0.45mm)\n2 × 600mm (Linho Fendi 0.45mm)')
    expect(bandSidesText({ ...r, bandSides: ['right', 'top', 'left'] })).toBe('2 × 600mm (Linho Fendi 0.45mm)\n1400mm (Linho Fendi 0.45mm)')
    expect(bandSidesText({ ...r, bandSides: [] })).toBe('')
  })
})
