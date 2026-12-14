// Geometría compuesta para cada tipo de accesorio (heladera, cocina, vajilla,
// etc.): reemplaza la caja genérica plana por formas armadas con primitivas que
// se acercan a la silueta real del objeto — puertas, ventana de horno, hornallas,
// hoja/mango de cuchillo, copa con pie, etc. — más una placa chica y discreta con
// la marca "KUBAPP" (como una chapa de fábrica, no un cartel que tape el objeto).
// Todo queda dentro (o casi) del bounding box declarado en accessories.js, que
// sigue siendo la referencia real de espacio.
import * as THREE from 'three'

// --- Placa de marca: chapa chica, siempre del mismo tamaño físico real (no
// proporcional al accesorio), como la chapa de fábrica de un electrodoméstico. ---
let badgeTexture = null
function kubappBadgeTexture() {
  if (badgeTexture) return badgeTexture
  const canvas = document.createElement('canvas')
  canvas.width = 220
  canvas.height = 56
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, 220, 56)
  ctx.fillStyle = '#38bdf8'
  ctx.font = 'bold 26px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('KUBIOX', 110, 30)
  badgeTexture = new THREE.CanvasTexture(canvas)
  badgeTexture.colorSpace = THREE.SRGBColorSpace
  return badgeTexture
}

// Chapa de ~4×1cm reales, acotada para nunca superar una fracción chica del
// frente del accesorio (para que quepa incluso en electrodomésticos angostos).
function kubappBadge(w, h) {
  const bw = Math.min(0.04, w * 0.2)
  const bh = bw * (56 / 220)
  if (bw < 0.015) return null // demasiado chico para que se lea: se omite
  const geo = new THREE.PlaneGeometry(bw, bh)
  const mat = new THREE.MeshBasicMaterial({ map: kubappBadgeTexture(), transparent: true, depthWrite: false })
  return new THREE.Mesh(geo, mat)
}

// --- Formas 3D compuestas ---
const BODY = 0xe8edf3
const BODY_STEEL = 0xcbd5e1
const BODY_DARK = 0x475569
const GLASS = 0x1e293b
const METAL = 0x94a3b8
const CERAMIC = 0xfafaf5

function box(w, h, d, color, opts = {}) {
  const geo = new THREE.BoxGeometry(w, h, d)
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.15, ...opts })
  return new THREE.Mesh(geo, mat)
}

function cyl(rTop, rBottom, h, color, segs = 20, opts = {}) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, h, segs)
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.2, ...opts })
  return new THREE.Mesh(geo, mat)
}

// Barra cilíndrica de agarradera. El cilindro nace con su eje largo en Y
// (vertical); 'axis' indica hacia qué eje reorientarlo.
function handleBar(len, axis = 'y', color = METAL) {
  const m = cyl(0.009, 0.009, len, color, 8, { roughness: 0.3, metalness: 0.7 })
  if (axis === 'x') m.rotation.z = Math.PI / 2
  else if (axis === 'z') m.rotation.x = Math.PI / 2
  return m
}

// --- Heladeras / freezer: cuerpo + puerta(s) + agarradera vertical ---
function fridgeGroup(w, h, d, { doors = 1, tint = BODY, freezerSeam = false } = {}) {
  const g = new THREE.Group()
  g.add(box(w * 0.98, h * 0.99, d * 0.98, tint))
  const frontZ = d * 0.49 + 0.001
  if (doors === 2) {
    const seam = box(0.004, h * 0.9, 0.01, BODY_DARK)
    seam.position.set(0, 0, frontZ)
    g.add(seam)
  } else if (freezerSeam) {
    const seam = box(w * 0.9, 0.006, 0.01, BODY_DARK)
    seam.position.set(0, h * 0.32, frontZ)
    g.add(seam)
  }
  const handleLen = h * 0.32
  const mkHandle = (x) => {
    const bar = handleBar(handleLen, 'y')
    bar.position.set(x, freezerSeam ? h * 0.08 : 0, frontZ + 0.012)
    return bar
  }
  g.add(mkHandle(doors === 2 ? w * 0.05 : w * 0.36))
  if (doors === 2) g.add(mkHandle(-w * 0.05))
  const badge = kubappBadge(w, h)
  if (badge) {
    badge.position.set(-w * 0.3, -h * 0.42, frontZ + 0.002)
    g.add(badge)
  }
  return g
}

