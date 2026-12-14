import { describe, it, expect } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { migrateStructure, migrateModule, migrateModules } from '../src/engine/migrate.js'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES as C } from '../src/engine/AssemblyRules.js'
import { useProjectStore } from '../src/stores/project.js'

// Un módulo "viejo": guardado con su estructura de siempre pero sin ninguno de los campos nuevos
// (sin puertas por espacio, sin proporciones de cajón) y con piezas de otra época (sin marcas nuevas).
function legacyModule(id = 'base_cajonera_3') {
  const t = getTemplate(id)
  const structure = JSON.parse(JSON.stringify(t.structure))
  const { pieces } = generateModule(t, { ...t.defaults, material_id: 'MEL-BLA-18' }, C)
  pieces.forEach((p) => { delete p.tray; delete p.glass })
  return { id: 'mod-1', template_id: id, name: 'viejo', structure, parameters: { ...t.defaults, material_id: 'MEL-BLA-18' }, transform: { x: 0, y: 0, z: 0, rotation_y: 0 }, pieces: [], compartments: [] }
}

describe('migrateStructure', () => {
  it('completa compartment y estantes que faltaban', () => {
    const s = migrateStructure({})
    expect(s.compartment).toEqual({ type: 'open', count: 0 })
    expect(s.shelves).toBe(0)
  })
  it('respeta lo que ya había', () => {
    const s = migrateStructure({ compartment: { type: 'drawers', count: 3 }, shelves: 2 })
    expect(s.compartment).toEqual({ type: 'drawers', count: 3 })
    expect(s.shelves).toBe(2)
  })
  it('descarta puertas por espacio sin árbol y proporciones que no coinciden', () => {
    const s = migrateStructure({ space_doors: { root: { kind: 'hinged' } }, compartment: { type: 'drawers', count: 3 }, drawer_heights: [1, 2] })
    expect('space_doors' in s).toBe(false)
    expect('drawer_heights' in s).toBe(false)
  })
  it('conserva proporciones válidas', () => {
    expect(migrateStructure({ compartment: { type: 'drawers', count: 2 }, drawer_heights: [1, 2] }).drawer_heights).toEqual([1, 2])
  })
})

describe('migrateModule / migrateModules', () => {
  it('regenera las piezas de un módulo viejo con el motor actual', () => {
    const m = legacyModule()
    expect(migrateModule(m, C)).toBe(true)
    expect(m.pieces.length).toBeGreaterThan(0)
    expect(m.structure.compartment).toBeTruthy()
  })
  it('un módulo roto no rompe: conserva sus piezas guardadas', () => {
    const m = { id: 'x', structure: { single: true }, parameters: null, pieces: [{ name: 'guardada' }] }
    expect(() => migrateModules([m, null, undefined], C)).not.toThrow()
    expect(m.pieces.length).toBeGreaterThan(0)
  })
})

describe('un proyecto viejo puede usar las opciones nuevas', () => {
  const abrir = (mods) => {
    setActivePinia(createPinia())
    const s = useProjectStore()
    s.loadProject({ standalone_modules: mods })
    return s
  }
  it('al abrirlo se regeneran las piezas', () => {
    const s = abrir([legacyModule()])
    expect(s.modules[0].pieces.filter((p) => p.type === 'drawer_front')).toHaveLength(3)
  })
  it('permite poner puertas por espacio', () => {
    const s = abrir([legacyModule('biblioteca_modulo')])
    const m = s.modules[0]
    s.setSpaceDoor(m.id, [0], { kind: 'hinged', material: 'glass', glassThickness: 6 })
    expect(m.pieces.some((p) => p.glass)).toBe(true)
  })
  it('permite altura por cajón, push open y cubertero', () => {
    const s = abrir([legacyModule('base_cajonera_3')])
    const m = s.modules[0]
    s.selectedModuleId = m.id
    s.updateSelectedStructure({ drawer_heights: [2, 1, 1], drawer_push_open: true, drawer_cutlery: true })
    expect(m.pieces.filter((p) => p.type === 'handle')).toHaveLength(0)
    expect(m.pieces.some((p) => p.tray)).toBe(true)
  })
  it('deshacer no vuelve a migrar (restaura tal cual el estado guardado)', () => {
    const s = abrir([legacyModule('base_cajonera_3')])
    const m = s.modules[0]
    m.pieces = m.pieces.slice(0, 2) // estado guardado a propósito raro
    const snapshot = JSON.stringify(s.current)
    s.loadProject(JSON.parse(snapshot), { migrate: false })
    expect(s.modules[0].pieces).toHaveLength(2)
  })
})
