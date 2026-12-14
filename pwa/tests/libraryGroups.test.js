import { describe, it, expect } from 'vitest'
import { MODULE_TEMPLATES } from '../src/engine/templates.js'
import { ACCESSORIES } from '../src/engine/accessories.js'
import { libraryTree, subcategoryOf } from '../src/engine/libraryGroups.js'

const items = [...MODULE_TEMPLATES, ...ACCESSORIES.map((a) => ({ ...a, category: 'Accesorios', isAccessory: true }))]
const sub = (id) => subcategoryOf(items.find((t) => t.id === id))

describe('biblioteca: categorías y subcategorías', () => {
  it('no se pierde ningún módulo ni accesorio y las categorías salen en orden', () => {
    const tree = libraryTree(items)
    expect(tree.reduce((n, c) => n + c.subs.reduce((m, s) => m + s.items.length, 0), 0)).toBe(items.length)
    expect(tree[0].category).toBe('Cocina inferior')
    expect(tree.find((c) => c.category === 'Estructura').label).toBe('Paredes')
  })
  it('subcategorías según el tipo de cada módulo', () => {
    expect(sub('esquinero_l_160_der')).toBe('Esquineros')
    expect(sub('base_cajonera_3')).toBe('Cajoneras')
    expect(sub('base_fregadero')).toBe('Fregadero')
    expect(sub('mesada_cocina')).toBe('Mesadas y zócalos')
    expect(sub('alto_abatible')).toBe('Abatibles')
    expect(sub('alto_vitrina')).toBe('Vitrinas')
    expect(sub('placard_corredizo_2')).toBe('Corredizos')
    expect(sub('placard_2_puertas_bat')).toBe('Batientes')
    expect(sub('isla_cascada')).toBe('Granito y hierro')
    expect(sub('cajonero_5')).toBe('4 cajones o más')
    expect(sub('mesa_ratona_cano_redondo')).toBe('Ratonas y auxiliares')
    expect(sub('escritorio_doble_cajonera')).toBe('Escritorios dobles')
    expect(sub('escritorio_cajonera')).toBe('Escritorios con cajonera')
    expect(sub('heladera')).toBe('Electrodomésticos')
    expect(sub('platos')).toBe('Vajilla y cubiertos')
    expect(sub('sofa_3')).toBe('Ambientación')
  })
})

describe('alacena de campana', () => {
  it('las 3 variantes (60/80/90) están en Cocina superior → Para campana, sin estantes ni base', () => {
    const hoods = MODULE_TEMPLATES.filter((t) => /^alto_campana_/.test(t.id))
    expect(hoods.map((t) => t.defaults.width)).toEqual([600, 800, 900])
    for (const t of hoods) {
      expect(t.category).toBe('Cocina superior')
      expect(subcategoryOf(t)).toBe('Para campana')
      expect(t.structure.shelves).toBe(0)
      expect(t.structure.removed).toContain('Base')
    }
  })
})

describe('aberturas en la biblioteca', () => {
  it('puertas de paso y ventanas, con la puerta de habitación 80×210 con picaporte', async () => {
    const { OPENING_ITEMS } = await import('../src/engine/openingsCatalog.js')
    const tree = libraryTree(OPENING_ITEMS)
    expect(tree[0].category).toBe('Aberturas')
    expect(tree[0].subs.map((s) => s.name).sort()).toEqual(['Puertas de paso', 'Ventanas'])
    const p80 = OPENING_ITEMS.find((o) => o.id === 'ab_puerta_80')
    expect(p80.opening).toMatchObject({ type: 'door', width: 800, height: 2100, handle: 'picaporte', sill: 0 })
    expect(new Set(OPENING_ITEMS.filter((o) => o.opening.type === 'window').map((o) => o.opening.style)).size).toBeGreaterThanOrEqual(5)
  })
})