// --- Cocina / hornos / microondas: cuerpo + ventana + controles ---
function ovenGroup(w, h, d, { windowRatio = 0.6, controls = 'knobs' } = {}) {
  const g = new THREE.Group()
  g.add(box(w * 0.98, h * 0.98, d * 0.98, BODY_STEEL))
  const frontZ = d * 0.49 + 0.001
  const winW = w * windowRatio
  const winH = h * 0.55
  const win = box(winW, winH, 0.01, GLASS, { roughness: 0.15, metalness: 0.4 })
  win.position.set(0, -h * 0.12, frontZ)
  g.add(win)
  const handle = handleBar(winW * 0.85, 'x')
  handle.position.set(0, -h * 0.12 + winH / 2 + 0.015, frontZ + 0.01)
  g.add(handle)
  if (controls === 'knobs') {
    for (let i = 0; i < 4; i++) {
      const k = cyl(0.014, 0.014, 0.012, METAL, 12, { roughness: 0.3, metalness: 0.6 })
      k.rotation.x = Math.PI / 2
      k.position.set(-w * 0.35 + i * w * 0.23, h * 0.34, frontZ)
      g.add(k)
    }
  } else if (controls === 'digital') {
    const disp = box(w * 0.5, h * 0.06, 0.008, 0x0ea5e9, { emissive: 0x0369a1, emissiveIntensity: 0.4, roughness: 0.3 })
    disp.position.set(0, h * 0.36, frontZ)
    g.add(disp)
  } else if (controls === 'panel') {
    const panelW = w * 0.22
    const p = box(panelW, h * 0.8, 0.01, BODY_DARK, { roughness: 0.4 })
    p.position.set(w / 2 - panelW / 2 - 0.01, 0, frontZ)
    g.add(p)
  }
  const badge = kubappBadge(w, h)
  if (badge) {
    badge.position.set(w * 0.32, -h * 0.42, frontZ + 0.002)
    g.add(badge)
  }
  return g
}

// --- Cocina con hornallas ---
function stoveGroup(w, h, d) {
  const g = ovenGroup(w, h, d, { windowRatio: 0.55, controls: 'knobs' })
  const top = box(w * 0.96, 0.01, d * 0.96, BODY_DARK, { roughness: 0.3, metalness: 0.5 })
  top.position.set(0, h / 2 - 0.005, 0)
  g.add(top)
  const positions = [[-w * 0.22, -d * 0.15], [w * 0.22, -d * 0.15], [-w * 0.22, d * 0.15], [w * 0.22, d * 0.15]]
  for (const [x, z] of positions) {
    const burner = cyl(w * 0.11, w * 0.11, 0.006, 0x1e293b, 20, { roughness: 0.6 })
    burner.position.set(x, h / 2 + 0.001, z)
    g.add(burner)
  }
  return g
}

// --- Anafe: superficie plana + hornallas ---
function cooktopGroup(w, h, d) {
  const g = new THREE.Group()
  const topH = Math.max(h * 0.6, 0.012)
  g.add(box(w * 0.98, topH, d * 0.98, GLASS, { roughness: 0.15, metalness: 0.3 }))
  const positions = [[-w * 0.22, -d * 0.2], [w * 0.22, -d * 0.2], [-w * 0.22, d * 0.2], [w * 0.22, d * 0.2]]
  for (const [x, z] of positions) {
    const ring = cyl(w * 0.13, w * 0.13, Math.max(h * 0.62, 0.006), 0x334155, 24, { roughness: 0.5, metalness: 0.4 })
    ring.position.set(x, 0, z)
    g.add(ring)
  }
  const badge = kubappBadge(w, d)
  if (badge) {
    badge.rotation.x = -Math.PI / 2
    badge.position.set(0, topH / 2 + 0.001, d * 0.38)
    g.add(badge)
  }
  return g
}

