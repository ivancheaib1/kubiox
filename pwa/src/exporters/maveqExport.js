// Pedido a MAVEQ S.A. (o cualquier distribuidor que corte con Corte Certo): la lista
// de cortes en el formato que importa Corte Certo (como "CAPILLA LOURDES.csv") y la
// lista de materiales (placas con su código del proveedor, tapacantos y ferretería).
// El distribuidor la importa, optimiza y genera los archivos de sus seccionadoras
// (.ptx de Maestro Active Cut, .cutplanning) con su refilado y su sierra.
// Archivos en ISO-8859-1, separador ";" y fin de línea CRLF, como los de Corte Certo.
import { pieceCutRows, HARDWARE_DEFS } from '../engine/BOM.js'
import { cantoTone } from '../engine/maveqPrices.js'

// Códigos de placas de MAVEQ (lista de materiales de su Corte Certo). Se puede
// escribir cualquier otro código a mano en Materiales y precios.
export const MAVEQ_BOARDS = [
  { code: '1', name: 'MDF BLANCO ALTO BRILLO DE 18MM', brand: 'EUCATEX' },
  { code: '2', name: 'MDP BLANCO 18MM BERNECK', brand: 'BERNECK' },
  { code: '21', name: 'MDP GRIS CUBANITA X 18MM', brand: 'EGGER' },
  { code: '1001', name: 'MDP Blanco Tx x 15mm.BK' },
  { code: '1002', name: 'MDP Blanco Tx x 18mm.BK' },
  { code: '1003', name: 'MDP Nogal Sevilha x 18mm' },
  { code: '1004', name: 'MDP Carvalho Treviso x 18mm' },
  { code: '1005', name: 'MDP Italian Noce x 18mm' },
  { code: '1008', name: 'HDF NATURAL X 2.8MM', brand: 'BERNECK' },
  { code: '1009', name: 'HDF NATURAL x 6mm.Bk' },
  { code: '1010', name: 'MDF Natural x 9mm.Berneck' },
  { code: '1011', name: 'MDF NATURAL x 12mm.BK' },
  { code: '1012', name: 'MDF NATURAL X 15MM' },
  { code: '1013', name: 'MDF Natural x 18mm.Bk' },
  { code: '1014', name: 'HDF Blanco Tx x 6mm.Berneck' },
  { code: '1018', name: 'MDF Blanco x 15mm 2 caras. Berneck' },
  { code: '1019', name: 'MDF Blanco x 18mm 1cara. Berneck' },
  { code: '1020', name: 'MDF Blanco x 18mm 2 caras. Berneck' },
  { code: '1031', name: 'MDP BLANCO x 25mm.Egger' },
  { code: '1047', name: 'MDP NEGRO TX X 15MM' },
  { code: '1048', name: 'MDP Negro TX x 18mm' },
  { code: '1051', name: 'MDP Nogal Turin x 18mm' },
  { code: '1058', name: 'HDF Italian Noce x 6mm. 1cara' },
  { code: '1066', name: 'MDP Dakota x 18mm' },
  { code: '1067', name: 'MDP Peroba x 18mm' }
]
// Equivalencias de las placas de Kubiox con las de MAVEQ (precargadas); el carpintero
// las puede cambiar al enviar el pedido. Las placas MAVEQ del catálogo ("MV-1003")
// ya llevan su código.
export const DEFAULT_SUPPLIER_CODES = {
  'MEL-BLA-18': '1002', 'MEL-BLA-15': '1001', 'MEL-NEG-18': '1048', 'MDF-CRU-18': '1013', 'MDF-CRU-3': '1008',
  'MEL-ROB-18': '1004', 'MEL-NOG-18': '1003'
}
const MAVEQ_CODES = new Set(MAVEQ_BOARDS.map((b) => b.code))
export function supplierCodeOf(materialId, codes = {}) {
  if (codes[materialId]) return codes[materialId]
  const mv = /^MV-(.+)$/.exec(materialId || '')
  if (mv && MAVEQ_CODES.has(mv[1])) return mv[1]
  return DEFAULT_SUPPLIER_CODES[materialId] || ''
}

// Tapacanto en la descripción, como lo lee Corte Certo: "¨@L1 ¨@R1 ¨@T1 ¨@B1".
// T/B y L/R según `banding` ('TB_largo': T y B son los cantos del largo; 'LR_largo':
// L y R son los del largo). El número es el tipo de tapacanto (1).
export const BANDING_CONVENTIONS = { TB_largo: 'T/B = largo, L/R = ancho', LR_largo: 'L/R = largo, T/B = ancho' }
function bandingTokens(sides, convention) {
  const lr = convention === 'LR_largo'
  const map = lr ? { top: 'L', bottom: 'R', left: 'T', right: 'B' } : { top: 'T', bottom: 'B', left: 'L', right: 'R' }
  const order = ['L', 'R', 'T', 'B']
  return sides.map((s) => map[s]).filter(Boolean).sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((k) => `¨@${k}1 `).join('')
}

// Letra de cada mueble: A, B, … Z, AA, AB… (como en el plano de armado del taller).
export const moduleLetter = (i) => (i >= 26 ? moduleLetter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))

