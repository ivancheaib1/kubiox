import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES as C } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'
import { optimizeCutting } from '../src/engine/CutOptimizer.js'
import { buildCorteCertoCsv, buildMaterialsCsv, corteCertoRows, latin1, moduleLetter, supplierCodeOf } from '../src/exporters/maveqExport.js'

const CANTO = { canto_id: 'c1', thickness: 0.45, color: '#ffffff', name: 'PVC blanco 0.45' }
const mod = (id, name, extra = {}) => {
  const t = getTemplate(id)
  const structure = { ...t.structure, ...extra }
  const params = { ...t.defaults, material_id: 'MEL-BLA-18' }
  return { id, name: name || t.name, structure, parameters: params, transform: { x: 0, y: 0, z: 0, rotation_y: 0 }, ...generateModule({ structure }, params, C) }
}
const materialsByCode = {
  'MEL-BLA-18': { code: 'MEL-BLA-18', name: 'Melamina Blanca 18mm', thickness_mm: 18 },
  'MDF-BLA-3': { code: 'MDF-BLA-3', name: 'MDF Blanco 3mm (fondos)', thickness_mm: 3 }
}

describe('pedido a MAVEQ (Corte Certo)', () => {
  it('CSV con las mismas columnas que CAPILLA LOURDES, en latin1 y CRLF', () => {
    const modules = [mod('base_2_puertas', 'Bajo pileta', { banding_all: CANTO }), mod('cajonero_3')]
    const { bytes, text, rows } = buildCorteCertoCsv({ modules, materialsByCode, client: 'CAPILLA LOURDES' })
    const lines = text.trim().split('\r\n')
    expect(lines[0]).toBe('codigo;cantidad;largo;ancho;material;descripcion;ambiente;id pieza;modulo;modulo;modulo;modulo;cliente')
    expect(lines[1].split(';')).toHaveLength(13)
    expect(lines[1]).toMatch(/^1;\d+;[\d.]+;[\d.]+;1002;/) // melamina blanca 18 = código MAVEQ 1002
    expect(lines.slice(1).every((l) => l.endsWith(';CAPILLA LOURDES'))).toBe(true)
    // id pieza con la letra del mueble: A- para el primero, B- para el segundo
    expect(rows.some((r) => r.piece.startsWith('A-') && r.module === 'Bajo pileta')).toBe(true)
    expect(rows.some((r) => r.piece.startsWith('B-'))).toBe(true)
    // ¨ en latin1 es 0xA8 (como en el archivo de Corte Certo)
    const i = text.indexOf('¨@')
    expect(i).toBeGreaterThan(0)
    expect(bytes[i]).toBe(0xa8)
    expect(bytes.length).toBe(text.length)
  })

  it('tapacanto: tokens ¨@T1/B1 en el largo y ¨@L1/R1 en el ancho (o al revés si se elige)', () => {
    const m = mod('base_1_puerta', null, { banding_all: CANTO })
    const door = corteCertoRows({ modules: [m], materialsByCode }).find((r) => /PUERTA/.test(r.piece))
    expect(door.banding).toBe('¨@L1 ¨@R1 ¨@T1 ¨@B1 ')
    // Lateral de un bajo con "todo el mueble": solo frente (largo → T) y arriba
    // (ancho → L); el de abajo apoya en el piso y el de atrás va contra el fondo.
    const side = corteCertoRows({ modules: [m], materialsByCode }).find((r) => /LATERAL/.test(r.piece))
    expect(side.banding).toBe('¨@L1 ¨@T1 ')
    // con un solo canto (el del frente) se ve la convención elegida
    const one = corteCertoRows({ modules: [{ ...m, pieces: m.pieces.map((p) => p.name === 'Lateral izquierdo' ? { ...p, edge_banding: ['top'] } : p) }], materialsByCode })
    const ls = one.find((r) => r.piece === 'A-LATERAL IZQUIERDO')
    expect(ls.banding).toBe('¨@T1 ')
    const swapped = corteCertoRows({ modules: [{ ...m, pieces: m.pieces.map((p) => p.name === 'Lateral izquierdo' ? { ...p, edge_banding: ['top'] } : p) }], materialsByCode, banding: 'LR_largo' })
    expect(swapped.find((r) => r.piece === 'A-LATERAL IZQUIERDO').banding).toBe('¨@L1 ')
  })

  it('código del proveedor: el elegido por la cuenta, o el conocido; si no hay, avisa', () => {
    expect(supplierCodeOf('MEL-BLA-18')).toBe('1002')
    expect(supplierCodeOf('MEL-BLA-18', { 'MEL-BLA-18': '191' })).toBe('191')
    // placas MAVEQ del catálogo y colores de Kubiox con equivalente: ya vienen con código
    expect(supplierCodeOf('MV-1003')).toBe('1003')
    expect(supplierCodeOf('MV-9999')).toBe('')
    expect(supplierCodeOf('MEL-NOG-18')).toBe('1003')
    expect(supplierCodeOf('MEL-ROB-18')).toBe('1004')
    const { uncoded, rows } = buildCorteCertoCsv({ modules: [mod('base_2_puertas')], materialsByCode })
    // el fondo MDF blanco 3 mm no tiene código conocido: va con el nombre y se avisa
    expect(uncoded).toContain('MDF Blanco 3mm (fondos)')
    expect(rows.find((r) => r.material_name.startsWith('MDF')).material).toBe('MDF Blanco 3mm (fondos)')
  })

  it('lista de materiales: placas enteras con código y medida, tapacanto y ferretería', () => {
    const modules = [mod('base_2_puertas')]
    const bom = generateBOM(modules, materialsByCode)
    const cut = optimizeCutting(bom, { boardsByMaterial: { 'MEL-BLA-18': { width: 2740, height: 1840 } } })
    const { text, list } = buildMaterialsCsv({ bom, cut, materialsByCode })
    expect(text.split('\r\n')[0]).toBe('tipo;codigo;descripcion;espesor;medida;cantidad;unidad')
    expect(list.find((r) => r.tipo === 'Placa' && r.codigo === '1002')).toMatchObject({ medida: '2740 x 1840', cantidad: 1 })
    expect(list.some((r) => r.tipo === 'Ferretería' && r.codigo === 'BIS-CAZ-35')).toBe(true)
  })

  it('letras de mueble y texto latin1', () => {
    expect([0, 25, 26, 27].map(moduleLetter)).toEqual(['A', 'Z', 'AA', 'AB'])
    expect([...latin1('Cajón – 18mm ×')]).toEqual([...'Cajón - 18mm ×'].map((c) => c.charCodeAt(0)))
  })
})

