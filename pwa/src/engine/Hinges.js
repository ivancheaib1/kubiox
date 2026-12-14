// Bisagras de cazoleta (cangrejo / ocultas) para puertas de melamina: tipo según
// cómo apoya la puerta, perforaciones de la cazoleta en la puerta y de la base
// (placa) en el lateral. Configuración por mueble en structure.hinge.
//
//  - Recta (codo 0, parche): la puerta tapa todo el canto del lateral (exterior al ras).
//  - Acodada (codo 9, semiparche): tapa media placa; dos puertas comparten un lateral.
//  - Superacodada (codo 18, embutida): la puerta queda dentro del hueco (lleva tope).
//
// Cazoleta Ø35 (estándar, placas de 15/18 mm o más) u Ø26 (puertas finas/livianas,
// hasta 15 mm). Profundidad 10–13 mm (12 por defecto). La distancia del borde de la
// puerta al BORDE de la cazoleta (K, "rechupe") es de 3 a 6 mm (4 por defecto): el
// centro queda a K + Ø/2 del canto. La placa va en el lateral a 37 mm del canto
// delantero (sistema 32), con dos tornillos a 32 mm, centrada en la altura de la cazoleta.
export const HINGE_TYPES = {
  recta: { label: 'Recta (codo 0) — tapa todo el lateral', short: 'Recta (codo 0)' },
  acodada: { label: 'Acodada (codo 9) — tapa media placa', short: 'Acodada (codo 9)' },
  superacodada: { label: 'Superacodada (codo 18) — embutida', short: 'Superacodada (codo 18)' }
}
export const HINGE_DEFAULTS = {
  type: 'auto', // auto (según el montaje del frente) | recta | acodada | superacodada
  cup: 35, // Ø de la cazoleta (35 | 26)
  depth: 12, // profundidad de la perforación (mm)
  k: 4, // del canto de la puerta al borde de la cazoleta (mm)
  offset: 100, // de la punta de la puerta (arriba/abajo) al centro de la primera/última cazoleta
  count: 'auto', // auto (según el alto) | 2..6
  plate_setback: 37, // placa: del canto delantero del lateral al centro de los tornillos
  plate_spacing: 32, // placa: separación entre los dos tornillos
  positions: null // a mano: [mm desde abajo/izquierda de la puerta] (null = automáticas)
}

const num = (v, d, lo, hi) => (Number.isFinite(+v) && v !== '' && v != null ? Math.max(lo, Math.min(hi, +v)) : d)
export function hingeConfig(raw) {
  const c = { ...HINGE_DEFAULTS, ...(raw || {}) }
  return {
    type: c.type in HINGE_TYPES ? c.type : 'auto',
    cup: +c.cup === 26 ? 26 : 35,
    depth: num(c.depth, HINGE_DEFAULTS.depth, 8, 15),
    k: num(c.k, HINGE_DEFAULTS.k, 2, 8),
    offset: num(c.offset, HINGE_DEFAULTS.offset, 40, 300),
    count: c.count === 'auto' ? 'auto' : Math.round(num(c.count, 2, 2, 6)),
    plate_setback: num(c.plate_setback, HINGE_DEFAULTS.plate_setback, 20, 60),
    plate_spacing: num(c.plate_spacing, HINGE_DEFAULTS.plate_spacing, 20, 64),
    positions: Array.isArray(c.positions) && c.positions.length
      ? c.positions.map(Number).filter(Number.isFinite).slice(0, 8)
      : null
  }
}

// Tipo según cómo apoya la puerta: embutida → superacodada; exterior al ras → recta;
// media placa → acodada; a medida → recta si cubre casi todo el canto, si no acodada.
export function hingeTypeFor(front = {}, T = 18, cfgType = 'auto') {
  if (cfgType && cfgType !== 'auto' && cfgType in HINGE_TYPES) return cfgType
  if ((front.mount || 'inside') === 'inside') return 'superacodada'
  if (front.overlay === 'flush') return 'recta'
  if (front.overlay === 'half') return 'acodada'
  const gap = +front.gap || 0
  return gap <= T / 4 ? 'recta' : 'acodada'
}

