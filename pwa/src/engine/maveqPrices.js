// Precios de MAVEQ S.A. precargados (Gs, nov 2026). Son el precio de fábrica del
// presupuesto: cuenta o proyecto con precio propio siempre gana. Mismos valores que
// backend/app/services/order_quote.py (DEFAULT_PRICES): si se cambia uno, cambiar el otro.

// Placa por tono y espesor (mm).
export const MAVEQ_BOARD_PRICES = {
  blanco: { 3: 125000, 6: 175000, 15: 279000, 18: 310000, 25: 430000 }, // MDF Blanco Tx 3 (Eucatex), 6 (1 cara), MDP 15/18/25
  maderado: { 15: 390000, 18: 445000, 25: 595000 }, // 25 = MDP Italian Noce Tx
  negro: { 25: 519000 }, // MDP Negro Tx 25
  natural: { 3: 77000, 6: 124000 } // MDF Natural 2600x1830x3 (Egger), HDF Natural 6
}
// Tapacanto 22mm por espesor y tono, el metro.
export const MAVEQ_CANTO_PRICES = {
  0.45: { blanco: 900, maderado: 2500 },
  1: { blanco: 2000, maderado: 4500, negro: 3500 }, // maderado 1mm = Roble Catedral
  2: { blanco: 3500, maderado: 5000 } // maderado 2mm = Italian Noce
}
// Servicio de canteado por espesor del tapacanto, el metro.
export const EDGING_BY_THICKNESS = { 0.45: 2000, 1: 2600, 2: 3000 }
export const edgingPrice = (th) => EDGING_BY_THICKNESS[Number(th)] ?? EDGING_BY_THICKNESS[0.45]

const TONE_CODES = {
  maderado: ['1003', '1004', '1005', '1051', '1058', '1066', '1067'],
  blanco: ['1', '2', '1001', '1002', '1014', '1018', '1019', '1020', '1031'],
  negro: ['1047', '1048'],
  natural: ['1008', '1009', '1010', '1011', '1012', '1013']
}
const WOOD_WORDS = ['madera', 'roble', 'nogal', 'carvalho', 'peroba', 'dakota', 'noce', 'cedro', 'teca', 'haya', 'olmo', 'fresno', 'pino']
const plain = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()

// 'blanco' | 'maderado' | 'negro' | 'natural' | null para una placa (código + nombre).
export function boardTone(code, name = '', hasGrain = false) {
  const c = String(code || '').replace(/^MV-/, '')
  for (const [tone, codes] of Object.entries(TONE_CODES)) if (codes.includes(c)) return tone
  const n = plain(`${code} ${name}`)
  if (hasGrain || WOOD_WORDS.some((w) => n.includes(w))) return 'maderado'
  if (n.includes('blanc') || n.includes('-bla-')) return 'blanco'
  if (n.includes('negr') || n.includes('-neg-')) return 'negro'
  if (n.includes('natural') || n.includes('crudo') || n.includes('-cru-')) return 'natural'
  return null
}

// Precio de MAVEQ para una placa del catálogo, por tono y espesor. Un MDF/HDF de
// 9mm o más no entra (la tabla de 15/18/25 es de MDP); vidrio y espejo tampoco.
export function defaultBoardPrice(code, mat) {
  const name = mat?.name || ''
  const n = plain(`${name} ${mat?.type || ''}`)
  const t = Math.round(Number(mat?.thickness_mm ?? mat?.thickness ?? /(\d+)\s*mm/.exec(name)?.[1]))
  if (/vidrio|espejo|alto brillo/.test(n) || (/mdf|hdf/.test(n) && t >= 9)) return null
  const tone = boardTone(code, name, !!mat?.has_grain)
  return (tone && MAVEQ_BOARD_PRICES[tone]?.[t]) || null
}

// Tono de un tapacanto por su nombre y color (#rrggbb).
export function cantoTone(name, color) {
  const n = plain(name)
  if (WOOD_WORDS.some((w) => n.includes(w))) return 'maderado'
  if (n.includes('blanc')) return 'blanco'
  if (n.includes('negr')) return 'negro'
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color || '')
  if (!m) return null
  const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16))
  if (Math.min(r, g, b) >= 225 && Math.max(r, g, b) - Math.min(r, g, b) <= 20) return 'blanco'
  if (Math.max(r, g, b) <= 50) return 'negro'
  if (r > g && g > b && r - b >= 40 && r >= 90) return 'maderado'
  return null
}

export const defaultCantoPrice = (th, tone) => (tone && MAVEQ_CANTO_PRICES[Number(th)]?.[tone]) || null

// Nombre de la fila de tapacanto del materiales/presupuesto.
export function cantoRowName(thickness, tone) {
  return tone ? `Tapacanto ${tone} ${thickness}mm` : `Tapacanto ${thickness}mm`
}
