// Mapeo puro herramienta activa -> cursor CSS / factor de dolly. No importa
// Three.js ni toca geometría — son tablas de valores que ThreeViewer.vue
// aplica tal cual. Ver spec B1 "Cursores" y "Zoom como herramienta"
// (docs/superpowers/specs/2026-09-04-editor-sketchup-tools-design.md).

// Cursor SVG propio para Rotar (flecha circular): no hay equivalente nativo
// razonable. Data-URI inline, sin archivo nuevo. Color fijo en vez de
// var(--su-accent): es un recurso de imagen externo, no participa del CSS
// de la página.
const ROTATE_CURSOR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22">' +
  '<path d="M17 6a7 7 0 1 0 1.6 7.4" fill="none" stroke="#2b7fc4" stroke-width="2.4" stroke-linecap="round"/>' +
  '<path d="M17 2v5h-5" fill="none" stroke="#2b7fc4" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
  '</svg>'
const ROTATE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(ROTATE_CURSOR_SVG)}") 11 11, auto`

// Cursor SVG propio para Pintar (balde): tampoco hay nativo razonable. Mismo
// patrón que ROTATE_CURSOR — data-URI inline, color fijo (#2b7fc4).
const PAINT_CURSOR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22">' +
  '<path d="M3 11.5 10 4.5l6.5 6.5a1.4 1.4 0 0 1 0 2L11 18.5a1.4 1.4 0 0 1-2 0L3 12.5a1.4 1.4 0 0 1 0-1z" fill="none" stroke="#2b7fc4" stroke-width="1.8" stroke-linejoin="round"/>' +
  '<path d="M10 4.5 8 2.5" stroke="#2b7fc4" stroke-width="1.8" stroke-linecap="round"/>' +
  '<path d="M18.5 14c0 1.4 1 2.5 1 2.5s1-1.1 1-2.5a1 1 0 0 0-2 0z" fill="#2b7fc4"/>' +
  '</svg>'
const PAINT_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(PAINT_CURSOR_SVG)}") 4 18, auto`

// Herramienta activa (project.tool, ya normalizado por setTool — ver
// stores/project.js) -> valor CSS de cursor para renderer.domElement.style.cursor.
export function cursorForTool(tool) {
  switch (tool) {
    case 'pan': return 'grab'
    case 'move': return 'move'
    case 'zoom': return 'ns-resize'
    case 'ruler': // alias interno de 'measure', ver setTool
    case 'tape':
    case 'section': return 'crosshair'
    case 'rotate': return ROTATE_CURSOR
    case 'paint': return PAINT_CURSOR
    default: return 'default' // null (Seleccionar), 'orbit', 'push'
  }
}

// Factor multiplicativo de dolly para la herramienta Zoom: cuánto reescalar
// la distancia cámara-target dado un arrastre vertical de `dyPx` (positivo =
// hacia abajo). Arriba (dy negativo) acerca (factor < 1), abajo aleja
// (factor > 1). Exponencial: nunca da distancia negativa ni cero, y el
// arrastre se siente igual de sensible en cualquier distancia de partida.
export function zoomDollyFactor(dyPx, sensitivity = 0.003) {
  return Math.exp(dyPx * sensitivity)
}
