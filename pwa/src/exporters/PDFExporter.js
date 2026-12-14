import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { budgetTotals } from '../engine/Budget.js'
import { fitLogo } from './logoFit.js'
import { bandSidesText, clientContactLine, companyContactLines, vetaText } from './cutlistText.js'
import { assemblyPlan, cutNumbers, placeIsoLabels, placeLabels } from '../engine/Assembly.js'
import { THUMB_FILL } from '../engine/thumbnail.js'

const fmt = (n) => Math.round(n || 0).toLocaleString('es-PY')

const DEFAULT_SECTIONS = { cover: true, cutlist: true, hardware: true, boards: true, plans: true, assembly: true, labels: false, budget: false }

// Logo (ajustado sin deformar) + nombre + contacto — común a la portada y al
// presupuesto. Devuelve el cursor Y después de dibujar, para que cada
// sección siga desde ahí.
function drawBrandHeader(doc, profile, startY) {
  const p = profile || { businessName: 'Kubiox', phone: '', address: '', website: '', logoDataUrl: null }
  let y = startY
  if (p.logoDataUrl) {
    const { w, h } = fitLogo(p.logoWidth, p.logoHeight)
    doc.addImage(p.logoDataUrl, 105 - w / 2, y, w, h)
    y += h + 6
  }
  doc.setFontSize(24)
  doc.text(p.businessName, 105, y, { align: 'center' })
  y += 10
  const contactLine = companyContactLines(p).join('  ·  ')
  if (contactLine) {
    doc.setFontSize(9)
    doc.setTextColor(120)
    doc.text(contactLine, 105, y, { align: 'center' })
    doc.setTextColor(0)
    y += 8
  }
  return y
}

// Encabezado compacto para las listas (cortes/materiales): marca de la empresa
// a la izquierda (logo chico + nombre + contacto) y el cliente a la derecha
// (nombre + datos), con proyecto y fecha. Devuelve el Y donde sigue la página.
function drawListHeader(doc, profile, client, projectName) {
  const p = profile || { businessName: 'Kubiox', phone: '', address: '', website: '', logoDataUrl: null }
  const top = 10
  let x = 14
  let logoBottom = top
  if (p.logoDataUrl) {
    const { w, h } = fitLogo(p.logoWidth, p.logoHeight)
    const k = Math.min(1, 18 / h, 30 / w) // logo a escala de encabezado (máx 30×18mm)
    doc.addImage(p.logoDataUrl, x, top, w * k, h * k)
    x += w * k + 4
    logoBottom = top + h * k
  }
  doc.setFontSize(13)
  doc.setFont(undefined, 'bold')
  doc.text(p.businessName, x, top + 5)
  doc.setFont(undefined, 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(110)
  let ly = top + 10
  for (const line of companyContactLines(p)) {
    doc.text(doc.splitTextToSize(line, 88 - (x - 14)), x, ly)
    ly += 3.6
  }
  doc.setTextColor(0)

  let ry = top + 5
  if (client) {
    doc.setFontSize(10)
    doc.setFont(undefined, 'bold')
    doc.text(`Cliente: ${client.name}`, 196, ry, { align: 'right' })
    doc.setFont(undefined, 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(110)
    ry += 4.5
    for (const line of clientContactLine(client)) {
      doc.text(doc.splitTextToSize(line, 90), 196, ry, { align: 'right' })
      ry += 3.6
    }
    doc.setTextColor(0)
  }
  doc.setFontSize(7.5)
  doc.setTextColor(110)
  doc.text(`Proyecto: ${projectName}  ·  Fecha: ${new Date().toLocaleDateString('es')}`, 196, ry + (client ? 1 : 0), { align: 'right' })
  doc.setTextColor(0)
  ry += 4

  const bottom = Math.max(logoBottom, ly, ry) + 2
  doc.setDrawColor(200)
  doc.setLineWidth(0.3)
  doc.line(14, bottom, 196, bottom)
  doc.setDrawColor(0)
  doc.setLineWidth(0.2)
  return bottom + 7
}

// Observaciones del proyecto (campo libre de la ventana Exportar), debajo del
// encabezado. Devuelve el Y donde sigue la página.
function drawNotes(doc, notes, y) {
  if (!notes?.trim()) return y
  doc.setFontSize(8)
  doc.setFont(undefined, 'bold')
  doc.text('Observaciones:', 14, y)
  doc.setFont(undefined, 'normal')
  const lines = doc.splitTextToSize(notes.trim(), 182)
  doc.text(lines, 14, y + 4)
  return y + 4 + lines.length * 3.6 + 4
}

// Pie de atribución de la herramienta — no es la marca del usuario, es una
// nota fija que va en cualquier página que lleve el encabezado de marca.
// Ítems del presupuesto de una página: los muebles y, aparte, las piezas
// sueltas/dibujadas (extraPieces). Iguales (mismo nombre y medidas) se agrupan
// con su cantidad. Las paredes del ambiente no se cotizan.
export function quoteItems(modules, extraPieces = []) {
  const map = new Map()
  const add = (name, dimsArr) => {
    const dims = dimsArr.filter((v) => v != null).map((v) => Math.round(v)).join(' × ')
    const key = `${name}|${dims}`
    const it = map.get(key) || { name, dims, qty: 0 }
    it.qty++
    map.set(key, it)
  }
  for (const m of modules || []) {
    if (m.isWall) continue
    const { width, height, depth } = m.parameters || {}
    add(m.name, [width, height, depth])
  }
  for (const p of extraPieces) {
    const d = p.dimensions || {}
    add(p.name, [d.width, d.height, d.depth].sort((a, b) => b - a))
  }
  return [...map.values()]
}

function addQuotePage(doc, { modules, extraPieces = [], budgetRows, currency, profile, client, projectName, notes, image }) {
  const items = quoteItems(modules, extraPieces)
  const total = budgetTotals(budgetRows).saleTotal
  let y = drawListHeader(doc, profile, client, projectName)

  doc.setFontSize(18)
  doc.setFont(undefined, 'bold')
  doc.text('Presupuesto', 14, y + 2)
  doc.setFont(undefined, 'normal')
  doc.setFontSize(9)
  doc.setTextColor(110)
  doc.text(`${projectName}  ·  Muebles a medida, terminados y colocados en obra`, 14, y + 8)
  doc.setTextColor(0)
  y += 14

  // La imagen se achica (o se omite) para que todo entre en una sola hoja.
  const fontSize = items.length > 18 ? 7 : 9
  const rowH = fontSize === 7 ? 5 : 6.5
  const tableH = 9 + items.length * rowH
  const notesLines = notes?.trim() ? doc.splitTextToSize(notes.trim(), 182).length : 0
  const notesH = notesLines ? 8 + notesLines * 3.6 : 0
  const reserved = tableH + notesH + 40 // total + texto de "incluye" + pie
  const imgMax = 297 - 18 - y - reserved
  if (image && imgMax >= 35) {
    // Respeta la proporción real de la captura del visor.
    let ratio = 1.5
    try {
      const props = doc.getImageProperties(image)
      if (props.width && props.height) ratio = props.width / props.height
    } catch { /* imagen sin metadatos: proporción por defecto */ }
    let h = Math.min(95, imgMax)
    let w = h * ratio
    if (w > 182) { w = 182; h = w / ratio }
    doc.addImage(image, 'PNG', 105 - w / 2, y, w, h)
    y += h + 6
  }

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    styles: { fontSize, cellPadding: fontSize === 7 ? 1.2 : 2 },
    headStyles: { fillColor: [15, 23, 42] },
    head: [['#', 'Mueble / pieza', 'Medidas (mm)', 'Cant.']],
    body: items.map((it, i) => [i + 1, it.name, it.dims, it.qty]),
    columnStyles: { 0: { cellWidth: 10 }, 3: { cellWidth: 16, halign: 'center' } }
  })
  y = (doc.lastAutoTable?.finalY || y) + 6
  y = drawNotes(doc, notes, y)

  // Total destacado
  doc.setFillColor(15, 23, 42)
  doc.roundedRect(14, y, 182, 20, 2, 2, 'F')
  doc.setTextColor(255)
  doc.setFontSize(10)
  doc.text('PRECIO TOTAL', 20, y + 8.5)
  doc.setFontSize(8)
  doc.text('Terminado y colocado en obra', 20, y + 14)
  doc.setFontSize(18)
  doc.setFont(undefined, 'bold')
  doc.text(`${fmt(total)} ${currency}`, 190, y + 13, { align: 'right' })
  doc.setFont(undefined, 'normal')
  doc.setTextColor(0)
  y += 27
  doc.setFontSize(8)
  doc.setTextColor(110)
  doc.text('Incluye fabricación, materiales, herrajes e instalación en obra.', 14, y)
  doc.setTextColor(0)
  drawBrandFooter(doc)
}