describe('corte como en la seccionadora: refilado 5 mm por borde y sierra de 4,2 mm', () => {
  const row = (w, h, qty = 1) => ({ category: 'Corte', code: 'P-001', name: 'x', w, h, qty, material: 'MEL-BLA-18' })
  it('las piezas arrancan después del refilado y no pasan del borde refilado', () => {
    const cut = optimizeCutting([row(600, 400, 6)], { board: { width: 2740, height: 1840 } })
    const b = cut.boards[0]
    expect(b).toMatchObject({ trim: 5, kerf: 4.2 })
    for (const p of b.pieces) {
      expect(p.x).toBeGreaterThanOrEqual(5)
      expect(p.y).toBeGreaterThanOrEqual(5)
      expect(p.x + p.w).toBeLessThanOrEqual(2740 - 5)
      expect(p.y + p.h).toBeLessThanOrEqual(1840 - 5)
    }
    // entre dos piezas vecinas queda la hoja de sierra (4,2 mm)
    const xs = [...new Set(b.pieces.map((p) => p.x))].sort((a, c) => a - c)
    expect(xs[1] - xs[0]).toBeCloseTo(b.pieces.find((p) => p.x === xs[0]).w + 4.2)
  })
  it('una pieza del largo total de la placa ya no entra (el refilado se come 10 mm)', () => {
    const cut = optimizeCutting([row(2740, 300)], { board: { width: 2740, height: 1840 } })
    expect(cut.oversize).toHaveLength(1)
    expect(optimizeCutting([row(2730, 300)], { board: { width: 2740, height: 1840 } }).oversize).toHaveLength(0)
  })
})

describe('metros de tapacanto y celdas limpias', () => {
  it('canto_m por unidad suma los lados con canto', () => {
    const CANTO = { canto_id: 'c', thickness: 0.45, color: '#fff', name: 'PVC' }
    const t = getTemplate('base_1_puerta')
    const structure = { ...t.structure, banding_all: CANTO }
    const params = { ...t.defaults, material_id: 'MEL-BLA-18' }
    const m = { id: 'm', name: 'Bajo; con "comillas"\nsalto', structure, parameters: params, transform: { x: 0, y: 0, z: 0, rotation_y: 0 }, ...generateModule({ structure }, params, C) }
    const rows = corteCertoRows({ modules: [m], materialsByCode })
    const door = rows.find((r) => /PUERTA/.test(r.piece))
    expect(door.canto_m).toBeCloseTo((2 * door.largo + 2 * door.ancho) / 1000, 3)
    const { text } = buildCorteCertoCsv({ modules: [m], materialsByCode })
    expect(text.split('\r\n').filter(Boolean).every((l) => l.split(';').length === 13)).toBe(true)
    expect(text).toContain(';Bajo con "comillas" salto;')
  })
})
