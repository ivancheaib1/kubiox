import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES as C } from '../src/engine/AssemblyRules.js'
import { hingeHoles } from '../src/engine/Hinges.js'
import { generateBOM } from '../src/engine/BOM.js'
import { buildMachiningCsv } from '../src/exporters/machiningCsv.js'

const gen = (id, over = {}) => {
  const t = getTemplate(id)
  const structure = { ...t.structure, ...over }
  const params = { ...t.defaults, material_id: 'MEL-BLA-18' }
  return { id, name: t.name, structure, parameters: params, transform: { x: 0, y: 0, z: 0, rotation_y: 0 }, ...generateModule({ structure }, params, C) }
}
const piece = (m, name) => m.pieces.find((p) => p.name === name)
const bottom = (p) => p.box.cy - p.box.sy / 2
const top = (p) => p.box.cy + p.box.sy / 2

describe('placar con zócalo interno', () => {
  it('cuerpo arriba de un zócalo de 100 mm, 50 mm adentro del frente; laterales hasta el piso', () => {
    const m = gen('placard_2_puertas_bat')
    const { height: H, depth: D, thickness: T } = m.parameters
    for (const n of ['Lateral izquierdo', 'Lateral derecho']) {
      expect(bottom(piece(m, n))).toBe(0)
      expect(top(piece(m, n))).toBe(H)
      expect(piece(m, n).dimensions.height).toBe(H)
    }
    expect(bottom(piece(m, 'Base'))).toBe(100)
    expect(top(piece(m, 'Tapa'))).toBe(H)
    const z = piece(m, 'Zócalo frontal')
    expect(z.dimensions).toMatchObject({ height: 100, width: m.parameters.width - 2 * T }) // todo el ancho interior
    expect(z.box.cz + z.box.sz / 2).toBe(D - 50)
    expect(piece(m, 'Zócalo trasero')).toBeTruthy()
    // laterales propios del zócalo (por dentro de los del mueble) y travesaños en el medio
    const zl = piece(m, 'Lateral zócalo izquierdo')
    expect(zl.box.cx).toBe(T + T / 2)
    expect(zl.dimensions.width).toBe(D - 50 - 2 * T) // entre frente y fondo
    expect(piece(m, 'Zócalo trasero').dimensions.width).toBe(m.parameters.width - 2 * T)
    expect(piece(m, 'Lateral zócalo derecho').box.cx).toBe(m.parameters.width - T - T / 2)
    const trav = m.pieces.filter((p) => /^Travesaño zócalo/.test(p.name))
    expect(trav).toHaveLength(2) // 1600 de ancho: uno cada ~60 cm
    for (const t of trav) expect(t.dimensions.width).toBe(D - 50 - 2 * T)
    // puertas y estantes arriba del zócalo
    for (const p of m.pieces.filter((x) => x.type === 'door' || x.type === 'shelf')) expect(bottom(p)).toBeGreaterThan(100)
    // tornillos: el fondo del zócalo 2 por lateral/travesaño; la base, desde arriba al frente y a cada pieza
    const backScrews = piece(m, 'Zócalo trasero').machining.filter((x) => x.type === 'screw')
    expect(backScrews).toHaveLength(2 * (2 + trav.length))
    expect(backScrews.every((x) => x.normal[2] === -1)).toBe(true) // entran por detrás
    expect(z.machining?.some((x) => x.type === 'screw')).toBeFalsy() // el frente no se atornilla por delante
    const baseScrews = piece(m, 'Base').machining.filter((x) => x.type === 'screw' && !x.joint) // los del zócalo
    expect(baseScrews.some((x) => x.into === 'frente del zócalo')).toBe(true)
    expect(baseScrews.filter((x) => x.into !== 'frente del zócalo')).toHaveLength(2 * (2 + trav.length))
    // los zócalos entran a la lista de cortes
    expect(generateBOM([m]).some((r) => /Zócalo frontal/.test(r.name))).toBe(true)
  })
  it('también en los corredizos; se puede apagar o cambiar la medida', () => {
    const c = gen('placard_corredizo_2')
    expect(bottom(piece(c, 'Riel inferior corrediza'))).toBe(100 + 18)
    const off = gen('placard_2_puertas_bat', { inner_plinth: { enabled: false } })
    expect(piece(off, 'Zócalo frontal')).toBeUndefined()
    expect(bottom(piece(off, 'Base'))).toBe(0)
    const big = gen('placard_2_puertas_bat', { inner_plinth: { enabled: true, height: 150, setback: 70, slats: 4 } })
    expect(big.pieces.filter((p) => /^Travesaño zócalo/.test(p.name))).toHaveLength(4)
    expect(bottom(piece(big, 'Base'))).toBe(150)
    expect(piece(big, 'Zócalo frontal').box.cz + 9).toBe(big.parameters.depth - 70)
  })
})

