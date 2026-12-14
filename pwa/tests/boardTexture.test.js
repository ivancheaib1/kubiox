import { describe, it, expect } from 'vitest'
import { generateModule } from '../src/engine/ModuleTemplate.js'
import { getTemplate } from '../src/engine/templates.js'
import { DEFAULT_CLEARANCES } from '../src/engine/AssemblyRules.js'
import { toRenderObjects, grainAxisOf } from '../src/engine/GeometryEngine.js'
import { generateBOM } from '../src/engine/BOM.js'

const build = (id, structure = {}, params = {}) => {
  const t = getTemplate(id)
  const st = { ...JSON.parse(JSON.stringify(t.structure)), ...structure }
  const parameters = { ...t.defaults, material_id: 'MEL-NOG-18', ...params }
  return { id: 'm', parameters, structure: st, transform: { x: 0, y: 0, z: 0, rotation_y: 0 }, ...generateModule({ structure: st }, parameters, DEFAULT_CLEARANCES) }
}
const TEX = { 'MEL-NOG-18': { image: 'data:image/jpeg;base64,AAAA', grain: 'vertical', size_mm: 600 } }

describe('veta y textura de las placas', () => {
  it('el eje de la veta sigue la pieza: vertical en laterales y puertas, a lo ancho en la base', () => {
    const m = build('base_2_puertas')
    expect(grainAxisOf(m.pieces.find((p) => p.name === 'Lateral izquierdo'))).toBe('y')
    expect(grainAxisOf(m.pieces.find((p) => p.type === 'door'))).toBe('y')
    expect(grainAxisOf(m.pieces.find((p) => p.name === 'Base'))).toBe('x')
  })

  it('puertas y frentes de cajón con su propia veta, sin tocar el cuerpo', () => {
    const m = build('base_2_puertas', { grain: 'vertical', grain_fronts: 'horizontal' })
    expect(m.pieces.find((p) => p.type === 'door').grain_direction).toBe('horizontal')
    expect(m.pieces.find((p) => p.name === 'Lateral izquierdo').grain_direction).toBe('vertical')
    const c = build('base_cajonera_3', { grain_fronts: 'horizontal' })
    expect(c.pieces.filter((p) => p.type === 'drawer_front').every((p) => p.grain_direction === 'horizontal' && p.grain_set)).toBe(true)
  })

  it('las piezas de la placa llevan su textura; el color propio del mueble la reemplaza', () => {
    const objs = toRenderObjects(build('base_2_puertas'), {}, TEX)
    const door = objs.find((o) => o.type === 'door')
    expect(door.boardTexture).toMatchObject({ grain: 'vertical', sizeMm: 600, axis: 'y' })
    expect(objs.find((o) => o.type === 'handle')?.boardTexture ?? null).toBe(null)
    const painted = toRenderObjects(build('base_2_puertas', {}, { custom_color: '#ff0000' }), {}, TEX)
    expect(painted.find((o) => o.type === 'door').boardTexture).toBe(null)
  })

  it('con veta, el corte no rota las piezas (veta L/A en la lista)', () => {
    const m = build('base_2_puertas', { grain_fronts: 'horizontal' })
    const bom = generateBOM([m], { 'MEL-NOG-18': { code: 'MEL-NOG-18', has_grain: true } })
    const door = bom.find((r) => /Puerta/.test(r.name))
    expect(['L', 'A']).toContain(door.veta)
  })
})
