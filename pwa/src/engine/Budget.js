// Cálculo de filas de presupuesto (costo/venta por concepto) — puro, sin
// Pinia ni THREE.js, para que lo use tanto BudgetPanel.vue (edición
// interactiva) como el exportador de PDF (presupuesto para el cliente) sin
// duplicar la lógica.

import { defaultBoardPrice, defaultCantoPrice, edgingPrice } from './maveqPrices.js'

export function marginMultiplier(margin = {}) {
  return margin.mode === 'percent' ? 1 + (margin.percent || 0) / 100 : margin.factor || 1
}

// bom: filas de generateBOM() (ya filtradas de excluidas si corresponde).
// boards: cut.boards de optimizeCutting().
// pricing: project.current.config.pricing.
// catalogMaterials/catalogCantos/catalogHardware: arrays del catálogo.
// account: configuración de la cuenta (catalog.defaults). Orden de cada costo:
//   precio puesto en este proyecto → precio de la cuenta → precio del catálogo.
export function computeBudgetRows({ bom, boards, pricing, catalogMaterials = [], catalogCantos = [], catalogHardware = [], account = {} }) {
  // Con partner oficial (account.price_source) el costo es SOLO el de su lista: no
  // valen los precios puestos en el proyecto ni los de referencia (lo que no tiene
  // precio va en 0 y no se ofrece en el editor).
  const lock = !!account.price_source
  const p = lock ? { margin: pricing?.margin, sale: pricing?.sale } : (pricing || {})
  const a = account.prices || {}
  const mult = marginMultiplier(p.margin)
  const out = []
  const mk = (key, label, qty, qtyLabel, cost) => {
    const saleOverride = p.sale?.[key] ?? null
    const autoSale = cost * mult
    out.push({ key, label, qty, qtyLabel, cost, saleOverride, autoSale, sale: saleOverride ?? autoSale })
  }

  // Placas por material
  const byMat = {}
  for (const b of boards) {
    byMat[b.material] ||= { count: 0, w: b.width, h: b.height }
    byMat[b.material].count++
  }
  for (const [mat, info] of Object.entries(byMat)) {
    const catMat = catalogMaterials.find((m) => m.code === mat)
    // proyecto → cuenta → precio del catálogo → precio de MAVEQ precargado
    const cost = lock ? (a.boards?.[mat] ?? 0) : p.boards?.[mat] ?? a.boards?.[mat] ?? (Number(catMat?.price) || defaultBoardPrice(mat, catMat) || 0)
    mk(`board:${mat}`, `Placa ${mat} (${info.w}×${info.h})`, info.count, `${info.count} placa(s)`, cost || 0)
  }
  // Tapacantos por metro
  for (const r of bom.filter((r) => r.category === 'Canto')) {
    const canto = catalogCantos.find((c) => r.name.includes(c.name))
    const cost = lock
      ? (a.canto?.[r.name] ?? a.canto?.[`Tapacanto ${r.thickness}mm`] ?? 0)
      : p.canto?.[r.name] ?? a.canto?.[r.name] ?? (Number(canto?.price) || defaultCantoPrice(r.thickness, r.tone) || 0)
    mk(`canto:${r.name}`, r.name, r.qty, `${r.qty} m`, cost || 0)
  }
  // Servicio de canteado, por espesor del tapacanto (0.45mm conserva la key 'edging').
  // Precio: el del proyecto para ese espesor → el general del proyecto o de la cuenta
  // → el de MAVEQ para ese espesor.
  const edgingM = new Map()
  for (const r of bom.filter((r) => r.category === 'Canto')) {
    const th = Number.isFinite(r.thickness) ? r.thickness : parseFloat(String(r.name).replace(/^\D+/, '')) || 0.45
    edgingM.set(th, (edgingM.get(th) || 0) + r.qty)
  }
  for (const [th, m] of edgingM) {
    if (!(m > 0)) continue
    const qty = Math.round(m * 10) / 10
    const key = th === 0.45 ? 'edging' : `edging:${th}`
    const label = edgingM.size > 1 || th !== 0.45 ? `Servicio de canteado ${th}mm` : 'Servicio de canteado'
    mk(key, label, qty, `${qty} m`, lock ? (account.edging_by_thickness?.[String(th)] ?? 0) : p.edging?.[th] ?? (p.edging_per_m || account.edging_per_m || edgingPrice(th)))
  }
  // Ferretería (tornillos, bisagras, guías, tiradores, patas, y lo agregado a mano)
  for (const r of bom.filter((r) => r.category === 'Ferretería')) {
    const hw = catalogHardware.find((h) => h.name === r.name || h.code === r.hardwareCode)
    const cost = lock ? (a.hardware?.[r.name] ?? 0) : p.hardware?.[r.name] ?? a.hardware?.[r.name] ?? Number(hw?.price) ?? 0
    mk(`hw:${r.name}`, r.name, r.qty, `${r.qty} ${r.unit}`, cost || 0)
  }
  return out
}

export function budgetTotals(rows) {
  const costTotal = rows.reduce((s, r) => s + r.cost * r.qty, 0)
  const saleTotal = rows.reduce((s, r) => s + r.sale * r.qty, 0)
  return { costTotal, saleTotal }
}
