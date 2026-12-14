// Convierte un sólido dibujado (project.drawnSolids[i]) en el `partial` que
// espera project.addCut() del motor de cortes de la herramienta Hueco (E2b) —
// ver docs/superpowers/specs/2026-09-16-abertura-desde-dibujo-design.md.
// Pura, sin Three.js: mismo patrón que engine/cutGeometry.js y PieceShape.js.
export function cutFromDrawnSolid(solid, { through = true, depthMm = 50 } = {}) {
  // rotationDeg no está horneado en plane/profile — vive aparte y se aplica
  // en el render vía mesh.rotateOnWorldAxis(normal, rotationDeg). Una rotación
  // alrededor de la normal en plane.origin es una rotación 2D del perfil UV
  // alrededor del origen (mismo handedness que sketchGeometry.js/cutGeometry.js:
  // yAxis = cross(normal, xAxis), así que un ángulo positivo lleva x hacia y).
  const a = ((solid.rotationDeg || 0) * Math.PI) / 180
  const c = Math.cos(a), s = Math.sin(a)
  return {
    plane: {
      origin: [...solid.plane.origin],
      normal: [...solid.plane.normal],
      xAxis: [...solid.plane.xAxis]
    },
    profile: solid.profile.map(([u, v]) => [u * c - v * s, u * s + v * c]),
    depth: through ? 'through' : depthMm
  }
}

// Un corte creado por "Hacer abertura" comparte el plano+perfil exacto del
// drawnSolid del que salió, así que ese mismo drawnSolid SIEMPRE cae dentro de
// su propia bbox de corte — sin este guard, applyCuts() lo restaría de sí
// mismo (un corte pasante centrado en su propio plano lo contiene por
// completo) y el dibujo original desaparecería, violando el spec ("el dibujo
// se mantiene"). `cut.sourceDrawnSolidId` marca esa relación (agregado por
// quien llama a project.addCut(), no por cutFromDrawnSolid — ver ThreeViewer.vue).
export function shouldApplyCutToDrawnSolid(cut, meshDrawnSolidId) {
  return !(meshDrawnSolidId && cut.sourceDrawnSolidId === meshDrawnSolidId)
}

// Un drawnSolid con un corte propio ya cumplió su función (generar la
// abertura) — dejarlo visible taparía el hueco con un sólido idéntico a su
// forma exacta. rebuildDrawnSolids() usa esto para no dibujarlo mientras el
// corte exista; al borrar el corte, vuelve a aparecer (mismo rebuild-on-rev
// de siempre — es el "deshacer" del spec).
export function drawnSolidHasOpening(cuts, drawnSolidId) {
  return cuts.some((c) => c.sourceDrawnSolidId === drawnSolidId)
}
