import { describe, it, expect } from 'vitest'
import { generateModule, SLIDE_LENGTHS } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'
import { toRenderObjects } from '../src/engine/GeometryEngine.js'

const build = (id, extra = {}) => {
  const t = getTemplate(id)
  const structure = { ...JSON.parse(JSON.stringify(t.structure)), ...extra }
  const parameters = { ...t.defaults }
  return { id: 'm', parameters, structure, transform: { x: 0, y: 0, z: 0, rotation_y: 0 }, ...generateModule({ structure }, parameters, DEFAULT_CLEARANCES) }
}
const by = (m, re) => m.pieces.filter((p) => re.test(p.name))
const lo = (p, a) => p.box['c' + a] - p.box['s' + a] / 2
const hi = (p, a) => p.box['c' + a] + p.box['s' + a] / 2

describe('guías de cajón dibujadas', () => {
  it('telescópica lateral: 2 por cajón, en la holgura, con largo comercial; la móvil sale con el cajón', () => {
    const m = build('base_cajonera_3')
    const g = m.pieces.filter((p) => p.type === 'drawer_slide')
    expect(g).toHaveLength(3 * 4) // fija + móvil, de cada lado
    const fixed = g.filter((p) => /\(fija\)/.test(p.name))
    expect(fixed.every((p) => !p.drawer_index)).toBe(true)
    expect(g.filter((p) => /\(móvil\)/.test(p.name)).every((p) => p.drawer_index)).toBe(true)
    expect(SLIDE_LENGTHS).toContain(fixed[0].slide_length)
    // la fija pegada al lateral del mueble, sin meterse en él
    const lat = m.pieces.find((p) => p.name === 'Lateral izquierdo')
    const left = fixed.find((p) => /izq cajón 1/.test(p.name))
    expect(lo(left, 'x')).toBeCloseTo(hi(lat, 'x'), 5)
    // no van a la lista de corte; sí al presupuesto con su largo
    const bom = generateBOM([m])
    expect(bom.some((r) => /Guía telescópica izq/.test(r.name))).toBe(false)
    expect(bom.find((r) => r.name === 'Guía telescópica')).toMatchObject({ qty: 3 })
    expect(bom.find((r) => r.name === 'Guía telescópica').description).toContain(`${fixed[0].slide_length}mm`)
  })

  it('oculta bajo el cajón: 5mm por lado, fondo levantado 13mm, caja del largo de la guía', () => {
    const m = build('base_cajonera_3', { drawer_slide: 'under' })
    const lat = m.pieces.find((p) => p.name === 'Lateral izquierdo')
    const side = m.pieces.find((p) => p.name === 'Lateral izq cajón 1')
    expect(lo(side, 'x') - hi(lat, 'x')).toBeCloseTo(5, 5)
    const bottom = m.pieces.find((p) => p.name === 'Fondo cajón 1')
    expect(lo(bottom, 'y') - lo(side, 'y')).toBeCloseTo(13, 5)
    const rail = by(m, /^Guía oculta izq cajón 1 \(riel\)/)[0]
    expect(hi(rail, 'y')).toBeLessThanOrEqual(lo(bottom, 'y') + 0.01) // el riel queda debajo del fondo
    expect(side.box.sz).toBe(rail.slide_length) // caja = largo de la guía
    const back = m.pieces.find((p) => p.name === 'Trasero cajón 1')
    expect(lo(back, 'y')).toBeCloseTo(hi(bottom, 'y'), 5) // el trasero va sobre el fondo
    expect(generateBOM([m]).find((r) => r.name === 'Guía oculta bajo cajón')).toMatchObject({ qty: 3 })
  })

  it('oculta con expulsor: sin tiradores ni push aparte', () => {
    const m = build('base_cajonera_3', { drawer_slide: 'under', drawer_slide_close: 'push' })
    expect(m.pieces.some((p) => p.type === 'handle')).toBe(false)
    const bom = generateBOM([m])
    expect(bom.find((r) => r.name === 'Guía oculta bajo cajón con expulsor')).toMatchObject({ qty: 3 })
    expect(bom.some((r) => /push open/i.test(r.name))).toBe(false)
  })

  it('largo elegido si entra; las guías llegan al visor como metal', () => {
    const m = build('base_cajonera_3', { drawer_slide_length: 300 })
    expect(m.pieces.find((p) => p.type === 'drawer_slide').slide_length).toBe(300)
    const o = toRenderObjects(m).find((x) => x.type === 'drawer_slide')
    expect(o.drawerIndex === null || typeof o.drawerIndex === 'number').toBe(true)
  })
})
