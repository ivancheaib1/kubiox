// Tapa de escritorio por encima: escuadras por debajo, sin tornillos desde arriba.
// Bases de hierro para mesas y escritorios (marco, U, trapecio, en X).
import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { generateBOM } from '../src/engine/BOM.js'

function mod(id, patch = {}) {
  const t = getTemplate(id)
  const structure = { ...t.structure, ...patch }
  return { id, parameters: { ...t.defaults }, structure, ...generateModule({ structure }, { ...t.defaults }, DEFAULT_CLEARANCES) }
}
const screws = (p) => (p.machining || []).filter((m) => m.type === 'screw')
const hw = (bom, name) => bom.filter((r) => r.category === 'Ferretería' && r.name === name).reduce((t, r) => t + r.qty, 0)

describe('tapa del escritorio por encima', () => {
  it('no lleva tornillos desde arriba y se fija con escuadras', () => {
    const m = mod('escritorio_simple')
    const tapa = m.pieces.find((p) => p.name === 'Tapa')
    expect(screws(tapa)).toHaveLength(0)
    const esc = m.pieces.filter((p) => p.type === 'angle_bracket')
    // 2 por lateral + 3 en la faja (más de 900 mm)
    expect(esc).toHaveLength(7)
    const H = m.parameters.height, T = m.parameters.thickness
    for (const e of esc) expect(e.box.cy + e.box.sy / 2).toBeCloseTo(H - T, 5)
    expect(hw(generateBOM([m]), 'Escuadra metálica (angulito)')).toBe(7)
  })

  it('con cajoneras a los dos lados también van escuadras en los divisores', () => {
    const m = mod('escritorio_doble_cajonera')
    // 2 por lateral y por divisor + 3 en la faja larga
    expect(m.pieces.filter((p) => p.type === 'angle_bracket').length).toBe(2 * 4 + 3)
  })

  it('con la tapa entre laterales sigue atornillado como siempre (sin escuadras)', () => {
    const m = mod('escritorio_simple', { top_mount: 'inside' })
    expect(m.pieces.some((p) => p.type === 'angle_bracket')).toBe(false)
  })
})

describe('bases de hierro', () => {
  const tubes = (m) => m.pieces.filter((p) => p.type === 'iron_tube')
  it('marco rectangular: 4 caños por lado y nada de patas sueltas', () => {
    const m = mod('escritorio_hierro_marco')
    expect(tubes(m)).toHaveLength(8)
    expect(m.pieces.some((p) => p.type?.startsWith('leg_'))).toBe(false)
    const bom = generateBOM([m])
    expect(hw(bom, 'Caño estructural de hierro')).toBeGreaterThan(3)
    expect(hw(bom, 'Pata caño cuadrado de hierro')).toBe(0)
  })

  it('trapecio: patas inclinadas que van del piso al travesaño de arriba', () => {
    const m = mod('escritorio_hierro_trapecio')
    const legs = tubes(m).filter((p) => /pata/.test(p.name))
    expect(legs).toHaveLength(4)
    const H = m.parameters.height, T = m.parameters.thickness
    for (const l of legs) {
      expect(l.box.rx).not.toBe(0)
      // La proyección vertical del caño inclinado llega de abajo (t) hasta el travesaño
      const vertical = l.box.sy * Math.cos(l.box.rx)
      expect(l.box.cy - vertical / 2).toBeCloseTo(40, 0)
      expect(l.box.cy + vertical / 2).toBeCloseTo(H - T - 40, 0)
    }
  })

  it('en X y en U; travesaño entre marcos opcional', () => {
    expect(tubes(mod('escritorio_hierro_x')).filter((p) => /diagonal/.test(p.name))).toHaveLength(4)
    const u = mod('escritorio_hierro_u')
    expect(tubes(u).some((p) => /abajo/.test(p.name))).toBe(false)
    expect(tubes(mod('escritorio_industrial')).some((p) => p.name === 'Travesaño entre marcos')).toBe(true)
  })

  it('patas fijas rectas siguen siendo 4 patas', () => {
    const m = mod('escritorio_patas_cuadradas')
    expect(m.pieces.filter((p) => p.type === 'leg_square_tube')).toHaveLength(4)
    expect(hw(generateBOM([m]), 'Pata caño cuadrado de hierro')).toBe(4)
  })
})
