// Optimizador de corte guillotina (spec §11). Unidades: mm.
// Como las seccionadoras: antes de cortar se limpia (refila) TRIM mm de cada borde de
// la placa entera, y cada corte se come KERF mm (el espesor de la hoja de sierra).
export const DEFAULT_BOARD = { width: 2750, height: 1830 }
export const KERF = 4.2 // espesor de la hoja de sierra
export const TRIM = 5 // refilado de cada borde de la placa

function fitsBoard(r, board, allowRotate, trim) {
  const W = board.width - 2 * trim, H = board.height - 2 * trim
  return (r.w <= W && r.h <= H) || (allowRotate && r.h <= W && r.w <= H)
}

function tryPlace(bd, r, allowRotate, KERF) {
  let best = null
  for (let i = 0; i < bd.free.length; i++) {
    const fr = bd.free[i]
    for (const rot of allowRotate ? [false, true] : [false]) {
      const w = rot ? r.h : r.w
      const h = rot ? r.w : r.h
      if (w <= fr.w && h <= fr.h) {
        const score = fr.w * fr.h // best-fit: el hueco más chico que alcance
        if (!best || score < best.score) best = { i, rot, score }
      }
    }
  }
  if (!best) return false
  const fr = bd.free[best.i]
  const w = best.rot ? r.h : r.w
  const h = best.rot ? r.w : r.h
  bd.pieces.push({ code: r.code, name: r.name, material: r.material, x: fr.x, y: fr.y, w, h, rotated: best.rot !== !!r.pre, bandSides: r.bandSides || [], bandColor: r.bandColor || null })
  bd.free.splice(best.i, 1)
  const rw = fr.w - w - KERF
  const rh = fr.h - h - KERF
  // Corte guillotina: el resto mayor conserva el largo completo del hueco
  if (rw > rh) {
    if (rw > 0) bd.free.push({ x: fr.x + w + KERF, y: fr.y, w: rw, h: fr.h })
    if (rh > 0) bd.free.push({ x: fr.x, y: fr.y + h + KERF, w, h: rh })
  } else {
    if (rw > 0) bd.free.push({ x: fr.x + w + KERF, y: fr.y, w: rw, h })
    if (rh > 0) bd.free.push({ x: fr.x, y: fr.y + h + KERF, w: fr.w, h: rh })
  }
  return true
}

export function optimizeCutting(bomRows, { board = DEFAULT_BOARD, grainMaterials = {}, boardsByMaterial = {}, kerf = KERF, trim = TRIM } = {}) {
  // Expandir filas de corte en rectángulos individuales, agrupados por material
  const byMaterial = new Map()
  for (const row of bomRows) {
    if (row.category !== 'Corte') continue
    for (let i = 0; i < row.qty; i++) {
      const list = byMaterial.get(row.material) || []
      // Con veta: la veta del tablero corre a lo largo (width). Veta 'A' (a lo
      // ancho de la pieza) = la pieza va girada; en ambos casos no se rota libre.
      const pre = row.veta === 'A'
      list.push({ code: row.code, name: row.name, w: pre ? row.h : row.w, h: pre ? row.w : row.h, pre, fixed: !!row.veta, material: row.material, bandSides: row.bandSides || [], bandColor: row.bandColor || null })
      byMaterial.set(row.material, list)
    }
  }

  const boards = []
  const oversize = []
  for (const [material, rects] of byMaterial) {
    const matBoard = boardsByMaterial[material] || board
    const allowRotate = !grainMaterials[material]
    const sorted = [...rects].sort((a, b) => b.w * b.h - a.w * a.h)
    const matBoards = []
    for (const r of sorted) {
      const rotate = allowRotate && !r.fixed
      if (!fitsBoard(r, matBoard, rotate, trim)) {
        oversize.push(r)
        continue
      }
      let placed = matBoards.some((bd) => tryPlace(bd, r, rotate, kerf))
      if (!placed) {
        // Lo aprovechable arranca después del refilado de cada borde.
        const bd = { free: [{ x: trim, y: trim, w: matBoard.width - 2 * trim, h: matBoard.height - 2 * trim }], pieces: [] }
        matBoards.push(bd)
        tryPlace(bd, r, rotate, kerf)
      }
    }
    for (const bd of matBoards) {
      const used = bd.pieces.reduce((s, p) => s + p.w * p.h, 0)
      boards.push({
        id: boards.length + 1,
        material,
        width: matBoard.width,
        height: matBoard.height,
        trim,
        kerf,
        pieces: bd.pieces,
        usedArea: used,
        wastePct: Math.round((1 - used / (matBoard.width * matBoard.height)) * 1000) / 10
      })
    }
  }

  const totalArea = boards.reduce((s, b) => s + b.width * b.height, 0)
  const totalUsed = boards.reduce((s, b) => s + b.usedArea, 0)
  return {
    boards,
    oversize,
    totalBoards: boards.length,
    totalWastePct: totalArea ? Math.round((1 - totalUsed / totalArea) * 1000) / 10 : 0
  }
}
