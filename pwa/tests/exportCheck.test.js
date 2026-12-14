import { describe, it, expect } from 'vitest'
import { exportReview } from '../src/engine/ExportCheck.js'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'

const mats = {
  'MEL-BLA-18': { code: 'MEL-BLA-18', name: 'Melamina Blanca 18mm', thickness_mm: 18 },
  'MDF-BLA-3': { code: 'MDF-BLA-3', name: 'MDF Blanco 3mm (fondos)', thickness_mm: 3 },
  'MDF-CRU-5': { code: 'MDF-CRU-5', name: 'MDF Crudo 5.5mm (fondos)', thickness_mm: 5.5 }
}
const build = (id, extra = {}) => {
  const t = getTemplate(id)
  const structure = { ...JSON.parse(JSON.stringify(t.structure)), ...extra }
  const parameters = { ...t.defaults, material_id: 'MEL-BLA-18' }
  return { id: 'm1', name: 'Cajonera', parameters, structure, ...generateModule({ structure }, parameters, DEFAULT_CLEARANCES) }
}

describe('control antes de exportar', () => {
  it('muestra fondo 3mm por defecto y fondo de cajón de la placa del mueble', () => {
    const { modules, warningCount } = exportReview([build('base_cajonera_3')], mats)
    const m = modules[0]
    expect(m.back).toMatchObject({ board: 'MDF Blanco 3mm (fondos)', thickness: 3, isDefault: true })
    expect(m.drawerBottom).toMatchObject({ board: 'Melamina Blanca 18mm', thickness: 18, mount: 'Por dentro', count: 3, sameAsBody: true })
    expect(m.pieces.length).toBeGreaterThan(3)
    expect(m.pieceCount).toBeGreaterThan(m.pieces.length - 1)
    expect(warningCount).toBe(0)
  })

  it('el fondo elegido sale con su placa y espesor', () => {
    const m = exportReview([build('base_cajonera_3', { back_material_id: 'MDF-CRU-5', back_thickness: 5.5 })], mats).modules[0]
    expect(m.back).toMatchObject({ board: 'MDF Crudo 5.5mm (fondos)', thickness: 5.5, isDefault: false })
    expect(m.drawerBottom.board).toBe('Melamina Blanca 18mm')
  })

  it('alerta: fondo de cajón grueso ranurado y muebles que se meten en otros', () => {
    const m = build('base_cajonera_3', { drawer_bottom: 'grooved' })
    const hit = { a: { id: 'm1', name: 'Cajonera' }, b: { id: 'm2', name: 'Alacena' }, depth: 40 }
    const r = exportReview([m], mats, { interferences: [hit] })
    expect(r.modules[0].warnings.some((w) => /ranurado/.test(w))).toBe(true)
    expect(r.modules[0].warnings.some((w) => /40mm en Alacena/.test(w))).toBe(true)
    expect(r.warningCount).toBe(2)
  })
})
