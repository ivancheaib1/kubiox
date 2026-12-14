// Geometría pura del importar-plano (sub-proyecto C). Sin Three.js, sin Vue.
// Ver spec docs/superpowers/specs/2026-09-06-importar-plano-calcar-muros-design.md.

export function normalizeDeg(deg) {
  let d = deg % 360
  if (d <= -180) d += 360
  if (d > 180) d -= 360
  return d === 0 ? 0 : d // evita -0
}

// Píxel de la imagen -> mm de mundo. calib: { pxPerMm, originPx: [ox, oy] }.
// La Y de imagen (hacia abajo) mapea a +Z de mundo. rotDeg de calib no se
// aplica en v1 (queda para captura-ambiente / rotación futura).
export function pixelToWorld(px, py, calib) {
  const [ox, oy] = calib.originPx
  return [(px - ox) / calib.pxPerMm, (py - oy) / calib.pxPerMm]
}

// Área con signo (shoelace) de un polígono [[x,z], ...]. Positiva o negativa
// según el sentido del recorrido.
export function polygonArea(points) {
  let s = 0
  for (let i = 0; i < points.length; i++) {
    const [x1, z1] = points[i]
    const [x2, z2] = points[(i + 1) % points.length]
    s += x1 * z2 - x2 * z1
  }
  return s / 2
}

// Devuelve los puntos en el sentido "horario" convencional de este módulo
// (área shoelace <= 0). Invierte si hace falta.
export function ensureClockwise(points) {
  return polygonArea(points) > 0 ? [...points].reverse() : points
}

// Polígono de piso (mm) + alto + espesor -> una WallSpec por arista del
// contorno cerrado. WallSpec: { x0, z0, rotationYDeg, length, height, thickness }.
// x0,z0 = vértice A de la arista; la pared corre hacia B. rotationYDeg se elige
// para casar con la convención de las paredes de borde existentes
// (boundaryWallTransform: +X = 0, +Z = -90).
export function polygonToWalls(pointsMm, heightMm, thicknessMm) {
  if (!pointsMm || pointsMm.length < 3) return []
  let pts = ensureClockwise(pointsMm)

  // Rota para empezar en el punto mínimo (orden lexicográfico: x menor, luego z menor)
  let minIdx = 0
  for (let i = 1; i < pts.length; i++) {
    const [xi, zi] = pts[i]
    const [x0, z0] = pts[minIdx]
    if (xi < x0 || (xi === x0 && zi < z0)) {
      minIdx = i
    }
  }
  if (minIdx > 0) {
    pts = [...pts.slice(minIdx), ...pts.slice(0, minIdx)]
  }

  const out = []
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i]
    const [bx, bz] = pts[(i + 1) % pts.length]
    const dx = bx - ax
    const dz = bz - az
    out.push({
      x0: ax,
      z0: az,
      cx: (ax + bx) / 2,
      cz: (az + bz) / 2,
      rotationYDeg: normalizeDeg(-Math.atan2(dz, dx) * 180 / Math.PI),
      length: Math.hypot(dx, dz),
      height: heightMm,
      thickness: thicknessMm
    })
  }
  return out
}

// Ambiente dibujado en el plano 2D: los puntos son el contorno INTERIOR (las
// medidas que se ven son las de adentro) y cada pared crece hacia afuera. En las
// esquinas de afuera la pared se alarga su espesor para cerrar la esquina; en las
// de adentro (L) se acorta, así no se meten en el ambiente ni se pisan.
// Devuelve WallSpec igual que polygonToWalls (cx/cz = centro de la pared, que
// arranca en el punto i). thicknessMm: un número o uno por pared.
export function roomPolygonToWalls(pointsMm, heightMm, thicknessMm) {
  if (!pointsMm || pointsMm.length < 3) return []
  const n = pointsMm.length
  const tOf = (i) => (Array.isArray(thicknessMm) ? thicknessMm[i % n] : thicknessMm)
  const sgn = polygonArea(pointsMm) > 0 ? 1 : -1
  const dirs = pointsMm.map((p, i) => {
    const q = pointsMm[(i + 1) % n]
    const dx = q[0] - p[0], dz = q[1] - p[1]
    const l = Math.hypot(dx, dz) || 1
    return { x: dx / l, z: dz / l, l }
  })
  const outward = (d) => (sgn > 0 ? { x: d.z, z: -d.x } : { x: -d.z, z: d.x })
  return pointsMm.map((p, i) => {
    const d = dirs[i]
    const nOut = outward(d)
    const nNext = outward(dirs[(i + 1) % n])
    const t = tOf(i)
    const length = d.l + tOf(i + 1) * (nNext.x * d.x + nNext.z * d.z)
    return {
      x0: p[0],
      z0: p[1],
      cx: p[0] + (d.x * length) / 2 + (nOut.x * t) / 2,
      cz: p[1] + (d.z * length) / 2 + (nOut.z * t) / 2,
      rotationYDeg: normalizeDeg(-Math.atan2(d.z, d.x) * 180 / Math.PI),
      length,
      height: heightMm,
      thickness: t
    }
  })
}
