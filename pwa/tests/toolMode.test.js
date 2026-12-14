import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project'

describe('project store — setTool (modelo de herramientas B1)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('por defecto la herramienta es null (Seleccionar)', () => {
    const p = useProjectStore()
    expect(p.tool).toBe(null)
  })

  it('setTool fija la herramienta y volver a tocarla la des-selecciona (toggle a null)', () => {
    const p = useProjectStore()
    p.setTool('orbit')
    expect(p.tool).toBe('orbit')
    p.setTool('orbit')
    expect(p.tool).toBe(null)
  })

  it('"select" es alias de null', () => {
    const p = useProjectStore()
    p.setTool('move')
    p.setTool('select')
    expect(p.tool).toBe(null)
  })

  it('"measure" es alias de "ruler" (nombre interno sin cambios)', () => {
    const p = useProjectStore()
    p.setTool('measure')
    expect(p.tool).toBe('ruler')
  })

  it('herramientas nuevas de B1 se guardan tal cual', () => {
    const p = useProjectStore()
    p.setTool('pan')
    expect(p.tool).toBe('pan')
    p.setTool('zoom')
    expect(p.tool).toBe('zoom')
  })
})
