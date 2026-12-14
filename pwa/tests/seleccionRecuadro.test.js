import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project.js'

const rect = (w, d) => [[0, 0], [w, 0], [w, d], [0, d]]

describe('selección por recuadro (grupo)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  function setup() {
    const s = useProjectStore()
    const a = s.addModule('cajonero_3', { x: 0, z: 0 })
    const b = s.addModule('base_2_puertas', { x: 1000, z: 0 })
    const c = s.addModule('base_2_puertas', { x: 3000, z: 0 })
    const sol = s.addDrawnSolid({ plane: { origin: [500, 0, 900], normal: [0, 1, 0], xAxis: [1, 0, 0] }, profile: rect(400, 300), height: 18 })
    return { s, a, b, c, sol }
  }

  it('selecciona varios elementos; el primer mueble queda como principal', () => {
    const { s, a, b, sol } = setup()
    s.setGroupSelection({ modules: [a.id, b.id], solids: [sol] })
    expect(s.groupCount).toBe(3)
    expect(s.selectedModuleId).toBe(a.id)
  })

  it('un solo elemento en el recuadro = selección normal, sin grupo', () => {
    const { s, b } = setup()
    s.setGroupSelection({ modules: [b.id] })
    expect(s.groupCount).toBe(0)
    expect(s.selectedModuleId).toBe(b.id)
  })

  it('Shift/Ctrl suma al grupo', () => {
    const { s, a, b, c } = setup()
    s.setGroupSelection({ modules: [a.id, b.id] })
    s.setGroupSelection({ modules: [c.id] }, true)
    expect(s.groupSelection.modules).toEqual([a.id, b.id, c.id])
  })

  it('mover el grupo desplaza todo lo mismo (muebles y figuras), sin bajar del piso', () => {
    const { s, a, b, c, sol } = setup()
    s.setGroupSelection({ modules: [a.id, b.id], solids: [sol] })
    const snap = s.groupSnapshot()
    s.moveGroupBy(snap, 250, -50, 100)
    const m = (id) => s.modules.find((x) => x.id === id).transform
    expect([m(a.id).x, m(a.id).y, m(a.id).z]).toEqual([250, 0, 100])
    expect([m(b.id).x, m(b.id).z]).toEqual([1250, 100])
    expect(m(c.id).x).toBe(3000) // fuera del grupo: no se mueve
    expect(s.drawnSolids.find((x) => x.id === sol).plane.origin).toEqual([750, -50, 1000])
  })

  it('tocar un elemento del grupo no lo suelta; tocar otro o el vacío sí', () => {
    const { s, a, b, c } = setup()
    s.setGroupSelection({ modules: [a.id, b.id] })
    s.selectModule(b.id)
    expect(s.groupCount).toBe(2)
    s.selectModule(c.id)
    expect(s.groupCount).toBe(0)
    s.setGroupSelection({ modules: [a.id, b.id] })
    s.selectModule(null)
    expect(s.groupCount).toBe(0)
  })

  it('borrar el grupo elimina todos sus elementos y nada más', () => {
    const { s, a, b, c, sol } = setup()
    s.setGroupSelection({ modules: [a.id, b.id], solids: [sol] })
    s.removeGroup()
    expect(s.modules.map((m) => m.id)).toEqual([c.id])
    expect(s.drawnSolids).toHaveLength(0)
    expect(s.groupCount).toBe(0)
  })
})
