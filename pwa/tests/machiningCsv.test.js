import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES as C } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'
import { buildMachiningCsv, machiningText } from '../src/exporters/machiningCsv.js'

const mod = (id) => {
  const t = getTemplate(id)
  const params = { ...t.defaults, material_id: 'MEL-BLA-18' }
  return { id, name: t.name, structure: t.structure, parameters: params, transform: { x: 0, y: 0, z: 0, rotation_y: 0 }, ...generateModule(t, params, C) }
}

describe('CSV de corte y mecanizado para el proveedor', () => {
  it('una fila por pieza distinta, con código, cantos y mecanizado (bisagras izq./der. separadas)', () => {
    const mods = [mod('base_2_puertas')]
    const bom = generateBOM(mods)
    const { text, rows } = buildMachiningCsv({ modules: mods, bom })
    expect(text.charCodeAt(0)).toBe(0xfeff) // BOM UTF-8 para Excel
    const lines = text.trim().split('\r\n')
    expect(lines[0]).toMatch(/^.?Código;Pieza;Mueble;Cant;Largo;Ancho;Espesor;Material/)
    const doors = lines.filter((l) => l.includes(';Puerta'))
    expect(doors).toHaveLength(2) // misma medida, distinto lado de bisagra
    expect(doors.every((l) => /Bisagra cazoleta Ø35×12/.test(l))).toBe(true)
    expect(lines.some((l) => /Ranura/.test(l))).toBe(false) // el fondo va clavado por fuera: sin ranura
    // las cantidades suman lo mismo que la lista de cortes
    const qty = rows.reduce((t, r) => t + r.qty, 0)
    expect(qty).toBe(bom.filter((r) => r.category === 'Corte').reduce((t, r) => t + r.qty, 0))
    expect(lines[1]).toMatch(/^P-\d{3};/)
  })

  it('texto de cada mecanizado', () => {
    expect(machiningText({ type: 'hinge_cup', x: 21.5, y: 100, diameter: 35, depth: 12 })).toBe('Bisagra cazoleta Ø35×12 en (21.5, 100) cara interior')
    expect(machiningText({ type: 'led_groove', width: 17.5, depth: 15, length: 724, from_edge: 40, cable_hole: 10 })).toMatch(/Ranura LED 17.5×15 largo 724/)
  })
})
