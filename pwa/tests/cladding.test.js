import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'
import { exportReview } from '../src/engine/ExportCheck.js'

const build = (id, cladding) => {
  const t = getTemplate(id)
  const structure = { ...JSON.parse(JSON.stringify(t.structure)), cladding }
  const parameters = { ...t.defaults, material_id: 'MEL-BLA-18' }
  return { id: 'm', name: 'M', parameters, structure, ...generateModule({ structure }, parameters, DEFAULT_CLEARANCES) }
}
const lo = (p, a) => p.box['c' + a] - p.box['s' + a] / 2
const hi = (p, a) => p.box['c' + a] + p.box['s' + a] / 2
const byName = (m, n) => m.pieces.find((p) => p.name === n)

describe('recubrimiento externo', () => {
  it('ambos lados: la medida total no cambia y el cuerpo se achica hacia adentro', () => {
    const m = build('base_2_puertas', { left: true, right: true, material_id: 'MEL-NOG-18', thickness: 18 })
    const W = m.parameters.width
    const L = byName(m, 'Recubrimiento izquierdo'), R = byName(m, 'Recubrimiento derecho')
    expect(lo(L, 'x')).toBeCloseTo(0, 5)
    expect(hi(R, 'x')).toBeCloseTo(W, 5)
    expect(L.material_id).toBe('MEL-NOG-18')
    expect(lo(byName(m, 'Lateral izquierdo'), 'x')).toBeCloseTo(18, 5)
    expect(hi(byName(m, 'Lateral derecho'), 'x')).toBeCloseTo(W - 18, 5)
    // ninguna pieza se sale del ancho total
    expect(Math.max(...m.pieces.filter((p) => p.box).map((p) => hi(p, 'x')))).toBeLessThanOrEqual(W + 0.01)
  })

  it('encajonado: arriba entre los lados; de fondo al ras de las puertas (o del cuerpo)', () => {
    const m = build('base_2_puertas', { left: true, right: true, top: true })
    const top = byName(m, 'Recubrimiento superior')
    expect(hi(top, 'y')).toBeCloseTo(m.parameters.height, 5)
    expect(top.box.sx).toBeCloseTo(m.parameters.width - 36, 5)
    const doorFace = Math.max(...m.pieces.filter((p) => p.type === 'door').map((p) => hi(p, 'z')))
    expect(hi(top, 'z')).toBeCloseTo(doorFace, 5)
    const body = build('base_2_puertas', { left: true, front: 'body' })
    expect(hi(byName(body, 'Recubrimiento izquierdo'), 'z')).toBeCloseTo(body.parameters.depth, 5)
  })

  it('va en la lista de corte, con tornillos desde adentro y su tip de armado', () => {
    const m = build('base_cajonera_3', { right: true })
    expect(generateBOM([m]).some((r) => /Recubrimiento/.test(r.name))).toBe(true)
    const lat = byName(m, 'Lateral derecho')
    expect(lat.machining.filter((x) => x.type === 'screw' && x.into === 'Recubrimiento derecho')).toHaveLength(4)
    expect(exportReview([m]).modules[0].tips.some((t) => /Recubrimiento externo/.test(t))).toBe(true)
  })

  it('sin lados marcados no cambia nada', () => {
    const a = build('base_2_puertas', { left: false, right: false })
    const b = build('base_2_puertas', undefined)
    expect(a.pieces.map((p) => p.name)).toEqual(b.pieces.map((p) => p.name))
  })
})
