import { describe, it, expect } from 'vitest'
import { cursorForTool, zoomDollyFactor } from '../src/engine/toolCamera.js'

describe('engine/toolCamera — cursor y dolly de herramientas', () => {
  it('cursorForTool devuelve el cursor nativo esperado por herramienta', () => {
    expect(cursorForTool('pan')).toBe('grab')
    expect(cursorForTool('move')).toBe('move')
    expect(cursorForTool('zoom')).toBe('ns-resize')
    expect(cursorForTool('ruler')).toBe('crosshair')
    expect(cursorForTool('tape')).toBe('crosshair')
    expect(cursorForTool('section')).toBe('crosshair')
  })

  it('cursorForTool devuelve "default" para Seleccionar, Órbita y Empujar', () => {
    expect(cursorForTool(null)).toBe('default')
    expect(cursorForTool('orbit')).toBe('default')
    expect(cursorForTool('push')).toBe('default')
  })

  it('cursorForTool devuelve un cursor SVG propio para Rotar', () => {
    const c = cursorForTool('rotate')
    expect(c).toContain('data:image/svg+xml')
    expect(c.endsWith('auto')).toBe(true)
  })

  it('cursorForTool devuelve un cursor SVG propio para Pintar', () => {
    const c = cursorForTool('paint')
    expect(c).toContain('data:image/svg+xml')
    expect(c.endsWith('auto')).toBe(true)
  })

  it('zoomDollyFactor es 1 sin arrastre, <1 hacia arriba y >1 hacia abajo', () => {
    expect(zoomDollyFactor(0)).toBe(1)
    expect(zoomDollyFactor(-100)).toBeLessThan(1)
    expect(zoomDollyFactor(100)).toBeGreaterThan(1)
  })

  it('zoomDollyFactor es inverso para +dy y -dy de igual magnitud', () => {
    const up = zoomDollyFactor(-50)
    const down = zoomDollyFactor(50)
    expect(up * down).toBeCloseTo(1, 10)
  })
})
