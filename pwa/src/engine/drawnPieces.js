// Figuras del lápiz (sólidos dibujados) convertidas en piezas de corte: las que
// tienen `piece.enabled` entran al despiece (lista de cortes, optimización de
// tableros, etiquetas, presupuesto) como cualquier pieza de mueble.
// Medida de corte = rectángulo que envuelve el contorno × el empuje (espesor).
// Si el contorno no es un rectángulo recto, se avisa en el nombre para cortar
// el contorno a mano o en CNC.
import { profileBounds } from './drawnSolidShape.js'

const round1 = (v) => Math.round(v * 10) / 10

export function isRectProfile(solid) {
  const p = solid.profile || []
  if (p.length !== 4 || (solid.cornerRadius || 0) > 0) return false
  // 4 puntos alineados a los ejes del croquis (cada lado horizontal o vertical)
  return p.every(([u, v], i) => {
    const [u2, v2] = p[(i + 1) % 4]
    return Math.abs(u - u2) < 1e-6 || Math.abs(v - v2) < 1e-6
  })
}

export function drawnSolidPieces(solids = []) {
  const out = []
  for (const s of solids) {
    const cfg = s.piece
    if (!cfg?.enabled || !s.profile?.length) continue
    const b = profileBounds(s.profile)
    const dims = { width: round1(b.width), height: round1(b.depth), depth: round1(s.height || 0) }
    const special = !isRectProfile(s)
    const name = (cfg.name || s.name || 'Pieza dibujada') + (special ? ' (contorno especial)' : '')
    const sides = cfg.sides || []
    const qty = Math.max(1, Math.round(cfg.qty || 1))
    for (let i = 0; i < qty; i++) {
      out.push({
        id: `dp-${s.id}-${i}`,
        name,
        type: 'panel',
        dimensions: { ...dims },
        material_id: cfg.material_id || 'MEL-BLA-18',
        grain_direction: null,
        box: { sx: dims.width, sy: dims.height, sz: dims.depth, cx: 0, cy: 0, cz: 0 },
        edge_banding: [...sides],
        banding_thickness: sides.length ? (cfg.banding?.thickness || 0) : 0,
        banding_color: cfg.banding?.color || null,
        banding_name: cfg.banding?.name || null,
        banding_profile: cfg.banding?.profile || 'flat',
        machining: [],
        drawn_solid_id: s.id
      })
    }
  }
  return out
}