// --- Campana integrable: cuerpo de acero, filtros abajo y visera al frente (+z) ---
function hoodGroup(w, h, d) {
  const g = new THREE.Group()
  g.add(box(w * 0.98, h * 0.98, d * 0.98, BODY_STEEL, { roughness: 0.3, metalness: 0.6 }))
  const filters = box(w * 0.86, 0.004, d * 0.6, BODY_DARK, { roughness: 0.6, metalness: 0.5 })
  filters.position.set(0, -h / 2 - 0.002, -d * 0.12)
  g.add(filters)
  const visor = box(w * 0.98, Math.min(0.05, h * 0.3), d * 0.2, METAL, { roughness: 0.25, metalness: 0.7 })
  visor.position.set(0, -h / 2 + Math.min(0.025, h * 0.15), d * 0.4)
  g.add(visor)
  for (const x of [-w * 0.25, w * 0.25]) {
    const light = box(0.04, 0.003, 0.04, 0xfef9c3, { emissive: 0xfef3c7, emissiveIntensity: 0.6 })
    light.position.set(x, -h / 2 - 0.003, d * 0.22)
    g.add(light)
  }
  return g
}

// --- Vajilla chica: cubiertos, cuchillos, tenedores ---
function cutleryTrayGroup(w, h, d) {
  const g = new THREE.Group()
  g.add(box(w * 0.98, h * 0.5, d * 0.98, 0xe7dfc9, { roughness: 0.7 }))
  const items = [-0.3, -0.1, 0.1, 0.3]
  items.forEach((f, i) => {
    const len = d * 0.75
    const utensil = box(0.014, h * 0.3, len, METAL, { roughness: 0.25, metalness: 0.75 })
    utensil.position.set(f * w, h * 0.4, 0)
    utensil.rotation.y = i % 2 === 0 ? 0.04 : -0.04
    g.add(utensil)
  })
  return g
}

function knifeShape(len, width) {
  const g = new THREE.Group()
  const blade = box(width, 0.005, len * 0.62, METAL, { roughness: 0.2, metalness: 0.8 })
  blade.position.z = len * 0.19
  g.add(blade)
  const handle = box(width * 0.75, 0.012, len * 0.38, BODY_DARK, { roughness: 0.6 })
  handle.position.z = -len * 0.31
  g.add(handle)
  return g
}

function knivesGroup(w, h, d) {
  const g = new THREE.Group()
  const len = Math.min(d * 0.92, w * 0.9)
  for (let i = 0; i < 3; i++) {
    const k = knifeShape(len, 0.018)
    k.position.set((i - 1) * (w * 0.3), 0, 0)
    k.rotation.y = (i - 1) * 0.06
    g.add(k)
  }
  return g
}

function forkShape(len, width) {
  const g = new THREE.Group()
  const shaft = box(width, 0.006, len * 0.65, METAL, { roughness: 0.2, metalness: 0.8 })
  shaft.position.z = -len * 0.05
  g.add(shaft)
  for (let i = -1; i <= 1; i++) {
    const tine = box(width * 0.22, 0.006, len * 0.3, METAL, { roughness: 0.2, metalness: 0.8 })
    tine.position.set(i * width * 0.32, 0, len * 0.42)
    g.add(tine)
  }
  return g
}

function forksGroup(w, h, d) {
  const g = new THREE.Group()
  const len = Math.min(d * 0.92, w * 0.9)
  for (let i = 0; i < 3; i++) {
    const f = forkShape(len, 0.02)
    f.position.set((i - 1) * (w * 0.3), 0, 0)
    f.rotation.y = (i - 1) * 0.06
    g.add(f)
  }
  return g
}

