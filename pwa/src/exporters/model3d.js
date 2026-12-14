// Exportar el modelo 3D (Interfaz Pro → EXPORTAR → STEP / 3MF / STL), en mm y con
// Z hacia arriba, una malla por pieza (con el nombre del mueble y de la pieza).
//  - STEP (AP214): un sólido facetado (FACETED_BREP) por pieza: lo abren Fusion,
//    SolidWorks, FreeCAD, Onshape y los programas de CNC.
//  - 3MF: un objeto por pieza con su color; impresión 3D y slicers.
//  - STL (binario): la forma de todo junto, sin colores ni nombres.
// Entrada: los grupos de groupsFromViewer (ColladaExporter.js): [{ name, meshes: [{ name, mesh }] }].
import { worldTriangles } from './ColladaExporter.js'
import { zipSync, strToU8 } from 'three/examples/jsm/libs/fflate.module.js'

const MM = 1000

function meshColor(mesh) {
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
  return mat?.color ? `#${mat.color.getHexString().toUpperCase()}` : '#CCCCCC'
}

// Piezas a exportar: { name, color, tris: Float32Array (mm, Z arriba) }. Sin marcas visuales.
export function collectParts(groups) {
  const parts = []
  for (const g of groups) {
    for (const { name, mesh } of g.meshes) {
      if (mesh.userData?.decal || !mesh.geometry?.attributes?.position) continue
      mesh.updateWorldMatrix(true, false)
      const t = worldTriangles(mesh)
      if (!t.length) continue
      for (let i = 0; i < t.length; i++) t[i] *= MM
      parts.push({ name: `${g.name} - ${name}`, color: meshColor(mesh), tris: t })
    }
  }
  return parts
}

// Vértices compartidos (los triángulos de three vienen sueltos): -> { verts: [[x,y,z]], faces: [[a,b,c]] }
export function indexed(tris) {
  const map = new Map(), verts = [], faces = []
  const key = (x, y, z) => `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`
  for (let i = 0; i < tris.length; i += 9) {
    const f = []
    for (let k = 0; k < 3; k++) {
      const x = tris[i + k * 3], y = tris[i + k * 3 + 1], z = tris[i + k * 3 + 2]
      const kk = key(x, y, z)
      let id = map.get(kk)
      if (id === undefined) { id = verts.length; map.set(kk, id); verts.push([x, y, z]) }
      f.push(id)
    }
    if (f[0] !== f[1] && f[1] !== f[2] && f[0] !== f[2]) faces.push(f) // descarta triángulos degenerados
  }
  return { verts, faces }
}

const n4 = (v) => (Math.abs(v) < 1e-9 ? 0 : Math.round(v * 1e4) / 1e4)

// ---------------------------------------------------------------- STL binario
export function buildSTL(parts) {
  const count = parts.reduce((t, p) => t + p.tris.length / 9, 0)
  const buf = new ArrayBuffer(84 + count * 50)
  const dv = new DataView(buf)
  const head = 'Kubiox STL (mm)'
  for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i))
  dv.setUint32(80, count, true)
  let o = 84
  for (const p of parts) {
    const t = p.tris
    for (let i = 0; i < t.length; i += 9) {
      const ux = t[i + 3] - t[i], uy = t[i + 4] - t[i + 1], uz = t[i + 5] - t[i + 2]
      const vx = t[i + 6] - t[i], vy = t[i + 7] - t[i + 1], vz = t[i + 8] - t[i + 2]
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      const l = Math.hypot(nx, ny, nz) || 1
      nx /= l; ny /= l; nz /= l
      for (const v of [nx, ny, nz]) { dv.setFloat32(o, v, true); o += 4 }
      for (let k = 0; k < 9; k++) { dv.setFloat32(o, t[i + k], true); o += 4 }
      dv.setUint16(o, 0, true); o += 2
    }
  }
  return new Uint8Array(buf)
}