function drawBrandFooter(doc) {
  doc.setFontSize(7)
  doc.setTextColor(170)
  doc.text('Generado con Kubiox', 105, 290, { align: 'center' })
  doc.setTextColor(0)
}

// PDF del proyecto, armado por secciones — cada una es opcional (spec §13.1
// ampliado a pedido: elegir qué exportar en vez de un único PDF fijo).
// sections: { cover, cutlist, hardware, boards, plans, assembly, labels, budget }.
// materialsByCode/excludedKeys: los mismos que se usaron para generar el BOM —
// el plano de ensamblaje los necesita para numerar cada pieza igual que su fila.
// budgetRows/currency: solo hacen falta si sections.budget está activo — ver
// engine/Budget.js (computeBudgetRows) para generarlos.
export function exportProjectPDF({ projectName, image, bom, cut, modules, sections, budgetRows = [], currency = 'Gs', shareMode = false, profile = null, client = null, notes = '', materialsByCode = {}, excludedKeys = [], extraPieces = [] }) {
  const doc = buildProjectPDF({ projectName, image, bom, cut, modules, sections, budgetRows, currency, profile, client, notes, materialsByCode, excludedKeys, extraPieces })
  if (!doc) return // no se marcó ninguna sección — nada que guardar
  savePdf(doc, `${projectName.replace(/\s+/g, '_')}.pdf`, shareMode)
}

