import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { planRoom, normalizeDesign } from '../src/engine/RoomPlanner.js'
import { footprint } from '../src/engine/KitchenPlanner.js'
import { useProjectStore } from '../src/stores/project.js'

// Huellas en planta de módulos y accesorios (las mesas ratonas/sillas también).
const fps = (plan) => [
  ...plan.modules.map((m) => ({ id: m.template_id, ...footprint(m.transform, m.params.width, m.params.depth), y0: m.transform.y || 0, y1: (m.transform.y || 0) + m.params.height })),
  ...plan.accessories.map((a) => ({ id: a.catalog_id, ...footprint(a.transform, a.dimensions.width, a.dimensions.depth), y0: a.transform.y || 0, y1: (a.transform.y || 0) + a.dimensions.height }))
]
const area = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0))
const vOverlap = (a, b) => Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1
function problems(plan) {
  const out = []
  const f = fps(plan)
  const { length: L, width: W } = plan.spec.room
  for (const p of f) if (p.x0 < -1 || p.z0 < -1 || p.x1 > L + 1 || p.z1 > W + 1) out.push(`${p.id} sale del ambiente`)
  for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) {
    if (area(f[i], f[j]) > 100 && vOverlap(f[i], f[j])) out.push(`${f[i].id} × ${f[j].id}`)
  }
  return out
}

