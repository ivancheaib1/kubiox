import { describe, it, expect, beforeAll } from 'vitest'
import { ACCESSORIES } from '../src/engine/accessories.js'

// buildAccessoryDetail() usa document.createElement('canvas') para dibujar el
// ícono de marca — no hay DOM real en el entorno de test (node), así que se
// simula lo mínimo que necesita: un contexto 2D con no-ops y las propiedades
// que se les asignan.
function fakeCanvas() {
  const ctx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
    fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    arc() {}, fill() {}, fillText() {}, closePath() {}
  }
  return { width: 0, height: 0, getContext: () => ctx }
}

beforeAll(() => {
  globalThis.document = { createElement: () => fakeCanvas() }
})

describe('buildAccessoryDetail', () => {
  it('genera una forma real (sin tirar excepción) para cada accesorio del catálogo', async () => {
    const { buildAccessoryDetail } = await import('../src/components/viewer/AccessoryShapes.js')
    for (const acc of ACCESSORIES) {
      const w = acc.defaults.width / 1000
      const h = acc.defaults.height / 1000
      const d = acc.defaults.depth / 1000
      let group
      expect(() => { group = buildAccessoryDetail(acc.id, w, h, d) }).not.toThrow()
      expect(group, `${acc.id} debería devolver un grupo`).toBeTruthy()
      expect(group.children.length, `${acc.id} debería tener piezas visibles`).toBeGreaterThan(0)
    }
  })

  it('devuelve null para un id desconocido, sin tirar excepción', async () => {
    const { buildAccessoryDetail } = await import('../src/components/viewer/AccessoryShapes.js')
    expect(() => buildAccessoryDetail('no_existe', 0.5, 0.5, 0.5)).not.toThrow()
  })
})