// Arma el documento sin guardarlo (separado para poder probarlo). null si no
// se pidió ninguna sección.
export function buildProjectPDF({ projectName, image, bom, cut, modules, sections, budgetRows = [], currency = 'Gs', profile = null, client = null, notes = '', materialsByCode = {}, excludedKeys = [], extraPieces = [] }) {
  // Solo se completa con el PDF "todo" si no se pasó sections en absoluto —
  // si se pasó un objeto parcial (ej. { cutlist: true } de un preset), se usa
  // tal cual: las secciones no mencionadas quedan afuera, no se completan con
  // el default (si no, "Lista de cortes" terminaría trayendo también tableros).
  const s = sections || DEFAULT_SECTIONS
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }) // 210×297

  // La primera sección incluida usa la página 1 (creada sola por jsPDF); las
  // siguientes piden una página nueva. Sin esto, desmarcar "Portada" dejaría
  // una primera página en blanco.
  let started = false
  const ensurePage = () => { if (started) doc.addPage(); started = true }

  if (s.cover) {
    ensurePage()
    const y0 = drawBrandHeader(doc, profile, 30)
    doc.setFontSize(16)
    doc.text(projectName, 105, y0 + 6, { align: 'center' })
    doc.setFontSize(10)
    doc.setTextColor(120)
    doc.text(`Fecha: ${new Date().toLocaleDateString('es')}  ·  Módulos: ${modules.length}`, 105, y0 + 14, { align: 'center' })
    doc.setTextColor(0)
    if (image) doc.addImage(image, 'PNG', 15, y0 + 26, 180, 120)
    drawBrandFooter(doc)
  }

  // Lista de cortes y/o de materiales (ferretería/canto). Si se piden ambas
  // secciones sale una sola tabla combinada, igual que antes; si se pide solo
  // una, la tabla y el título quedan acotados a esa parte nada más.
  if (s.cutlist || s.hardware) {
    const rows = s.cutlist && s.hardware ? bom
      : s.cutlist ? bom.filter((r) => r.category === 'Corte')
      : bom.filter((r) => r.category !== 'Corte')
    const title = s.cutlist && s.hardware ? 'Lista de materiales (BOM)'
      : s.cutlist ? 'Lista de cortes'
      : 'Lista de materiales (ferretería y catálogo)'
    ensurePage()
    const y = drawNotes(doc, notes, drawListHeader(doc, profile, client, projectName))
    doc.setFontSize(14)
    doc.text(title, 14, y)
    autoTable(doc, {
      startY: y + 6,
      styles: { fontSize: 7 },
      headStyles: { fillColor: [15, 23, 42] },
      head: [['Código', 'Nombre', 'Descripción', 'Cant.', 'Unidad', 'Medidas (mm)', 'Veta', 'Canto', 'Medida del canto', 'Tipo']],
      body: rows.map((r) => [
        r.code, r.name, r.description, r.qty, r.unit, r.dims, vetaText(r.veta),
        { content: '', sides: r.bandSides || [] },
        bandSidesText(r),
        r.category
      ]),
      columnStyles: { 7: { cellWidth: 10 } },
      // Cuadrito con los lados cantados marcados en rojo, en su propia columna
      // angosta — separado de la columna de texto con la medida, para que no
      // queden pegados.
      didDrawCell: (data) => {
        if (data.section !== 'body' || data.column.index !== 7) return
        const sides = data.cell.raw?.sides || []
        if (!sides.length) return
        const x = data.cell.x + 2
        const y = data.cell.y + (data.cell.height - 4.5) / 2
        const sz = Math.min(data.cell.height - 2, 4.5)
        doc.setDrawColor(150)
        doc.setLineWidth(0.2)
        doc.rect(x, y, sz, sz)
        doc.setDrawColor(200, 0, 0)
        doc.setLineWidth(0.9)
        if (sides.includes('top')) doc.line(x, y, x + sz, y)
        if (sides.includes('bottom')) doc.line(x, y + sz, x + sz, y + sz)
        if (sides.includes('left')) doc.line(x, y, x, y + sz)
        if (sides.includes('right')) doc.line(x + sz, y, x + sz, y + sz)
        doc.setDrawColor(0)
        doc.setLineWidth(0.2)
      }
    })
  }

  // Páginas de corte — un tablero por página
  if (s.boards) {
    for (const board of cut.boards) {
      ensurePage()
      doc.setFontSize(13)
      doc.text(`Tablero ${board.id} — ${board.material} (${board.width}×${board.height}mm) · Desperdicio: ${board.wastePct}%`, 14, 16)
      if (board.trim || board.kerf) {
        doc.setFontSize(8)
        doc.text(`Refilado ${board.trim} mm por borde · sierra ${board.kerf} mm entre cortes`, 14, 21)
      }
      const scale = Math.min(180 / board.width, 240 / board.height)
      const ox = 15, oy = 26
      doc.setDrawColor(60)
      // Refilado (borde que limpia la seccionadora) en rojo claro; lo aprovechable en gris.
      doc.setFillColor(board.trim ? 248 : 235, board.trim ? 200 : 235, board.trim ? 200 : 235)
      doc.rect(ox, oy, board.width * scale, board.height * scale, 'FD')
      if (board.trim) {
        doc.setFillColor(235, 235, 235)
        doc.rect(ox + board.trim * scale, oy + board.trim * scale, (board.width - 2 * board.trim) * scale, (board.height - 2 * board.trim) * scale, 'F')
      }
      for (const p of board.pieces) {
        const px = ox + p.x * scale
        const py = oy + p.y * scale
        const pw = p.w * scale
        const ph = p.h * scale
        doc.setFillColor(255, 255, 255)
        doc.rect(px, py, pw, ph, 'FD')
        // El tablero de corte no marca los cantos a propósito: con muchas
        // piezas juntas, las líneas de canto entorpecen la lectura del plano.
        // El detalle de qué lado lleva canto ya está en la lista de cortes.
        const cx = px + pw / 2
        const cy = py + ph / 2
        doc.setFontSize(5.5)
        doc.text(`${p.code}${p.rotated ? ' ↻' : ''}`, cx, cy - 0.8, { align: 'center' })
        doc.setFontSize(4.5)
        doc.text(`${p.w}×${p.h}`, cx, cy + 2, { align: 'center' })
      }
    }
  }

  // Ensamblaje: una página por mueble con su silueta y cada pieza numerada con
  // el número de su etiqueta, más la tabla de piezas de ese mueble.
  if (s.assembly) {
    addAssemblyPages(doc, { modules, bom, materialsByCode, excludedKeys, profile, client, projectName, ensurePage })
  }

  // Etiquetas de piezas: 50×25mm cada una, tantas como entren en A4 vertical,
  // pasando a la página siguiente cuando se llena. Una por pieza física
  // (no por fila agrupada del BOM), tomadas de los tableros ya optimizados.
  if (s.labels) {
    const pieces = cut.boards.flatMap((b) => b.pieces)
    if (pieces.length) addLabelsPages(doc, pieces, ensurePage)
  }

  // Presupuesto para el cliente: precio de venta por concepto (sin costos
  // internos) + total. budgetRows viene de engine/Budget.js (computeBudgetRows).
  // Lleva SIEMPRE el encabezado de marca (logo+datos de empresa) y, si el
  // proyecto tiene cliente asignado, sus datos también — queda autosuficiente,
  // se puede mandar solo sin necesitar la Portada.
  if (s.budget && budgetRows.length) {
    ensurePage()
    let y = drawBrandHeader(doc, profile, 20) + 4
    if (client) {
      doc.setFontSize(11)
      doc.text(`Cliente: ${client.name}`, 14, y)
      y += 6
      const clientLine = clientContactLine(client).join('  ·  ')
      if (clientLine) {
        doc.setFontSize(8)
        doc.setTextColor(120)
        doc.text(clientLine, 14, y)
        doc.setTextColor(0)
        y += 8
      } else {
        y += 4
      }
    }
    y = drawNotes(doc, notes, y)
    doc.setFontSize(14)
    doc.text('Presupuesto', 14, y)
    autoTable(doc, {
      startY: y + 6,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [15, 23, 42] },
      head: [['Concepto', 'Cantidad', `Precio unit. (${currency})`, `Subtotal (${currency})`]],
      body: budgetRows.map((r) => [r.label, r.qtyLabel, fmt(r.sale), fmt(r.sale * r.qty)])
    })
    const finalY = (doc.lastAutoTable?.finalY || y + 6) + 10
    doc.setFontSize(13)
    doc.text(`Total: ${fmt(budgetTotals(budgetRows).saleTotal)} ${currency}`, 14, finalY)
    drawBrandFooter(doc)
  }

  // Presupuesto para el cliente en UNA página, sin materiales: qué muebles se
  // hacen (nombre y medidas) y el precio total terminado y colocado en obra.
  // No muestra placas, cantos ni ferretería (eso queda para el presupuesto
  // detallado). El total es el mismo precio final del panel de Presupuesto.
  if (s.quote) {
    ensurePage()
    addQuotePage(doc, { modules, extraPieces, budgetRows, currency, profile, client, projectName, notes, image })
  }

  // Planos individuales de piezas con mecanizados (ranuras/agujeros). Sección
  // propia: "Lista de cortes" sale sola, sin estas páginas extra (pedido del
  // usuario); se incluyen con "Todo" o tildando "Planos de piezas".
  if (s.plans) {
    const seen = new Set()
    const machined = []
    for (const mod of modules) {
      for (const p of mod.pieces) {
        if (!p.machining?.length) continue
        const key = `${p.name}|${p.dimensions.width}x${p.dimensions.height}x${p.dimensions.depth}`
        if (seen.has(key)) continue
        seen.add(key)
        machined.push(p)
      }
    }
    for (const p of machined) {
      ensurePage()
      const v = [p.dimensions.width, p.dimensions.height, p.dimensions.depth].sort((a, b) => b - a)
      const [pw, ph] = [v[0], v[1]]
      doc.setFontSize(13)
      doc.text(`Plano de pieza: ${p.name} — ${pw}×${ph}×${v[2]}mm`, 14, 16)
      const scale = Math.min(160 / pw, 200 / ph)
      const ox = 25, oy = 30
      doc.setDrawColor(0)
      doc.rect(ox, oy, pw * scale, ph * scale)
      // Cotas
      doc.setFontSize(9)
      doc.text(`${pw}`, ox + (pw * scale) / 2, oy + ph * scale + 8, { align: 'center' })
      doc.text(`${ph}`, ox - 6, oy + (ph * scale) / 2)
      // Ranuras: línea punteada a la distancia del borde
      doc.setLineDashPattern([2, 1.5], 0)
      doc.setDrawColor(200, 0, 0)
      for (const m of p.machining) {
        if (m.type !== 'groove') continue
        const gx = ox + m.from_edge * scale
        doc.line(gx, oy, gx, oy + ph * scale)
        doc.setFontSize(7)
        doc.text(`ranura ${m.width}×${m.depth} a ${m.from_edge}mm`, gx + 2, oy + 6)
      }
      // Ranura LED: a lo largo de la pieza, a from_edge mm del borde de arriba del dibujo.
      doc.setDrawColor(230, 140, 0)
      for (const m of p.machining) {
        if (m.type !== 'led_groove') continue
        const gy = oy + m.from_edge * scale
        doc.line(ox + m.margin * scale, gy, ox + (pw - m.margin) * scale, gy)
        doc.setFontSize(7)
        doc.text(`ranura LED ${m.width}×${m.depth} (largo ${m.length}) a ${m.from_edge}mm del borde${m.cable_hole ? ` · pasacable Ø${m.cable_hole}` : ''}`, ox + m.margin * scale, gy - 1.5)
      }
      doc.setLineDashPattern([], 0)
      doc.setDrawColor(0)
      // Cazoletas de bisagra (puertas): x a lo ancho, y a lo alto de la puerta; si el
      // dibujo va acostado (el alto es la medida más larga), se giran.
      const lying = p.dimensions.height >= p.dimensions.width
      doc.setDrawColor(124, 58, 237)
      for (const m of p.machining) {
        if (m.type !== 'hinge_cup') continue
        const [hx, hy] = lying ? [m.y, m.x] : [m.x, m.y]
        doc.circle(ox + hx * scale, oy + ph * scale - hy * scale, Math.max((m.diameter / 2) * scale, 0.8))
        doc.setFontSize(6.5)
        doc.text(`Ø${m.diameter}×${m.depth} (${Math.round(lying ? m.y : m.x)}, ${Math.round(lying ? m.x : m.y)})`, ox + hx * scale + 3, oy + ph * scale - hy * scale - 2)
      }
      doc.setDrawColor(0)
      // Agujeros
      for (const m of p.machining) {
        if (m.type !== 'hole') continue
        doc.circle(ox + m.x * scale, oy + ph * scale - m.y * scale, Math.max((m.diameter / 2) * scale, 0.8))
      }
    }
  }

  return started ? doc : null
}

