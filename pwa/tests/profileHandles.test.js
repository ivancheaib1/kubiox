import { describe, it, expect } from 'vitest'
import { getTemplate } from '../src/engine/templates.js'
import { generateModule, PROFILE_ENGAGE_MM, HANDLE_PROFILES } from '../src/engine/ModuleTemplate.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'

const build = (id, handle, extra = {}) => {
  const t = getTemplate(id)
  const structure = { ...JSON.parse(JSON.stringify(t.structure)), ...extra }
  structure.front = { ...(structure.front || {}), ...(extra.front || {}), handle }
  const parameters = { ...t.defaults, ...(extra.parameters || {}) }
  const m = { id: 'm1', template_id: id, parameters, structure, transform: { x: 0, y: 0, z: 0 }, ...generateModule({ structure }, parameters, DEFAULT_CLEARANCES) }
  return m
}

describe('perfil tirador p/ placa', () => {
  it('18 mm: la puerta se acorta y el perfil completa el alto, a lo ancho', () => {
    const plain = build('base_1_puerta', { type: 'barra' })
    const m = build('base_1_puerta', { type: 'perfil_placa' })
    const d0 = plain.pieces.find((p) => p.type === 'door'), d = m.pieces.find((p) => p.type === 'door')
    const h = m.pieces.find((p) => p.type === 'handle')
    const P = HANDLE_PROFILES.placa18
    expect(d.dimensions.height).toBeCloseTo(d0.dimensions.height - (P.height - PROFILE_ENGAGE_MM), 1)
    expect(h.handle_profile).toMatchObject({ kind: 'placa', edge: 'top', board: 18 })
    expect(h.box.sx).toBeCloseTo(d.box.sx, 1)
    // arriba del perfil = arriba del frente original
    expect(h.box.cy + h.box.sy / 2).toBeCloseTo(d0.box.cy + d0.box.sy / 2, 1)
  })

  it('15 mm usa el perfil de 15 y la alacena lo lleva abajo', () => {
    const m = build('alto_1_puerta', { type: 'perfil_placa' }, { parameters: { thickness: 15 } })
    const h = m.pieces.find((p) => p.type === 'handle')
    expect(h.handle_profile).toMatchObject({ board: 15, edge: 'bottom' })
  })

  it('el materiales lo suma en metros y no como tirador por unidad', () => {
    const m = build('base_2_puertas', { type: 'perfil_placa' })
    const bom = generateBOM([m], {})
    const prof = bom.find((r) => r.name === 'Perfil tirador p/ placa 18mm')
    const doors = m.pieces.filter((p) => p.type === 'door')
    expect(prof.qty).toBeCloseTo(doors.reduce((t, d) => t + d.box.sx, 0) / 1000, 2)
    expect(bom.find((r) => r.name === 'Tirador barra 128mm')).toBeFalsy()
  })
})

describe('tiradores en esquineros', () => {
  it('diamante: el perfil va sobre la puerta girada y colgado de ella', () => {
    const m = build('esquinero_diamante', { type: 'perfil_versatile' }, { front: { mount: 'outside', overlay: 'custom', gap: 1.5 } })
    const d = m.pieces.find((p) => p.name === 'Puerta diamante')
    const h = m.pieces.find((p) => p.type === 'handle')
    expect(h.attach_to).toBe('Puerta diamante')
    expect(Math.abs(h.box.ry)).toBeCloseTo(Math.PI / 4, 5)
    expect(h.box.sx).toBeCloseTo(d.box.sx, 1)
    // por delante de la cara de la puerta (hacia afuera de la diagonal)
    expect(h.box.cx + h.box.cz).toBeGreaterThan(d.box.cx + d.box.cz)
  })

  it('en L: cada puerta lleva su tirador; la del brazo B va a lo largo de Z', () => {
    const m = build('esquinero_inferior', { type: 'perfil_placa' })
    const hs = m.pieces.filter((p) => p.type === 'handle')
    expect(hs.length).toBe(m.pieces.filter((p) => p.type === 'door').length)
    const b = hs.find((h) => h.attach_to === 'Puerta esquinero B')
    expect(b.profile_axis).toBe('z')
    expect(b.box.sz).toBeGreaterThan(b.box.sx)
  })
})

describe('tirador para todo el proyecto', () => {
  it('solo cajones: cambia los cajoneros y deja las puertas como estaban (y vale para los nuevos)', async () => {
    const { setActivePinia, createPinia } = await import('pinia')
    const { useProjectStore } = await import('../src/stores/project')
    setActivePinia(createPinia())
    const s = useProjectStore()
    const door = s.addModule('base_2_puertas')
    const drawers = s.addModule('base_cajonera_3')
    s.applyHandleAll({ type: 'perfil_placa' }, 'drawers')
    expect(s.modules.find((m) => m.id === drawers.id).structure.front.handle.type).toBe('perfil_placa')
    expect(s.modules.find((m) => m.id === door.id).structure.front?.handle?.type).not.toBe('perfil_placa')
    const nuevo = s.addModule('base_cajonera_3')
    expect(nuevo.structure.front.handle.type).toBe('perfil_placa')
    s.applyHandleAll({ type: 'boton' }, 'all')
    expect(s.modules.every((m) => m.structure.front?.handle?.type === 'boton')).toBe(true)
  })
})
