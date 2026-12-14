import { describe, it, expect } from 'vitest'
import { shelvesToTree, layoutSpaceTree, splitAt, removeSplit, updateRatio } from '../src/engine/SpaceTree.js'

describe('shelvesToTree', () => {
  it('0 estantes: una sola hoja', () => {
    expect(shelvesToTree(0)).toEqual({ split: null })
  })

  it('1 estante: un split horizontal 50/50', () => {
    expect(shelvesToTree(1)).toEqual({
      split: 'h', ratio: 0.5,
      children: [{ split: null }, { split: null }]
    })
  })

  it('2 estantes: 3 hojas de igual tamaño (1/3 cada una)', () => {
    const t = shelvesToTree(2)
    expect(t.ratio).toBeCloseTo(1 / 3)
    expect(t.children[1].ratio).toBeCloseTo(0.5)
    // Espesor 0 = geometría ideal: acá se verifica el reparto de ratios, no el
    // descuento del panel (que se prueba aparte, más abajo).
    const { leaves } = layoutSpaceTree(t, { x: 0, y: 0, width: 800, height: 3000 }, 0)
    expect(leaves).toHaveLength(3)
    leaves.forEach((l) => expect(l.box.height).toBeCloseTo(1000))
  })

  it('2 estantes con espesor real: cada hoja pierde T/2 contra cada corte vecino', () => {
    const { leaves } = layoutSpaceTree(shelvesToTree(2), { x: 0, y: 0, width: 800, height: 3000 }, 18)
    expect(leaves.map((l) => l.box.height)).toEqual([991, 986.5, 986.5])
    expect(leaves.map((l) => l.box.y)).toEqual([0, 1009, 2013.5])
  })
})

describe('layoutSpaceTree', () => {
  const box = { x: 0, y: 0, width: 800, height: 2000 }

  const T = 18

  it('hoja sola: sin piezas, una sola hoja con el box completo', () => {
    const { pieces, leaves } = layoutSpaceTree({ split: null }, box, T)
    expect(pieces).toEqual([])
    expect(leaves).toEqual([{ path: [], box }])
  })

  it('split horizontal 50/50: un estante a mitad de altura, 2 hojas iguales', () => {
    const tree = { split: 'h', ratio: 0.5, children: [{ split: null }, { split: null }] }
    const { pieces, leaves } = layoutSpaceTree(tree, box, T)
    expect(pieces).toHaveLength(1)
    // La pieza sigue centrada exactamente en el corte (no se mueve con T).
    expect(pieces[0]).toMatchObject({ path: [], orientation: 'h', box: { x: 0, y: 1000, width: 800, height: 0 } })
    // Pero cada hueco pierde T/2 = 9mm contra el estante que lo limita.
    expect(leaves).toEqual([
      { path: [0], box: { x: 0, y: 0, width: 800, height: 991 } },
      { path: [1], box: { x: 0, y: 1009, width: 800, height: 991 } }
    ])
  })

  it('split vertical 50/50: un divisor a mitad de ancho, 2 hojas iguales', () => {
    const tree = { split: 'v', ratio: 0.5, children: [{ split: null }, { split: null }] }
    const { pieces, leaves } = layoutSpaceTree(tree, box, T)
    expect(pieces[0]).toMatchObject({ path: [], orientation: 'v', box: { x: 400, y: 0, width: 0, height: 2000 } })
    expect(leaves[0].box).toEqual({ x: 0, y: 0, width: 391, height: 2000 })
    expect(leaves[1].box).toEqual({ x: 409, y: 0, width: 391, height: 2000 })
  })

  it('anidado: divisor vertical dentro de la mitad superior de un split horizontal', () => {
    const tree = splitAt(
      { split: 'h', ratio: 0.5, children: [{ split: null }, { split: null }] },
      [1], 'v'
    )
    const { pieces, leaves } = layoutSpaceTree(tree, box, T)
    expect(pieces).toHaveLength(2)
    const vSplit = pieces.find((p) => p.orientation === 'v')
    // La columna vertical solo debe abarcar la mitad SUPERIOR, y además
    // arrancar 9mm por encima del estante padre (no pisarlo).
    expect(vSplit.box).toMatchObject({ x: 400, y: 1009, width: 0, height: 991 })
    expect(leaves).toHaveLength(3)
  })

  it('las hojas vecinas a un corte nunca se superponen: alto A + T + alto B = alto total', () => {
    const tree = splitAt(
      { split: 'h', ratio: 0.5, children: [{ split: null }, { split: null }] },
      [1], 'v'
    )
    const { pieces, leaves } = layoutSpaceTree(tree, box, T)
    const abajo = leaves.find((l) => l.path.length === 1 && l.path[0] === 0)
    const arriba = leaves.filter((l) => l.path[0] === 1)
    // Vertical: entre el tope del hueco de abajo y el piso de los de arriba
    // hay exactamente T, el espesor del estante — ni un mm de solape.
    expect(abajo.box.height + T + arriba[0].box.height).toBe(box.height)
    arriba.forEach((l) => expect(l.box.y).toBe(abajo.box.y + abajo.box.height + T))
    // Horizontal: las 2 columnas de arriba dejan exactamente T para el divisor.
    const vSplit = pieces.find((p) => p.orientation === 'v')
    expect(arriba[0].box.x + arriba[0].box.width).toBe(vSplit.box.x - T / 2)
    expect(arriba[1].box.x).toBe(vSplit.box.x + T / 2)
    expect(arriba[0].box.width + T + arriba[1].box.width).toBe(box.width)
  })
})

