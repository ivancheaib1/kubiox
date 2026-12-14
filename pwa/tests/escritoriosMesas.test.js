// Escritorios con cajonera a los dos lados, biblioteca lateral y cajón central;
// mesas con bastidor y estante inferior (ModuleTemplate.js).
import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate, MODULE_TEMPLATES } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'

function gen(id, patch = {}, dims = {}) {
  const t = getTemplate(id)
  const params = { ...t.defaults, ...dims }
  return { params, pieces: generateModule({ structure: { ...t.structure, ...patch } }, params, DEFAULT_CLEARANCES).pieces }
}
const named = (pieces, re) => pieces.filter((p) => re.test(p.name))
const lo = (p, a) => p.box[`c${a}`] - p.box[`s${a}`] / 2
const hi = (p, a) => p.box[`c${a}`] + p.box[`s${a}`] / 2
const overlap = (a, b) => ['x', 'y', 'z'].every((k) => Math.min(hi(a, k), hi(b, k)) - Math.max(lo(a, k), lo(b, k)) > 0.5)

describe('escritorios', () => {
  it('doble cajonera: un divisor y 3 cajones de cada lado, simétricos', () => {
    const { pieces, params } = gen('escritorio_doble_cajonera')
    const divs = named(pieces, /^Divisor cajonera/)
    expect(divs).toHaveLength(2)
    expect(divs[0].box.cx + divs[1].box.cx).toBeCloseTo(params.width, 5)
    const fronts = named(pieces, /^Frente cajón/)
    expect(fronts).toHaveLength(6)
    expect(fronts.filter((f) => f.box.cx < params.width / 2)).toHaveLength(3)
    // Nada se pisa: frentes entre sí ni con los divisores
    for (const f of fronts) for (const g of [...fronts, ...divs]) if (f !== g) expect(overlap(f, g)).toBe(false)
  })

  it('ejecutivo: el cajón central queda entre las cajoneras, bajo la tapa y antes de la faja', () => {
    const { pieces, params } = gen('escritorio_ejecutivo')
    const fronts = named(pieces, /^Frente cajón/)
    expect(fronts).toHaveLength(7)
    const center = fronts[6]
    const [dl, dr] = named(pieces, /^Divisor cajonera/).sort((a, b) => a.box.cx - b.box.cx)
    expect(lo(center, 'x')).toBeGreaterThan(hi(dl, 'x'))
    expect(hi(center, 'x')).toBeLessThan(lo(dr, 'x'))
    expect(hi(center, 'y')).toBeLessThanOrEqual(params.height - params.thickness)
    const faja = pieces.find((p) => p.name === 'Faja trasera')
    const box7 = pieces.filter((p) => /cajón 7|Cajón 7/.test(p.name) && !/^Frente/.test(p.name))
    expect(box7.length).toBeGreaterThan(0)
    for (const b of box7) expect(overlap(b, faja)).toBe(false)
  })

  it('cajón central sin cajoneras: entre las patas', () => {
    const { pieces, params } = gen('escritorio_cajon_central')
    const fronts = named(pieces, /^Frente cajón/)
    expect(fronts).toHaveLength(1)
    expect(fronts[0].box.cx).toBeCloseTo(params.width / 2, 5)
  })

  it('biblioteca lateral: estantes en vez de cajones', () => {
    const { pieces } = gen('escritorio_doble_biblioteca')
    expect(named(pieces, /^Frente cajón/)).toHaveLength(0)
    expect(named(pieces, /^Estante cajonera/)).toHaveLength(4)
  })

  it('cambiar el lado a "both" en el de siempre suma la segunda cajonera', () => {
    const { pieces } = gen('escritorio_cajonera', { pedestal: { side: 'both', drawers: 2, width: 380 } })
    expect(named(pieces, /^Frente cajón/)).toHaveLength(4)
  })
})

describe('mesas', () => {
  it('bastidor: 4 fajas entre las patas, bajo la tapa, sin pisar las patas', () => {
    const { pieces, params } = gen('mesa_comedor_bastidor')
    const fajas = named(pieces, /^Faja/)
    expect(fajas).toHaveLength(4)
    const legs = named(pieces, /^Pata/)
    for (const f of fajas) {
      expect(hi(f, 'y')).toBeCloseTo(params.height - params.thickness, 5)
      for (const l of legs) expect(overlap(f, l)).toBe(false)
    }
  })

  it('estante inferior a la altura pedida, entre las patas', () => {
    const { pieces } = gen('mesa_ratona_estante')
    const sh = pieces.find((p) => p.name === 'Estante inferior')
    expect(lo(sh, 'y')).toBe(110)
    for (const l of named(pieces, /^Pata/)) expect(overlap(sh, l)).toBe(false)
  })

  it('todas las plantillas nuevas generan piezas', () => {
    const ids = ['escritorio_cajonera_der', 'escritorio_compacto', 'escritorio_biblioteca', 'escritorio_gamer',
      'mesa_auxiliar', 'mesa_alta_barra', 'mesa_tv_estante', 'mesa_trabajo_taller']
    for (const id of ids) {
      expect(MODULE_TEMPLATES.some((t) => t.id === id)).toBe(true)
      expect(gen(id).pieces.length).toBeGreaterThan(3)
    }
  })
})
