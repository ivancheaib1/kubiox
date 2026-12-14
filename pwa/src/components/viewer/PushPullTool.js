// Utilidades puras del push/pull (spec §7.3). Sin dependencias de Three.js para ser testeables.

export function snapMm(value, step = 5) {
  return Math.round(value / step) * step
}

// Normal de cara (mundo, alineada a ejes) → parámetro del módulo que controla.
// Solo válida para módulos SIN rotar (rotation_x/y = 0) — para el caso general
// ver closestParam() de abajo, que sí funciona con cualquier rotación.
export function axisFromNormal(n) {
  const abs = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)]
  const i = abs.indexOf(Math.max(...abs))
  const component = i === 0 ? n.x : i === 1 ? n.y : n.z
  return {
    param: ['width', 'height', 'depth'][i],
    axisIndex: i,
    sign: component >= 0 ? 1 : -1
  }
}

// Generaliza axisFromNormal para cuando el módulo ya está rotado
// (rotation_x/y ≠ 0) y sus ejes locales width/height/depth ya no coinciden
// con los cardinales del mundo — mismo patrón que closestAxisKey en
// RotateTool.js. `axes` son los ejes locales width/height/depth (x/y/z)
// del módulo, ya expresados en coordenadas mundiales (ver worldRotationAxes
// en ThreeViewer.vue). Sin esto, una pared rotada (izquierda/derecha) solo
// dejaba cambiar alto y "grosor" con el push, nunca el largo real de la
// pared — el ancho tocaba el eje mundial equivocado.
export function closestParam(normal, axes) {
  const entries = [['width', axes.x], ['height', axes.y], ['depth', axes.z]]
  let best = entries[0][0]
  let bestAbs = -1
  for (const [param, v] of entries) {
    const d = Math.abs(normal.x * v.x + normal.y * v.y + normal.z * v.z)
    if (d > bestAbs) { bestAbs = d; best = param }
  }
  return { param: best }
}

const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })

// Parámetro t sobre la recta (origin + t·dir) del punto más cercano al rayo del
// puntero — sigue en uso para el gizmo de mover (arrastre libre por eje X/Y/Z
// en ThreeViewer.vue); el push/pull de dimensiones usa pixelsAlongAxis (ver
// abajo) porque este método se vuelve inestable cuando el eje empujado queda
// casi paralelo a la línea de vista (mirando casi de frente la cara que se
// empuja) — no es un problema para mover el módulo por un eje del mundo,
// donde ese ángulo de cámara es raro.
export function axisParamAtRay(origin, dir, ray) {
  const w = sub(origin, ray.origin)
  const a = dot(dir, dir)
  const b = dot(dir, ray.direction)
  const c = dot(ray.direction, ray.direction)
  const d = dot(dir, w)
  const e = dot(ray.direction, w)
  const denom = a * c - b * b
  if (Math.abs(denom) < 1e-9) return 0
  return (b * e - c * d) / denom
}

// Cuántos px de arrastre del mouse "cuentan" para el push, proyectados sobre
// la dirección en PANTALLA del eje que se está empujando (axisDirPx: la
// proyección a píxeles de `dir` en el momento de arrancar el push — ver
// ThreeViewer.vue). Reemplaza la intersección de dos rectas en 3D que se
// usaba antes (recta del eje vs. rayo del mouse): esa cuenta se vuelve
// inestable en cuanto la cámara mira más o menos de frente a la cara que se
// empuja (el eje de push queda casi paralelo a la línea de vista) — un
// arrastre de pocos píxeles alcanzaba para saltar la dimensión de punta a
// punta del rango permitido (bug reportado: una pared "se estira/achica
// completo" en vez de seguir el arrastre). Acá, en cambio, un píxel de mouse
// siempre vale lo mismo (mmPerPixel, fijo para todo el drag — ver
// screenScale en ThreeViewer.vue), así que nunca puede haber un salto
// desproporcionado a un movimiento chico del mouse.
// Caso realmente degenerado (la cámara mira derecho por el eje, su
// proyección en pantalla es un punto): no hay dirección en pantalla que
// seguir — cae a la convención "arrastrar hacia arriba = agrandar" (mismo
// criterio que la herramienta Zoom, ver zoomDollyFactor).
export function pixelsAlongAxis(mouseDeltaPx, axisDirPx, minAxisLenPx = 2) {
  const len = Math.hypot(axisDirPx.x, axisDirPx.y)
  const unit = len < minAxisLenPx ? { x: 0, y: -1 } : { x: axisDirPx.x / len, y: axisDirPx.y / len }
  return mouseDeltaPx.x * unit.x + mouseDeltaPx.y * unit.y
}

// Límites [min, max] por parámetro (mm), según el tipo de módulo — MISMA
// tabla para los 3 lugares donde se edita una dimensión (drag del push/pull
// en ThreeViewer, campo numérico de RightPanel, campo numérico de la barra
// de contexto): antes cada uno tenía su propio límite hardcodeado y se
// contradecían entre sí (ej. el campo de RightPanel dejaba escribir hasta
// 4000mm pero el drag lo volvía a bajar a eso mismo, dando la sensación de
// "no cambia nada"). Las paredes necesitan un 'width' (su largo real) que
// llegue al tamaño del ambiente — metros, no los ~4m típicos de un mueble —
// y su 'depth' (grosor) es angosto, no la "profundidad" de un placard.
export const FURNITURE_PARAM_LIMITS = { width: [200, 4000], height: [200, 2800], depth: [150, 1200] } // 1200: islas
// Sin tope real (el usuario lo pidió explícitamente: una pared no debería
// "toparse" nunca al estirarla) — el único piso es no dejar que un lado
// cruce al otro (≥1mm, así nunca colapsa a una placa de espesor/ancho 0 o
// negativo, que rompería la geometría).
export const WALL_PARAM_LIMITS = { width: [1, Infinity], height: [1, Infinity], depth: [1, Infinity] }

export function paramLimits(isWall, param) {
  const table = isWall ? WALL_PARAM_LIMITS : FURNITURE_PARAM_LIMITS
  return table[param] || FURNITURE_PARAM_LIMITS[param] || [50, 4000]
}

// Signo del desplazamiento en X de una hoja corrediza según su `hinge` (borde libre
// del tirador, asignado en ModuleTemplate.js): la hoja debe deslizarse HACIA la otra
// hoja para superponerse y taparla (como una corredera de placar real), no alejarse
// del centro del mueble. `hinge:'right'` (hoja de la izquierda) → +1 (hacia la
// derecha, tapa a la hoja derecha). `hinge:'left'` (hoja de la derecha) → -1 (hacia la
// izquierda, tapa a la hoja izquierda).
export function slideDirectionX(hinge) {
  return hinge === 'left' ? -1 : 1
}
