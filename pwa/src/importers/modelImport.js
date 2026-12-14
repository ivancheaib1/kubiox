// Importar modelos 3D de SketchUp / 3D Warehouse / otros programas.
//
// .skp (SketchUp 4 a 2026) se abre directo con openskp (MIT, el mismo lector que
// usa IngeTrazo): se pasa a GLB y entra como cualquier glTF. También .dae
// (Collada), .obj, .glb/.gltf y .stl.
//
// Dos usos:
//  - Piezas para cortar: cada placa del modelo (un sólido con forma de caja y una
//    medida fina) pasa a ser una pieza suelta con sus medidas → lista de cortes,
//    plano de corte y presupuesto. Funciona aunque las placas no estén agrupadas:
//    se separan por sólidos conectados.
//  - Decoración: el modelo tal cual (anafe, pileta, heladera, silla…) como objeto
//    del ambiente, sin despiece.
import * as THREE from 'three'

export const MODEL_EXTENSIONS = ['skp', 'dae', 'obj', 'glb', 'gltf', 'stl']

// Unidades en las que puede venir un .obj/.stl (no traen unidad): factor a metros.
export const UNIT_TO_M = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254, ft: 0.3048 }
export const UNIT_LABELS = { mm: 'Milímetros', cm: 'Centímetros', m: 'Metros', in: 'Pulgadas', ft: 'Pies' }

export const extOf = (name) => (name.split('.').pop() || '').toLowerCase()

// .dae y .glb/.gltf traen la unidad (el lector ya las pasa a metros); .obj y .stl
// no: se adivina por el tamaño (un mueble mide entre ~0,2 y ~6 m).
export function guessUnit(maxDimRaw) {
  if (!(maxDimRaw > 0)) return 'mm'
  if (maxDimRaw <= 8) return 'm'
  if (maxDimRaw <= 300) return 'in' // SketchUp exporta en pulgadas por defecto
  if (maxDimRaw <= 800) return 'cm'
  return 'mm'
}

// Lee el archivo y devuelve { object, unitsKnown }. object en metros si unitsKnown.
export async function parseModelFile(file) {
  const ext = extOf(file.name)
  if (ext === 'skp') {
    // openskp: escena de SketchUp (pulgadas, Z arriba) → GLB en metros, Y arriba.
    const { buildScene, toGLB } = await import('openskp')
    let glb
    try {
      glb = toGLB(buildScene(new Uint8Array(await file.arrayBuffer())))
    } catch (e) {
      throw new Error(`No se pudo leer el .skp (${e.message || e}). Probá exportarlo a .dae desde SketchUp.`)
    }
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
    const buf = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength)
    const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf, '', res, rej))
    return { object: gltf.scene, unitsKnown: true }
  }
  if (ext === 'dae') {
    const { ColladaLoader } = await import('three/examples/jsm/loaders/ColladaLoader.js')
    const collada = new ColladaLoader().parse(await file.text(), '')
    return { object: collada.scene, unitsKnown: true }
  }
  if (ext === 'glb' || ext === 'gltf') {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
    const data = ext === 'glb' ? await file.arrayBuffer() : await file.text()
    const gltf = await new Promise((res, rej) => new GLTFLoader().parse(data, '', res, rej))
    return { object: gltf.scene, unitsKnown: true }
  }
  if (ext === 'obj') {
    const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js')
    return { object: new OBJLoader().parse(await file.text()), unitsKnown: false }
  }
  if (ext === 'stl') {
    const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js')
    const geo = new STLLoader().parse(await file.arrayBuffer())
    return { object: new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xcccccc })), unitsKnown: false }
  }
  throw new Error(`Formato no soportado (.${ext}). Usá .skp, .dae, .obj, .glb o .stl.`)
}

// Envuelve el objeto en un grupo con la escala a metros y lo apoya en el piso
// con la esquina mínima en el origen. Devuelve { root, sizeMm: {w,h,d} }.
export function normalizeObject(object, scaleToM = 1) {
  const root = new THREE.Group()
  root.add(object)
  object.scale.multiplyScalar(scaleToM)
  root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(root)
  root.position.copy(box.min).multiplyScalar(-1)
  root.updateMatrixWorld(true)
  const size = box.getSize(new THREE.Vector3())
  return { root, sizeMm: { w: round1(size.x * 1000), h: round1(size.y * 1000), d: round1(size.z * 1000) } }
}