const cell = (v) => String(v ?? '').replace(/[;\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim()
const num = (v) => String(Math.round(v * 10) / 10)

// Texto a bytes ISO-8859-1 (lo que no existe en latin1 se pasa a su letra simple).
export function latin1(text) {
  const clean = text.normalize('NFC').replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
  const out = new Uint8Array(clean.length)
  for (let i = 0; i < clean.length; i++) {
    const c = clean.charCodeAt(i)
    out[i] = c <= 0xff ? c : (clean[i].normalize('NFD').charCodeAt(0) <= 0x7f ? clean[i].normalize('NFD').charCodeAt(0) : 0x3f)
  }
  return out
}

// Filas de corte: una por pieza distinta de cada mueble (misma medida, placa, canto y
// nombre van juntas). largo = el sentido de la veta (Corte Certo no gira el largo).
export function corteCertoRows({ modules, materialsByCode = {}, excludedKeys = [], supplierCodes = {}, banding = 'TB_largo' }) {
  const rows = []
  const furniture = modules.filter((m) => !m.isWall)
  furniture.forEach((mod, i) => {
    const letter = moduleLetter(i)
    const groups = new Map()
    for (const r of pieceCutRows(mod, materialsByCode, excludedKeys)) {
      const sig = `${r.key}|${r.name}`
      const g = groups.get(sig) || { ...r, qty: 0 }
      g.qty++
      groups.set(sig, g)
    }
    for (const r of groups.values()) {
      const across = r.veta === 'A' // veta al ancho: se manda girada
      const sides = across ? r.bandSides.map((s) => ({ top: 'left', bottom: 'right', left: 'top', right: 'bottom' })[s]) : r.bandSides
      const mat = materialsByCode[r.material_id]
      rows.push({
        qty: r.qty,
        largo: across ? r.h : r.w,
        ancho: across ? r.w : r.h,
        espesor: r.t,
        material: supplierCodeOf(r.material_id, supplierCodes) || mat?.name || r.material_id || '',
        material_name: mat?.name || r.material_id || '',
        coded: !!supplierCodeOf(r.material_id, supplierCodes),
        banding: bandingTokens(sides, banding),
        bandSides: sides,
        // espesor y tono del tapacanto, para que el proveedor lo cotice a su precio
        canto_esp: sides.length ? r.bandThickness || 0 : 0,
        canto_tone: sides.length ? cantoTone(r.bandName, r.bandColor) || '' : '',
        // metros de tapacanto por unidad (para cotizar): T/B corren a lo largo, L/R a lo ancho
        canto_m: Math.round(sides.reduce((t, s) => t + (s === 'top' || s === 'bottom' ? (across ? r.h : r.w) : (across ? r.w : r.h)), 0)) / 1000,
        piece: `${letter}-${r.name.toUpperCase()}`,
        module: mod.name || '',
        veta: !!r.veta
      })
    }
  })
  return rows
}

// -> { bytes, text, rows, uncoded: [nombres de placas sin código del proveedor] }
export function buildCorteCertoCsv({ modules, materialsByCode, excludedKeys, supplierCodes, banding, client = '', ambiente = '' }) {
  const rows = corteCertoRows({ modules, materialsByCode, excludedKeys, supplierCodes, banding })
  const lines = ['codigo;cantidad;largo;ancho;material;descripcion;ambiente;id pieza;modulo;modulo;modulo;modulo;cliente']
  rows.forEach((r, i) => {
    lines.push([i + 1, r.qty, num(r.largo), num(r.ancho), cell(r.material), r.banding, cell(ambiente), cell(r.piece), cell(r.module), '', '', '', cell(client)].join(';'))
  })
  const text = lines.join('\r\n') + '\r\n'
  const uncoded = [...new Set(rows.filter((r) => !r.coded).map((r) => r.material_name))]
  return { bytes: latin1(text), text, rows, uncoded }
}

// Lista de materiales del pedido: placas enteras (con su código y medida), tapacantos
// en metros y ferretería. -> [{ tipo, codigo, descripcion, espesor, medida, cantidad, unidad }]
export function materialsList({ bom, cut, materialsByCode = {}, supplierCodes = {} }) {
  const out = []
  const byMat = new Map()
  for (const b of cut.boards) {
    const g = byMat.get(b.material) || { n: 0, w: b.width, h: b.height }
    g.n++
    byMat.set(b.material, g)
  }
  for (const [code, g] of byMat) {
    const m = materialsByCode[code]
    out.push({ tipo: 'Placa', codigo: supplierCodeOf(code, supplierCodes), descripcion: m?.name || code, espesor: m?.thickness_mm ?? '', medida: `${g.w} x ${g.h}`, cantidad: g.n, unidad: 'placa' })
  }
  for (const r of bom.filter((x) => x.category === 'Canto')) {
    out.push({ tipo: 'Tapacanto', codigo: '', descripcion: `${r.name} ${r.description}`, espesor: '', medida: '', cantidad: Math.round(r.qty * 10) / 10, unidad: r.unit })
  }
  for (const r of bom.filter((x) => x.category === 'Ferretería')) {
    const codigo = r.hardwareCode || HARDWARE_DEFS[r.key.replace(/^hw:/, '')]?.catalogCode || ''
    out.push({ tipo: 'Ferretería', codigo, descripcion: r.name + (r.description ? ` (${r.description})` : ''), espesor: '', medida: '', cantidad: Math.round(r.qty * 100) / 100, unidad: r.unit || 'unidad' })
  }
  return out
}

export function buildMaterialsCsv(args) {
  const list = materialsList(args)
  const lines = ['tipo;codigo;descripcion;espesor;medida;cantidad;unidad']
  for (const r of list) lines.push([r.tipo, cell(r.codigo), cell(r.descripcion), r.espesor, r.medida, String(r.cantidad).replace('.', ','), r.unidad].join(';'))
  const text = lines.join('\r\n') + '\r\n'
  return { bytes: latin1(text), text, list }
}
