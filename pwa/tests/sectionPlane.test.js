import { describe, it, expect } from 'vitest'
import { sectionPlaneParams } from '../src/engine/sectionPlane.js'

describe('engine/sectionPlane', () => {
  it('eje X sin flip: normal +X, constant = -offset en metros', () => {
    expect(sectionPlaneParams('x', 500, false)).toEqual({ normal: [1, 0, 0], constant: -0.5 })
  })
  it('eje X con flip: normal -X, constant = +offset en metros', () => {
    expect(sectionPlaneParams('x', 500, true)).toEqual({ normal: [-1, 0, 0], constant: 0.5 })
  })
  it('eje Y y Z usan el componente correcto de la normal', () => {
    expect(sectionPlaneParams('y', 200, false)).toEqual({ normal: [0, 1, 0], constant: -0.2 })
    expect(sectionPlaneParams('z', 0, false)).toEqual({ normal: [0, 0, 1], constant: 0 })
  })
  it('offset 0 da constant 0 en ambos sentidos', () => {
    expect(sectionPlaneParams('z', 0, true)).toEqual({ normal: [0, 0, -1], constant: 0 })
  })
})
