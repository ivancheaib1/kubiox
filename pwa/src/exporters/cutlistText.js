// Textos compartidos por los exportadores PDF y Excel de la lista de cortes.

// Una línea por medida de canto, solo medida + nombre del tapacanto (sin decir
// "Arriba/Abajo/Izq/Der"). Los lados de igual medida van juntos con su cantidad:
// ej. "2 × 1400mm (PVC Blanco 0.45mm)" en vez de repetir la misma línea dos veces.
export function bandSidesText(r) {
  if (!r.bandSides?.length) return ''
  const counts = new Map()
  for (const s of r.bandSides) {
    const len = (s === 'top' || s === 'bottom') ? r.w : r.h
    counts.set(len, (counts.get(len) || 0) + 1)
  }
  const suffix = r.bandName ? ` (${r.bandName})` : ''
  return [...counts]
    .map(([len, n]) => `${n > 1 ? `${n} × ` : ''}${len}mm${suffix}`)
    .join('\n')
}

// Datos de contacto del cliente, una línea por dato presente.
export function clientContactLine(client) {
  if (!client) return []
  const place = [client.address, client.city].filter(Boolean).join(', ')
  return [client.ruc && `RUC: ${client.ruc}`, client.phone && `Tel: ${client.phone}`, client.email, place].filter(Boolean)
}

// Datos de la empresa (perfil de exportación), una línea por dato presente.
export function companyContactLines(p) {
  if (!p) return []
  const place = [p.address, p.city].filter(Boolean).join(', ')
  return [p.ruc && `RUC: ${p.ruc}`, p.phone, place, p.website].filter(Boolean)
}

// Veta de la fila de corte ('L' / 'A' / null, ver vetaOf en engine/BOM.js)
export function vetaText(veta) {
  return veta === 'L' ? 'Al largo' : veta === 'A' ? 'Al ancho' : '—'
}
