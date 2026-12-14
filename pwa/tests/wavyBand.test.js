import { describe, it, expect } from 'vitest'
import { wavyBandOutline } from '../src/engine/WavyBand.js'

describe('wavyBandOutline', () => {
  it('outer e inner son simétricos respecto al eje central', () => {
    const { outer, inner } = wavyBandOutline(0.5, 0.004)
    expect(outer).toHaveLength(inner.length)
    for (let i = 0; i < outer.length; i++) {
      expect(inner[i][1]).toBeCloseTo(-outer[i][1])
      expect(inner[i][0]).toBeCloseTo(outer[i][0])
    }
  })

  it('los extremos quedan al ras del ancho base (sin salto en la unión)', () => {
    const thin = 0.004
    const { outer } = wavyBandOutline(0.5, thin)
    expect(outer[0][1]).toBeCloseTo(thin / 2)
    expect(outer[outer.length - 1][1]).toBeCloseTo(thin / 2)
  })

  it('pos recorre de -length/2 a +length/2', () => {
    const { outer } = wavyBandOutline(0.6, 0.004)
    expect(outer[0][0]).toBeCloseTo(-0.3)
    expect(outer[outer.length - 1][0]).toBeCloseTo(0.3)
  })

  it('cantidad de ondas: 1 cada 5cm aprox, acotado entre 3 y 12', () => {
    expect(wavyBandOutline(0.5, 0.004).waves).toBe(10)
    expect(wavyBandOutline(0.02, 0.004).waves).toBe(3) // pieza muy corta -> mínimo 3
    expect(wavyBandOutline(3, 0.004).waves).toBe(12) // pieza muy larga -> máximo 12
  })

  it('respeta la cantidad de puntos pedida (steps+1)', () => {
    const { outer, inner } = wavyBandOutline(0.5, 0.004, { steps: 10 })
    expect(outer).toHaveLength(11)
    expect(inner).toHaveLength(11)
  })
})
