import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { generateModule, WIDE_HINGE_RAD } from '../src/engine/ModuleTemplate.js'
import { generateBOM } from '../src/engine/BOM.js'
import { getTemplate } from '../src/engine/templates.js'
import { useProjectStore } from '../src/stores/project.js'

const mod = (id) => {
  const t = getTemplate(id)
  return { id: 'm', structure: t.structure, parameters: { ...t.defaults }, ...generateModule({ structure: t.structure }, { ...t.defaults }) }
}
const qty = (bom, name) => bom.find((r) => r.name === name)?.qty || 0

describe('esquinero en L: lados y bisagras', () => {
  it('izquierdo y derecho son espejo uno del otro', () => {
    const der = mod('esquinero_inferior')
    const izq = mod('esquinero_inferior_izq')
    const lat = (m) => m.pieces.find((p) => p.name === 'Lateral extremo A').box.cx
    expect(lat(der) + lat(izq)).toBeCloseTo(900)
  })
  it('puertas comunes: 4 bisagras de 110°', () => {
    const bom = generateBOM([mod('esquinero_inferior')])
    expect(qty(bom, 'Bisagra cazoleta 35mm')).toBe(4)
    expect(qty(bom, 'Bisagra gran apertura 160° (codo curvo)')).toBe(0)
  })
  it('bisagra 160°: 4 bisagras de gran apertura y la puerta abre hasta 160°', () => {
    const m = mod('esquinero_l_160_izq')
    const bom = generateBOM([m])
    expect(qty(bom, 'Bisagra gran apertura 160° (codo curvo)')).toBe(4)
    expect(qty(bom, 'Bisagra cazoleta 35mm')).toBe(0)
    expect(m.pieces.filter((p) => p.type === 'door').every((p) => p.swing_max === WIDE_HINGE_RAD)).toBe(true)
  })
  it('puerta en L con doble bisagra: 2 bisagras al mueble + 2 de unión', () => {
    const bom = generateBOM([mod('esquinero_l_doble_der')])
    expect(qty(bom, 'Bisagra cazoleta 35mm')).toBe(2)
    expect(qty(bom, 'Bisagra doble de unión (puerta en L)')).toBe(2)
  })
})

describe('seleccionar varios (Ctrl+clic / modo tablet)', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('suma lo ya seleccionado, agrega y saca elementos', () => {
    const s = useProjectStore()
    const a = s.addModule('base_1_puerta')
    const b = s.addModule('base_2_puertas')
    s.selectModule(a.id)
    s.toggleInGroup('modules', b.id)
    expect(s.groupSelection.modules.sort()).toEqual([a.id, b.id].sort())
    expect(s.groupCount).toBe(2)
    s.toggleInGroup('modules', b.id)
    expect(s.groupCount).toBe(0) // queda uno solo: selección normal
    expect(s.selectedModuleId).toBe(a.id)
  })
  it('elegir otra herramienta sale del modo "Seleccionar varios"', () => {
    const s = useProjectStore()
    s.setMultiSelectMode(true)
    s.setTool('move')
    expect(s.multiSelectMode).toBe(false)
  })
})
