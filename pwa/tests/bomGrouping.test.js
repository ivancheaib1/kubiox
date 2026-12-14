import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { generateBOM, vetaOf } from '../src/engine/BOM.js'
import { optimizeCutting } from '../src/engine/CutOptimizer.js'

function desk(structureExtra = {}, cantos = {}) {
  const t = getTemplate('escritorio_simple')
  const params = { ...t.defaults, width: 1400, height: 750, depth: 600, thickness: 18 }
  const structure = { ...t.structure, ...structureExtra }
  return { id: 'd', parameters: params, structure, ...generateModule({ structure }, params, DEFAULT_CLEARANCES, cantos) }
}
const cut = (bom) => bom.filter((r) => r.category === 'Corte')
const lf = { lf: { thickness: 0.45, color: '#ccc', name: 'Linho Fendi 0.45mm' } }

describe('agrupar piezas iguales en el despiece', () => {
  it('laterales izquierdo y derecho de igual medida van en UNA fila con cantidad 2', () => {
    const rows = cut(generateBOM([desk()]))
    const lat = rows.find((r) => r.name.includes('Lateral'))
    expect(lat.name).toBe('Lateral izquierdo / Lateral derecho')
    expect(lat.qty).toBe(2)
    expect([lat.w, lat.h, lat.t]).toEqual([732, 600, 18])
    expect(rows.filter((r) => r.name.includes('Lateral'))).toHaveLength(1)
  })

  it('mismo canto en lados espejados u ordenados distinto también se agrupa', () => {
    const rows = cut(generateBOM([desk({
      banding_overrides: {
        'Lateral izquierdo': { canto_id: 'lf', sides: ['top', 'left', 'right'] },
        'Lateral derecho': { canto_id: 'lf', sides: ['right', 'bottom', 'left'] }
      }
    }, lf)]))
    const lat = rows.filter((r) => r.name.includes('Lateral'))
    expect(lat).toHaveLength(1)
    expect(lat[0].qty).toBe(2)
  })

  it('distinto canto (cantidad de lados) NO se agrupa', () => {
    const rows = cut(generateBOM([desk({
      banding_overrides: { 'Lateral izquierdo': { canto_id: 'lf', sides: ['top'] } }
    }, lf)]))
    expect(rows.filter((r) => r.name.includes('Lateral'))).toHaveLength(2)
  })

  it('dos muebles iguales suman cantidades', () => {
    const rows = cut(generateBOM([desk(), { ...desk(), id: 'd2' }]))
    expect(rows.find((r) => r.name.includes('Lateral')).qty).toBe(4)
    expect(rows.find((r) => r.name === 'Tapa').qty).toBe(2)
  })

  it('lo marcado "No pedir" con la clave vieja (por nombre) sigue excluido', () => {
    const legacy = 'cut:Lateral izquierdo|732|600|18|MEL-BLA-18||'
    const rows = cut(generateBOM([desk()], {}, [], { excludedKeys: [legacy] }))
    expect(rows.find((r) => r.key === legacy)?.qty).toBe(1)
    expect(rows.find((r) => r.name === 'Lateral derecho')?.qty).toBe(1)
  })
})

describe('veta', () => {
  const grainMat = { 'MEL-BLA-18': { code: 'MEL-BLA-18', has_grain: true } }

  it('sin material con veta ni ajuste del usuario: sin veta (como antes)', () => {
    expect(cut(generateBOM([desk()])).every((r) => r.veta === null)).toBe(true)
  })

  it('material con veta: lateral y tapa con veta al largo', () => {
    const rows = cut(generateBOM([desk()], grainMat))
    expect(rows.find((r) => r.name.includes('Lateral')).veta).toBe('L')
    expect(rows.find((r) => r.name === 'Tapa').veta).toBe('L')
  })

  it('veta horizontal en el mueble: el lateral (732 alto × 600 fondo) queda con veta al ancho', () => {
    const rows = cut(generateBOM([desk({ grain: 'horizontal' })]))
    const lat = rows.find((r) => r.name.includes('Lateral'))
    // horizontal en un lateral (su ancho es el espesor) corre de frente a fondo = 600 = ancho de corte
    expect(lat.veta).toBe('A')
  })

  it('veta por pieza pisa la del mueble y separa filas', () => {
    const rows = cut(generateBOM([desk({ grain: 'vertical', grain_overrides: { 'Lateral derecho': 'horizontal' } })]))
    const lat = rows.filter((r) => r.name.includes('Lateral'))
    expect(lat.map((r) => r.veta).sort()).toEqual(['A', 'L'])
  })

  it('"sin veta" en un material con veta permite rotar', () => {
    const rows = cut(generateBOM([desk({ grain: 'none' })], grainMat))
    expect(rows.every((r) => r.veta === null)).toBe(true)
  })

  it('vetaOf: veta vertical en pieza acostada corre de frente a fondo', () => {
    expect(vetaOf({ grain_direction: 'vertical', grain_set: true, dimensions: { width: 1400, height: 18, depth: 600 } })).toBe('A')
    expect(vetaOf({ grain_direction: 'vertical', grain_set: true, dimensions: { width: 400, height: 18, depth: 600 } })).toBe('L')
  })

  it('optimizador: pieza con veta al ancho va girada en el tablero y no se rota libre', () => {
    const res = optimizeCutting([{ category: 'Corte', code: 'P-1', name: 'X', material: 'M', w: 700, h: 500, qty: 1, veta: 'A' }])
    const p = res.boards[0].pieces[0]
    expect([p.w, p.h, p.rotated]).toEqual([500, 700, true])
  })
})
