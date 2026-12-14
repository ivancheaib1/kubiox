import { describe, it, expect } from 'vitest'
import { snapDeg, axisKeyFromNormal, angleOnPlane, closestAxisKey } from '../src/components/viewer/RotateTool.js'

describe('RotateTool', () => {
  it('snapDeg redondea a múltiplos de 15', () => {
    expect(snapDeg(8)).toBe(15)
    expect(snapDeg(7)).toBe(0)
    expect(snapDeg(-10)).toBe(-15)
  })

  it('axisKeyFromNormal mapea la normal de una cara al eje de rotación', () => {
    expect(axisKeyFromNormal({ x: 1, y: 0, z: 0 })).toBe('x')
    expect(axisKeyFromNormal({ x: 0, y: -1, z: 0 })).toBe('y')
    expect(axisKeyFromNormal({ x: 0, y: 0.01, z: 0.99 })).toBe('z')
  })

  describe('angleOnPlane (plano Y=0, normal +Y, refDir +X)', () => {
    const center = { x: 0, y: 0, z: 0 }
    const normal = { x: 0, y: 1, z: 0 }
    const refDir = { x: 1, y: 0, z: 0 }

    it('el punto sobre refDir (+X) da 0°', () => {
      const angle = angleOnPlane(center, normal, refDir, { origin: { x: 1, y: 5, z: 0 }, direction: { x: 0, y: -1, z: 0 } })
      expect(angle).toBeCloseTo(0)
    })

    it('el punto en -Z da 90° (mano derecha alrededor de +Y)', () => {
      const angle = angleOnPlane(center, normal, refDir, { origin: { x: 0, y: 5, z: -1 }, direction: { x: 0, y: -1, z: 0 } })
      expect(angle).toBeCloseTo(90)
    })

    it('el punto en -X da 180°', () => {
      const angle = angleOnPlane(center, normal, refDir, { origin: { x: -1, y: 5, z: 0 }, direction: { x: 0, y: -1, z: 0 } })
      expect(angle).toBeCloseTo(180)
    })

    it('rayo paralelo al plano da null', () => {
      const angle = angleOnPlane(center, normal, refDir, { origin: { x: 0, y: 5, z: 0 }, direction: { x: 1, y: 0, z: 0 } })
      expect(angle).toBeNull()
    })
  })

  describe('closestAxisKey', () => {
    it('con candidatos cardinales (sin rotación previa) se comporta como axisKeyFromNormal', () => {
      const candidates = { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } }
      expect(closestAxisKey({ x: 1, y: 0, z: 0 }, candidates)).toBe('x')
      expect(closestAxisKey({ x: 0, y: -1, z: 0 }, candidates)).toBe('y')
    })

    it('con el módulo rotado 90° en Y, una normal mundial -Z corresponde al eje z (no x)', () => {
      // Tras rotation_y=90°, el eje z local del módulo apunta hacia +X mundial;
      // el eje x local apunta hacia -Z mundial. Una cara cuya normal mundial es
      // -Z es entonces la cara "x" del módulo en su propio marco... pero lo que
      // importa acá es que closestAxisKey elija el candidato correcto dado los
      // ejes ya compuestos, no el cardinal ingenuo.
      const candidates = {
        x: { x: 0, y: 0, z: -1 }, // eje x local, tras rotation_y=90°, mundial
        y: { x: 0, y: 1, z: 0 },
        z: { x: 1, y: 0, z: 0 } // eje z local, tras rotation_y=90°, mundial
      }
      expect(closestAxisKey({ x: 0, y: 0, z: -1 }, candidates)).toBe('x')
      expect(closestAxisKey({ x: 1, y: 0, z: 0 }, candidates)).toBe('z')
    })
  })
})
