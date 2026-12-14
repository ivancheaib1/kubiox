import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project.js'

const summary = (m) => m.pieces.map((p) => `${p.name}|${p.dimensions.width}x${p.dimensions.height}x${p.dimensions.depth}|${p.calado ? 'cal' : ''}|${p.banding_thickness || 0}|${p.custom_color || ''}`).sort()

describe('duplicar módulo', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('copia el módulo modificado (estructura, medidas, piezas), no uno nuevo de la plantilla', () => {
    const s = useProjectStore()
    const m = s.addModule('cajonero_4')
    s.updateSelectedParams({ width: 820, height: 760 })
    s.updateSelectedStructure({ front: { ...(m.structure.front || {}), handle: { type: 'calado', calado_width: 200 } }, drawer_push_open: false })
    s.updateSelectedStructure({ compartment: { count: 5 } })
    s.updateSelectedStructure({ banding_all: { canto_id: 'pvc-blanco-045', thickness: 0.45, color: '#fff', name: 'PVC', profile: 'flat' } })
    const orig = s.modules.find((x) => x.id === m.id)
    s.setFrontOpen(m.id, 'Frente cajón 2', 0.6)
    s.duplicateModule(m.id)
    const copy = s.modules.find((x) => x.id === s.selectedModuleId)
    expect(copy.id).not.toBe(orig.id)
    expect(copy.parameters).toEqual(orig.parameters)
    expect(copy.structure).toEqual(orig.structure)
    expect(summary(copy)).toEqual(summary(orig))
    // piezas con ids propios (no se pisan con las del original)
    const origIds = new Set(orig.pieces.map((p) => p.id))
    expect(copy.pieces.every((p) => !origIds.has(p.id))).toBe(true)
    expect(new Set(copy.pieces.map((p) => p.id)).size).toBe(copy.pieces.length)
    // el cajón abierto también queda abierto en la copia
    expect(s.openFronts[`${copy.id}|Frente cajón 2`]).toBe(0.6)
    // queda al lado, no encima
    expect(copy.transform.x).toBeGreaterThanOrEqual(orig.transform.x + orig.parameters.width)
  })
})
