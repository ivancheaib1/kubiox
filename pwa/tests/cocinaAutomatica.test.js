import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { planKitchen, normalizeSpec, footprint, splitGap, plinthLengths, KITCHEN } from '../src/engine/KitchenPlanner.js'
import { useProjectStore } from '../src/stores/project.js'

const bases = (plan) => plan.modules.filter((m) => m.transform.y === KITCHEN.PLINTH_H && m.template_id !== 'mesada_cocina' && m.template_id !== 'zocalo_cocina')
const overlap = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0))
const fp = (m) => footprint(m.transform, m.params.width, m.params.depth)
const noOverlaps = (mods) => {
  for (let i = 0; i < mods.length; i++) for (let j = i + 1; j < mods.length; j++) {
    const o = overlap(fp(mods[i]), fp(mods[j]))
    if (o > 1) return `${mods[i].template_id} × ${mods[j].template_id}: ${o}`
  }
  return null
}

describe('armador de cocinas', () => {
  it('reparte un hueco en módulos parecidos', () => {
    expect(splitGap(2130)).toEqual([710, 710, 710])
    expect(splitGap(250)).toEqual([])
    expect(splitGap(450)).toEqual([450])
  })

  it('lineal: los bajos llenan la pared exacto, heladera al final, pileta y anafe', () => {
    const plan = planKitchen({ room: { length: 3600, width: 2400, height: 2600 }, layout: 'linear', fridge: { enabled: true, position: 'end' } })
    const b = bases(plan)
    expect(b.reduce((t, m) => t + m.params.width, 0)).toBeCloseTo(3600 - 700, 0)
    expect(b.some((m) => m.template_id === 'base_fregadero')).toBe(true)
    expect(plan.accessories.find((a) => a.catalog_id === 'heladera').transform.x).toBeCloseTo(2900)
    expect(plan.accessories.some((a) => a.catalog_id === 'anafe')).toBe(true)
    const top = plan.modules.find((m) => m.template_id === 'mesada_cocina')
    expect(top.params.width).toBeCloseTo(2900)
    expect(top.transform.y).toBe(KITCHEN.PLINTH_H + KITCHEN.BASE_H) // mesada a 870 → 900 con 30 mm
    expect(top.structure.countertop.cooktop_cut).toBeTruthy()
    expect(noOverlaps(b)).toBeNull()
  })

  it('en L: el anafe va a la pared lateral y nada se pisa (bajos, alacenas, mesadas)', () => {
    const plan = planKitchen({ room: { length: 3600, width: 3000, height: 2600 }, layout: 'L', corner_side: 'left' })
    const left = plan.modules.filter((m) => m.run === 'left')
    expect(left.length).toBeGreaterThan(2)
    expect(left.every((m) => m.transform.rotation_y === 90)).toBe(true)
    expect(noOverlaps(bases(plan))).toBeNull()
    expect(noOverlaps(plan.modules.filter((m) => m.template_id === 'mesada_cocina'))).toBeNull()
    expect(noOverlaps(plan.modules.filter((m) => m.transform.y === KITCHEN.UPPER_Y))).toBeNull()
    // las bajas de la pared izquierda quedan contra la pared (x = 0..550)
    for (const m of bases(plan).filter((m) => m.run === 'left')) {
      const f = fp(m)
      expect(f.x0).toBeCloseTo(0)
      expect(f.x1).toBeCloseTo(550)
    }
    const cook = plan.accessories.find((a) => a.catalog_id === 'anafe')
    expect(cook.transform.x).toBeLessThan(600)
  })

  it('en U con isla en un ambiente grande: isla centrada con 1 m de paso', () => {
    const plan = planKitchen({ room: { length: 5000, width: 4600, height: 2700 }, layout: 'U', island: { enabled: true, seats: true, cooktop: true } })
    const isl = plan.modules.find((m) => m.run === 'island')
    expect(isl).toBeTruthy()
    const f = fp(isl)
    expect((f.x0 + f.x1) / 2).toBeCloseTo(2500)
    expect(f.z0).toBeGreaterThanOrEqual(KITCHEN.BASE_D + KITCHEN.PASSAGE - 1)
    expect(isl.structure.island.cooktop.enabled).toBe(true)
    // con anafe en la isla, las paredes no llevan anafe
    expect(plan.accessories.some((a) => a.catalog_id === 'anafe')).toBe(false)
    expect(noOverlaps(bases(plan).concat([isl]))).toBeNull()
  })

  it('sobre el anafe va la alacena de campana con la campana adentro', () => {
    const plan = planKitchen({ room: { length: 3600, width: 2400, height: 2600 }, layout: 'linear', uppers: true })
    const hoodMod = plan.modules.find((m) => m.template_id === 'alto_campana_60')
    const cook = plan.modules.find((m) => m.template_id === 'base_cajonera_3' && plan.accessories.some((a) => a.catalog_id === 'anafe'))
    expect(hoodMod).toBeTruthy()
    const hood = plan.accessories.find((a) => a.catalog_id === 'campana')
    expect(hood.dimensions).toMatchObject({ width: 600, height: KITCHEN.HOOD_H })
    expect(hood.transform.y).toBe(KITCHEN.UPPER_Y)
    expect(hood.transform.x).toBeCloseTo(hoodMod.transform.x)
    expect(cook).toBeTruthy()
    expect(plan.warnings.join(' ')).not.toMatch(/hueco/)
    expect(noOverlaps(plan.modules.filter((m) => m.transform.y === KITCHEN.UPPER_Y))).toBeNull()
  })

  it('zócalo en tramos del largo de la placa', () => {
    expect(plinthLengths(3600, 2750)).toEqual([2750, 850])
    expect(plinthLengths(2000, 2750)).toEqual([2000])
    expect(plinthLengths(6000, 2750)).toEqual([2750, 2750, 500])
  })

  it('pone el esquinero en la esquina según la pared (L izquierda / derecha, U)', () => {
    const left = planKitchen({ room: { length: 3600, width: 3000, height: 2600 }, layout: 'L', corner_side: 'left' })
    const cl = left.modules.filter((m) => m.run === 'corner')
    expect(cl.map((m) => m.template_id)).toEqual(['esquinero_inferior', 'esquinero_superior'])
    expect(cl.every((m) => m.transform.x === 0 && m.transform.z === 0)).toBe(true)
    expect(cl[0].structure.corner.side).toBe('right')
    // los bajos del fondo arrancan después del brazo del esquinero
    expect(Math.min(...bases(left).filter((m) => m.run === 'back').map((m) => m.transform.x))).toBeCloseTo(KITCHEN.CORNER_ARM)
    // la mesada del fondo cubre el esquinero
    expect(left.modules.find((m) => m.template_id === 'mesada_cocina' && m.run === 'back').transform.x).toBe(0)

    const right = planKitchen({ room: { length: 3600, width: 3000, height: 2600 }, layout: 'L', corner_side: 'right', fridge: { enabled: true, position: 'end' } })
    const cr = right.modules.find((m) => m.template_id === 'esquinero_inferior_izq')
    expect(cr.transform.x).toBeCloseTo(3600 - KITCHEN.CORNER_ARM)
    expect(cr.structure.corner.side).toBe('left')
    // la heladera se pasa a la punta libre (la izquierda)
    expect(right.accessories.find((a) => a.catalog_id === 'heladera').transform.x).toBeCloseTo(0)
    expect(noOverlaps(bases(right))).toBeNull()

    const u = planKitchen({ room: { length: 4000, width: 3200, height: 2600 }, layout: 'U' })
    expect(u.modules.filter((m) => m.run === 'corner' && m.transform.y === KITCHEN.PLINTH_H)).toHaveLength(2)
    expect(noOverlaps(bases(u))).toBeNull()
  })

  it('avisa si la isla no entra', () => {
    const plan = planKitchen({ room: { length: 3000, width: 2500, height: 2600 }, layout: 'linear', island: { enabled: true } })
    expect(plan.modules.some((m) => m.run === 'island')).toBe(false)
    expect(plan.warnings.join(' ')).toMatch(/isla/)
  })

  it('acota recetas raras (vienen de una IA)', () => {
    const s = normalizeSpec({ room: { length: -5, width: 'x', height: 99999 }, layout: 'zigzag', drawers: 'todos' })
    expect(s.room).toEqual({ length: 3600, width: 3000, height: 4000 })
    expect(s.layout).toBe('L')
    expect(s.drawers).toBe('auto')
  })

  it('cajoneros elegidos: cantidad y tipo, primero bajo el anafe', () => {
    const plan = planKitchen({ room: { length: 4200, width: 2400, height: 2600 }, layout: 'linear', drawers: 'custom', drawer_units: { c3: 1, cubertero: 1, c4: 0, c2p1g: 0 } })
    const drawerMods = bases(plan).filter((m) => /cajonera/.test(m.template_id))
    expect(drawerMods).toHaveLength(2)
    expect(drawerMods.filter((m) => m.structure?.drawer_cutlery)).toHaveLength(1)
    const cookX = plan.accessories.find((a) => a.catalog_id === 'anafe').transform.x
    expect(drawerMods.some((m) => m.transform.x <= cookX && cookX < m.transform.x + m.params.width)).toBe(true)
    const many = planKitchen({ room: { length: 3000, width: 2400, height: 2600 }, layout: 'linear', drawers: 'custom', drawer_units: { c4: 20 } })
    expect(many.warnings.join(' ')).toMatch(/cajoneros pedidos/)
    const none = planKitchen({ room: { length: 3600, width: 2400, height: 2600 }, layout: 'linear', drawers: 'custom' })
    expect(bases(none).some((m) => /cajonera/.test(m.template_id))).toBe(false)
  })

  describe('zócalos de la biblioteca', () => {
    const fridgeless = { room: { length: 3600, width: 2400, height: 2600 }, layout: 'linear', fridge: { enabled: false } }
    it('armado por defecto: los bajos apoyan arriba y la mesada queda a 90 cm', () => {
      const plan = planKitchen(fridgeless)
      const frame = plan.modules.find((m) => m.template_id === 'zocalo_armado_15')
      expect(frame).toMatchObject({ params: { width: 3600, height: 150, depth: KITCHEN.BASE_D - 50 }, structure: { plinth_frame: { back: true } } })
      expect(plan.modules.some((m) => m.template_id === 'zocalo_cocina')).toBe(false)
      const top = plan.modules.find((m) => m.template_id === 'mesada_cocina')
      expect(top.transform.y + KITCHEN.TOP_TH).toBe(KITCHEN.COUNTER_H)
    })
    it('armado de 10 cm: bajos más altos, misma mesada', () => {
      const plan = planKitchen({ ...fridgeless, plinth: { type: 'armado', height: 100 } })
      expect(plan.modules.some((m) => m.template_id === 'zocalo_armado_10')).toBe(true)
      const b = plan.modules.find((m) => m.template_id === 'base_fregadero')
      expect(b.transform.y).toBe(100)
      expect(b.params.height).toBe(770)
      expect(plan.modules.find((m) => m.template_id === 'mesada_cocina').transform.y).toBe(870)
    })
    it('sin fondo, solo frente y patas regulables', () => {
      expect(planKitchen({ ...fridgeless, plinth: { type: 'armado_sin_fondo' } }).modules.find((m) => m.template_id === 'zocalo_armado_sin_fondo').structure.plinth_frame.back).toBe(false)
      const strip = planKitchen({ ...fridgeless, plinth: { type: 'frente', height: 100 } }).modules.find((m) => m.template_id === 'zocalo_frente')
      expect(strip.params).toMatchObject({ height: 90, depth: 18 })
      const legs = planKitchen({ ...fridgeless, plinth: { type: 'patas', height: 120 } })
      expect(legs.modules.some((m) => /^zocalo/.test(m.template_id))).toBe(false)
      const sink = legs.modules.find((m) => m.template_id === 'base_fregadero')
      expect(sink.transform.y).toBe(0)
      expect(sink.params.height).toBe(870)
      expect(sink.structure.legs).toEqual({ enabled: true, height: 120 })
    })
    it('en L el armado del fondo cubre el esquinero y el lateral arranca donde termina', () => {
      const plan = planKitchen({ room: { length: 3600, width: 3000, height: 2600 }, layout: 'L', corner_side: 'left', fridge: { enabled: false } })
      const frames = plan.modules.filter((m) => m.template_id === 'zocalo_armado_15')
      expect(frames.map((m) => m.run)).toEqual(['back', 'left'])
      expect(frames[0].plinth).toMatchObject({ s: 0, len: 3600 })
      expect(frames[1].plinth.s).toBe(KITCHEN.BASE_D - 50)
      expect(noOverlaps(frames)).toBeNull()
    })
  })

  describe('aplicar al proyecto', () => {
    beforeEach(() => setActivePinia(createPinia()))
    it('crea el ambiente con sus paredes y los módulos girados', () => {
      const s = useProjectStore()
      s.addModule('base_1_puerta') // lo que había se reemplaza
      const plan = planKitchen({ room: { length: 4000, width: 3200, height: 2600 }, layout: 'L' })
      s.applyKitchenPlan(plan)
      expect(s.current.environments[0].dimensions).toMatchObject({ length: 4000, width: 3200 })
      const walls = s.modules.filter((m) => m.boundaryWall)
      expect(walls).toHaveLength(3)
      expect(walls.find((w) => w.boundaryWall === 'back').parameters.width).toBe(4000)
      const furniture = s.modules.filter((m) => !m.isWall)
      // el zócalo armado del fondo (4000 − 700 de heladera = 3300 mm, cubre el esquinero) sale en dos tramos: 2750 + 550
      expect(furniture).toHaveLength(plan.modules.length + 1)
      const plinths = furniture.filter((m) => m.template_id === 'zocalo_armado_15' && m.transform.rotation_y === 0)
      expect(plinths.map((m) => m.parameters.width)).toEqual([2750, 550])
      expect(plinths[0].transform.x).toBe(0)
      expect(plinths[1].transform.x).toBeCloseTo(2750)
      // cada tramo con sus listones (uno cada ~40 cm)
      expect(plinths.map((m) => m.structure.plinth_frame.slats)).toEqual([6, 1])
      expect(furniture.filter((m) => m.transform.rotation_y === 90).length).toBeGreaterThan(0)
      expect(s.accessories.length).toBe(plan.accessories.length)
      const top = furniture.find((m) => m.template_id === 'mesada_cocina')
      expect(top.pieces[0].type).toBe('stone_top')
      // los bajos quedan apoyados sobre el zócalo armado (no los corre el editor)
      expect(furniture.find((m) => m.template_id === 'base_fregadero').transform.y).toBe(150)
      expect(top.transform.y).toBe(870)
    })
  })
})
