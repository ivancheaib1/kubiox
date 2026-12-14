import { describe, it, expect } from 'vitest'
import { fitLogo } from '../src/exporters/logoFit.js'

describe('fitLogo', () => {
  it('logo cuadrado (ícono/redondo): se ajusta a la caja de 24×24 preservando 1:1', () => {
    const { w, h } = fitLogo(500, 500)
    expect(w).toBeCloseTo(24)
    expect(h).toBeCloseTo(24)
  })

  it('logo casi cuadrado (dentro del margen 0.85-1.15) también usa la caja de ícono', () => {
    const { w, h } = fitLogo(300, 280) // ratio ≈ 1.07
    expect(Math.max(w, h)).toBeCloseTo(24)
    expect(w / h).toBeCloseTo(300 / 280)
  })

  it('logo ancho (wordmark): se ajusta a 34×20 preservando la proporción, sin deformar', () => {
    const { w, h } = fitLogo(900, 200) // ratio 4.5, mucho más ancho que alto
    expect(w).toBeCloseTo(34)
    expect(h).toBeCloseTo(34 / 4.5)
    expect(w / h).toBeCloseTo(900 / 200)
  })

  it('logo muy alto (más alto que ancho, wordmark vertical): limita por la altura (20mm)', () => {
    const { w, h } = fitLogo(150, 400) // ratio 0.375, fuera del margen de ícono
    expect(h).toBeCloseTo(20)
    expect(w).toBeCloseTo(20 * (150 / 400))
  })

  it('sin datos de tamaño (0 o undefined): cae a la caja de ícono tal cual, sin reventar', () => {
    expect(fitLogo(0, 0)).toEqual({ w: 24, h: 24 })
    expect(fitLogo(undefined, undefined)).toEqual({ w: 24, h: 24 })
    expect(fitLogo(100, 0)).toEqual({ w: 24, h: 24 })
  })
})
