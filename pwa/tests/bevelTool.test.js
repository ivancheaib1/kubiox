import { describe, it, expect } from 'vitest'
import { clampedBevelOffsets } from '../src/components/viewer/BevelTool.js'

describe('clampedBevelOffsets', () => {
  it('90°/90° no biselan nada', () => {
    const { offB, offT } = clampedBevelOffsets(600, 100, 90, 90)
    expect(offB).toBe(0)
    expect(offT).toBe(0)
  })

  it('pieza angosta (moldura): 45° con ancho chico frente al alto no se recorta', () => {
    const { offB, offT } = clampedBevelOffsets(80, 2000, 45, 90)
    expect(offB).toBeCloseTo(80)
    expect(offT).toBe(0)
  })

  it('pieza ancha y baja: el corte de un solo extremo no invade el otro (bug reportado)', () => {
    const { offB, offT } = clampedBevelOffsets(600, 100, 45, 90)
    expect(offB).toBeLessThan(100) // nunca llega a cruzar el extremo opuesto
    expect(offB + offT).toBeLessThanOrEqual(100 * 0.95 + 1e-6)
    expect(offT).toBe(0)
  })

  it('ambos extremos biselados: la suma nunca supera el alto', () => {
    const { offB, offT } = clampedBevelOffsets(100, 100, 45, 45)
    expect(offB + offT).toBeLessThanOrEqual(100 * 0.95 + 1e-6)
    expect(offB).toBeCloseTo(offT)
  })

  it('ángulo obtuso (>90°) da desplazamiento negativo, sin clamping si no cruza', () => {
    const { offB } = clampedBevelOffsets(100, 50, 135, 90)
    expect(offB).toBeCloseTo(-100)
  })
})
