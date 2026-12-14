import { describe, it, expect } from 'vitest'
import { resolveGesture, centroidOf } from '../src/composables/useViewerGestures.js'

const g = (o) => resolveGesture({ pointerCount: 1, tool: 'select', startedOnEmpty: false, fromRightEdge: false, ...o })

describe('resolveGesture', () => {
  it('1 dedo desde el borde derecho = arrastre de bandeja', () => {
    expect(g({ fromRightEdge: true })).toBe('tray-drag')
    expect(g({ fromRightEdge: true, pointerCount: 2 })).toBe('orbit-zoom-pan') // 2 dedos gana
  })

  it('2 dedos = orbitar/zoom/pan, siempre', () => {
    expect(g({ pointerCount: 2 })).toBe('orbit-zoom-pan')
    expect(g({ pointerCount: 2, tool: 'move' })).toBe('orbit-zoom-pan')
  })

  it('3+ dedos = pan puro', () => {
    expect(g({ pointerCount: 3 })).toBe('pan')
    expect(g({ pointerCount: 4 })).toBe('pan')
  })

  it('1 dedo con Seleccionar sobre vacío = nada', () => {
    expect(g({ tool: 'select', startedOnEmpty: true })).toBe('none')
    expect(g({ tool: null, startedOnEmpty: true })).toBe('none')
  })

  it('1 dedo con Seleccionar sobre un objeto = acción de herramienta', () => {
    expect(g({ tool: 'select', startedOnEmpty: false })).toBe('tool-action')
  })

  it('1 dedo con otra herramienta = acción de herramienta aunque sea sobre vacío', () => {
    expect(g({ tool: 'move', startedOnEmpty: true })).toBe('tool-action')
    expect(g({ tool: 'ruler', startedOnEmpty: true })).toBe('tool-action')
  })

  it('0 dedos = nada', () => {
    expect(g({ pointerCount: 0 })).toBe('none')
  })
})

describe('centroidOf', () => {
  it('lista vacía o nula = origen', () => {
    expect(centroidOf([])).toEqual({ x: 0, y: 0 })
    expect(centroidOf(null)).toEqual({ x: 0, y: 0 })
  })

  it('un solo punto = ese punto', () => {
    expect(centroidOf([{ x: 12, y: -7 }])).toEqual({ x: 12, y: -7 })
  })

  it('promedia varios puntos', () => {
    expect(centroidOf([{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 0, y: 9 }])).toEqual({ x: 2, y: 3 })
    expect(centroidOf([{ x: -4, y: 10 }, { x: 4, y: -10 }])).toEqual({ x: 0, y: 0 })
  })
})