// Por defecto se descarga directo (doc.save()) para que el usuario pueda abrir
// el PDF y revisar qué se exportó antes de decidir compartirlo. En tablets
// (Safari iPadOS, WebViews Android) doc.save() a veces no dispara una descarga
// real: el navegador puede navegar la pestaña actual para mostrar el blob, y al
// volver la SPA queda recargada — para esos casos existe el modo compartir
// (shareMode=true, opt-in desde el modal de exportación), que abre el share
// sheet nativo vía navigator.share y solo cae a doc.save() si share falla o no
// está disponible.
async function savePdf(doc, filename, shareMode = false) {
  if (shareMode) {
    const blob = doc.output('blob')
    const file = new File([blob], filename, { type: 'application/pdf' })
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] })
        return
      } catch {
        // Usuario canceló el share sheet o el navegador lo rechazó — sigue abajo.
      }
    }
  }
  doc.save(filename)
}

// Número de pieza en un círculo (o pastilla, si son varios: "7,8,9"), centrado en (x, y).
function drawPieceNumber(doc, label, x, y, r, fontSize) {
  doc.setFont(undefined, 'bold')
  doc.setFontSize(fontSize)
  const w = Math.max(2 * r, doc.getTextWidth(label) + 0.8)
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(60)
  doc.setLineWidth(Math.min(0.3, r * 0.12)) // borde fino en los números chicos
  if (w > 2 * r) doc.roundedRect(x - w / 2, y - r, w, 2 * r, r, r, 'FD')
  else doc.circle(x, y, r, 'FD')
  doc.text(label, x, y, { align: 'center', baseline: 'middle' })
  doc.setFont(undefined, 'normal')
}

