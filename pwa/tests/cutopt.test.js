import { describe, it, expect } from 'vitest'
import { optimizeCutting, DEFAULT_BOARD, KERF } from '../src/engine/CutOptimizer.js'

const row = (name, w, h, qty = 1, material = 'MEL-BLA-18') => ({
  code: name, name, w, h, t: 18, qty, unit: 'unidad', material, category: 'Corte'
})

const overlaps = (a, b) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe('optimizeCutting (guillotina)', () => {
  it('4 piezas 500×500 entran en un tablero 1100×1100 sin solaparse', () => {
    const res = optimizeCutting([row('A', 500, 500, 4)], { board: { width: 1100, height: 1100 } })
    expect(res.boards).toHaveLength(1)
    const ps = res.boards[0].pieces
    expect(ps).toHaveLength(4)
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++)
        expect(overlaps(ps[i], ps[j])).toBe(false)
  })

  it('todas las piezas quedan dentro del tablero', () => {
    const res = optimizeCutting([row('A', 764, 542, 3), row('B', 720, 560, 2), row('C', 379.5, 681, 2)])
    for (const b of res.boards)
      for (const p of b.pieces) {
        expect(p.x + p.w).toBeLessThanOrEqual(b.width)
        expect(p.y + p.h).toBeLessThanOrEqual(b.height)
      }
  })

  it('pieza más grande que el tablero se reporta como sobredimensionada', () => {
    const res = optimizeCutting([row('XL', 3000, 500)])
    expect(res.oversize).toHaveLength(1)
    expect(res.boards).toHaveLength(0)
  })

  it('rotación solo permitida en materiales sin veta', () => {
    const tall = [row('T', 500, 2000)]
    const conVeta = optimizeCutting(tall, { grainMaterials: { 'MEL-BLA-18': true } })
    expect(conVeta.oversize).toHaveLength(1)
    const sinVeta = optimizeCutting(tall)
    expect(sinVeta.boards).toHaveLength(1)
    expect(sinVeta.boards[0].pieces[0].rotated).toBe(true)
  })

  it('desperdicio 0% con pieza del tamaño exacto del tablero (sin refilado)', () => {
    const res = optimizeCutting([row('FULL', DEFAULT_BOARD.width, DEFAULT_BOARD.height)], { trim: 0 })
    expect(res.boards[0].wastePct).toBe(0)
    // con el refilado de 5 mm por borde ya no entra
    expect(optimizeCutting([row('FULL', DEFAULT_BOARD.width, DEFAULT_BOARD.height)]).oversize).toHaveLength(1)
  })

  it('separa tableros por material', () => {
    const res = optimizeCutting([row('A', 500, 500, 1, 'MEL-BLA-18'), row('B', 500, 500, 1, 'MDF-CRU-3')])
    expect(res.boards).toHaveLength(2)
    expect(new Set(res.boards.map((b) => b.material)).size).toBe(2)
  })
})
