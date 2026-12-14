import { describe, it, expect } from 'vitest'
import { generateModule, caladoSize } from '../src/engine/ModuleTemplate.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { caladoContour } from '../src/engine/PieceShape.js'
import { generateBOM } from '../src/engine/BOM.js'

const P = { width: 600, height: 720, depth: 560, thickness: 18 }
const gen = (handle, extra = {}) => {
  const structure = { back: 'grooved', compartment: { type: 'drawers', count: 3 }, front: { handle }, ...extra }
  return { id: 'm1', parameters: { ...P, material_id: 'MEL-BLA-18' }, structure, ...generateModule({ structure }, P, DEFAULT_CLEARANCES) }
}
const pts = (segs) => segs.map((s) => s.to)
const has = (list, u, v) => list.some((p) => Math.abs(p.u - u) < 1e-9 && Math.abs(p.v - v) < 1e-9)
// área del polígono (solo vértices, sin curvas)
const area = (list) => Math.abs(list.reduce((t, p, i) => { const q = list[(i + 1) % list.length]; return t + p.u * q.v - q.u * p.v }, 0) / 2)

describe('tirador calado', () => {
  it('cada frente de cajón lleva el corte y no se genera tirador', () => {
    const m = gen({ type: 'calado', calado_width: 180, calado_height: 25 })
    const fronts = m.pieces.filter((p) => p.type === 'drawer_front')
    expect(fronts).toHaveLength(3)
    for (const f of fronts) expect(f.calado).toMatchObject({ width: 180, height: 25, edge: 'top', align: 'center' })
    expect(m.pieces.some((p) => p.type === 'handle')).toBe(false)
  })

  it('vale aunque el mueble haya quedado con push open marcado (antes se ignoraba)', () => {
    const m = gen({ type: 'calado' }, { drawer_push_open: true })
    expect(m.pieces.filter((p) => p.type === 'drawer_front').every((f) => f.calado)).toBe(true)
  })

  it('valores por defecto y acotado al tamaño del frente', () => {
    expect(caladoSize({}, 500, 200)).toEqual({ width: 150, height: 30, edge: 'top', align: 'center', slant: 0, radius: 5 })
    const big = caladoSize({ calado_width: 900, calado_height: 300 }, 400, 120)
    expect(big.width).toBe(380)
    expect(big.height).toBe(60)
    expect(caladoSize({ calado_edge: 'left', calado_width: 900 }, 400, 120).width).toBe(114) // a lo largo del lado izquierdo (alto)
  })
})

describe('contorno del calado', () => {
  it('recto centrado arriba: rectángulo menos el corte', () => {
    const p = pts(caladoContour(0.5, 0.2, { width: 0.15, height: 0.03 }))
    expect(has(p, 0.075, 0.1)).toBe(true)
    expect(has(p, 0.075, 0.07)).toBe(true)
    expect(has(p, -0.075, 0.07)).toBe(true)
    expect(area(p)).toBeCloseTo(0.5 * 0.2 - 0.15 * 0.03, 9)
  })

  it('inclinado: el fondo del corte es más angosto que la abertura', () => {
    const p = pts(caladoContour(0.5, 0.2, { width: 0.15, height: 0.03, slant: 45 }))
    expect(has(p, 0.045, 0.07)).toBe(true) // 0.075 - 0.03·tan45
    expect(has(p, 0.075, 0.1)).toBe(true)
  })

  it('hasta el costado derecho: el corte llega al borde y no deja pared a la derecha', () => {
    const p = pts(caladoContour(0.5, 0.2, { width: 0.2, height: 0.02, align: 'end' }))
    expect(has(p, 0.25, 0.08)).toBe(true)
    expect(has(p, 0.25, 0.1)).toBe(false)
    expect(has(p, 0.05, 0.1)).toBe(true)
  })

  it('abajo y a los costados: el corte rota al borde pedido', () => {
    expect(has(pts(caladoContour(0.5, 0.2, { width: 0.1, height: 0.03, edge: 'bottom' })), 0.05, -0.07)).toBe(true)
    expect(has(pts(caladoContour(0.5, 0.2, { width: 0.1, height: 0.03, edge: 'left' })), -0.22, 0.05)).toBe(true)
    expect(has(pts(caladoContour(0.5, 0.2, { width: 0.1, height: 0.03, edge: 'right' })), 0.22, -0.05)).toBe(true)
  })

  it('con curva, las esquinas del corte son cuadráticas', () => {
    const segs = caladoContour(0.5, 0.2, { width: 0.2, height: 0.03, radius: 0.01 })
    expect(segs.filter((s) => s.type === 'quadratic')).toHaveLength(4)
  })
})

describe('despiece con calado', () => {
  it('el frente figura con el calado y no suma tiradores', () => {
    const rows = generateBOM([gen({ type: 'calado' })])
    expect(JSON.stringify(rows)).toContain('calado 150×30')
    expect(rows.find((r) => r.key === 'hw:tirador')?.qty || 0).toBe(0)
    expect(generateBOM([gen({ type: 'barra', size: 128 })]).find((r) => r.key === 'hw:tirador').qty).toBe(3)
  })
})