describe('bisagras a mano y agujeros de la placa', () => {
  it('posiciones a mano (ordenadas y dentro de la puerta)', () => {
    const h = hingeHoles({ width: 400, height: 700, hinge: 'left' }, { positions: [650, 80, 900] })
    expect(h.positions).toEqual([80, 650, 677.5]) // 900 no entra: queda a 22,5 del canto de arriba
    expect(h.custom).toBe(true)
  })
  it('la placa de cada bisagra deja 2 agujeros en el lateral (37 mm del frente, a la altura de la cazoleta)', () => {
    const m = gen('base_2_puertas', { front: { mount: 'outside', overlay: 'half' }, hinge: { positions: [120, 560] } })
    const door = m.pieces.find((p) => p.type === 'door' && p.hinges.edge === 'left')
    const lat = piece(m, 'Lateral izquierdo')
    const holes = lat.machining.filter((x) => x.type === 'hinge_plate')
    expect(holes.map((x) => x.setback)).toEqual([37, 37])
    expect(holes.map((x) => x.y)).toEqual(door.hinges.positions.map((p) => Math.round((bottom(door) + p) * 10) / 10))
    const csv = buildMachiningCsv({ modules: [m], bom: generateBOM([m]) }).text
    expect(csv).toMatch(/Placa de bisagra \(Puerta 1\): 2 agujeros Ø5×12 a 37 mm del frente/)
  })
  it('placar embutido con zócalo: la placa va 37 + espesor de la puerta y sube con el zócalo', () => {
    const m = gen('placard_2_puertas_bat', { front: { mount: 'inside' } })
    const door = m.pieces.find((p) => p.type === 'door' && p.hinges.edge === 'left')
    const hole = piece(m, 'Lateral izquierdo').machining.find((x) => x.type === 'hinge_plate')
    expect(hole.setback).toBe(37 + 18)
    expect(hole.y).toBeCloseTo(bottom(door) + door.hinges.positions[0])
  })
})

import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project'
describe('eliminar una puerta', () => {
  it('se va con su tirador y con los agujeros de sus bisagras', () => {
    setActivePinia(createPinia())
    const s = useProjectStore()
    const m = s.addModule('base_2_puertas')
    const door = m.pieces.find((p) => p.name === 'Puerta 1')
    s.selectPiece(m.id, door.id)
    s.removeSelectedPiece()
    expect(m.pieces.find((p) => p.name === 'Puerta 1')).toBeUndefined()
    expect(m.pieces.find((p) => p.name === 'Tirador Puerta 1')).toBeUndefined()
    expect(m.pieces.find((p) => p.name === 'Tirador Puerta 2')).toBeTruthy()
    const lat = m.pieces.find((p) => p.name === 'Lateral izquierdo')
    expect((lat.machining || []).some((x) => x.type === 'hinge_plate')).toBe(false)
    expect(m.pieces.find((p) => p.name === 'Lateral derecho').machining.some((x) => x.type === 'hinge_plate')).toBe(true)
  })
})

import { plinthRows } from '../src/engine/Assembly.js'
import { backBoard } from '../src/engine/AssemblyRules.js'
import { migrateModule } from '../src/engine/migrate.js'
describe('armado del zócalo y fondo blanco', () => {
  it('el PDF de armado explica cómo va el zócalo y cuántos tornillos', () => {
    const rows = plinthRows(gen('placard_2_puertas_bat'))
    expect(rows.map((r) => r.label)).toEqual(['Zócalo frontal', 'Zócalo trasero', 'Laterales del zócalo', 'Travesaños del zócalo'])
    expect(rows[0].how).toMatch(/No se atornilla por delante/)
    expect(rows[1].how).toMatch(/8 tornillos/)
  })
  it('fondo por defecto: MDF blanco 3 mm; un mueble guardado antes conserva el crudo', () => {
    expect(backBoard({}).material).toBe('MDF-BLA-3')
    const m = gen('base_2_puertas')
    expect(m.pieces.find((p) => p.type === 'back').material_id).toBe('MDF-BLA-3')
    const old = { parameters: { width: 600, height: 720, depth: 560, thickness: 18 }, structure: { back: 'grooved', shelves: 1, compartment: { type: 'doors', count: 1 } }, pieces: [] }
    migrateModule(old)
    expect(old.pieces.find((p) => p.type === 'back').material_id).toBe('MDF-CRU-3')
  })
})

import { jointScrews } from '../src/engine/Screws.js'
describe('tornillos de armado en todos los muebles', () => {
  const screws = (p) => (p.machining || []).filter((x) => x.type === 'screw' && x.joint)
  it('bajo: base y tapa atornilladas desde afuera de cada lateral, 2 por unión', () => {
    const m = gen('base_2_puertas', { top: undefined })
    const li = screws(piece(m, 'Lateral izquierdo'))
    expect(li.filter((s) => s.into === 'Base')).toHaveLength(2)
    expect(li.filter((s) => s.into === 'Tapa')).toHaveLength(2)
    expect(li.every((s) => s.normal[0] === -1)).toBe(true) // entran por la cara de afuera (izquierda)
    expect(screws(piece(m, 'Lateral derecho')).every((s) => s.normal[0] === 1)).toBe(true)
    // centrados en el espesor de la base y a 40 mm de las puntas
    const lat = piece(m, 'Lateral izquierdo'), base = piece(m, 'Base')
    for (const s of li.filter((x) => x.into === 'Base')) expect(lat.box.cy + s.pos.y).toBeCloseTo(base.box.cy)
    // la puerta y el fondo no llevan tornillos de armado
    expect(m.pieces.filter((p) => p.type === 'door' || p.type === 'back').every((p) => !screws(p).length)).toBe(true)
  })
  it('placar: parante central atornillado desde base y tapa; caja de cajón también', () => {
    const p = gen('placard_2_puertas_bat')
    expect(screws(piece(p, 'Base')).filter((s) => s.into === 'Parante central')).toHaveLength(2)
    expect(screws(piece(p, 'Tapa')).filter((s) => s.into === 'Parante central')).toHaveLength(2)
    const c = gen('base_cajonera_3')
    expect(screws(piece(c, 'Lateral izq cajón 1')).filter((s) => /Frente interior cajón 1|Trasero cajón 1/.test(s.into))).toHaveLength(4)
  })
  it('uniones largas (más de 600 mm) llevan 3', () => {
    const t = getTemplate('base_2_puertas')
    const params = { ...t.defaults, depth: 750, material_id: 'MEL-BLA-18' }
    const m = generateModule({ structure: t.structure }, params, C)
    expect(screws(piece(m, 'Lateral izquierdo')).filter((s) => s.into === 'Base')).toHaveLength(3)
  })
})
