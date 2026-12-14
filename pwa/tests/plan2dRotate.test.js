import { describe, it, expect } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { solidFootprintXZ } from '../src/engine/drawnSolidShape.js'
import { useProjectStore } from '../src/stores/project.js'

describe('girar en 2D', () => {
  it('huella en planta de una figura sobre el piso, y girada 90°', () => {
    const sol = { plane: { origin: [1000, 0, 500], normal: [0, 1, 0], xAxis: [1, 0, 0] }, profile: [[0, 0], [600, 0], [600, 300], [0, 300]], height: 400, rotationDeg: 0 }
    const box = (P) => ({ w: Math.max(...P.map((q) => q.x)) - Math.min(...P.map((q) => q.x)), d: Math.max(...P.map((q) => q.z)) - Math.min(...P.map((q) => q.z)) })
    expect(box(solidFootprintXZ(sol))).toEqual({ w: 600, d: 300 })
    const r = box(solidFootprintXZ({ ...sol, rotationDeg: 90 }))
    expect(r.w).toBeCloseTo(300)
    expect(r.d).toBeCloseTo(600)
  })
  it('pieza separada: setDetachedRotation normaliza 0–360 y respeta el bloqueo', () => {
    setActivePinia(createPinia())
    const s = useProjectStore()
    const m = s.addModule('base_1_puerta')
    s.separatePiece(m.id, m.pieces.find((p) => p.name === 'Lateral izquierdo').id)
    const dp = s.detachedPieces[0]
    s.setDetachedRotation(dp.id, -90)
    expect(dp.transform.rotation_y).toBe(270)
    dp.locked = true
    s.setDetachedRotation(dp.id, 10)
    expect(dp.transform.rotation_y).toBe(270)
  })
})
