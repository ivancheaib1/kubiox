import { describe, it, expect } from 'vitest'
import { snapMm, axisFromNormal, axisParamAtRay, pixelsAlongAxis, slideDirectionX, closestParam, paramLimits } from '../src/components/viewer/PushPullTool.js'

describe('PushPullTool', () => {
  it('snapMm redondea a múltiplos de 5', () => {
    expect(snapMm(802.3)).toBe(800)
    expect(snapMm(803)).toBe(805)
    expect(snapMm(-7)).toBe(-5)
  })

  it('axisFromNormal mapea normal de cara a parámetro del módulo', () => {
    expect(axisFromNormal({ x: 1, y: 0, z: 0 })).toMatchObject({ param: 'width', sign: 1 })
    expect(axisFromNormal({ x: 0, y: -1, z: 0 })).toMatchObject({ param: 'height', sign: -1 })
    expect(axisFromNormal({ x: 0, y: 0.01, z: 0.99 })).toMatchObject({ param: 'depth', sign: 1 })
  })

  it('axisParamAtRay: punto más cercano del eje a un rayo', () => {
    // Eje X desde el origen; rayo vertical que baja en x=2 → t=2
    const t = axisParamAtRay(
      { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 },
      { origin: { x: 2, y: 0, z: 5 }, direction: { x: 0, y: 0, z: -1 } }
    )
    expect(t).toBeCloseTo(2)
  })

  describe('pixelsAlongAxis (reemplaza axisParamAtRay en el push/pull real — ver ThreeViewer.vue)', () => {
    it('eje horizontal en pantalla: el arrastre horizontal se proyecta 1:1', () => {
      expect(pixelsAlongAxis({ x: 10, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(10)
      expect(pixelsAlongAxis({ x: -10, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(-10)
    })

    it('eje diagonal en pantalla: proyección (producto punto normalizado)', () => {
      // eje a 45°, arrastre puramente horizontal → mitad de la magnitud (cos 45°)
      const r = pixelsAlongAxis({ x: 10, y: 0 }, { x: 10, y: 10 })
      expect(r).toBeCloseTo(10 * Math.SQRT1_2)
    })

    it('arrastre perpendicular al eje no suma nada', () => {
      expect(pixelsAlongAxis({ x: 0, y: 10 }, { x: 10, y: 0 })).toBeCloseTo(0)
    })

    it('eje degenerado (proyección casi un punto, cámara mirando de frente la cara empujada): cae a arrastre vertical, arriba = agrandar', () => {
      // Antes de este fallback, este caso llegaba a axisParamAtRay y un
      // arrastre de pocos píxeles podía saltar la dimensión de punta a punta
      // del rango permitido (bug reportado: pared que "se estira/achica
      // completo" en vez de seguir el mouse).
      expect(pixelsAlongAxis({ x: 0, y: -10 }, { x: 0.001, y: 0.001 })).toBeCloseTo(10)
      expect(pixelsAlongAxis({ x: 0, y: 10 }, { x: 0, y: 0 })).toBeCloseTo(-10)
    })

    it('umbral configurable (minAxisLenPx)', () => {
      // longitud 3 > default mínimo (2) → NO es degenerado, se usa la dirección real
      expect(pixelsAlongAxis({ x: 5, y: 0 }, { x: 3, y: 0 })).toBeCloseTo(5)
      // con un umbral más alto, la misma longitud 3 SÍ cuenta como degenerada
      expect(pixelsAlongAxis({ x: 5, y: 0 }, { x: 3, y: 0 }, 5)).toBeCloseTo(0)
    })
  })

  it('slideDirectionX: hinge "right" desliza hacia +X, hinge "left" hacia -X (la hoja se superpone con su vecina, no se aleja)', () => {
    expect(slideDirectionX('right')).toBe(1)
    expect(slideDirectionX('left')).toBe(-1)
  })

  describe('closestParam (módulos rotados — pared izquierda/derecha, rotation_y=90)', () => {
    // Sin rotar: los ejes locales width/height/depth coinciden con los mundiales.
    const axesIdentity = { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } }
    // rotation_y=90°: el ancho local (antes +X) ahora apunta a mundo +Z (o -Z según
    // convención), y el grosor local (antes +Z) ahora apunta a mundo -X — el caso
    // real de una pared "izquierda"/"derecha" (createBoundaryWallModule).
    const axesRotated90 = { x: { x: 0, y: 0, z: 1 }, y: { x: 0, y: 1, z: 0 }, z: { x: -1, y: 0, z: 0 } }

    it('sin rotar: igual que axisFromNormal', () => {
      expect(closestParam({ x: 1, y: 0, z: 0 }, axesIdentity)).toMatchObject({ param: 'width' })
      expect(closestParam({ x: 0, y: 0, z: 1 }, axesIdentity)).toMatchObject({ param: 'depth' })
    })

    it('pared rotada 90°: la cara larga (normal mundial Z) sigue siendo "width", no "depth"', () => {
      // Antes del fix, axisFromNormal(normal) con esta misma normal mundial
      // devolvía 'depth' (Z→depth a ciegas) — el bug reportado: no se podía
      // estirar el largo real de la pared, solo alto/grosor.
      expect(closestParam({ x: 0, y: 0, z: 1 }, axesRotated90)).toMatchObject({ param: 'width' })
    })

    it('pared rotada 90°: la cara de grosor (normal mundial X) sigue siendo "depth", no "width"', () => {
      expect(closestParam({ x: -1, y: 0, z: 0 }, axesRotated90)).toMatchObject({ param: 'depth' })
    })

    it('la altura no depende de la rotación en Y', () => {
      expect(closestParam({ x: 0, y: 1, z: 0 }, axesRotated90)).toMatchObject({ param: 'height' })
    })
  })

  describe('paramLimits (mismo límite en drag, RightPanel y ContextBar)', () => {
    it('mueble: width tope 4000mm (~un placard), igual que antes', () => {
      expect(paramLimits(false, 'width')).toEqual([200, 4000])
    })

    it('pared: sin tope real en ningún parámetro — el usuario pidió poder estirarla sin límite', () => {
      expect(paramLimits(true, 'width')).toEqual([1, Infinity])
      expect(paramLimits(true, 'height')).toEqual([1, Infinity])
      expect(paramLimits(true, 'depth')).toEqual([1, Infinity])
    })

    it('parámetro desconocido cae al límite de mueble como fallback', () => {
      expect(paramLimits(false, 'thickness')).toEqual([50, 4000])
      expect(paramLimits(true, 'thickness')).toEqual([50, 4000])
    })
  })
})
