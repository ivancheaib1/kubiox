import { describe, it, expect } from 'vitest'
import { roundedRectContour, applyCornerRadiusToOverrides, frenchCleatContour } from '../src/engine/PieceShape.js'

describe('roundedRectContour', () => {
  it('sin radios da un rectángulo simple (4 lados, sin curvas)', () => {
    const segs = roundedRectContour(0.6, 0.4, {})
    const types = segs.map((s) => s.type)
    expect(types).toEqual(['move', 'line', 'line', 'line', 'line'])
  })

  it('una esquina al 100% da radio = mitad del lado más corto', () => {
    const segs = roundedRectContour(0.6, 0.4, { uv10: 100 })
    const quad = segs.find((s) => s.type === 'quadratic')
    expect(quad).toBeTruthy()
    // uv10 = esquina (u+,v-); shortSide=min(0.6,0.4)=0.4 → radio=0.2
    // punto final de la curva: (hu, -hv+radio) = (0.3, -0.2+0.2) = (0.3, 0)
    expect(quad.to.u).toBeCloseTo(0.3)
    expect(quad.to.v).toBeCloseTo(0)
  })

  it('el radio nunca supera la mitad del lado más corto, incluso en piezas muy alargadas', () => {
    const segs = roundedRectContour(2, 0.1, { uv00: 100, uv10: 100 })
    const [uv10Quad, uv00Quad] = segs.filter((s) => s.type === 'quadratic')
    // shortSide = min(2, 0.1) = 0.1 → radio = 0.05 (no 1, que daría un 100%
    // calculado sobre el lado largo)
    expect(uv10Quad.to.v).toBeCloseTo(0) // -hv + r = -0.05 + 0.05
    expect(uv00Quad.to.u).toBeCloseTo(-0.95) // -hu + r = -1 + 0.05
  })

  it('el contorno queda cerrado: el último punto vuelve al primero', () => {
    const segs = roundedRectContour(0.6, 0.4, { uv00: 30, uv10: 30, uv01: 30, uv11: 30 })
    const first = segs[0].to
    const last = segs[segs.length - 1].to
    expect(last.u).toBeCloseTo(first.u)
    expect(last.v).toBeCloseTo(first.v)
  })
})

describe('applyCornerRadiusToOverrides', () => {
  it('aplica el valor nuevo a cada pieza de la lista, agregando su entrada si no existía', () => {
    const result = applyCornerRadiusToOverrides({}, ['Puerta izq', 'Puerta der'], 'uv10', 60)
    expect(result['Puerta izq'].corner_radii.uv10).toBe(60)
    expect(result['Puerta der'].corner_radii.uv10).toBe(60)
  })

  it('preserva otras esquinas ya guardadas de una pieza que ya tenía overrides', () => {
    const existing = { 'Puerta izq': { corner_radii: { uv00: 30 } } }
    const result = applyCornerRadiusToOverrides(existing, ['Puerta izq'], 'uv10', 60)
    expect(result['Puerta izq'].corner_radii.uv00).toBe(30)
    expect(result['Puerta izq'].corner_radii.uv10).toBe(60)
  })

  it('no modifica piezas fuera de la lista ni el objeto original', () => {
    const existing = { 'Otra pieza': { corner_radii: { uv01: 15 } } }
    const result = applyCornerRadiusToOverrides(existing, ['Puerta izq'], 'uv10', 60)
    expect(result['Otra pieza'].corner_radii.uv01).toBe(15)
    expect(existing['Puerta izq']).toBeUndefined()
  })

  it('con una lista vacía de piezas devuelve los overrides existentes sin cambios', () => {
    const existing = { 'Puerta izq': { corner_radii: { uv00: 30 } } }
    const result = applyCornerRadiusToOverrides(existing, [], 'uv10', 60)
    expect(result).toEqual(existing)
  })
})

describe('frenchCleatContour', () => {
  it('4 puntos, trapecio rectángulo con el corte CENTRADO (no anclado a una esquina)', () => {
    const pts = frenchCleatContour(70, 18) // stripWidth=70, thickness=18
    expect(pts).toHaveLength(4)
    const hu = 35, hv = 9, cut = 18
    expect(pts[0]).toEqual({ u: -cut / 2, v: -hv }) // P1 (-9,-9)
    expect(pts[1]).toEqual({ u: hu, v: -hv }) // B (35,-9)
    expect(pts[2]).toEqual({ u: hu, v: hv }) // C (35,9)
    expect(pts[3]).toEqual({ u: cut / 2, v: hv }) // P2 (9,9)
  })

  it('el corte diagonal (P2→P1, la arista que cierra el contorno) es real a 45°', () => {
    const pts = frenchCleatContour(70, 18)
    const [P1, , , P2] = pts
    expect(P1.u - P2.u).toBeCloseTo(P1.v - P2.v) // mismo desplazamiento en u que en v
    expect(Math.abs(P1.u - P2.u)).toBeCloseTo(18) // = thickness
  })

  it('el corte centrado hace que la pieza rotada 180° sea el complemento EXACTO (no se superponen)', () => {
    // Verificación directa de la propiedad que rompía antes: reflejar (u,v)→(-u,-v)
    // cada punto de la mitad "derecha" debe dar exactamente los mismos 4 puntos que
    // esta función devolvería si describiera la mitad "izquierda" — es decir, los
    // puntos reflejados coinciden con la lista de puntos de la mitad derecha
    // reordenada, sin ningún desplazamiento residual en u.
    const pts = frenchCleatContour(70, 18)
    const reflected = pts.map((p) => ({ u: -p.u, v: -p.v }))
    // El punto reflejado de B(35,-9) es (-35,9) = D de la mitad izquierda; el
    // punto reflejado de P1(-9,-9) es (9,9) = P2 de ESTA MISMA lista (pts[3]) —
    // confirma que el corte pasa por el origen (sin offset), la propiedad que
    // faltaba antes de este fix.
    expect(reflected[0]).toEqual(pts[3]) // reflejo de P1 == P2
    expect(reflected[3]).toEqual(pts[0]) // reflejo de P2 == P1
  })

  it('stripWidth menor que el espesor: el corte se acota (consume el ancho completo, P1/P2 llegan a los bordes)', () => {
    const pts = frenchCleatContour(10, 18) // stripWidth=10 < thickness=18 → cut=10
    expect(pts[0].u).toBeCloseTo(-5) // -cut/2 = -stripWidth/2 = -hu: llega al borde izquierdo
    expect(pts[3].u).toBeCloseTo(5) // cut/2 = hu: llega al borde derecho (coincide con C.u)
  })
})

describe('placa con corte en L (esquinero)', () => {
  it('contorno en escalón (6 puntos) o en diagonal (5), y dos cajas para el dibujo del armado', async () => {
    const { lNotchRectContour, lNotchBoxes } = await import('../src/engine/PieceShape.js')
    expect(lNotchRectContour(864, 864, 332, 332, 'uv11')).toHaveLength(6)
    expect(lNotchRectContour(864, 864, 332, 332, 'uv10', true)).toHaveLength(5)
    const p = { box: { sx: 864, sy: 18, sz: 864, cx: 450, cy: 9, cz: 450 }, shape: { l_notch: { u: 332, v: 332, corner: 'uv11' } } }
    const [a, b] = lNotchBoxes(p)
    expect(a).toMatchObject({ sx: 864, sz: 532, cz: 284 })
    expect(b).toMatchObject({ sx: 532, sz: 332, cx: 284, cz: 716 })
  })
})