describe('Diseñá con IA: ambientes completos', () => {
  it('dormitorio: cama contra el fondo, placard al costado, mesas de luz y cómoda sin pisarse', () => {
    const plan = planRoom({ type: 'bedroom', room: { length: 3600, width: 3400 }, bedroom: { bed: 'queen', wardrobe: 'sliding', desk: true } })
    expect(plan.accessories.find((a) => a.catalog_id === 'cama_queen')).toBeTruthy()
    expect(plan.modules.filter((m) => m.template_id === 'mesa_luz')).toHaveLength(2)
    expect(plan.modules.some((m) => m.template_id.startsWith('placard_corredizo'))).toBe(true)
    expect(problems(plan)).toEqual([])
  })

  it('dormitorio con placard al fondo: la cama va contra la pared de enfrente', () => {
    const plan = planRoom({ type: 'bedroom', room: { length: 3200, width: 3600 }, bedroom: { wardrobe: 'hinged', wardrobe_wall: 'back', dresser: false } })
    const bed = plan.accessories.find((a) => a.catalog_id.startsWith('cama'))
    expect(bed.transform.rotation_y).toBe(180)
    expect(problems(plan)).toEqual([])
  })

  it('vestidor en U: placares en las tres paredes', () => {
    const plan = planRoom({ type: 'closet', room: { length: 2600, width: 2200 }, closet: { layout: 'U', doors: 'open' } })
    const walls = new Set(plan.modules.map((m) => m.run))
    expect([...walls].sort()).toEqual(['back', 'left', 'right'])
    expect(problems(plan)).toEqual([])
  })

  it('living: rack con TV, bibliotecas, sofá mirando a la TV y mesa ratona', () => {
    const plan = planRoom({ type: 'living', room: { length: 4500, width: 4200 } })
    const sofa = plan.accessories.find((a) => a.catalog_id === 'sofa_3')
    expect(sofa.transform.rotation_y).toBe(180)
    expect(plan.modules.filter((m) => m.template_id === 'biblioteca_modulo')).toHaveLength(2)
    expect(plan.accessories.find((a) => a.catalog_id === 'tv').transform.y).toBe(500)
    expect(problems(plan)).toEqual([])
  })

  it('comedor para 8: mesa grande y 8 sillas mirando a la mesa', () => {
    const plan = planRoom({ type: 'dining', room: { length: 4400, width: 4000 }, dining: { seats: 8, sideboard: true, glass_cabinet: true } })
    const chairs = plan.accessories.filter((a) => a.catalog_id === 'silla')
    expect(chairs).toHaveLength(8)
    expect(plan.modules.find((m) => m.name === 'Aparador')).toBeTruthy()
    expect(problems(plan)).toEqual([])
  })

  it('dormitorio completo: TV frente a la cama, escritorio con estante y zapatero', () => {
    const plan = planRoom({ type: 'bedroom', room: { length: 3800, width: 4000 },
      bedroom: { bed: 'queen', wardrobe: 'hinged', desk: true, desk_type: 'drawers', shelves: true, tv: true, shoe_rack: true, dresser: false } })
    expect(plan.modules.some((m) => m.template_id === 'rack_tv' && m.transform.rotation_y === 180)).toBe(true)
    expect(plan.accessories.some((a) => a.catalog_id === 'tv')).toBe(true)
    expect(plan.modules.some((m) => m.template_id === 'escritorio_cajonera')).toBe(true)
    expect(plan.modules.some((m) => m.template_id === 'estante_flotante')).toBe(true)
    expect(plan.modules.some((m) => m.template_id === 'zapatero')).toBe(true)
    expect(problems(plan)).toEqual([])
  })

  it('placard ancho a pedido: de más de 2,7 m se arma en dos cuerpos', () => {
    const plan = planRoom({ type: 'bedroom', room: { length: 4200, width: 3400 }, bedroom: { wardrobe: 'sliding', wardrobe_wall: 'back', wardrobe_width: 4000 } })
    const placards = plan.modules.filter((m) => /^placard/.test(m.template_id))
    expect(placards).toHaveLength(2)
    expect(placards.reduce((t, m) => t + m.params.width, 0)).toBeCloseTo(4000)
    expect(problems(plan)).toEqual([])
  })

  it('vestidor en L: zapatero en la lateral e isla de cajones si entra', () => {
    const plan = planRoom({ type: 'closet', room: { length: 3600, width: 3400 }, closet: { layout: 'L', shoe_rack: true, island: true, height: 'ceiling' } })
    expect(plan.modules.some((m) => m.template_id === 'zapatero' && m.run === 'left')).toBe(true)
    expect(plan.modules.some((m) => m.name === 'Isla de cajones')).toBe(true)
    expect(problems(plan)).toEqual([])
  })

  it('living con colgantes, vitrina, bar y escritorio', () => {
    const plan = planRoom({ type: 'living', room: { length: 5000, width: 4200 },
      living: { wall_cabinets: true, glass_cabinet: true, bar: true, desk: true } })
    expect(plan.modules.filter((m) => m.name === 'Colgante').length).toBeGreaterThan(0)
    expect(plan.modules.some((m) => m.template_id === 'mod_vitrina_vidrio')).toBe(true)
    expect(plan.modules.some((m) => m.name === 'Bar')).toBe(true)
    expect(plan.modules.some((m) => m.template_id === 'escritorio_simple')).toBe(true)
    expect(problems(plan)).toEqual([])
  })

  it('comedor cuadrado para 4 con patas de caño y vitrina sola', () => {
    const plan = planRoom({ type: 'dining', room: { length: 3200, width: 3200 }, dining: { seats: 4, shape: 'square', legs: 'iron', sideboard: false, glass_cabinet: true } })
    expect(plan.modules.some((m) => m.template_id === 'mesa_cuadrada_cano_cuadrado')).toBe(true)
    expect(plan.accessories.filter((a) => a.catalog_id === 'silla')).toHaveLength(4)
    expect(plan.modules.some((m) => m.template_id === 'mod_vitrina_vidrio')).toBe(true)
    expect(problems(plan)).toEqual([])
  })

  it('escritorio / oficina: escritorio, cajonera, estantes, bibliotecas y archivo', () => {
    const plan = planRoom({ type: 'office', room: { length: 3400, width: 3400 }, office: { drawer_unit: true, bookshelves: 3, cabinet: true } })
    expect(plan.modules.some((m) => m.template_id === 'escritorio_cajonera')).toBe(true)
    expect(plan.modules.some((m) => m.name === 'Cajonera')).toBe(true)
    expect(plan.modules.filter((m) => m.template_id === 'biblioteca_modulo')).toHaveLength(3)
    expect(plan.modules.some((m) => m.name === 'Archivo')).toBe(true)
    expect(problems(plan)).toEqual([])
    // si no entran todas, avisa cuántas entraron
    const small = planRoom({ type: 'office', room: { length: 3400, width: 3000 }, office: { bookshelves: 3 } })
    expect(small.warnings.join(' ')).toMatch(/Entraron 2 de las 3 bibliotecas/)
  })

  it('lavadero: escobero, pileta, lugar del lavarropas bajo la mesada y alacenas', () => {
    const plan = planRoom({ type: 'laundry', room: { length: 2600, width: 1800 } })
    expect(plan.modules.some((m) => m.name === 'Escobero')).toBe(true)
    expect(plan.modules.some((m) => m.template_id === 'base_fregadero')).toBe(true)
    const top = plan.modules.find((m) => m.template_id === 'mesada_cocina')
    expect(top.params.width).toBe(2000)
    expect(top.transform.y + top.params.height).toBe(900)
    expect(plan.modules.filter((m) => /^alto_/.test(m.template_id)).length).toBeGreaterThan(0)
    expect(problems(plan)).toEqual([])
  })

  it('baño: vanitory colgado con dos bachas, botiquín y columna', () => {
    const plan = planRoom({ type: 'bathroom', room: { length: 2400, width: 2000 }, bathroom: { vanity_width: 1200, sinks: 2, mount: 'wall', tower: true } })
    const vanity = plan.modules.filter((m) => m.name === 'Vanitory')
    expect(vanity).toHaveLength(2)
    expect(vanity.every((m) => m.transform.y > 0)).toBe(true)
    expect(plan.modules.some((m) => m.name === 'Botiquín')).toBe(true)
    expect(plan.modules.some((m) => m.name === 'Columna')).toBe(true)
    // colgado: sin zócalo debajo del vanitory
    expect(plan.modules.filter((m) => /^zocalo/.test(m.template_id))).toHaveLength(1) // solo el de la columna
    expect(problems(plan)).toEqual([])
  })

  describe('zócalos de la biblioteca en los muebles de piso', () => {
    it('armado por defecto: el mueble apoya arriba y su alto total no cambia', () => {
      const plan = planRoom({ type: 'office', room: { length: 3400, width: 3000 }, office: { bookshelves: 1 } })
      const shelf = plan.modules.find((m) => m.template_id === 'biblioteca_modulo')
      expect(shelf.transform.y).toBe(100)
      expect(shelf.transform.y + shelf.params.height).toBe(2100)
      const frame = plan.modules.find((m) => m.template_id === 'zocalo_armado_10' && m.run === 'left')
      expect(frame.params).toMatchObject({ width: 800, height: 100, depth: 300 })
      // el zócalo queda contra la pared, retirado 50 mm del frente
      expect(footprint(frame.transform, 800, 300).x0).toBeCloseTo(0)
      // escritorio y estantes flotantes no llevan zócalo
      expect(plan.modules.find((m) => /^escritorio/.test(m.template_id)).transform.y).toBe(0)
    })
    it('placares: sin zócalo interno cuando llevan el de la biblioteca o patas', () => {
      const armado = planRoom({ type: 'closet', room: { length: 2400, width: 2000 }, closet: { layout: 'linear', drawers: false, shoe_rack: false } })
      expect(armado.modules.filter((m) => /^placard/.test(m.template_id)).every((m) => m.structure.inner_plinth.enabled === false)).toBe(true)
      const legs = planRoom({ type: 'closet', room: { length: 2400, width: 2000 }, plinth: { type: 'patas' }, closet: { layout: 'linear', drawers: false, shoe_rack: false } })
      expect(legs.modules.some((m) => /^zocalo/.test(m.template_id))).toBe(false)
      expect(legs.modules.every((m) => m.structure.legs.enabled)).toBe(true)
    })
    it('solo frente: la tira va adelante, girada con el mueble', () => {
      const plan = planRoom({ type: 'office', room: { length: 3400, width: 3000 }, plinth: { type: 'frente', height: 120 }, office: { bookshelves: 1 } })
      const strip = plan.modules.find((m) => m.template_id === 'zocalo_frente')
      expect(strip.transform.rotation_y).toBe(90)
      expect(strip.params.height).toBe(110)
      // biblioteca de 350 en la pared izquierda: la tira a 50 mm del frente (x = 350 − 50 − 18)
      expect(footprint(strip.transform, strip.params.width, 18).x0).toBeCloseTo(282)
    })
  })

  it('tipo desconocido = cocina; las opciones se completan', () => {
    expect(normalizeDesign({ type: 'quincho' }).type).toBe('kitchen')
    expect(normalizeDesign({ type: 'dining' }).dining.seats).toBe(6)
  })

  describe('aplicar al proyecto', () => {
    beforeEach(() => setActivePinia(createPinia()))
    it('los accesorios quedan girados y los módulos con su nombre', () => {
      const s = useProjectStore()
      s.applyKitchenPlan(planRoom({ type: 'dining', room: { length: 4000, width: 3600 } }))
      expect(s.accessories.some((a) => a.transform.rotation_y === 180)).toBe(true)
      expect(s.modules.some((m) => m.name === 'Aparador')).toBe(true)
    })
    it('los muebles de piso quedan sobre su zócalo armado al aplicarlo', () => {
      const s = useProjectStore()
      s.applyKitchenPlan(planRoom({ type: 'bedroom', room: { length: 3600, width: 3400 } }))
      const placard = s.modules.find((m) => /^placard/.test(m.template_id))
      expect(placard.transform.y).toBe(100)
      expect(s.modules.some((m) => m.template_id === 'zocalo_armado_10' && m.pieces.some((p) => p.name.startsWith('Listón')))).toBe(true)
    })
    it('proyecto creado por la IA con receta pendiente se arma al abrirlo', () => {
      const s = useProjectStore()
      s.loadProject({ version: '1.0', metadata: { name: 'Living IA', units: 'mm' }, environments: [], standalone_modules: [],
        pending_design_spec: { type: 'living', room: { length: 4000, width: 3800 } } })
      expect(s.current.pending_design_spec).toBeUndefined()
      expect(s.modules.some((m) => m.template_id === 'rack_tv')).toBe(true)
      expect(s.current.metadata.name).toBe('Living IA')
    })
  })
})