export function rawMaxDim(object) {
  object.updateMatrixWorld(true)
  const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3())
  return Math.max(size.x, size.y, size.z)
}

const round1 = (v) => Math.round(v * 10) / 10

// --- Separación en sólidos conectados -----------------------------------------
// Une vértices por posición (las caras de SketchUp no comparten índices) y junta
// triángulos que se tocan. Devuelve, por sólido, la lista de triángulos.
export function connectedComponents(geometry) {
  const pos = geometry.attributes.position
  const index = geometry.index
  const triCount = index ? index.count / 3 : pos.count / 3
  const vi = (t, k) => (index ? index.getX(t * 3 + k) : t * 3 + k)

  geometry.computeBoundingBox()
  const diag = geometry.boundingBox.getSize(new THREE.Vector3()).length() || 1
  const q = diag * 1e-6
  const weld = new Map()
  const vId = new Int32Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) / q)}|${Math.round(pos.getY(i) / q)}|${Math.round(pos.getZ(i) / q)}`
    let id = weld.get(key)
    if (id === undefined) { id = weld.size; weld.set(key, id) }
    vId[i] = id
  }
  const parent = new Int32Array(weld.size).map((_, i) => i)
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x] } return x }
  const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[a] = b }
  for (let t = 0; t < triCount; t++) {
    const a = vId[vi(t, 0)], b = vId[vi(t, 1)], c = vId[vi(t, 2)]
    union(a, b); union(b, c)
  }
  const comps = new Map()
  for (let t = 0; t < triCount; t++) {
    const r = find(vId[vi(t, 0)])
    if (!comps.has(r)) comps.set(r, [])
    comps.get(r).push(t)
  }
  return [...comps.values()]
}

// Caja local (en el marco del mesh) y área de las caras de un sólido.
function componentStats(geometry, tris) {
  const pos = geometry.attributes.position
  const index = geometry.index
  const vi = (t, k) => (index ? index.getX(t * 3 + k) : t * 3 + k)
  const box = new THREE.Box3()
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3()
  const tri = new THREE.Triangle()
  let area = 0, aligned = 0
  for (const t of tris) {
    a.fromBufferAttribute(pos, vi(t, 0)); b.fromBufferAttribute(pos, vi(t, 1)); c.fromBufferAttribute(pos, vi(t, 2))
    box.expandByPoint(a); box.expandByPoint(b); box.expandByPoint(c)
    tri.set(a, b, c)
    const ta = tri.getArea()
    area += ta
    tri.getNormal(n)
    if (Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)) > 0.985) aligned += ta
  }
  return { box, area, alignedRatio: area > 0 ? aligned / area : 0 }
}

// ¿Es una placa? (medidas en mm del sólido en su propio marco)
//  - una medida fina (2,5 a 60 mm) y las otras dos al menos 40 mm,
//  - forma de caja: el área de sus caras parecida a la de la caja que lo envuelve
//    (descarta cilindros, tiradores, patas torneadas, figuras),
//  - caras planas y derechas (casi todo el área con la normal sobre un eje):
//    descarta pedazos de mallas escaneadas u orgánicas (sillones, almohadones).
export function classifyBoard(sizesMm, areaMm2, alignedRatio = 1) {
  const [t, a, b] = [...sizesMm].sort((x, y) => x - y)
  if (t < 2.5 || t > 60 || a < 40 || b < 40) return false
  if (alignedRatio < 0.9) return false
  const boxArea = 2 * (t * a + a * b + b * t)
  const ratio = areaMm2 / boxArea
  return ratio > 0.75 && ratio < 1.4
}

// Una placa de SketchUp tiene 12 triángulos (unos cientos con ranuras, agujeros
// o cantos redondeados); miles son una malla escaneada u orgánica.
const MAX_BOARD_TRIS = 2000

const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]

// Recorre el modelo ya normalizado (metros, apoyado en el origen) y separa las
// placas. -> { boards: [{ name, sizes:{sx,sy,sz}, dims:[a,b,t], center:{x,y,z}, rotY }], others: [{ mesh, tris }] }
export function extractBoards(root) {
  root.updateMatrixWorld(true)
  const boards = []
  const others = []
  root.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return
    const m = mesh.matrixWorld
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3()
    m.decompose(pos, quat, scl)
    const absScale = new THREE.Vector3(Math.abs(scl.x), Math.abs(scl.y), Math.abs(scl.z))
    // Dirección mundo de cada eje local (para saber si el sólido está "derecho").
    const dirs = AXES.map((v) => v.clone().applyQuaternion(quat))
    const name = nodeName(mesh)
    for (const tris of connectedComponents(mesh.geometry)) {
      const { box, area, alignedRatio } = componentStats(mesh.geometry, tris)
      const local = box.getSize(new THREE.Vector3())
      const s = [local.x * absScale.x, local.y * absScale.y, local.z * absScale.z].map((v) => v * 1000)
      // área en mm²: aproximación con la escala media (suficiente para clasificar)
      const meanScale = (absScale.x + absScale.y + absScale.z) / 3
      const areaMm2 = area * meanScale * meanScale * 1e6
      if (tris.length > MAX_BOARD_TRIS || !classifyBoard(s, areaMm2, alignedRatio)) { others.push({ mesh, tris }); continue }
      const center = box.getCenter(new THREE.Vector3()).applyMatrix4(m).multiplyScalar(1000)
      // Eje local que apunta hacia arriba (Y mundo): el resto es un giro en planta.
      const up = dirs.findIndex((d) => Math.abs(d.y) > 0.999)
      let sizes, rotY = 0
      if (up >= 0) {
        const [i, j] = [0, 1, 2].filter((k) => k !== up)
        const di = dirs[i]
        rotY = Math.atan2(-di.z, di.x) * 180 / Math.PI
        sizes = { sx: s[i], sy: s[up], sz: s[j] }
      } else {
        // Inclinada: se ubica con su caja envolvente (las medidas de corte salen igual de su caja propia).
        const wb = box.clone().applyMatrix4(m).getSize(new THREE.Vector3()).multiplyScalar(1000)
        sizes = { sx: wb.x, sy: wb.y, sz: wb.z }
      }
      const sorted = [...s].sort((x, y) => y - x)
      boards.push({
        name: name || `Pieza ${boards.length + 1}`,
        sizes: { sx: round1(sizes.sx), sy: round1(sizes.sy), sz: round1(sizes.sz) },
        dims: [round1(sorted[0]), round1(sorted[1]), round1(sorted[2])],
        center: { x: round1(center.x), y: round1(center.y), z: round1(center.z) },
        rotY: Math.round(rotY * 100) / 100
      })
    }
  })
  // Nombres repetidos ("Lateral", "Lateral"…): se numeran para distinguirlos.
  const count = {}
  for (const b of boards) count[b.name] = (count[b.name] || 0) + 1
  const seen = {}
  for (const b of boards) if (count[b.name] > 1) b.name = `${b.name} ${(seen[b.name] = (seen[b.name] || 0) + 1)}`
  return { boards, others }
}

// Nombre útil del nodo: el del grupo/componente de SketchUp (el mesh suele llamarse
// como la geometría, ej. "ID123", "mesh0").
function nodeName(obj) {
  for (let o = obj; o; o = o.parent) {
    const n = (o.name || '').trim()
    if (n && !/^(ID\d+|mesh\d*|node\d*|group\d*|instance|Scene|SketchUp|Model|default)$/i.test(n) && !/^[0-9a-f-]{16,}$/i.test(n)) {
      return n.replace(/[_#]+/g, ' ').replace(/\s+\d+$/, '').trim()
    }
  }
  return ''
}

// Grupo con lo que no son placas (tiradores, patas, figuras), en coordenadas del
// modelo normalizado, para importarlo como decoración junto a las piezas.
export function buildOthersObject(others) {
  const group = new THREE.Group()
  for (const { mesh, tris } of others) {
    const src = mesh.geometry
    const pos = src.attributes.position
    const index = src.index
    const vi = (t, k) => (index ? index.getX(t * 3 + k) : t * 3 + k)
    const arr = new Float32Array(tris.length * 9)
    const v = new THREE.Vector3()
    let o = 0
    for (const t of tris) {
      for (let k = 0; k < 3; k++) {
        v.fromBufferAttribute(pos, vi(t, k)).applyMatrix4(mesh.matrixWorld)
        arr[o++] = v.x; arr[o++] = v.y; arr[o++] = v.z
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3))
    geo.computeVertexNormals()
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
    group.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: mat?.color?.getHex?.() ?? 0xb0b0b0, roughness: 0.6 })))
  }
  return group
}

// Achica el modelo antes de exportarlo: un .obj/.dae leído viene con cada
// triángulo suelto (3 vértices propios, con normales y UV aunque no tenga
// textura) y como .glb pesa varias veces más que el archivo original. Acá se
// sueldan los vértices repetidos, se quitan los datos que no se usan y se juntan
// las partes del mismo material en una sola (menos peso y menos dibujado).
// Con { flat: true } además se descartan las normales (al abrirlo se dibuja con
// caras planas): mucho más liviano, para modelos muy pesados.
// Devuelve un grupo nuevo con la geometría ya en las coordenadas de `root`.
export async function compactForExport(root, { flat = false } = {}) {
  const { mergeVertices, mergeGeometries } = await import('three/examples/jsm/utils/BufferGeometryUtils.js')
  root.updateMatrixWorld(true)
  const out = new THREE.Group()
  const buckets = new Map() // material + atributos → geometrías a unir
  root.traverse((o) => {
    if (!o.isMesh || !o.visible || !o.geometry?.attributes?.position) return
    const multi = Array.isArray(o.material)
    const textured = (multi ? o.material : [o.material]).some((m) => m?.map)
    let g = o.geometry.clone()
    g.morphAttributes = {}
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && !(k === 'normal' && !flat) && !(k === 'uv' && textured)) g.deleteAttribute(k)
    }
    if (!flat && !g.attributes.normal) g.computeVertexNormals()
    g = mergeVertices(g)
    g.applyMatrix4(o.matrixWorld)
    if (o.matrixWorld.determinant() < 0) flipWinding(g) // componente espejado
    if (multi) { out.add(new THREE.Mesh(g, o.material)); return }
    const key = `${o.material?.uuid}|${Object.keys(g.attributes).sort().join(',')}`
    if (!buckets.has(key)) buckets.set(key, { material: o.material, geos: [] })
    buckets.get(key).geos.push(g)
  })
  for (const { material, geos } of buckets.values()) {
    const g = geos.length > 1 ? (mergeGeometries(geos) || null) : geos[0]
    if (g) out.add(new THREE.Mesh(g, material))
    else for (const one of geos) out.add(new THREE.Mesh(one, material))
  }
  return out
}

function flipWinding(g) {
  const idx = g.index
  for (let i = 0; i < idx.count; i += 3) {
    const b = idx.getX(i + 1)
    idx.setX(i + 1, idx.getX(i + 2))
    idx.setX(i + 2, b)
  }
}

// Objeto → .glb (ArrayBuffer) para guardarlo en el servidor. Las texturas se
// limitan a 2048 px.
export async function toGLB(object) {
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
  return new Promise((res, rej) => new GLTFExporter().parse(object, res, rej, { binary: true, onlyVisible: true, maxTextureSize: 2048 }))
}

// .glb → objeto (para dibujarlo en el visor).
export async function fromGLB(buffer) {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buffer, '', res, rej))
  return gltf.scene
}

// Placa del catálogo con el espesor más parecido (para asignar el material a cada pieza).
export function nearestBoard(materials, thickness, preferred) {
  const pref = materials.find((m) => m.code === preferred)
  if (pref && Math.abs((pref.thickness_mm || 0) - thickness) <= 1) return pref.code
  let best = null
  for (const m of materials) {
    if (['vidrio', 'espejo'].includes(m.type)) continue
    const d = Math.abs((m.thickness_mm || 0) - thickness)
    if (!best || d < best.d) best = { code: m.code, d }
  }
  return best?.code || preferred
}
