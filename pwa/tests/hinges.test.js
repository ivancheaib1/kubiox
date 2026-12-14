import { describe, it, expect } from 'vitest'
import { hingeHoles, hingeTypeFor, hingeCount } from '../src/engine/Hinges.js'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES as C } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'
import { hingeRows } from '../src/engine/Assembly.js'

const gen = (id, over = {}) => {
  const t = getTemplate(id)
  const m = generateModule({ structure: { ...t.structure, ...over } }, { ...t.defaults, material_id: 'MEL-BLA-18' }, C)
  return { ...m, id: 'm1', template_id: id, name: t.name, structure: { ...t.structure, ...over }, parameters: { ...t.defaults, material_id: 'MEL-BLA-18' }, transform: { x: 0, y: 0, z: 0, rotation_y: 0 } }
}

describe('bisagras de cazoleta', () => {
  it('tipo según cómo apoya la puerta', () => {
    expect(hingeTypeFor({ mount: 'inside' })).toBe('superacodada')
    expect(hingeTypeFor({ mount: 'outside', overlay: 'flush' })).toBe('recta')
    expect(hingeTypeFor({ mount: 'outside', overlay: 'half' })).toBe('acodada')
    expect(hingeTypeFor({ mount: 'inside' }, 18, 'recta')).toBe('recta') // elegido a mano
  })

  it('cantidad según el alto', () => {
    expect(hingeCount(700)).toBe(2)
    expect(hingeCount(1500)).toBe(3)
    expect(hingeCount(2300)).toBe(4)
    expect(hingeCount(2600)).toBe(5)
  })

  it('cazoleta Ø35 a 4 mm del canto (centro a 21,5) y a 100 mm de las puntas', () => {
    const h = hingeHoles({ width: 400, height: 700, hinge: 'left' }, {})
    expect(h.cup).toBe(35)
    expect(h.centerFromEdge).toBe(21.5)
    expect(h.holes).toEqual([{ x: 21.5, y: 100 }, { x: 21.5, y: 600 }])
    const r = hingeHoles({ width: 400, height: 2000, hinge: 'right' }, { cup: 26, k: 3, offset: 120 })
    expect(r.holes.map((p) => p.x)).toEqual([384, 384, 384, 384]) // 400 - (3 + 13)
    expect(r.positions).toEqual([120, 706.7, 1293.3, 1880])
    const flap = hingeHoles({ width: 800, height: 350, hinge: 'top' }, {})
    expect(flap.holes.every((p) => p.y === 350 - 21.5)).toBe(true)
  })

  it('las puertas del mueble llevan sus cazoletas (en la cara de adentro) y el presupuesto las cuenta', () => {
    const m = gen('placard_2_puertas_bat', { front: { mount: 'inside' } })
    const doors = m.pieces.filter((p) => p.type === 'door')
    for (const d of doors) {
      expect(d.hinges.positions).toHaveLength(4) // puertas de ~2360 mm
      expect(d.machining.filter((x) => x.type === 'hinge_cup')).toHaveLength(4)
      expect(d.machining.every((x) => x.type !== 'hinge_cup' || x.face === 'inner')).toBe(true)
    }
    expect(doors[0].hinges.edge).toBe('left')
    expect(doors[1].hinges.edge).toBe('right')
    expect(doors[0].hinges.type).toBe('superacodada') // placard con puertas embutidas
    const bom = generateBOM([m])
    expect(bom.find((r) => r.name === 'Bisagra cazoleta 35mm').qty).toBe(8)
  })

  it('armado: filas con alturas en el lateral y placa a 37 mm (+ espesor si es embutida)', () => {
    const m = gen('base_2_puertas', { front: { mount: 'outside', overlay: 'half' } })
    const rows = hingeRows(m)
    expect(rows).toHaveLength(1) // izquierda y derecha, misma fila
    expect(rows[0].edges).toEqual(["left", "right"])
    const r = rows[0]
    expect(r.typeLabel).toMatch(/Acodada/)
    expect(r.plate).toBe(37)
    const door = m.pieces.find((p) => p.name === r.names[0])
    expect(r.lateral[0]).toBeCloseTo(door.box.cy - door.box.sy / 2 + 100)
    const inset = hingeRows(gen('base_2_puertas', { front: { mount: 'inside' } }))[0]
    expect(inset.plate).toBe(37 + 18)
  })
})