// --- Platos: pila de discos ---
function platesGroup(w, h, d) {
  const g = new THREE.Group()
  const n = 5
  const r = Math.min(w, d) * 0.46
  const plateH = h / n
  for (let i = 0; i < n; i++) {
    const p = cyl(r, r * 0.94, plateH * 0.6, i === n - 1 ? CERAMIC : 0xf1f5f9, 28, { roughness: 0.35 })
    p.position.y = -h / 2 + plateH * (i + 0.5)
    g.add(p)
  }
  const badge = kubappBadge(w, d)
  if (badge) {
    badge.rotation.x = -Math.PI / 2
    badge.position.set(0, -h / 2 + plateH * n + 0.002, 0)
    g.add(badge)
  }
  return g
}

// --- Vasos / copas: formas torneadas con cilindros ---
function glassesGroup(w, h, d, { stemmed = false } = {}) {
  const g = new THREE.Group()
  const glassMat = { transparent: true, opacity: 0.45, roughness: 0.05, metalness: 0.1 }
  const spacing = w * 0.4
  for (let i = 0; i < 2; i++) {
    const x = (i - 0.5) * spacing
    if (stemmed) {
      const base = cyl(w * 0.22, w * 0.24, h * 0.04, 0xdbeafe, 24, glassMat)
      base.position.set(x, -h / 2 + h * 0.02, 0)
      g.add(base)
      const stem = cyl(w * 0.03, w * 0.03, h * 0.4, 0xdbeafe, 12, glassMat)
      stem.position.set(x, -h / 2 + h * 0.24, 0)
      g.add(stem)
      const bowl = cyl(w * 0.34, w * 0.14, h * 0.5, 0xbfdbfe, 24, glassMat)
      bowl.position.set(x, -h / 2 + h * 0.7, 0)
      g.add(bowl)
    } else {
      const cup = cyl(w * 0.4, w * 0.32, h * 0.9, 0xdbeafe, 20, glassMat)
      cup.position.set(x, 0, 0)
      g.add(cup)
    }
  }
  return g
}

// --- Ambientación: cama, sofá, sillón, silla y televisor (formas simples) ---
const FABRIC = 0xd6d0c4
const FABRIC_DARK = 0x8c8577
const WOOD = 0x9c7650

function bedGroup(w, h, d) {
  const g = new THREE.Group()
  const base = box(w, h * 0.45, d, WOOD)
  base.position.y = -h / 2 + h * 0.225
  g.add(base)
  const mattress = box(w * 0.97, h * 0.45, d * 0.97, 0xf4f4f2)
  mattress.position.set(0, -h / 2 + h * 0.67, 0.005)
  g.add(mattress)
  const head = box(w, h * 1.6, 0.06, WOOD)
  head.position.set(0, -h / 2 + h * 0.8, -d / 2 + 0.03)
  g.add(head)
  const pillows = Math.max(1, Math.round(w / 0.7))
  for (let i = 0; i < pillows; i++) {
    const p = box(w / pillows - 0.08, 0.12, 0.38, 0xffffff)
    p.position.set(-w / 2 + (i + 0.5) * (w / pillows), -h / 2 + h * 0.9 + 0.06, -d / 2 + 0.3)
    g.add(p)
  }
  const blanket = box(w * 0.98, 0.03, d * 0.55, FABRIC_DARK)
  blanket.position.set(0, -h / 2 + h * 0.9 + 0.015, d * 0.2)
  g.add(blanket)
  return g
}

function sofaGroup(w, h, d, { arms = true } = {}) {
  const g = new THREE.Group()
  const armW = arms ? Math.min(0.18, w * 0.12) : 0
  const seat = box(w - 2 * armW, h * 0.25, d * 0.8, FABRIC)
  seat.position.set(0, -h / 2 + h * 0.32, d * 0.1)
  g.add(seat)
  const base = box(w, h * 0.2, d, FABRIC_DARK)
  base.position.set(0, -h / 2 + h * 0.1, 0)
  g.add(base)
  const back = box(w, h * 0.55, d * 0.22, FABRIC)
  back.position.set(0, -h / 2 + h * 0.7, -d / 2 + d * 0.11)
  g.add(back)
  if (arms) {
    for (const s of [-1, 1]) {
      const arm = box(armW, h * 0.6, d, FABRIC)
      arm.position.set(s * (w / 2 - armW / 2), -h / 2 + h * 0.3, 0)
      g.add(arm)
    }
  }
  return g
}

