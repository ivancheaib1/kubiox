// Lógica pura del pintado por pieza (B2). No importa Three.js, Vue ni Pinia.
// Ver spec "B2 — Pintar" y el plan
// docs/superpowers/plans/2026-09-05-editor-sketchup-tools-b2.md.

// Un "spec de pintado" (lo que el usuario eligió en el mini-selector) se
// traduce a la entrada que se guarda en module.piece_paint[nombrePieza].
//   { type: 'material', id }  -> reasigna la placa real (y el BOM la sigue)
//                                y limpia el color libre.
//   { type: 'color', hex }    -> solo pisa el color de render; material_id
//                                NO se toca (engine/BOM.js agrupa por él).
//   { type: 'module' } / null -> null = borrar el override (volver al
//                                material original del template).
export function paintEntryFor(spec) {
  if (!spec) return null
  if (spec.type === 'material') return { material_id: spec.id, custom_color: null }
  if (spec.type === 'color') return { custom_color: spec.hex }
  return null
}

// Estampa module.piece_paint sobre un array de piezas recién generado, por
// nombre. Solo escribe las claves presentes en cada entrada (una entrada de
// color no menciona material_id, así que no lo pisa). Muta in-place y
// devuelve el mismo array. Lo llama stores/project.js dentro de regenerate().
export function applyPiecePaint(pieces, map) {
  if (!map) return pieces
  for (const p of pieces) {
    const entry = map[p.name]
    if (!entry) continue
    if ('material_id' in entry) p.material_id = entry.material_id
    if ('custom_color' in entry) p.custom_color = entry.custom_color
  }
  return pieces
}