// Ensamblaje, un bloque por mueble: silueta en elevación frontal (estructura y,
// si tiene, puertas/frentes aparte) y la misma estructura en 3D, con cada pieza
// numerada igual que su etiqueta y su fila de corte; en la estructura, líneas
// guía de dónde empieza y termina cada caja de cajón y cada travesaño; debajo, las
// tablas de cajones/travesaños y de piezas. Para gastar menos hojas: las vistas
// van en una sola fila cuando el mueble lo permite, las tablas son compactas (la
// de piezas en dos columnas si es larga) y un mueble sigue en la misma hoja que
// el anterior si entra.
const PAGE_BOTTOM = 285
function addAssemblyPages(doc, { modules, bom, materialsByCode, excludedKeys, profile, client, projectName, ensurePage }) {
  const numbers = cutNumbers(bom)
  let y = null // null = todavía no se empezó ninguna hoja de ensamblaje
  for (const mod of modules) {
    if (mod.isWall) continue
    const plan = assemblyPlan(mod, numbers, { materialsByCode, excludedKeys })
    if (!plan.views.length) continue
    const layout = assemblyLayout(plan)
    // Alto que necesita el mueble antes de las tablas (las tablas saltan de hoja solas).
    const needed = 12 + layout.height + 22
    if (y === null) {
      ensurePage()
      y = drawListHeader(doc, profile, client, projectName)
    } else if (y + needed > PAGE_BOTTOM) {
      drawBrandFooter(doc)
      doc.addPage()
      y = drawListHeader(doc, profile, client, projectName)
    } else {
      doc.setDrawColor(210)
      doc.setLineWidth(0.3)
      doc.line(14, y - 3, 196, y - 3)
      doc.setDrawColor(0)
      y += 2
    }
    y = drawAssemblyBlock(doc, mod, plan, layout, y)
  }
  if (y !== null) drawBrandFooter(doc)
}

// Cómo repartir las vistas en la hoja (mm). Una fila con todo si los dibujos de
// frente quedan de un alto razonable (mínimo 45mm, o más si hay muchas líneas
// guía que escribir); si no (muebles muy anchos, ej. escritorios), frentes arriba
// y 3D abajo.
function assemblyLayout(plan) {
  const areaW = 182, gap = 8, titleH = 7
  const views = plan.views
  const { width: W, height: H } = views[0]
  const guideW = plan.drawers.length ? 14 : 0 // medidas de los cajones, a la derecha
  const railW = plan.rails.length ? 14 : 0 // medidas de los travesaños, a la izquierda
  const iso = plan.iso
  const n = views.length
  const ticks = 2 * (plan.drawers.length + plan.rails.length)
  // Con líneas guía el dibujo necesita más alto para que números y medidas no se amontonen.
  const minRowH = Math.max(ticks ? 55 : 45, ticks * 3.2)
  const legendH = ticks ? 6 : 0 // leyenda "mm desde abajo" debajo de la estructura
  const frontRatio = W / H
  const isoRatio = iso ? iso.width / iso.height : 0
  const free = areaW - guideW - railW
  // Una fila: frentes e iso a la misma altura hr.
  const rowH = Math.min(78, (free - (n - (iso ? 0 : 1)) * gap) / (n * frontRatio + isoRatio))
  if (!iso || rowH >= minRowH) {
    return {
      oneRow: true, gap, titleH, guideW, railW, legendH,
      frontScale: rowH / H, isoScale: iso ? rowH / iso.height : 0,
      height: titleH + rowH + legendH
    }
  }
  // Dos filas: frentes (lado a lado) arriba, 3D abajo centrada.
  const frontH = Math.min(72, (free - (n - 1) * gap) / (n * frontRatio))
  const isoH = Math.min(62, areaW / isoRatio)
  return {
    oneRow: false, gap, titleH, guideW, railW, legendH,
    frontScale: frontH / H, isoScale: isoH / iso.height,
    height: titleH + frontH + legendH + 4 + titleH + isoH
  }
}

