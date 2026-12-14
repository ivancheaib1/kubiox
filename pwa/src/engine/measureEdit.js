// Edición de cotas (regla): parseo de medidas tipeadas y redimensionado de un
// segmento. Sin Three.js ni Vue. Todas las longitudes internas en mm.

// "3050" | "3050mm" | "305 cm" | "3,05 m" | "3.05m" -> mm (número) o null si no
// es una medida válida (vacío, negativa, cero o texto raro). Sin unidad = mm.
export function parseLengthMm(text) {
  if (text == null) return null
  const m = String(text).trim().toLowerCase().replace(',', '.').match(/^(\d+(?:\.\d+)?|\.\d+)\s*(mm|cm|m)?$/)
  if (!m) return null
  const v = parseFloat(m[1])
  const mm = m[2] === 'm' ? v * 1000 : m[2] === 'cm' ? v * 10 : v
  return mm > 0 && Number.isFinite(mm) ? mm : null
}

// Cambia el largo del segmento a-b a `lengthMm` manteniendo su dirección.
// moveEnd 'b' (default) mueve b y deja a fijo; 'a' mueve a y deja b fijo.
// a, b: [x,y,z] en mm. Devuelve { a, b } nuevos, o null si el segmento es
// degenerado (sin dirección) o el largo no es válido.
export function resizeSegment(a, b, lengthMm, moveEnd = 'b') {
  if (!(lengthMm > 0)) return null
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const L = Math.hypot(d[0], d[1], d[2])
  if (L < 1e-9) return null
  const u = [d[0] / L, d[1] / L, d[2] / L]
  if (moveEnd === 'a') {
    return { a: [b[0] - u[0] * lengthMm, b[1] - u[1] * lengthMm, b[2] - u[2] * lengthMm], b: [...b] }
  }
  return { a: [...a], b: [a[0] + u[0] * lengthMm, a[1] + u[1] * lengthMm, a[2] + u[2] * lengthMm] }
}
