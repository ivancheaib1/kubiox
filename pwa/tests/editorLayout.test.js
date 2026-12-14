import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project'

describe('project store — estado de layout del editor', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('valores por defecto', () => {
    const p = useProjectStore()
    expect(p.openPanels).toEqual({ library: false, bom: false, cut: false, env: false, budget: false })
    expect(p.railExpanded).toBe(false)
    expect(p.navCubeVisible).toBe(true)
  })

  it('togglePanel invierte solo esa sección, las demás quedan como estaban', () => {
    const p = useProjectStore()
    p.togglePanel('bom')
    expect(p.openPanels.bom).toBe(true)
    expect(p.openPanels.cut).toBe(false)
    p.togglePanel('bom')
    expect(p.openPanels.bom).toBe(false)
  })

  it('openPanel/closePanel fijan explícito, varias secciones pueden estar abiertas a la vez', () => {
    const p = useProjectStore()
    p.openPanel('cut')
    p.openPanel('env')
    expect(p.openPanels.cut).toBe(true)
    expect(p.openPanels.env).toBe(true)
    p.closePanel('cut')
    expect(p.openPanels.cut).toBe(false)
    expect(p.openPanels.env).toBe(true)
  })

  it('toggleRail y toggleNavCube', () => {
    const p = useProjectStore()
    p.toggleRail()
    expect(p.railExpanded).toBe(true)
    p.toggleRail(false)
    expect(p.railExpanded).toBe(false)
    p.toggleNavCube()
    expect(p.navCubeVisible).toBe(false)
    p.toggleNavCube(true)
    expect(p.navCubeVisible).toBe(true)
  })
})