function drawAssemblyBlock(doc, mod, plan, L, y) {
  const P = mod.parameters || {}
  doc.setFontSize(12)
  doc.text(`Ensamblaje — ${mod.name || 'Mueble'}`, 14, y)
  doc.setFontSize(7)
  doc.setTextColor(110)
  const size = [P.width, P.height, P.depth].every(Number.isFinite) ? `${Math.round(P.width)}×${Math.round(P.height)}×${Math.round(P.depth)} mm  ·  ` : ''
  doc.text(`${size}Cada número es el de la etiqueta de la pieza y su fila en la lista de cortes (1 = P-001).`, 14, y + 4.5)
  doc.setTextColor(0)
  y += 10

  // Números chicos para no tapar el dibujo ni las líneas guía (Ø ~3,4mm).
  const r = 1.7
  const hiddenAll = new Set()
  const shown = new Set()
  const { views, iso } = plan
  const fs = L.frontScale
  const vw = views[0].width * fs, vh = views[0].height * fs
  const iw = iso ? iso.width * L.isoScale : 0, ih = iso ? iso.height * L.isoScale : 0
  // Ancho total de la fila de frentes (y de la iso, si va en la misma fila) para centrarla.
  const frontRowW = views.length * vw + (views.length - 1) * L.gap + L.guideW + L.railW
  const rowW = frontRowW + (L.oneRow && iso ? L.gap + iw : 0)
  let x = 14 + (182 - rowW) / 2 + L.railW
  const oy = y + L.titleH
  views.forEach((view, k) => {
    drawFrontView(doc, view, x, oy, fs, r, k === 0 ? plan : null, hiddenAll, shown)
    x += vw + L.gap + (k === 0 ? L.guideW : 0)
  })
  let bottom = oy + vh + L.legendH
  if (iso) {
    let ix, iy
    if (L.oneRow) { ix = x; iy = oy } else { ix = 14 + (182 - iw) / 2; iy = bottom + 4 + L.titleH }
    drawIsoView(doc, iso, ix, iy, L.isoScale, r, hiddenAll, shown)
    bottom = Math.max(bottom, iy + ih)
  }
  y = bottom + 5
  for (const l of shown) hiddenAll.delete(l)
  if (hiddenAll.size) {
    doc.setFontSize(7)
    doc.setTextColor(110)
    doc.text(`No se ven en los dibujos (quedan tapadas): ${[...hiddenAll].join(', ')}`, 14, y)
    doc.setTextColor(0)
    y += 4.5
  }

  const compact = { fontSize: 7, cellPadding: 1 }
  const { drawers: guides, rails } = plan
  if (guides.length || rails.length) {
    // Alturas desde la cara de arriba de la base (adentro del mueble), que es donde se
    // apoya el metro para marcar las guías; sin base, desde abajo del lateral.
    const from = plan.baseTop ?? 0
    const rows = [...guides.map((g) => ({ ...g, rail: false })), ...rails.map((g) => ({ ...g, rail: true }))]
      .sort((a, b) => a.y0 - b.y0)
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14, top: 14 },
      styles: compact,
      headStyles: { fillColor: [37, 99, 235] },
      head: [[rails.length ? 'Cajones y travesaños (de abajo hacia arriba)' : 'Cajones (de abajo hacia arriba)', 'Empieza (mm)', 'Termina (mm)', 'Alto (mm)']],
      body: rows.map((g) => [g.label, fmtMm(g.y0 - from), fmtMm(g.y1 - from), fmtMm(g.height)]),
      // Travesaños en naranja, como sus líneas guía del dibujo.
      didParseCell: (data) => {
        if (data.section === 'body' && rows[data.row.index]?.rail) data.cell.styles.textColor = [180, 83, 9]
      }
    })
    const notes = [plan.baseTop != null
      ? `Medidas desde la cara de arriba de la base, adentro del mueble (no desde el canto de abajo del lateral: ahí sumá ${fmtMm(plan.baseTop)} mm). Marcá ahí la guía telescópica de cada cajón` + (rails.length ? ' y la posición de cada travesaño.' : '.')
      : 'Medidas desde abajo del lateral: marcá ahí la guía telescópica de cada cajón' + (rails.length ? ' y la posición de cada travesaño.' : '.')]
    doc.setFontSize(6.5)
    doc.setTextColor(110)
    const lines = doc.splitTextToSize(notes.join('  '), 182)
    doc.text(lines, 14, doc.lastAutoTable.finalY + 3.5)
    doc.setTextColor(0)
    y = doc.lastAutoTable.finalY + 4 + lines.length * 3
  }

  // Fondos (del mueble y de los cajones): medida de corte, montaje y cómo se arma.
  if (plan.backs.length) {
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14, top: 14 },
      styles: compact,
      headStyles: { fillColor: [21, 128, 61] },
      head: [['Fondos', 'Medida (mm)', 'Cant.', 'Montaje', 'Cómo se arma']],
      body: plan.backs.map((b) => [b.label, b.dims, b.qty, b.mount, b.detail]),
      columnStyles: { 0: { cellWidth: 30 }, 1: { cellWidth: 24 }, 2: { cellWidth: 10, halign: 'center' }, 3: { cellWidth: 26 } }
    })
    y = doc.lastAutoTable.finalY + 5
  }

  // Zócalo interno (placares): piezas, cómo se arma y cuántos tornillos van y dónde.
  if (plan.plinth?.length) {
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14, top: 14 },
      styles: { fontSize: 7, cellPadding: 1 },
      headStyles: { fillColor: [87, 83, 78] },
      head: [['Zócalo interno', 'Medida (mm)', 'Cant.', 'Cómo se arma (tornillos marcados en el 3D y en el CSV)']],
      body: plan.plinth.map((r) => [r.label, r.dims, r.qty, r.how]),
      columnStyles: { 0: { cellWidth: 30 }, 1: { cellWidth: 24 }, 2: { cellWidth: 10, halign: 'center' } }
    })
    y = doc.lastAutoTable.finalY + 5
  }

  // Bisagras: tabla con tipo, perforación, alturas y dónde va la placa en el lateral
  // (las cazoletas se dibujan en la vista de frentes, con su altura).
  if (plan.hinges?.length) y = drawHingeSection(doc, plan.hinges, y)

  // Tabla de piezas: en dos columnas si es larga (N° ya es el código: 1 = P-001).
  const head = [['N°', 'Pieza', 'Medidas (mm)', 'Cant.']]
  const body = plan.parts.map((p) => [p.num, p.name, p.dims, p.qty])
  const partsTable = (rows, left, width) => autoTable(doc, {
    startY: y,
    margin: { left, right: 210 - left - width, top: 14 },
    tableWidth: width,
    styles: compact,
    headStyles: { fillColor: [15, 23, 42] },
    head,
    body: rows,
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 7 }, 2: { cellWidth: 23 }, 3: { cellWidth: 9, halign: 'center' } }
  })
  if (body.length > 8) {
    const half = Math.ceil(body.length / 2)
    const startPage = doc.getCurrentPageInfo().pageNumber
    partsTable(body.slice(0, half), 14, 89)
    const leftEnd = { y: doc.lastAutoTable.finalY, page: doc.getCurrentPageInfo().pageNumber }
    doc.setPage(startPage)
    partsTable(body.slice(half), 107, 89)
    const rightEnd = { y: doc.lastAutoTable.finalY, page: doc.getCurrentPageInfo().pageNumber }
    // Seguir debajo de la columna que terminó más abajo (o en la hoja más avanzada).
    const end = leftEnd.page > rightEnd.page || (leftEnd.page === rightEnd.page && leftEnd.y > rightEnd.y) ? leftEnd : rightEnd
    doc.setPage(end.page)
    y = end.y + 9
  } else {
    partsTable(body, 14, 182)
    y = doc.lastAutoTable.finalY + 9
  }
  return y
}