describe('splitAt', () => {
  it('divide una hoja suelta', () => {
    expect(splitAt({ split: null }, [], 'v')).toEqual({
      split: 'v', ratio: 0.5, children: [{ split: null }, { split: null }]
    })
  })

  it('divide la hoja de abajo de un árbol de 1 estante', () => {
    const t = splitAt(shelvesToTree(1), [0], 'v')
    expect(t.children[0]).toEqual({ split: 'v', ratio: 0.5, children: [{ split: null }, { split: null }] })
    expect(t.children[1]).toEqual({ split: null })
  })
})

describe('splitAt: guardia defensiva', () => {
  it('lanza si el path apunta a un nodo que ya está dividido', () => {
    const tree = shelvesToTree(1) // {split:'h', ratio:0.5, children:[leaf,leaf]}
    expect(() => splitAt(tree, [], 'v')).toThrow()
  })

  it('lanza también en un nodo anidado ya dividido (no lo pisa en silencio)', () => {
    const tree = splitAt(shelvesToTree(1), [0], 'v')
    expect(() => splitAt(tree, [0], 'h')).toThrow()
  })
})

describe('removeSplit', () => {
  it('colapsa la raíz entera a una hoja', () => {
    expect(removeSplit(shelvesToTree(1), [])).toEqual({ split: null })
  })

  it('colapsa un split anidado, restaurando el árbol original', () => {
    const original = shelvesToTree(1)
    const withNested = splitAt(original, [0], 'v')
    expect(removeSplit(withNested, [0])).toEqual(original)
  })
})

describe('updateRatio', () => {
  it('cambia el ratio de la raíz', () => {
    const t = updateRatio(shelvesToTree(1), [], 0.3)
    expect(t.ratio).toBe(0.3)
  })

  it('acota valores fuera de [0.02, 0.98]', () => {
    expect(updateRatio({ split: 'h', ratio: 0.5, children: [{ split: null }, { split: null }] }, [], 5).ratio).toBe(0.98)
    expect(updateRatio({ split: 'h', ratio: 0.5, children: [{ split: null }, { split: null }] }, [], -5).ratio).toBe(0.02)
  })

  it('cambia el ratio de un nodo anidado sin tocar el resto del árbol', () => {
    const t = splitAt(shelvesToTree(1), [0], 'v')
    const updated = updateRatio(t, [0], 0.25)
    expect(updated.children[0].ratio).toBe(0.25)
    expect(updated.children[1]).toEqual({ split: null })
  })
})
