import { describe, it, expect } from 'vitest'
import { renderMaterialSpecFor, tileRepeatFor, RENDER_MATERIAL_SPECS } from '../src/engine/renderMaterials.js'

describe('renderMaterialSpecFor', () => {
  it('devuelve el descriptor "grain" para un código de melamina con veta', () => {
    const spec = renderMaterialSpecFor('MEL-ROB-18')
    expect(spec.kind).toBe('grain')
    expect(spec.textureUrl).toBe('/textures/melamina-roble.jpg')
  })

  it('devuelve el descriptor "glass" para vidrio, sin textureUrl', () => {
    const spec = renderMaterialSpecFor('VID-TRA-4')
    expect(spec.kind).toBe('glass')
    expect(spec.textureUrl).toBeUndefined()
  })

  it('devuelve el descriptor "mirror" para espejo', () => {
    const spec = renderMaterialSpecFor('ESP-PLA-3')
    expect(spec.kind).toBe('mirror')
  })

  it('código desconocido devuelve null, no lanza', () => {
    expect(renderMaterialSpecFor('NO-EXISTE-123')).toBeNull()
    expect(renderMaterialSpecFor(undefined)).toBeNull()
  })

  it('todos los códigos de database/seeds/materials.sql tienen entrada', () => {
    const codes = ['MEL-BLA-18', 'MEL-BLA-15', 'MEL-NEG-18', 'MEL-ROB-18', 'MEL-NOG-18',
      'MDF-CRU-18', 'MDF-CRU-5', 'MDF-CRU-3', 'VID-TRA-4', 'ESP-PLA-3']
    for (const code of codes) expect(RENDER_MATERIAL_SPECS[code]).toBeDefined()
  })
})

describe('tileRepeatFor', () => {
  it('calcula el repeat según el tamaño real de la pieza y el tileScaleM', () => {
    const spec = renderMaterialSpecFor('MEL-ROB-18') // tileScaleM: 0.5
    const [repeatX, repeatY] = tileRepeatFor(spec, [1.0, 0.72, 0.5])
    expect(repeatX).toBeCloseTo(2) // 1.0 / 0.5
    expect(repeatY).toBeCloseTo(1) // 0.5 / 0.5
  })

  it('nunca devuelve menos de 1 repeat (pieza más chica que el mosaico)', () => {
    const spec = renderMaterialSpecFor('MEL-ROB-18')
    const [repeatX] = tileRepeatFor(spec, [0.1, 0.72, 0.1])
    expect(repeatX).toBe(1)
  })

  it('vidrio/espejo (sin tileScaleM) siempre devuelve [1,1]', () => {
    const spec = renderMaterialSpecFor('VID-TRA-4')
    expect(tileRepeatFor(spec, [1, 1, 1])).toEqual([1, 1])
  })

  it('spec null devuelve [1,1], no lanza', () => {
    expect(tileRepeatFor(null, [1, 1, 1])).toEqual([1, 1])
  })
})
