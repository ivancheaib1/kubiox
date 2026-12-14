import * as XLSX from 'xlsx'
import { bandSidesText, companyContactLines, vetaText } from './cutlistText.js'

// Excel del proyecto (spec §13.2): hojas Materiales, Corte por tablero, Ferretería.
export function exportProjectExcel({ projectName, bom, cut, profile = null, client = null, notes = '' }) {
  const wb = XLSX.utils.book_new()

  if (profile) {
    const filas = [
      { Campo: 'Empresa / Nombre', Valor: profile.businessName },
      { Campo: 'Teléfono', Valor: profile.phone || '—' },
      { Campo: 'Dirección', Valor: profile.address || '—' },
      { Campo: 'Ciudad', Valor: profile.city || '—' },
      { Campo: 'RUC', Valor: profile.ruc || '—' },
      { Campo: 'Página web', Valor: profile.website || '—' },
      ...(client ? [
        { Campo: 'Cliente', Valor: client.name },
        { Campo: 'Teléfono del cliente', Valor: client.phone || '—' },
        { Campo: 'Email del cliente', Valor: client.email || '—' },
        { Campo: 'Dirección del cliente', Valor: client.address || '—' },
        { Campo: 'Ciudad del cliente', Valor: client.city || '—' },
        { Campo: 'RUC del cliente', Valor: client.ruc || '—' }
      ] : []),
      ...(notes?.trim() ? [{ Campo: 'Observaciones', Valor: notes.trim() }] : []),
      { Campo: 'Proyecto', Valor: projectName },
      { Campo: 'Fecha', Valor: new Date().toLocaleDateString('es') }
    ]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filas), 'Datos')
  }

  const materiales = bom.map((r) => ({
    Código: r.code, Nombre: r.name, Descripción: r.description,
    Cantidad: r.qty, Unidad: r.unit, 'Medidas (mm)': r.dims,
    Veta: r.category === 'Corte' ? vetaText(r.veta) : '',
    Material: r.material || '—', Tipo: r.category
  }))
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(materiales), 'Materiales')

  const corte = cut.boards.flatMap((b) =>
    b.pieces.map((p) => ({
      Tablero: b.id, Material: b.material, Código: p.code, Pieza: p.name,
      'Ancho (mm)': p.w, 'Alto (mm)': p.h, X: p.x, Y: p.y, Rotada: p.rotated ? 'Sí' : 'No'
    }))
  )
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(corte), 'Corte por tablero')

  const ferreteria = bom.filter((r) => r.category !== 'Corte').map((r) => ({
    Código: r.code, Nombre: r.name, Descripción: r.description, Cantidad: r.qty, Unidad: r.unit
  }))
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ferreteria), 'Ferretería')

  XLSX.writeFile(wb, `${projectName.replace(/\s+/g, '_')}.xlsx`)
}

// Excel de SOLO la lista de cortes: una hoja con la marca de la empresa y los
// datos del cliente arriba, y debajo la tabla de piezas a cortar (con canto).
// Sin etiquetas, tableros ni ferretería. (El formato xlsx gratuito no permite
// incrustar el logo: la marca va como texto.)
export function buildCutListSheet({ projectName, bom, profile = null, client = null, notes = '' }) {
  const p = profile || { businessName: 'Kubiox' }
  const header = [
    [p.businessName],
    ...companyContactLines(p).map((v) => [v]),
    [],
    ['Cliente', client?.name || '—'],
    ...(client ? [
      ['RUC', client.ruc || '—'],
      ['Teléfono', client.phone || '—'],
      ['Email', client.email || '—'],
      ['Dirección', [client.address, client.city].filter(Boolean).join(', ') || '—']
    ] : []),
    ['Proyecto', projectName],
    ['Fecha', new Date().toLocaleDateString('es')],
    ...(notes?.trim() ? [['Observaciones', notes.trim()]] : []),
    []
  ]
  const cols = ['Código', 'Nombre', 'Material', 'Cant.', 'Largo (mm)', 'Ancho (mm)', 'Espesor (mm)', 'Veta', 'Medida del canto']
  const rows = bom.filter((r) => r.category === 'Corte').map((r) => [
    r.code, r.name, r.description, r.qty, r.w, r.h, r.t, vetaText(r.veta), bandSidesText(r).split('\n').join(' / ')
  ])
  const ws = XLSX.utils.aoa_to_sheet([...header, ['Lista de cortes'], cols, ...rows])
  ws['!cols'] = [{ wch: 12 }, { wch: 28 }, { wch: 28 }, { wch: 7 }, { wch: 11 }, { wch: 11 }, { wch: 12 }, { wch: 10 }, { wch: 60 }]
  return ws
}

export function exportCutListExcel({ projectName, bom, profile = null, client = null, notes = '' }) {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, buildCutListSheet({ projectName, bom, profile, client, notes }), 'Lista de cortes')
  XLSX.writeFile(wb, `${projectName.replace(/\s+/g, '_')}_lista_de_cortes.xlsx`)
}
