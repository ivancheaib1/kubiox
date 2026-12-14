import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'

function makeModule(tid) {
  const t = getTemplate(tid)
  return {
    id: tid,
    parameters: { ...t.defaults },
    structure: t.structure,
    ...generateModule(t, { ...t.defaults }, DEFAULT_CLEARANCES)
  }
}

describe('generateBOM', () => {
  const bom = generateBOM([makeModule('base_2_puertas')])

  it('agrupa piezas idénticas (2 puertas → 1 fila qty 2)', () => {
    const doors = bom.find((r) => r.name === 'Puerta')
    expect(doors.qty).toBe(2)
    expect(doors.category).toBe('Corte')
  })

  it('medidas de corte: las dos dimensiones mayores + espesor', () => {
    // Laterales izquierdo y derecho son la misma pieza de corte: una fila, cantidad 2
    const lat = bom.find((r) => r.name === 'Lateral izquierdo / Lateral derecho')
    expect(lat).toMatchObject({ w: 700, h: 550, t: 18, qty: 2 })
  })

  it('códigos P-xxx secuenciales para corte', () => {
    expect(bom[0].code).toBe('P-001')
  })

  it('ferretería auto-contada: 2 bisagras por puerta, 1 tirador por frente, confirmat por uniones y 4 patas', () => {
    const find = (n) => bom.find((r) => r.name.includes(n))
    expect(find('Bisagra').qty).toBe(4)
    expect(find('Tirador').qty).toBe(2)
    // base_2_puertas tiene Base + Tapa (2 paneles horizontales) → 2 uniones c/u × 2 tornillos = 8
    expect(find('confirmat').qty).toBe(12) // base + faja delantera y trasera (bajo de cocina sin tapa)
    expect(find('Pata').qty).toBe(4)
    expect(find('Bisagra').category).toBe('Ferretería')
  })

  it('esquinero: base en L + 4 listones de arriba se atornillan con confirmat', () => {
    const bomCorner = generateBOM([makeModule('esquinero_inferior')])
    // Base (1) + fajas delantera/trasera de cada brazo (4) = 5 → 5 × 2 × 2 = 20
    expect(bomCorner.find((r) => r.name.includes('confirmat')).qty).toBe(20)
  })

  it('cajonera: lista el despiece real del cajón y cuenta guías por par', () => {
    const bomCaj = generateBOM([makeModule('base_cajonera_3')])
    // Los frentes van en mm enteros y el sobrante se reparte de a 1mm: frentes
    // "iguales" pueden diferir en 1mm y salir en dos filas. Se suman las filas.
    const qty = (pred) => bomCaj.filter(pred).reduce((t, r) => t + r.qty, 0)
    expect(qty((r) => r.name === 'Frente cajón')).toBe(3)
    expect(qty((r) => r.name.includes('Lateral izq cajón'))).toBe(6) // izq + der de 3 cajones
    expect(qty((r) => r.name === 'Fondo cajón')).toBe(3)
    // Los tiradores no aparecen como piezas de corte
    expect(bomCaj.find((r) => r.name.startsWith('Tirador') && r.category === 'Corte')).toBeUndefined()
    const guias = bomCaj.find((r) => r.name.includes('Guía'))
    expect(guias).toMatchObject({ qty: 3, unit: 'par' })
  })

  it('módulo alto (colgante >900 no: 720 sí lleva patas; placard 2400 no)', () => {
    const bomPlacard = generateBOM([makeModule('placard_2_puertas_bat')])
    expect(bomPlacard.find((r) => r.name.includes('Pata'))).toBeUndefined()
  })

  it('ferretería agregada a mano aparece como fila propia en Ferretería', () => {
    const extras = [
      { id: 'extra-1', code: 'CUSTOM-LED-5M', name: 'Tira LED 5m cálida', unit: 'rollo', qty: 2 },
      { id: 'extra-2', code: 'CUSTOM-TARUGO-8', name: 'Tarugo de madera 8mm', unit: 'unidad', qty: 50 }
    ]
    const bomExtras = generateBOM([makeModule('base_1_puerta')], {}, extras)
    const led = bomExtras.find((r) => r.name === 'Tira LED 5m cálida')
    expect(led).toMatchObject({ qty: 2, unit: 'rollo', category: 'Ferretería', hardwareCode: 'CUSTOM-LED-5M' })
    const tarugo = bomExtras.find((r) => r.name === 'Tarugo de madera 8mm')
    expect(tarugo.qty).toBe(50)
  })

  it('extras con cantidad 0 no generan fila', () => {
    const bomExtras = generateBOM([makeModule('base_1_puerta')], {}, [{ id: 'x', code: 'X', name: 'Nada', unit: 'unidad', qty: 0 }])
    expect(bomExtras.find((r) => r.name === 'Nada')).toBeUndefined()
  })

  it('corredizas: riel superior/inferior en metros según el ancho, 2 rodamientos por hoja, perfil gola por defecto', () => {
    const bomSlide = generateBOM([makeModule('placard_corredizo_2')])
    const railTop = bomSlide.find((r) => r.name === 'Riel superior corrediza')
    const railBottom = bomSlide.find((r) => r.name === 'Riel inferior guía')
    expect(railTop).toMatchObject({ unit: 'metro', qty: 1.8 }) // ancho del template = 1800mm
    expect(railBottom).toMatchObject({ unit: 'metro', qty: 1.8 })
    expect(bomSlide.find((r) => r.name.startsWith('Rodamiento')).qty).toBe(4) // 2 hojas × 2
    expect(bomSlide.find((r) => r.name.startsWith('Perfil tirador'))).toBeTruthy()
  })

  it('corredizas con riel de freno: usa el catálogo "con freno" en vez del estándar', () => {
    const t = getTemplate('placard_corredizo_2')
    const structure = { ...t.structure, slide_rail: 'brake' }
    const mod = { id: 'x', parameters: { ...t.defaults }, structure, ...generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES) }
    const bomBrake = generateBOM([mod])
    expect(bomBrake.find((r) => r.name.includes('c/freno'))).toBeTruthy()
    expect(bomBrake.find((r) => r.name === 'Riel superior corrediza')).toBeUndefined()
  })

  it('mesa con patas de madera: la tapa y las 4 patas van al listado de Corte, sin ferretería de patas', () => {
    const bomMesa = generateBOM([makeModule('mesa_rect_madera')])
    expect(bomMesa.find((r) => r.name === 'Tapa mesa')).toMatchObject({ qty: 1, category: 'Corte' })
    expect(bomMesa.find((r) => r.name === 'Pata')).toMatchObject({ qty: 4, category: 'Corte' })
    expect(bomMesa.find((r) => r.name.includes('caño'))).toBeUndefined()
  })

  it('mesa con patas de caño cuadrado: las patas NO van al corte, se cuentan como ferretería x4', () => {
    const bomMesa = generateBOM([makeModule('mesa_rect_cano_cuadrado')])
    expect(bomMesa.find((r) => r.name === 'Pata' && r.category === 'Corte')).toBeUndefined()
    const ferr = bomMesa.find((r) => r.name === 'Pata caño cuadrado de hierro')
    expect(ferr).toMatchObject({ qty: 4, category: 'Ferretería' })
  })

  it('mesa con patas de caño redondo: ferretería x4, y no duplica con la "pata regulable" genérica', () => {
    const bomMesa = generateBOM([makeModule('mesa_rect_cano_redondo')])
    expect(bomMesa.find((r) => r.name === 'Pata caño redondo de hierro')).toMatchObject({ qty: 4, category: 'Ferretería' })
    expect(bomMesa.find((r) => r.name === 'Pata regulable 100mm')).toBeUndefined()
  })

  it('material del fondo configurable: back_material_id reemplaza el MDF-CRU-3 por defecto', () => {
    const t = getTemplate('base_1_puerta') // back: 'grooved'
    const structure = { ...t.structure, back_material_id: 'MEL-NEGRO-18' }
    const mod = { id: 'x', parameters: { ...t.defaults }, structure, ...generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES) }
    const fondo = mod.pieces.find((p) => p.type === 'back')
    expect(fondo.material_id).toBe('MEL-NEGRO-18')
  })

  it('sin back_material_id, el fondo usa MDF blanco 3 mm por defecto', () => {
    const mod = makeModule('base_1_puerta')
    const fondo = mod.pieces.find((p) => p.type === 'back')
    expect(fondo.material_id).toBe('MDF-BLA-3')
  })

  it('fondo de cajón: por defecto es la placa del mueble, no la del fondo del mueble', () => {
    const t = getTemplate('base_cajonera_3')
    const structure = { ...t.structure, back_material_id: 'MEL-NEGRO-18' }
    const mod = { id: 'x', parameters: { ...t.defaults }, structure, ...generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES) }
    const fondoCajon = mod.pieces.find((p) => p.name === 'Fondo cajón 1')
    expect(fondoCajon.material_id).toBe('MEL-BLA-18')
    expect(mod.pieces.find((p) => p.type === 'back').material_id).toBe('MEL-NEGRO-18')
  })

  it('el color y nombre del canto elegido se propagan a la fila del BOM (para mostrar en el PDF)', () => {
    const t = getTemplate('base_1_puerta')
    const structure = {
      ...t.structure,
      banding_overrides: { Puerta: { canto_id: 'c1', sides: ['top', 'left'] } }
    }
    const cantos = { c1: { thickness: 1, color: '#ff0000', name: 'PVC Rojo' } }
    const mod = { id: 'x', parameters: { ...t.defaults }, structure, ...generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES, cantos) }
    const row = generateBOM([mod]).find((r) => r.name === 'Puerta')
    expect(row.bandColor).toBe('#ff0000')
    expect(row.bandName).toBe('PVC Rojo')
    expect(row.bandSides).toEqual(['top', 'left'])
  })

  it('dos piezas idénticas con canto de color distinto NO se agrupan en la misma fila', () => {
    const t = getTemplate('base_1_puerta')
    const structure1 = { ...t.structure, banding_overrides: { Puerta: { canto_id: 'rojo', sides: ['top'] } } }
    const structure2 = { ...t.structure, banding_overrides: { Puerta: { canto_id: 'azul', sides: ['top'] } } }
    const cantos = { rojo: { thickness: 1, color: '#ff0000', name: 'Rojo' }, azul: { thickness: 1, color: '#0000ff', name: 'Azul' } }
    const mod1 = { id: 'a', parameters: { ...t.defaults }, structure: structure1, ...generateModule({ structure: structure1 }, { ...t.defaults }, DEFAULT_CLEARANCES, cantos) }
    const mod2 = { id: 'b', parameters: { ...t.defaults }, structure: structure2, ...generateModule({ structure: structure2 }, { ...t.defaults }, DEFAULT_CLEARANCES, cantos) }
    const bom = generateBOM([mod1, mod2])
    const puertaRows = bom.filter((r) => r.name === 'Puerta')
    expect(puertaRows).toHaveLength(2)
    expect(puertaRows.map((r) => r.bandColor).sort()).toEqual(['#0000ff', '#ff0000'])
  })

  it('el listado de corte va ordenado: espesor más grueso primero, y dentro del mismo espesor, tamaño mayor primero', () => {
    const mod = makeModule('base_cajonera_3') // panels de 18mm + fondos de cajón de 3mm
    const bom = generateBOM([mod])
    const cutRows = bom.filter((r) => r.category === 'Corte')
    const thicknesses = cutRows.map((r) => r.t)
    const sorted = [...thicknesses].sort((a, b) => b - a)
    expect(thicknesses).toEqual(sorted)
    // El fondo de 3mm queda al final del listado de corte
    expect(cutRows[cutRows.length - 1].t).toBe(3)
    expect(cutRows[0].t).toBeGreaterThan(3)
  })

  it('cada fila tiene una key estable, usable para excluirla sin afectar las demás', () => {
    const bomA = generateBOM([makeModule('base_2_puertas')])
    const bomB = generateBOM([makeModule('base_2_puertas')])
    // Misma entrada → mismas keys en el mismo orden (estable entre regeneraciones)
    expect(bomA.map((r) => r.key)).toEqual(bomB.map((r) => r.key))
    expect(bomA.every((r) => typeof r.key === 'string' && r.key.length > 0)).toBe(true)
    // Simula "excluir" el tirador: filtrar por key no debe tocar el resto de filas
    const tiradorKey = bomA.find((r) => r.name === 'Tirador barra 128mm').key
    const filtered = bomA.filter((r) => r.key !== tiradorKey)
    expect(filtered.find((r) => r.name === 'Tirador barra 128mm')).toBeUndefined()
    expect(filtered.find((r) => r.name === 'Bisagra cazoleta 35mm')).toBeTruthy()
  })

  it('al eliminar una puerta con structure.removed, bisagras y tirador bajan acorde a las puertas que quedan', () => {
    const t = getTemplate('base_2_puertas')
    const structure = { ...t.structure, removed: ['Puerta 1'] }
    const mod = { id: 'x', parameters: { ...t.defaults }, structure, ...generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES) }
    expect(mod.pieces.filter((p) => p.type === 'door')).toHaveLength(1)
    const bomOne = generateBOM([mod])
    expect(bomOne.find((r) => r.name.includes('Bisagra')).qty).toBe(2) // 1 puerta restante × 2
    expect(bomOne.find((r) => r.name.includes('Tirador')).qty).toBe(1)
  })

  it('los módulos de pared (isWall) no entran al listado de corte', () => {
    const wallModule = {
      id: 'w1', isWall: true, boundaryWall: 'back',
      structure: { single: true },
      parameters: { width: 4000, height: 2600, depth: 80 },
      pieces: [{ id: 'p1', name: 'Panel', type: 'panel', dimensions: { width: 4000, height: 2600, thickness: 80 }, material_id: 'MEL-BLA-18', banding_thickness: 0, edge_banding: [] }]
    }
    const bom = generateBOM([wallModule], {})
    expect(bom.filter((r) => r.name?.includes('Panel'))).toHaveLength(0)
    expect(bom.filter((r) => r.category === 'Corte')).toHaveLength(0)
  })
})

describe('medidas exactas en el despiece (sin descuento de canto ni redondeo)', () => {
  it('escritorio 1400×750×600 con canto 0.45mm exporta tapa 1400×600 y laterales 732×600', () => {
    const t = getTemplate('escritorio_simple')
    const params = { ...t.defaults, width: 1400, height: 750, depth: 600, thickness: 18 }
    const structure = {
      ...t.structure,
      banding_overrides: {
        Tapa: { canto_id: 'lf', sides: ['top', 'bottom', 'left', 'right'] },
        'Lateral izquierdo': { canto_id: 'lf', sides: ['top', 'left', 'right'] }
      }
    }
    const cantos = { lf: { thickness: 0.45, color: '#ccc', name: 'Linho Fendi 0.45mm' } }
    const mod = { id: 'd', parameters: params, structure, ...generateModule({ structure }, params, DEFAULT_CLEARANCES, cantos) }
    const rows = generateBOM([mod])
    const tapa = rows.find((r) => r.name === 'Tapa')
    expect([tapa.w, tapa.h, tapa.t]).toEqual([1400, 600, 18])
    const lat = rows.find((r) => r.name === 'Lateral izquierdo')
    expect([lat.w, lat.h, lat.t]).toEqual([732, 600, 18])
  })
})
