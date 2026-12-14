import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project.js'

describe('bloquear elementos (candado)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('un módulo bloqueado no se mueve, no rota, no cambia de medida ni se borra (y avisa)', () => {
    const s = useProjectStore()
    const m = s.addModule('base_2_puertas', { x: 0, z: 0 })
    s.toggleLock('modules', m.id)
    const n0 = s.lockNoticeSignal
    s.moveModule(m.id, 500, 0, 500)
    s.rotateSelected('y', 90)
    s.updateSelectedParams({ width: 1200, material_id: 'MEL-NEG-18' })
    s.removeSelected()
    const mod = s.modules.find((x) => x.id === m.id)
    expect(mod).toBeTruthy()
    expect(mod.transform.x).toBe(0)
    expect(mod.transform.rotation_y || 0).toBe(0)
    expect(mod.parameters.width).not.toBe(1200)
    expect(mod.parameters.material_id).toBe('MEL-NEG-18') // el material sí se puede cambiar
    expect(s.lockNoticeSignal).toBeGreaterThan(n0)
    s.toggleLock('modules', m.id)
    s.moveModule(m.id, 500, 0, 500)
    expect(mod.transform.x).toBe(500)
  })

  it('al mover o borrar un grupo, lo bloqueado queda en su lugar', () => {
    const s = useProjectStore()
    const a = s.addModule('base_2_puertas', { x: 0, z: 0 })
    const b = s.addModule('base_2_puertas', { x: 1000, z: 0 })
    s.setLocked('modules', b.id, true)
    s.setGroupSelection({ modules: [a.id, b.id] })
    s.moveGroupBy(s.groupSnapshot(), 300, 0, 0)
    expect(s.modules.find((x) => x.id === a.id).transform.x).toBe(300)
    expect(s.modules.find((x) => x.id === b.id).transform.x).toBe(1000)
    s.removeGroup()
    expect(s.modules.map((x) => x.id)).toEqual([b.id])
  })

  it('bloquear todo el grupo (incluye paredes y piso)', () => {
    const s = useProjectStore()
    s.createEnvironment()
    const wall = s.modules.find((m) => m.isWall)
    const a = s.addModule('base_2_puertas', { x: 500, z: 0 })
    s.setGroupSelection({ modules: [a.id, wall.id], floor: true })
    expect(s.groupCount).toBe(3)
    s.setGroupLocked(true)
    expect(s.groupLocked).toBe(true)
    expect(s.current.environments[0].locked).toBe(true)
    const len = s.current.environments[0].dimensions.length
    s.updateEnvironment({ dimensions: { length: len + 1000 } })
    expect(s.current.environments[0].dimensions.length).toBe(len)
  })

  it('candado por pieza: no se borra ni se separa', () => {
    const s = useProjectStore()
    const m = s.addModule('base_2_puertas', { x: 0, z: 0 })
    const mod = s.modules.find((x) => x.id === m.id)
    const door = mod.pieces.find((p) => p.type === 'door')
    s.togglePieceLock(m.id, door.name)
    expect(s.isPieceLocked(mod, door.name)).toBe(true)
    s.selectPiece(m.id, door.id)
    s.removeSelectedPiece()
    expect(s.separatePiece(m.id, door.id)).toBeNull()
    expect(mod.pieces.some((p) => p.name === door.name)).toBe(true)
  })

  it('la copia de un módulo bloqueado nace desbloqueada', () => {
    const s = useProjectStore()
    const m = s.addModule('base_2_puertas', { x: 0, z: 0 })
    s.toggleLock('modules', m.id)
    s.duplicateModule(m.id)
    expect(s.modules.find((x) => x.id === s.selectedModuleId).locked).toBe(false)
  })
})
