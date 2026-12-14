import { describe, it, expect } from 'vitest'
import {
  removeOpeningsForModule,
  wallModuleOpeningTransform,
  wallModuleAxis,
  wallModuleNormal,
  cycleWallRef,
  wallRefExtent
} from '../src/engine/WallOpenings.js'

describe('removeOpeningsForModule', () => {
  it('quita solo las aberturas que apuntan al módulo eliminado', () => {
    const openings = [
      { wallModuleId: 'mod-1', x: 100 },
      { wall: 'back', x: 200 },
      { wallModuleId: 'mod-2', x: 300 }
    ]
    const result = removeOpeningsForModule(openings, 'mod-1')
    expect(result).toEqual([{ wall: 'back', x: 200 }, { wallModuleId: 'mod-2', x: 300 }])
  })

  it('no toca las aberturas de paredes fijas ni de otros módulos', () => {
    const openings = [{ wall: 'left', x: 50 }]
    expect(removeOpeningsForModule(openings, 'mod-9')).toEqual(openings)
  })

  it('no muta el array original', () => {
    const openings = [{ wallModuleId: 'mod-1', x: 100 }]
    removeOpeningsForModule(openings, 'mod-1')
    expect(openings).toHaveLength(1)
  })
})

describe('wallModuleOpeningTransform', () => {
  const dims = { width: 2000, depth: 18 }
  const opening = { x: 300, width: 800, height: 2000, sill: 0 }

  it('pared sin rotación: la abertura queda en el plano medio del espesor', () => {
    const transform = { x: 1000, y: 0, z: 500, rotation_y: 0 }
    const r = wallModuleOpeningTransform(transform, dims, opening)
    expect(r.x).toBeCloseTo(1700) // 1000 + (300+400)
    expect(r.y).toBeCloseTo(1000) // 0 + (0+2000/2)
    expect(r.z).toBeCloseTo(509) // 500 + 18/2
    expect(r.rotationY).toBeCloseTo(0)
  })

  it('pared rotada 90°: el ancho de la pared pasa a mundo Z', () => {
    const transform = { x: 1000, y: 0, z: 500, rotation_y: 90 }
    const r = wallModuleOpeningTransform(transform, dims, opening)
    expect(r.x).toBeCloseTo(2000) // 1000 + 1000 (WC, ox*cos(90)=0)
    expect(r.z).toBeCloseTo(809) // 500 + 9 + 300 (DC - ox*sin(90), ox=-300)
    expect(r.rotationY).toBeCloseTo(Math.PI / 2)
  })

  it('pared rotada en ángulo libre (30°): fórmula trigonométrica', () => {
    const transform = { x: 1000, y: 0, z: 500, rotation_y: 30 }
    const r = wallModuleOpeningTransform(transform, dims, opening)
    // WC=1000, ox=700-1000=-300, theta=30°
    expect(r.x).toBeCloseTo(1000 + 1000 + (-300) * Math.cos(Math.PI / 6), 3)
    expect(r.z).toBeCloseTo(500 + 9 - (-300) * Math.sin(Math.PI / 6), 3)
  })
})

describe('wallModuleAxis / wallModuleNormal', () => {
  it('sin rotación: eje = +X mundo, normal = +Z mundo', () => {
    const t = { rotation_y: 0 }
    const axis = wallModuleAxis(t)
    expect(axis.x).toBeCloseTo(1)
    expect(axis.z).toBeCloseTo(0)
    const normal = wallModuleNormal(t)
    expect(normal.x).toBeCloseTo(0)
    expect(normal.z).toBeCloseTo(1)
  })

  it('rotada 90°: eje = -Z mundo, normal = +X mundo', () => {
    const t = { rotation_y: 90 }
    const axis = wallModuleAxis(t)
    expect(axis.x).toBeCloseTo(0)
    expect(axis.z).toBeCloseTo(-1)
    const normal = wallModuleNormal(t)
    expect(normal.x).toBeCloseTo(1)
    expect(normal.z).toBeCloseTo(0)
  })
})

describe('cycleWallRef', () => {
  const refs = ['back', 'left', 'right', 'mod-1', 'mod-2']

  it('da la siguiente referencia de la lista', () => {
    expect(cycleWallRef(refs, 'back')).toBe('left')
    expect(cycleWallRef(refs, 'right')).toBe('mod-1')
  })

  it('da la vuelta al llegar al final', () => {
    expect(cycleWallRef(refs, 'mod-2')).toBe('back')
  })

  it('si la referencia actual no está en la lista, devuelve la primera', () => {
    expect(cycleWallRef(refs, 'mod-borrado')).toBe('back')
  })
})

describe('wallRefExtent', () => {
  const env = { dimensions: { length: 4000, width: 3000, height: 2600 } }
  const modules = [{ id: 'mod-1', isWall: true, parameters: { width: 2400, height: 2000 } }]

  it('pared fija back usa length/height del ambiente', () => {
    expect(wallRefExtent('back', env, modules)).toEqual({ length: 4000, height: 2600 })
  })

  it('pared fija left/right usa width/height del ambiente', () => {
    expect(wallRefExtent('left', env, modules)).toEqual({ length: 3000, height: 2600 })
  })

  it('pared-módulo usa sus propias dimensiones', () => {
    expect(wallRefExtent('mod-1', env, modules)).toEqual({ length: 2400, height: 2000 })
  })

  it('referencia inexistente cae al comportamiento de left/right (ambiente)', () => {
    expect(wallRefExtent('mod-borrado', env, modules)).toEqual({ length: 3000, height: 2600 })
  })
})

describe('addOpeningItem (biblioteca → pared)', () => {
  it('va a la pared seleccionada, centrada; o donde se soltó', async () => {
    const { setActivePinia, createPinia } = await import('pinia')
    const { useProjectStore } = await import('../src/stores/project.js')
    const { getOpeningItem } = await import('../src/engine/openingsCatalog.js')
    setActivePinia(createPinia())
    const s = useProjectStore()
    s.createEnvironment()
    const env = s.current.environments[0]
    const left = s.modules.find((m) => m.boundaryWall === 'left')
    s.selectModule(left.id)
    const o = s.addOpeningItem(getOpeningItem('ab_puerta_80'))
    expect(o.wallModuleId).toBe(left.id)
    expect(o.x).toBe(Math.round((left.parameters.width - 800) / 2))
    expect(s.selectedOpeningIndex).toBe(env.openings.length - 1)
    const back = s.modules.find((m) => m.boundaryWall === 'back')
    const w = s.addOpeningItem(getOpeningItem('ab_ventana_corrediza'), { wallRef: back.id, x: 1000 })
    expect(w).toMatchObject({ wallModuleId: back.id, x: 400, sill: 900, style: 'sliding' })
  })
})
