import { describe, it, expect } from 'vitest'
import { wallModulePlacement, WALL_DEFAULT_Y_MM } from '../src/engine/Placement.js'

const env = { dimensions: { length: 4000, width: 3000, height: 2600 } }
const base = (x, z, h = 720) => ({ id: `b${x}`, transform: { x, y: 0, z, rotation_y: 0 }, parameters: { width: 800, depth: 550, height: h }, structure: {} })
const dims = { width: 800, depth: 350, height: 720 }

describe('alacena nueva', () => {
  it('va siempre a 1450 mm del piso, con o sin bajos (y sea cual sea su alto)', () => {
    expect(WALL_DEFAULT_Y_MM).toBe(1450)
    expect(wallModulePlacement([base(300, 0)], dims, env).y).toBe(1450)
    expect(wallModulePlacement([base(300, 0, 870)], dims, env).y).toBe(1450)
    expect(wallModulePlacement([], dims, env).y).toBe(1450)
  })

  it('con el bajo contra la pared, queda alineada atrás con él', () => {
    const t = wallModulePlacement([base(300, 0)], dims, env)
    expect(t).toMatchObject({ x: 300, z: 0 })
  })

  it('con el bajo suelto en medio del ambiente, va contra la pared del fondo', () => {
    const t = wallModulePlacement([base(1600, 1225)], dims, env)
    expect(t).toMatchObject({ x: 1600, z: 0 })
  })

  it('sin ambiente, sigue alineada con el bajo aunque esté lejos del origen', () => {
    const t = wallModulePlacement([base(1600, 1225)], dims, null)
    expect(t.z).toBe(1225)
  })
})