// ---------------------------------------------------------------- 3MF
const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export function build3MF(parts, { title = 'Kubiox' } = {}) {
  const colors = [...new Set(parts.map((p) => p.color))]
  const objects = [], items = []
  parts.forEach((p, i) => {
    const { verts, faces } = indexed(p.tris)
    if (!faces.length) return
    const id = i + 2
    const vx = verts.map(([x, y, z]) => `<vertex x="${n4(x)}" y="${n4(y)}" z="${n4(z)}"/>`).join('')
    const tr = faces.map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join('')
    objects.push(`<object id="${id}" type="model" name="${xmlEsc(p.name)}" pid="1" pindex="${colors.indexOf(p.color)}"><mesh><vertices>${vx}</vertices><triangles>${tr}</triangles></mesh></object>`)
    items.push(`<item objectid="${id}"/>`)
  })
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="es-PY" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<metadata name="Title">${xmlEsc(title)}</metadata>
<metadata name="Application">Kubiox</metadata>
<resources><basematerials id="1">${colors.map((c) => `<base name="${c}" displaycolor="${c}"/>`).join('')}</basematerials>
${objects.join('\n')}
</resources>
<build>${items.join('')}</build>
</model>`
  const types = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`
  const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`
  return zipSync({ '[Content_Types].xml': strToU8(types), '_rels/.rels': strToU8(rels), '3D/3dmodel.model': strToU8(model) })
}

// ---------------------------------------------------------------- STEP (AP214, sólidos facetados)
const stepStr = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "''").replace(/[^\x20-\x7e]/g, (c) => ({ á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ñ: 'n', Á: 'A', É: 'E', Í: 'I', Ó: 'O', Ú: 'U', Ñ: 'N', '×': 'x', '°': 'o' }[c] || '_'))}'`
const stepNum = (v) => {
  const r = n4(v)
  return Number.isInteger(r) ? `${r}.` : String(r)
}
export function buildSTEP(parts, { title = 'Kubiox', now = new Date() } = {}) {
  const L = []
  let id = 0
  const add = (s) => { L.push(`#${++id}=${s};`); return `#${id}` }
  const ctx = add("APPLICATION_CONTEXT('core data for automotive mechanical design processes')")
  add(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${ctx})`)
  const pctx = add(`PRODUCT_CONTEXT('',${ctx},'mechanical')`)
  const pdctx = add(`PRODUCT_DEFINITION_CONTEXT('part definition',${ctx},'design')`)
  const product = add(`PRODUCT(${stepStr(title)},${stepStr(title)},'',(${pctx}))`)
  add(`PRODUCT_RELATED_PRODUCT_CATEGORY('part','',(${product}))`)
  const pdf = add(`PRODUCT_DEFINITION_FORMATION('','',${product})`)
  const pd = add(`PRODUCT_DEFINITION('design','',${pdf},${pdctx})`)
  const pds = add(`PRODUCT_DEFINITION_SHAPE('','',${pd})`)
  const lenU = add('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))')
  const angU = add('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))')
  const solU = add('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())')
  const unc = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-03),${lenU},'distance_accuracy_value','')`)
  const geo = add(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${unc}))GLOBAL_UNIT_ASSIGNED_CONTEXT((${lenU},${angU},${solU}))REPRESENTATION_CONTEXT('Context3D','3D'))`)
  const origin = add("CARTESIAN_POINT('',(0.,0.,0.))")
  const dz = add("DIRECTION('',(0.,0.,1.))")
  const dx = add("DIRECTION('',(1.,0.,0.))")
  const axis = add(`AXIS2_PLACEMENT_3D('',${origin},${dz},${dx})`)
  const breps = []
  for (const p of parts) {
    const { verts, faces } = indexed(p.tris)
    if (faces.length < 4) continue
    const pts = verts.map(([x, y, z]) => add(`CARTESIAN_POINT('',(${stepNum(x)},${stepNum(y)},${stepNum(z)}))`))
    // Cada triángulo es una cara plana: FACE_SURFACE sobre su PLANE (normal hacia
    // afuera), con el borde como POLY_LOOP. Así lo leen OpenCASCADE (FreeCAD) y el resto.
    const dirs = new Map()
    const dir = (v) => {
      const k = v.map(n4).join(',')
      if (!dirs.has(k)) dirs.set(k, add(`DIRECTION('',(${v.map(stepNum).join(',')}))`))
      return dirs.get(k)
    }
    const fs = []
    for (const [a, b, c] of faces) {
      const A = verts[a], B = verts[b], C = verts[c]
      const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]]
      const nrm = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
      const nl = Math.hypot(...nrm), ul = Math.hypot(...u)
      if (nl < 1e-9 || ul < 1e-9) continue
      const N = nrm.map((x) => x / nl), R = u.map((x) => x / ul)
      const plane = add(`PLANE('',${add(`AXIS2_PLACEMENT_3D('',${pts[a]},${dir(N)},${dir(R)})`)})`)
      const loop = add(`POLY_LOOP('',(${pts[a]},${pts[b]},${pts[c]}))`)
      const bound = add(`FACE_OUTER_BOUND('',${loop},.T.)`)
      fs.push(add(`FACE_SURFACE('',(${bound}),${plane},.T.)`))
    }
    if (fs.length < 4) continue
    const shell = add(`CLOSED_SHELL('',(${fs.join(',')}))`)
    breps.push(add(`FACETED_BREP(${stepStr(p.name)},${shell})`))
  }
  const rep = add(`FACETED_BREP_SHAPE_REPRESENTATION(${stepStr(title)},(${[axis, ...breps].join(',')}),${geo})`)
  add(`SHAPE_DEFINITION_REPRESENTATION(${pds},${rep})`)
  const stamp = now.toISOString().slice(0, 19)
  return `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('Kubiox - modelo 3D'),'2;1');
FILE_NAME(${stepStr(title + '.step')},'${stamp}',('Kubiox'),('Kubiox'),'Kubiox','Kubiox','');
FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));
ENDSEC;
DATA;
${L.join('\n')}
ENDSEC;
END-ISO-10303-21;
`
}
