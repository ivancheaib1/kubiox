import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { generateBOM } from '../src/engine/BOM.js'
import { getTemplate } from '../src/engine/templates.js'
import { footprintCorners, cornerWorldPosition } from '../src/engine/Placement.js'
import { useProjectStore } from '../src/stores/project.js'

const gen = (structurePatch = {}) => {
  const t = getTemplate('alto_abatible')
  const structure = { ...t.structure, ...structurePatch }
  return { id: 'm', structure, parameters: { ...t.defaults }, ...generateModule({ structure }, { ...t.defaults }) }
}

describe('alto abatible', () => {
  it('la puerta abre hacia arriba y el tirador va abajo, girando con ella', () => {
    const m = gen()
    const door = m.pieces.find((p) => p.type === 'door')
    const handle = m.pieces.find((p) => p.type === 'handle')
    expect(door.hinge).toBe('top')
    expect(handle.box.cy).toBeLessThan(door.box.cy) // abajo
    expect(handle.box.sx).toBeGreaterThan(handle.box.sy) // horizontal
    expect(handle.hinge_ref).toMatchObject({ hinge: 'top' })
  })
  it('rebatible: bisagra abajo y tirador arriba', () => {
    const m = gen({ door_hinge: 'bottom' })
    const door = m.pieces.find((p) => p.type === 'door')
    expect(door.hinge).toBe('bottom')
    expect(m.pieces.find((p) => p.type === 'handle').box.cy).toBeGreaterThan(door.box.cy)
  })
  it('el despiece suma 2 pistones por puerta abatible', () => {
    const bom = generateBOM([gen()])
    expect(bom.find((r) => r.name === 'Pistón / compás para puerta abatible')?.qty).toBe(2)
    expect(bom.find((r) => r.name === 'Bisagra cazoleta 35mm')?.qty).toBe(2)
  })
})

describe('cambiar medidas de un mueble girado', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('la esquina trasera izquierda queda quieta (no se despega de la pared)', () => {
    const s = useProjectStore()
    const m = s.addModule('base_2_puertas', { x: 0, y: 0, z: 0 })
    s.setRotationSelected('y', 90)
    const before = cornerWorldPosition(m.transform.x, m.transform.z, m.parameters, 90, footprintCorners(m.parameters)[0])
    s.updateSelectedParams({ width: 1200 })
    s.updateSelectedParams({ depth: 600 })
    const after = cornerWorldPosition(m.transform.x, m.transform.z, m.parameters, 90, footprintCorners(m.parameters)[0])
    expect(after.x).toBeCloseTo(before.x, 0)
    expect(after.z).toBeCloseTo(before.z, 0)
  })
  it('sin giro, la posición no cambia (como siempre)', () => {
    const s = useProjectStore()
    const m = s.addModule('base_2_puertas', { x: 300, y: 0, z: 50 })
    s.updateSelectedParams({ width: 1000 })
    expect(m.transform).toMatchObject({ x: 300, z: 50 })
  })
})