const HINGE_EDGE_TEXT = { left: 'izq.', right: 'der.', top: 'arriba', bottom: 'abajo' }
function drawHingeSection(doc, rows, y) {
  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14, top: 14 },
    styles: { fontSize: 6.5, cellPadding: 0.8 },
    headStyles: { fillColor: [124, 58, 237] },
    head: [['Bisagras', 'Tipo', 'Cazoleta (cara de adentro)', 'Alturas (mm)', 'Placa en el lateral']],
    body: rows.map((r) => [
      `${r.names.join(', ')} (${r.edges.map((e) => HINGE_EDGE_TEXT[e] || e).join('/')})`,
      r.typeLabel,
      `Ø${r.cup}×${r.depth}, centro a ${r.centerFromEdge} del canto`,
      r.lateral ? `${r.lateral.join(' · ')} desde abajo del lateral` : `${r.positions.join(' · ')} desde la izq. de la puerta`,
      `${r.plate} del frente, tornillos a ${r.spacing}`
    ]),
    columnStyles: { 1: { cellWidth: 26 }, 2: { cellWidth: 38 }, 4: { cellWidth: 30 } }
  })
  return doc.lastAutoTable.finalY + 5
}

// Vista de frente (estructura o frentes) con números; la de estructura lleva las
// líneas guía de cajones (derecha, azul) y travesaños (izquierda, naranja).
function drawFrontView(doc, view, ox, oy, scale, r, planWithGuides, hiddenAll, shown) {
  doc.setFontSize(7.5)
  doc.setTextColor(90)
  doc.text(view.title, ox, oy - 3.4)
  doc.setTextColor(0)
  doc.setLineWidth(0.15)
  for (const q of view.rects) {
    // Lo que no se numera en esta vista (la estructura detrás de las puertas) va apagado.
    doc.setFillColor(q.label ? (THUMB_FILL[q.type] || THUMB_FILL.default) : '#f3f3f3')
    doc.setDrawColor(q.label ? 80 : 190)
    doc.rect(ox + q.x * scale, oy + q.y * scale, Math.max(q.w * scale, 0.2), Math.max(q.h * scale, 0.2), 'FD')
  }
  // Cazoletas de bisagra en las puertas, con la altura (desde abajo del mueble) del lado de las bisagras.
  doc.setDrawColor(124, 58, 237)
  doc.setTextColor(90, 40, 180)
  doc.setFontSize(4.6)
  for (const q of view.rects) {
    for (const c of q.cups || []) {
      const cx = ox + c.x * scale, cy = oy + c.y * scale
      doc.circle(cx, cy, Math.max(c.r * scale, 0.6))
      if (c.edge === 'left') doc.text(`${c.hy}`, cx + c.r * scale + 0.6, cy + 0.6)
      else if (c.edge === 'right') doc.text(`${c.hy}`, cx - c.r * scale - 0.6, cy + 0.6, { align: 'right' })
    }
  }
  doc.setTextColor(0)
  doc.setDrawColor(0)
  const vw = view.width * scale
  if (planWithGuides?.drawers.length) drawGuides(doc, planWithGuides.drawers, view, ox, oy, vw, scale, 'right', [37, 99, 235])
  if (planWithGuides?.rails.length) drawGuides(doc, planWithGuides.rails, view, ox, oy, vw, scale, 'left', [217, 119, 6])
  // Los números se corren de las líneas guía (cajones y travesaños) si tienen lugar.
  const guideYs = planWithGuides ? [...planWithGuides.drawers, ...planWithGuides.rails].flatMap((g) => [view.yTop - g.y0, view.yTop - g.y1]) : []
  const { placed, hidden } = placeLabels(view, (2 * r + 0.8) / scale, 9, { avoidY: guideYs, avoidDist: (r + 0.6) / scale })
  for (const p of placed) { drawPieceNumber(doc, p.label, ox + p.x * scale, oy + p.y * scale, r, 5.2); shown.add(p.label) }
  hidden.forEach((l) => hiddenAll.add(l))
}

