import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { drawnSolidPieces, isRectProfile } from '../src/engine/drawnPieces.js'
import { generateBOM } from '../src/engine/BOM.js'
import { optimizeCutting } from '../src/engine/CutOptimizer.js'
import { useProjectStore } from '../src/stores/project.js'

const rect = (w, d) => [[0, 0], [w, 0], [w, d], [0, d]]
const solid = (extra = {}) => ({
  id: 'sol-1', name: 'Sólido 1', plane: { origin: [0, 0, 0], normal: [0, 1, 0], xAxis: [1, 0, 0] },
  profile: rect(900, 250), height: 18, ...extra
})

describe('figuras del lápiz como piezas de corte', () => {
  it('solo las marcadas "usar como pieza" entran, con su nombre, placa y medidas', () => {
    expect(drawnSolidPieces([solid()])).toHaveLength(0)
    const [p] = drawnSolidPieces([solid({ piece: { enabled: true, name: 'Repisa', material_id: 'MEL-NEG-18' } })])
    expect(p.name).toBe('Repisa')
    expect(p.material_id).toBe('MEL-NEG-18')
    expect(p.dimensions).toEqual({ width: 900, height: 250, depth: 18 })
  })

  it('cantidad y tapacantos', () => {
    const ps = drawnSolidPieces([solid({ piece: { enabled: true, qty: 3, sides: ['top', 'bottom'], banding: { thickness: 0.45, color: '#fff', name: 'PVC Blanco' } } })])
    expect(ps).toHaveLength(3)
    expect(new Set(ps.map((p) => p.id)).size).toBe(3)
    expect(ps[0].edge_banding).toEqual(['top', 'bottom'])
    expect(ps[0].banding_thickness).toBe(0.45)
  })

  it('contorno no rectangular: medida envolvente y aviso en el nombre', () => {
    const tri = solid({ profile: [[0, 0], [600, 0], [0, 400]], piece: { enabled: true, name: 'Esquinero' } })
    expect(isRectProfile(tri)).toBe(false)
    expect(isRectProfile(solid({ cornerRadius: 20 }))).toBe(false)
    expect(isRectProfile(solid())).toBe(true)
    const [p] = drawnSolidPieces([tri])
    expect(p.name).toBe('Esquinero (contorno especial)')
    expect(p.dimensions).toMatchObject({ width: 600, height: 400 })
  })

  it('el despiece del proyecto incluye la pieza dibujada (lista de cortes y tableros)', () => {
    setActivePinia(createPinia())
    const s = useProjectStore()
    const id = s.addDrawnSolid({ plane: { origin: [0, 0, 0], normal: [0, 1, 0], xAxis: [1, 0, 0] }, profile: rect(900, 250), height: 18 })
    s.setDrawnSolidPiece(id, { enabled: true, name: 'Repisa flotante', material_id: 'MEL-BLA-18', qty: 2 })
    const bom = generateBOM(s.bomModules)
    const row = bom.find((r) => r.category === 'Corte' && r.name.includes('Repisa flotante'))
    expect(row).toBeTruthy()
    expect(row.qty).toBe(2)
    const cut = optimizeCutting(bom)
    expect(cut.boards.flatMap((b) => b.pieces).filter((p) => String(p.name || '').includes('Repisa')).length).toBe(2)
  })
})
