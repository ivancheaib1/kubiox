import { describe, it, expect } from 'vitest'
import { cutFromDrawnSolid, shouldApplyCutToDrawnSolid, drawnSolidHasOpening } from '../src/engine/drawnSolidToOpening.js'

describe('cutFromDrawnSolid', () => {
  const solid = {
    id: 'sol-1',
    name: 'Sólido 1',
    plane: { origin: [500, 0, 300], normal: [0, 0, 1], xAxis: [1, 0, 0] },
    profile: [[-200, -300], [200, -300], [200, 300], [-200, 300]],
    height: 400,
    color: '#b0b0b0',
    rotationDeg: 0
  }

  it('por defecto es pasante (depth: "through")', () => {
    const cut = cutFromDrawnSolid(solid)
    expect(cut.depth).toBe('through')
  })

  it('con through:false usa depthMm como profundidad ciega en mm', () => {
    const cut = cutFromDrawnSolid(solid, { through: false, depthMm: 80 })
    expect(cut.depth).toBe(80)
  })

  it('copia el plano tal cual (mismo origin/normal/xAxis)', () => {
    const cut = cutFromDrawnSolid(solid)
    expect(cut.plane).toEqual(solid.plane)
    expect(cut.plane).not.toBe(solid.plane) // copia, no la misma referencia
  })

  it('copia el perfil punto por punto, sin mutar el original', () => {
    const cut = cutFromDrawnSolid(solid)
    expect(cut.profile).toEqual(solid.profile)
    expect(cut.profile).not.toBe(solid.profile)
    cut.profile[0][0] = 9999
    expect(solid.profile[0][0]).toBe(-200) // el original no cambió
  })

  it('no incluye campos del solid que addCut no espera (color, rotationDeg, height, id, name)', () => {
    const cut = cutFromDrawnSolid(solid)
    expect(Object.keys(cut).sort()).toEqual(['depth', 'plane', 'profile'])
  })

  it('con rotationDeg: 90 rota el perfil UV alrededor del origen (x hacia y)', () => {
    const rotated = {
      ...solid,
      profile: [[10, 0], [10, 5], [0, 5], [0, 0]],
      rotationDeg: 90
    }
    const cut = cutFromDrawnSolid(rotated)
    // fórmula: [u*cos90 - v*sin90, u*sin90 + v*cos90] = [-v, u]
    // (cos/sin de 90° en punto flotante no dan 0 exacto, toBeCloseTo tolera eso)
    const expected = [[0, 10], [-5, 10], [-5, 0], [0, 0]]
    cut.profile.forEach(([u, v], i) => {
      expect(u).toBeCloseTo(expected[i][0])
      expect(v).toBeCloseTo(expected[i][1])
    })
  })

  it('con rotationDeg: 0 (o ausente) el perfil no cambia (fixture existente)', () => {
    const cut = cutFromDrawnSolid(solid)
    expect(cut.profile).toEqual(solid.profile)
  })
})

describe('shouldApplyCutToDrawnSolid', () => {
  it('excluye el drawnSolid del que salió el corte (mismo id que sourceDrawnSolidId)', () => {
    const cut = { id: 'cut-1', sourceDrawnSolidId: 'sol-1' }
    expect(shouldApplyCutToDrawnSolid(cut, 'sol-1')).toBe(false)
  })

  it('un corte de la herramienta Hueco (sin sourceDrawnSolidId) sí aplica a cualquier drawnSolid que toque', () => {
    const cut = { id: 'cut-1' }
    expect(shouldApplyCutToDrawnSolid(cut, 'sol-1')).toBe(true)
  })

  it('un corte de "Hacer abertura" sigue aplicando a OTROS drawnSolids distintos del suyo', () => {
    const cut = { id: 'cut-1', sourceDrawnSolidId: 'sol-1' }
    expect(shouldApplyCutToDrawnSolid(cut, 'sol-2')).toBe(true)
  })

  it('meshDrawnSolidId undefined (pieza/pared normal, no un drawnSolid) siempre aplica', () => {
    const cut = { id: 'cut-1', sourceDrawnSolidId: 'sol-1' }
    expect(shouldApplyCutToDrawnSolid(cut, undefined)).toBe(true)
  })
})

describe('drawnSolidHasOpening', () => {
  it('true cuando algún corte tiene sourceDrawnSolidId == este dibujo', () => {
    const cuts = [{ id: 'cut-1', sourceDrawnSolidId: 'sol-1' }]
    expect(drawnSolidHasOpening(cuts, 'sol-1')).toBe(true)
  })

  it('false cuando ningún corte referencia este dibujo (dibujo sin abertura, o cortes de otros dibujos)', () => {
    const cuts = [{ id: 'cut-1', sourceDrawnSolidId: 'sol-2' }, { id: 'cut-2' }]
    expect(drawnSolidHasOpening(cuts, 'sol-1')).toBe(false)
  })

  it('false con lista de cortes vacía', () => {
    expect(drawnSolidHasOpening([], 'sol-1')).toBe(false)
  })

  it('true de nuevo tras volver a agregar un corte para el mismo dibujo (re-crear tras borrar)', () => {
    const cuts = [{ id: 'cut-2', sourceDrawnSolidId: 'sol-1' }]
    expect(drawnSolidHasOpening(cuts, 'sol-1')).toBe(true)
  })
})