// Cantidad según el largo del lado de las bisagras: hasta 1200 mm 2, hasta 1800 mm 3,
// hasta 2400 mm 4, más largo 5 (la regla que ya usaba el presupuesto).
export function hingeCount(len, cfgCount = 'auto') {
  if (cfgCount !== 'auto') return cfgCount
  if (len <= 1200) return 2
  if (len <= 1800) return 3
  if (len <= 2400) return 4
  return 5
}

// Perforaciones de UNA puerta. Coordenadas en la cara de la puerta vista DE FRENTE
// (desde afuera): x desde el canto izquierdo, y desde el canto de abajo, en mm.
// La cazoleta se perfora en la cara de ADENTRO (en la misma posición).
// door: { width, height, hinge: 'left'|'right'|'top'|'bottom' }
// -> { type, cup, depth, k, centerFromEdge, edge, along, positions: [mm desde abajo/izquierda], holes: [{x,y}] }
export function hingeHoles(door, cfgRaw, front = {}, T = 18) {
  const cfg = hingeConfig(cfgRaw)
  const W = door.width, H = door.height
  const edge = ['left', 'right', 'top', 'bottom'].includes(door.hinge) ? door.hinge : 'left'
  const vertical = edge === 'left' || edge === 'right'
  const len = vertical ? H : W
  // Posiciones a mano (subir/bajar cada bisagra) o repartidas solas entre las puntas.
  // Siempre quedan dentro de la puerta (la cazoleta no puede salirse del canto).
  const margin = cfg.cup / 2 + 5
  const positions = []
  if (cfg.positions) {
    for (const p of [...cfg.positions].sort((a, b) => a - b)) positions.push(Math.round(Math.max(margin, Math.min(len - margin, p)) * 10) / 10)
  } else {
    const n = hingeCount(len, cfg.count)
    const off = Math.min(cfg.offset, len / 2 - 10)
    for (let i = 0; i < n; i++) positions.push(Math.round((off + (n === 1 ? 0 : (i * (len - 2 * off)) / (n - 1))) * 10) / 10)
  }
  const c = cfg.k + cfg.cup / 2
  const holes = positions.map((p) => {
    if (edge === 'left') return { x: c, y: p }
    if (edge === 'right') return { x: W - c, y: p }
    if (edge === 'top') return { x: p, y: H - c }
    return { x: p, y: c }
  })
  return {
    type: hingeTypeFor(front, T, cfg.type), cup: cfg.cup, depth: cfg.depth, k: cfg.k,
    centerFromEdge: c, edge, along: vertical ? 'height' : 'width', positions, holes, custom: !!cfg.positions,
    plate_setback: cfg.plate_setback, plate_spacing: cfg.plate_spacing
  }
}

// Cuánto entra el panel del mueble (lateral/tapa) detrás del canto de la puerta, según
// el tipo: recta tapa todo el espesor, acodada la mitad, superacodada queda afuera
// (la puerta va dentro del hueco, a la holgura del canto). Sirve para dibujar el brazo
// y la placa de la bisagra y para ubicar los agujeros de la placa en el lateral.
export function panelOverlap(type, T, gap = 1.5) {
  return type === 'recta' ? T : type === 'acodada' ? T / 2 : -gap
}

// Agrega a la puerta (Piece) sus cazoletas: door.hinges (resumen para el armado) y
// door.machining (type 'hinge_cup', para el plano de la pieza y la mecanización).
export function applyHinges(door, structure, front, T) {
  const h = hingeHoles({ width: door.dimensions.width, height: door.dimensions.height, hinge: door.hinge }, structure?.hinge, front, T)
  door.hinges = h
  door.machining = [
    ...(door.machining || []).filter((m) => m.type !== 'hinge_cup'),
    ...h.holes.map((p) => ({ type: 'hinge_cup', x: p.x, y: p.y, diameter: h.cup, depth: h.depth, face: 'inner' }))
  ]
  return door
}