function chairGroup(w, h, d) {
  const g = new THREE.Group()
  const seatY = -h / 2 + h * 0.5
  const seat = box(w, 0.04, d * 0.9, WOOD)
  seat.position.set(0, seatY, d * 0.05)
  g.add(seat)
  const back = box(w, h * 0.45, 0.03, WOOD)
  back.position.set(0, seatY + h * 0.24, -d / 2 + 0.015)
  g.add(back)
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = box(0.03, h * 0.5, 0.03, WOOD)
    leg.position.set(x * (w / 2 - 0.03), -h / 2 + h * 0.25, z * (d / 2 - 0.04))
    g.add(leg)
  }
  return g
}

function tvGroup(w, h, d) {
  const g = new THREE.Group()
  const screen = box(w, h * 0.92, Math.min(d, 0.04), 0x111111)
  screen.position.set(0, h * 0.04, 0)
  g.add(screen)
  const glass = box(w * 0.97, h * 0.86, 0.002, 0x1f2937)
  glass.position.set(0, h * 0.05, Math.min(d, 0.04) / 2 + 0.001)
  g.add(glass)
  const foot = box(w * 0.3, 0.02, d, 0x222222)
  foot.position.set(0, -h / 2 + 0.01, 0)
  g.add(foot)
  return g
}

const BUILDERS = {
  cama_1_plaza: (w, h, d) => bedGroup(w, h, d),
  cama_2_plazas: (w, h, d) => bedGroup(w, h, d),
  cama_queen: (w, h, d) => bedGroup(w, h, d),
  cama_king: (w, h, d) => bedGroup(w, h, d),
  sofa_3: (w, h, d) => sofaGroup(w, h, d),
  sofa_2: (w, h, d) => sofaGroup(w, h, d),
  sillon: (w, h, d) => sofaGroup(w, h, d),
  silla: (w, h, d) => chairGroup(w, h, d),
  tv: (w, h, d) => tvGroup(w, h, d),
  heladera: (w, h, d) => fridgeGroup(w, h, d, { doors: 1, tint: BODY, freezerSeam: true }),
  refrigerador: (w, h, d) => fridgeGroup(w, h, d, { doors: 1, tint: BODY }),
  freezer: (w, h, d) => fridgeGroup(w, h, d, { doors: 1, tint: 0xdbeafe }),
  cocina: (w, h, d) => stoveGroup(w, h, d),
  anafe: (w, h, d) => cooktopGroup(w, h, d),
  campana: (w, h, d) => hoodGroup(w, h, d),
  horno_electrico: (w, h, d) => ovenGroup(w, h, d, { windowRatio: 0.68, controls: 'knobs' }),
  microondas: (w, h, d) => ovenGroup(w, h, d, { windowRatio: 0.6, controls: 'panel' }),
  horno_digital: (w, h, d) => ovenGroup(w, h, d, { windowRatio: 0.72, controls: 'digital' }),
  cubiertos: (w, h, d) => cutleryTrayGroup(w, h, d),
  cuchillos: (w, h, d) => knivesGroup(w, h, d),
  tenedores: (w, h, d) => forksGroup(w, h, d),
  platos: (w, h, d) => platesGroup(w, h, d),
  vasos: (w, h, d) => glassesGroup(w, h, d, { stemmed: false }),
  copas: (w, h, d) => glassesGroup(w, h, d, { stemmed: true })
}

// w,h,d en metros. Devuelve un THREE.Group centrado en el origen (igual que la
// caja invisible de selección que lo contiene) con la silueta 3D real del
// accesorio; cada forma agrega su propia chapa de marca chica donde corresponde.
export function buildAccessoryDetail(id, w, h, d) {
  const builder = BUILDERS[id]
  return builder ? builder(w, h, d) : null
}
