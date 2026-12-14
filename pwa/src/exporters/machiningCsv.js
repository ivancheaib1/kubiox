// CSV genérico de corte y mecanizado para el proveedor (pedido a Maveq u otro
// partner): una fila por pieza distinta (misma medida, material, canto y mismo
// mecanizado van juntas con su cantidad). Separador ";" y BOM UTF-8 para que
// Excel lo abra directo. Código P-00N = el de la etiqueta y la lista de cortes.
// Mecanizado en texto: tipo, medida y posición en mm (x desde la izquierda,
// y desde abajo, con la pieza vista de frente).
import { pieceCutRows } from '../engine/BOM.js'
import { cutNumbers } from '../engine/Assembly.js'

const r1 = (v) => Math.round(v * 10) / 10
const SIDE = { top: 'L1', bottom: 'L2', left: 'A1', right: 'A2' }

export function machiningText(m) {
  if (m.type === 'hinge_cup') return `Bisagra cazoleta Ø${m.diameter}×${m.depth} en (${r1(m.x)}, ${r1(m.y)}) cara interior`
  if (m.type === 'groove') return `Ranura ${m.width}×${m.depth} a ${m.from_edge} mm del canto${m.axis === 'bottom' ? ' de abajo' : ''}`
  if (m.type === 'led_groove') return `Ranura LED ${m.width}×${m.depth} largo ${r1(m.length)} a ${m.from_edge} mm${m.cable_hole ? ` + pasacable Ø${m.cable_hole}` : ''}`
  if (m.type === 'hinge_plate') return `Placa de bisagra (${m.door}): 2 agujeros Ø${m.diameter}×${m.depth} a ${m.setback} mm del frente, a ${r1(m.y - m.spacing / 2)} y ${r1(m.y + m.spacing / 2)} mm desde abajo`
  if (m.type === 'screw') return `Tornillo ${m.diameter}×${m.length} hacia ${m.into} (${r1(m.pos.x)}, ${r1(m.pos.y)}, ${r1(m.pos.z)} desde el centro)`
  if (m.type === 'hole') return `Agujero Ø${m.diameter}${m.depth ? `×${m.depth}` : ''} en (${r1(m.x)}, ${r1(m.y)})`
  return m.type
}

const csvCell = (v) => {
  const s = String(v ?? '')
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// -> { text, rows } ; rows para el resumen del pedido.
export function buildMachiningCsv({ modules, bom, materialsByCode = {}, excludedKeys = [] }) {
  const numbers = cutNumbers(bom)
  const groups = new Map()
  for (const mod of modules) {
    if (mod.isWall) continue
    for (const r of pieceCutRows(mod, materialsByCode, excludedKeys)) {
      const mach = r.machining.map(machiningText)
      const sig = `${r.key}|${mach.join('|')}`
      const g = groups.get(sig) || { ...r, qty: 0, modules: new Set(), mach }
      g.qty++
      if (r.module) g.modules.add(r.module)
      groups.set(sig, g)
    }
  }
  const rows = [...groups.values()].sort((a, b) => (numbers.get(a.key) ?? 1e9) - (numbers.get(b.key) ?? 1e9))
  const head = ['Código', 'Pieza', 'Mueble', 'Cant', 'Largo', 'Ancho', 'Espesor', 'Material', 'Veta', 'Canto L1', 'Canto L2', 'Canto A1', 'Canto A2', 'Tapacanto', 'Mecanizado']
  const lines = [head.join(';')]
  for (const r of rows) {
    const num = numbers.get(r.key)
    const band = Object.fromEntries(Object.values(SIDE).map((k) => [k, '']))
    for (const s of r.bandSides || []) if (SIDE[s]) band[SIDE[s]] = 'X'
    lines.push([
      num != null ? `P-${String(num).padStart(3, '0')}` : '', r.name, [...r.modules].join(' / '), r.qty,
      r.w, r.h, r.t, materialsByCode[r.material_id]?.name || r.material_id || '',
      r.veta === 'L' ? 'Al largo' : r.veta === 'A' ? 'Al ancho' : '',
      band.L1, band.L2, band.A1, band.A2, (r.bandSides?.length ? r.bandName : '') || '',
      r.mach.join(' | ')
    ].map(csvCell).join(';'))
  }
  return { text: '﻿' + lines.join('\r\n') + '\r\n', rows }
}
