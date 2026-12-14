import { describe, it, expect } from 'vitest'
import { paintEntryFor, applyPiecePaint } from '../src/engine/paint.js'

describe('engine/paint — paintEntryFor', () => {
  it('material del catálogo: setea material_id y limpia custom_color', () => {
    expect(paintEntryFor({ type: 'material', id: 'MEL-NEG-18' }))
      .toEqual({ material_id: 'MEL-NEG-18', custom_color: null })
  })

  it('color libre: setea custom_color y NO incluye material_id (no se toca el del BOM)', () => {
    const entry = paintEntryFor({ type: 'color', hex: '#ff8800' })
    expect(entry).toEqual({ custom_color: '#ff8800' })
    expect('material_id' in entry).toBe(false)
  })

  it('type "module" (usar material del módulo) devuelve null = borrar el override', () => {
    expect(paintEntryFor({ type: 'module' })).toBe(null)
  })

  it('spec null o tipo desconocido devuelve null', () => {
    expect(paintEntryFor(null)).toBe(null)
    expect(paintEntryFor({ type: 'otra_cosa' })).toBe(null)
  })
})

describe('engine/paint — applyPiecePaint', () => {
  it('estampa material_id y custom_color por nombre de pieza', () => {
    const pieces = [
      { name: 'Puerta', material_id: 'MEL-BLA-18', custom_color: null },
      { name: 'Lateral izquierdo', material_id: 'MEL-BLA-18', custom_color: null }
    ]
    applyPiecePaint(pieces, {
      'Puerta': { material_id: 'MEL-NEG-18', custom_color: null },
      'Lateral izquierdo': { custom_color: '#ff0000' }
    })
    expect(pieces[0]).toEqual({ name: 'Puerta', material_id: 'MEL-NEG-18', custom_color: null })
    expect(pieces[1]).toEqual({ name: 'Lateral izquierdo', material_id: 'MEL-BLA-18', custom_color: '#ff0000' })
  })

  it('una entrada de color NO toca material_id (solo estampa las claves presentes)', () => {
    const pieces = [{ name: 'X', material_id: 'MDF-CRU-3', custom_color: null }]
    applyPiecePaint(pieces, { 'X': { custom_color: '#123456' } })
    expect(pieces[0].material_id).toBe('MDF-CRU-3')
    expect(pieces[0].custom_color).toBe('#123456')
  })

  it('una entrada de material NO toca custom_color (solo estampa las claves presentes)', () => {
    const pieces = [{ name: 'X', material_id: 'MDF-CRU-3', custom_color: '#abc123' }]
    applyPiecePaint(pieces, { 'X': { material_id: 'MEL-NEG-18' } })
    expect(pieces[0].material_id).toBe('MEL-NEG-18')
    expect(pieces[0].custom_color).toBe('#abc123')
  })

  it('piezas sin entrada en el mapa quedan intactas', () => {
    const pieces = [{ name: 'Sin pintar', material_id: 'MEL-BLA-18', custom_color: null }]
    applyPiecePaint(pieces, { 'Otra': { custom_color: '#000' } })
    expect(pieces[0]).toEqual({ name: 'Sin pintar', material_id: 'MEL-BLA-18', custom_color: null })
  })

  it('map falsy no rompe', () => {
    const pieces = [{ name: 'X', material_id: 'MEL-BLA-18', custom_color: null }]
    expect(() => applyPiecePaint(pieces, undefined)).not.toThrow()
    expect(() => applyPiecePaint(pieces, null)).not.toThrow()
    expect(applyPiecePaint(pieces, null)).toBe(pieces)
  })
})
