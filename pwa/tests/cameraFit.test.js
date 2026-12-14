import { describe, it, expect } from 'vitest'
import { fitCameraToBox } from '../src/engine/cameraFit.js'

const approx = (a, b, eps = 1e-6) => Math.abs(a - b) < eps

describe('fitCameraToBox', () => {
  it('target es el centro del box', () => {
    const r = fitCameraToBox({ min: [0, 0, 0], max: [2, 4, 6] }, {})
    expect(r.target).toEqual([1, 2, 3])
  })

  it('la cámara se aleja en la dirección dada, a distancia > radio del box', () => {
    const box = { min: [-1, -1, -1], max: [1, 1, 1] } // radio ~1.732
    const r = fitCameraToBox(box, { fovDeg: 50, aspect: 1.6, dir: [0, 0, 1] })
    expect(r.target).toEqual([0, 0, 0])
    expect(approx(r.position[0], 0)).toBe(true)
    expect(approx(r.position[1], 0)).toBe(true)
    expect(r.position[2]).toBeGreaterThan(1.732)
  })

  it('un box más grande empuja la cámara más lejos', () => {
    const near = fitCameraToBox({ min: [0, 0, 0], max: [1, 1, 1] }, { dir: [0, 0, 1] })
    const far = fitCameraToBox({ min: [0, 0, 0], max: [10, 10, 10] }, { dir: [0, 0, 1] })
    const d = (r, c) => Math.hypot(r.position[0] - c[0], r.position[1] - c[1], r.position[2] - c[2])
    expect(d(far, far.target)).toBeGreaterThan(d(near, near.target))
  })

  it('un fov más chico aleja más la cámara', () => {
    const box = { min: [-1, -1, -1], max: [1, 1, 1] }
    const wide = fitCameraToBox(box, { fovDeg: 70, dir: [0, 0, 1] })
    const tele = fitCameraToBox(box, { fovDeg: 30, dir: [0, 0, 1] })
    expect(tele.position[2]).toBeGreaterThan(wide.position[2])
  })

  it('dir no normalizado se normaliza', () => {
    const box = { min: [-1, -1, -1], max: [1, 1, 1] }
    const a = fitCameraToBox(box, { dir: [0, 0, 5] })
    const b = fitCameraToBox(box, { dir: [0, 0, 1] })
    expect(approx(a.position[2], b.position[2])).toBe(true)
  })
})
