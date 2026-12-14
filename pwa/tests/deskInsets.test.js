import { describe, it, expect } from 'vitest'
import { generateModule, fajaSetback } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'

function desk(id, patch = {}) {
  const t = getTemplate(id)
  const structure = { ...t.structure, ...patch }
  const params = { ...t.defaults }
  return { params, pieces: generateModule({ structure }, params, DEFAULT_CLEARANCES).pieces }
}
const piece = (pieces, name) => pieces.find((p) => p.name === name)
const x0 = (p) => p.box.cx - p.box.sx / 2
const x1 = (p) => p.box.cx + p.box.sx / 2

describe('escritorio: faja trasera separada del canto', () => {
  it('sin dato queda como siempre (centro a 30mm del canto trasero)', () => {
    const { pieces } = desk('escritorio_simple')
    expect(piece(pieces, 'Faja trasera').box.cz).toBe(30)
  })

  it('15, 30, 50 o cualquier medida: la cara de atrás de la faja queda a esa distancia', () => {
    for (const mm of [15, 30, 50, 137]) {
      const { pieces, params } = desk('escritorio_simple', { faja_setback: mm })
      const f = piece(pieces, 'Faja trasera')
      expect(f.box.cz - params.thickness / 2).toBeCloseTo(mm, 5)
    }
  })

  it('se acota a la profundidad del escritorio', () => {
    const { params } = desk('escritorio_simple')
    expect(fajaSetback({ faja_setback: 5000 }, params.thickness, params.depth)).toBe(params.depth - params.thickness)
    expect(fajaSetback({ faja_setback: -10 }, params.thickness, params.depth)).toBe(0)
  })
})

describe('escritorio: patas que entran desde el borde de la tapa', () => {
  it('las patas entran X mm y la faja se ajusta al ancho entre patas', () => {
    for (const mm of [15, 18, 30, 77]) {
      const { pieces, params } = desk('escritorio_simple', { leg_inset: mm })
      const { width: W, thickness: T } = params
      const izq = piece(pieces, 'Lateral izquierdo')
      const der = piece(pieces, 'Lateral derecho')
      const tapa = piece(pieces, 'Tapa')
      const faja = piece(pieces, 'Faja trasera')
      expect(x0(izq)).toBeCloseTo(mm, 5)
      expect(W - x1(der)).toBeCloseTo(mm, 5)
      expect(tapa.dimensions.width).toBe(W) // la tapa no cambia
      expect(faja.dimensions.width).toBeCloseTo(W - 2 * T - 2 * mm, 5)
      expect(x0(faja)).toBeCloseTo(x1(izq), 5)
      expect(x1(faja)).toBeCloseTo(x0(der), 5)
    }
  })

  it('con tapa entre laterales no aplica (las patas van al borde)', () => {
    const { pieces } = desk('escritorio_simple', { top_mount: 'inside', leg_inset: 30 })
    expect(x0(piece(pieces, 'Lateral izquierdo'))).toBe(0)
  })

  it('la cajonera se corre junto con la pata de su lado', () => {
    for (const side of ['left', 'right']) {
      const t = getTemplate('escritorio_cajonera')
      const { pieces, params } = desk('escritorio_cajonera', { leg_inset: 30, pedestal: { ...t.structure.pedestal, side } })
      const { width: W, thickness: T } = params
      const front = pieces.find((p) => p.type === 'drawer_front')
      const box = pieces.find((p) => p.name.startsWith('Lateral izq cajón'))
      if (side === 'left') {
        expect(x0(front)).toBeGreaterThan(30 + T)
        expect(x0(box)).toBeGreaterThan(30 + T)
      } else {
        expect(x1(front)).toBeLessThan(W - 30 - T)
        expect(x1(box)).toBeLessThan(W - 30 - T)
      }
    }
  })
})
