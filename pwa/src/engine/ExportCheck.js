// Control antes de exportar (ventana roja "Controlá todas las piezas"): por cada mueble,
// sus medidas, la placa del cuerpo, el fondo y los fondos de cajón (placa, espesor y
// montaje) y todas sus piezas de corte con sus medidas; más las alertas que conviene
// revisar antes de mandar a cortar (medidas inválidas, piezas que no entran en el
// tablero, fondos gruesos ranurados, muebles que se meten en otros…).

import { pieceCutRows } from './BOM.js'
import { backBoard } from './AssemblyRules.js'
import { drawerBottomMode, boxFitOf } from './ModuleTemplate.js'
import { backPanels } from './Assembly.js'

const MOUNT = { none: 'Sin fondo', grooved: 'Ranurado (embutido)', inside: 'Por dentro', outside: 'Por fuera (clavado)', outside_raised: 'Por fuera elevado', under: 'Por dentro, levantado (guía oculta)' }
const BOARD = { w: 2750, h: 1830 }
const r1 = (v) => Math.round(v * 10) / 10

function boardText(code, th, materialsByCode) {
  const name = materialsByCode[code]?.name || code
  return /\d\s*mm/i.test(name) ? name : `${name} ${r1(th)}mm`
}

export function exportReview(modules = [], materialsByCode = {}, { interferences = [], excludedKeys = [] } = {}) {
  const out = []
  for (const m of modules) {
    if (m.isWall || m.isAccessory || !m.pieces?.length) continue
    const P = m.parameters || {}
    const st = m.structure || {}
    const T = +P.thickness || 18
    const warnings = []
    const rows = new Map()
    for (const r of pieceCutRows(m, materialsByCode, excludedKeys)) {
      const g = rows.get(r.key) || { name: r.name, w: r.w, h: r.h, t: r.t, material: boardText(r.material_id, r.t, materialsByCode), qty: 0 }
      g.qty++
      rows.set(r.key, g)
      if (![r.w, r.h, r.t].every((v) => Number.isFinite(v) && v > 0)) warnings.push(`${r.name}: medida inválida (${r.w}×${r.h}×${r.t})`)
      const mat = materialsByCode[r.material_id]
      if (r.material_id && Object.keys(materialsByCode).length && !mat) warnings.push(`${r.name}: la placa ${r.material_id} no está en el catálogo`)
      const bw = +mat?.board_w || BOARD.w
      const bh = +mat?.board_h || BOARD.h
      const big = Math.max(r.w, r.h), small = Math.min(r.w, r.h)
      if (big > Math.max(bw, bh) || small > Math.min(bw, bh)) warnings.push(`${r.name}: ${r.w}×${r.h} no entra en el tablero de ${bw}×${bh}`)
    }
    const pieces = [...rows.values()].sort((a, b) => b.w * b.h - a.w * a.h)

    let back = null
    const backPiece = m.pieces.find((p) => p.type === 'back' && p.name === 'Fondo')
    if (backPiece) {
      const bb = backBoard(st)
      const th = backPiece.dimensions.depth
      back = { board: boardText(backPiece.material_id || bb.material, th, materialsByCode), thickness: th, mount: MOUNT[st.back] || st.back, isDefault: !st.back_material_id }
      if (st.back === 'grooved' && th > T / 2) warnings.push(`Fondo de ${th}mm ranurado en placa de ${T}mm: revisá la ranura`)
    } else if (st.back && st.back !== 'none') {
      warnings.push('Tiene fondo elegido pero no se generó la pieza: revisá el fondo')
    }

    let drawerBottom = null
    const bottoms = m.pieces.filter((p) => /^Fondo cajón/.test(p.name))
    if (bottoms.length) {
      const th = bottoms[0].dimensions.height
      const mode = drawerBottomMode(st, th)
      drawerBottom = {
        board: boardText(bottoms[0].material_id, th, materialsByCode), thickness: th, mount: MOUNT[mode] || mode,
        count: bottoms.length, sameAsBody: bottoms[0].material_id === P.material_id && th === T
      }
      if (mode === 'grooved' && th > 6) warnings.push(`Fondo de cajón de ${th}mm ranurado: con placa gruesa conviene "Por dentro"`)
    }

    // Tips de armado: cómo va el fondo y los fondos de cajón, guías y travesaños.
    const tips = backPanels(m).map((b) => `${b.label}: ${b.detail}`)
    if (bottoms.length) {
      const sl = m.pieces.find((p) => p.type === 'drawer_slide')
      if (st.drawer_slide === 'under') {
        tips.push(`Guías ocultas bajo cajón${sl ? ` de ${sl.slide_length}mm` : ''}: 5mm por lado entre la caja y el lateral del mueble; la caja mide el largo de la guía y el fondo va levantado 13mm. Se regulan con los clips de adelante.`)
      } else {
        const slide = st.slide_clearance ?? 13
        tips.push(`Cajas de cajón: ${slide}mm por lado para la guía telescópica${sl ? ` de ${sl.slide_length}mm` : ''} y ${boxFitOf(st)}mm de holgura de montaje en total, para que entren justas sin forzar.`)
      }
    }
    const clad = m.pieces.filter((p) => p.cladding)
    if (clad.length) {
      tips.push(`Recubrimiento externo (${clad.map((p) => p.name.replace('Recubrimiento ', '')).join(', ')}): se atornilla desde adentro del mueble con tornillos cortos (marcados) o se pega; va al ras ${st.cladding?.front === 'body' ? 'del cuerpo' : 'de las puertas y frentes'}.`)
    }
    if (m.pieces.some((p) => /^Travesaño cajón/.test(p.name))) {
      tips.push(`Travesaños: van entre laterales detrás de cada separación; el frente de arriba los tapa ${st.drawer_rail_top_lap ?? 3}mm por delante para que no se vea la luz.`)
    }

    const clashes = interferences.filter((h) => h.a.id === m.id || h.b.id === m.id)
    for (const h of clashes) {
      const other = h.a.id === m.id ? h.b : h.a
      warnings.push(`Se mete ${h.depth}mm en ${other.name || 'otro objeto'}: revisá el ensamblado`)
    }

    out.push({
      id: m.id,
      name: m.name || 'Mueble',
      dims: `${r1(P.width)}×${r1(P.height)}×${r1(P.depth)}`,
      body: boardText(P.material_id, T, materialsByCode),
      back, drawerBottom, pieces, tips,
      pieceCount: pieces.reduce((s, p) => s + p.qty, 0),
      warnings
    })
  }
  return { modules: out, warningCount: out.reduce((s, m) => s + m.warnings.length, 0) }
}