// Vista 3D (desde arriba, frente y costado) con los mismos números.
function drawIsoView(doc, iso, ox, oy, k, r, hiddenAll, shown) {
  doc.setFontSize(7.5)
  doc.setTextColor(90)
  doc.text('Vista 3D', ox, oy - 3.4)
  doc.setTextColor(0)
  doc.setLineWidth(0.12)
  doc.setDrawColor(70)
  for (const poly of iso.polys) {
    const base = hexRgb(THUMB_FILL[poly.type] || THUMB_FILL.default)
    for (const f of poly.faces) {
      const m = ISO_SHADE[f.shade]
      doc.setFillColor(...base.map((c) => Math.max(0, Math.min(255, Math.round(c * m)))))
      drawPolygon(doc, f.pts.map((p) => ({ x: ox + p.x * k, y: oy + p.y * k })))
    }
  }
  const { placed, hidden } = placeIsoLabels(iso, (2 * r + 0.8) / k)
  for (const p of placed) { drawPieceNumber(doc, p.label, ox + p.x * k, oy + p.y * k, r, 5.2); shown.add(p.label) }
  hidden.forEach((l) => hiddenAll.add(l))
}

const ISO_SHADE = { front: 1, top: 1.05, side: 0.84 }
const fmtMm = (v) => (Math.round(v * 10) / 10).toLocaleString('es-PY')
function hexRgb(hex) {
  const h = hex.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))
}
function drawPolygon(doc, pts) {
  const deltas = pts.slice(1).map((p, i) => [p.x - pts[i].x, p.y - pts[i].y])
  doc.lines(deltas, pts[0].x, pts[0].y, [1, 1], 'FD', true)
}

// Líneas guía sobre la vista de estructura: una línea punteada donde empieza y
// donde termina cada caja de cajón (a la derecha, en azul) o cada travesaño (a la
// izquierda, en naranja), con su altura en mm desde abajo del lateral escrita al
// costado del dibujo (los textos se corren si quedan muy juntos).
function drawGuides(doc, spans, view, ox, oy, vw, scale, side, color) {
  const ticks = []
  for (const g of spans) ticks.push(g.y0, g.y1)
  const ys = [...new Set(ticks)].sort((a, b) => b - a) // de arriba hacia abajo en la hoja
  doc.setDrawColor(...color)
  doc.setTextColor(...color)
  doc.setLineWidth(0.2)
  doc.setFontSize(6.5)
  const right = side === 'right'
  let lastTextY = -Infinity
  for (const v of ys) {
    const py = oy + (view.yTop - v) * scale
    doc.setLineDashPattern([1.2, 0.8], 0)
    doc.line(right ? ox - 1 : ox - 2, py, right ? ox + vw + 2 : ox + vw + 1, py)
    doc.setLineDashPattern([], 0)
    const ty = Math.max(py + 1.2, lastTextY + 2.6)
    if (right) doc.text(fmtMm(v), ox + vw + 3, ty)
    else doc.text(fmtMm(v), ox - 3, ty, { align: 'right' })
    lastTextY = ty
  }
  // Leyenda en dos líneas cortas: entra en el margen reservado sin salirse de la hoja.
  doc.setFontSize(5.5)
  const note = [right ? 'cajones' : 'travesaños', 'mm desde abajo']
  const ny = oy + view.height * scale + 3.5
  if (right) doc.text(note, ox + vw + 3, ny)
  else doc.text(note, ox - 3, ny, { align: 'right' })
  doc.setTextColor(0)
  doc.setDrawColor(0)
}

function addLabelsPages(doc, pieces, ensurePage) {
  const labelW = 50, labelH = 25, gap = 3
  const marginX = 10, marginY = 20, bottomMargin = 10
  const cols = Math.max(1, Math.floor((210 - marginX * 2 + gap) / (labelW + gap)))
  const rows = Math.max(1, Math.floor((297 - marginY - bottomMargin + gap) / (labelH + gap)))
  const perPage = cols * rows

  pieces.forEach((p, i) => {
    const posInPage = i % perPage
    if (posInPage === 0) {
      ensurePage()
      doc.setFontSize(13)
      doc.text('Etiquetas de piezas', 14, 14)
    }
    const col = posInPage % cols
    const row = Math.floor(posInPage / cols)
    const x = marginX + col * (labelW + gap)
    const y = marginY + row * (labelH + gap)
    doc.setDrawColor(120)
    doc.setLineWidth(0.3)
    doc.rect(x, y, labelW, labelH)
    doc.setFontSize(9)
    doc.setFont(undefined, 'bold')
    doc.text(p.code, x + 3, y + 8)
    doc.setFont(undefined, 'normal')
    doc.setFontSize(7)
    doc.text(doc.splitTextToSize(p.name, labelW - 6).slice(0, 2), x + 3, y + 14)
    doc.setFontSize(8)
    doc.text(`${p.w}×${p.h}mm`, x + 3, y + labelH - 3)
    // Número grande (P-003 → 3): el mismo que marca la pieza en el plano de ensamblaje.
    const num = parseInt(String(p.code).slice(2), 10)
    if (Number.isFinite(num)) drawPieceNumber(doc, String(num), x + labelW - 7, y + 7, 4.2, 12)
  })
}
