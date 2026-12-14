import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project'
import { getTemplate } from '../src/engine/templates.js'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'

const gen = (id, extra = {}) => {
  const t = getTemplate(id)
  const structure = { ...JSON.parse(JSON.stringify(t.structure)), ...extra }
  return { parameters: { ...t.defaults }, structure, ...generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES) }
}

describe('ubicación al crear y duplicar', () => {
  let s
  beforeEach(() => { setActivePinia(createPinia()); s = useProjectStore() })

  it('la alacena va a 1450mm del piso aunque haya bajos, alineada atrás; la segunda, al lado', () => {
    const base = s.addModule('base_2_puertas')
    const up = s.addModule('alto_2_puertas')
    expect(up.transform.y).toBe(1450)
    expect(up.transform.x).toBe(base.transform.x)
    expect(up.transform.z).toBe(base.transform.z)
    const up2 = s.addModule('alto_1_puerta')
    expect(up2.transform.y).toBe(up.transform.y)
    expect(up2.transform.x).toBe(up.transform.x + up.parameters.width)
  })

  it('sin muebles bajos, la alacena va a 1450mm del piso', () => {
    expect(s.addModule('alto_1_puerta').transform.y).toBe(1450)
  })

  it('duplicar deja la copia pegada al costado (y a la izquierda si a la derecha hay otro)', () => {
    const a = s.addModule('base_2_puertas')
    s.duplicateModule(a.id)
    const b = s.modules[s.modules.length - 1]
    expect(b.transform.x).toBe(a.transform.x + a.parameters.width)
    expect(b.transform.z).toBe(a.transform.z)
    s.duplicateModule(a.id)
    const c = s.modules[s.modules.length - 1]
    expect(c.transform.x).toBe(a.transform.x - a.parameters.width)
  })
})

describe('puertas al ras entre muebles vecinos', () => {
  it('dos bajos iguales al ras pegados: 3mm entre sus puertas', () => {
    const m = gen('base_2_puertas', { front: { mount: 'outside', overlay: 'flush' } })
    const doors = m.pieces.filter((p) => p.type === 'door').sort((a, b) => a.box.cx - b.box.cx)
    const left = doors[0].box.cx - doors[0].box.sx / 2
    const right = doors[1].box.cx + doors[1].box.sx / 2
    // del borde de la puerta al borde del mueble: 1.5mm de cada lado → 3mm con el vecino
    expect(left).toBeCloseTo(1.5, 5)
    expect(m.parameters.width - right).toBeCloseTo(1.5, 5)
  })
})

describe('torres nuevas', () => {
  it('puertas arriba / abajo: dos hojas batientes en su espacio', () => {
    for (const id of ['torre_puertas_arriba', 'torre_puertas_abajo']) {
      const m = gen(id)
      expect(m.pieces.filter((p) => p.type === 'door')).toHaveLength(2)
      expect(m.pieces.filter((p) => p.type === 'shelf' || /Estante|División/.test(p.name)).length).toBeGreaterThan(0)
    }
    const arriba = gen('torre_puertas_arriba').pieces.find((p) => p.type === 'door')
    const abajo = gen('torre_puertas_abajo').pieces.find((p) => p.type === 'door')
    expect(arriba.box.cy).toBeGreaterThan(1300)
    expect(abajo.box.cy).toBeLessThan(700)
  })

  it('basculante arriba: puerta con bisagra arriba y sus pistones', () => {
    const m = gen('torre_basculante')
    const flap = m.pieces.find((p) => p.type === 'door' && p.hinge === 'top')
    expect(flap).toBeTruthy()
    expect(flap.box.cy).toBeGreaterThan(1600)
    const bom = generateBOM([{ id: 't', ...m }])
    expect(bom.some((r) => /pist/i.test(r.name))).toBe(true)
  })

  it('horno y microondas: huecos abiertos, puertas abajo, basculante arriba y fondo abierto arriba', () => {
    const m = gen('torre_horno_micro')
    expect(m.pieces.filter((p) => p.type === 'door')).toHaveLength(3)
    const back = m.pieces.find((p) => p.type === 'back')
    expect(back.back_vent).toBe(60)
    expect(back.box.cy + back.box.sy / 2).toBeLessThanOrEqual(m.parameters.height - 60)
  })
})

describe('alacena soltada arrastrando', () => {
  it('queda a 1450mm aunque se suelte sobre un bajo', () => {
    const s = useProjectStore()
    const up = s.addModule('alto_1_puerta', { x: 0, y: 720, z: 0 })
    expect(up.transform.y).toBe(1450)
  })
})
