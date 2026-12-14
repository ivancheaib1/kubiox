// Exportar para SketchUp: Collada (.dae), que SketchUp abre en todas sus versiones
// de escritorio (Archivo → Importar). Cada mueble sale como un grupo y cada pieza
// como un nodo con su nombre y su color, en metros y con Z hacia arriba (como
// SketchUp). La geometría va en coordenadas mundo (posición real del diseño).
import * as THREE from 'three'

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const idSafe = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '_')
const num = (v) => (Math.abs(v) < 1e-9 ? '0' : String(Math.round(v * 1e6) / 1e6))

function meshColor(mesh) {
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
  return mat?.color ? `#${mat.color.getHexString()}` : '#cccccc'
}

// Triángulos de un mesh en coordenadas mundo, pasados a Z arriba: (x, y, z) → (x, -z, y).
export function worldTriangles(mesh) {
  const geo = mesh.geometry
  const pos = geo.attributes.position
  const index = geo.index
  const count = index ? index.count : pos.count
  const out = new Float32Array(count * 3)
  const v = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld)
    out[i * 3] = v.x
    out[i * 3 + 1] = -v.z
    out[i * 3 + 2] = v.y
  }
  return out
}

// groups: [{ name, meshes: [{ name, mesh }] }]  → texto .dae
export function buildCollada(groups, { title = 'Kubiox' } = {}) {
  const colors = new Map() // hex → id de material
  const geometries = []
  const nodes = []
  let g = 0
  for (const group of groups) {
    const children = []
    for (const { name, mesh } of group.meshes) {
      if (!mesh?.geometry?.attributes?.position) continue
      mesh.updateWorldMatrix(true, false)
      const tri = worldTriangles(mesh)
      if (!tri.length) continue
      const hex = meshColor(mesh)
      if (!colors.has(hex)) colors.set(hex, `mat${colors.size}`)
      const matId = colors.get(hex)
      const gid = `geo${g++}`
      const n = tri.length / 3
      const p = Array.from({ length: n }, (_, i) => i).join(' ')
      geometries.push(`    <geometry id="${gid}" name="${esc(name)}"><mesh>
      <source id="${gid}-pos"><float_array id="${gid}-arr" count="${tri.length}">${Array.from(tri, num).join(' ')}</float_array>
        <technique_common><accessor source="#${gid}-arr" count="${n}" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>
      <vertices id="${gid}-vtx"><input semantic="POSITION" source="#${gid}-pos"/></vertices>
      <triangles material="${matId}" count="${n / 3}"><input semantic="VERTEX" source="#${gid}-vtx" offset="0"/><p>${p}</p></triangles>
    </mesh></geometry>`)
      children.push(`        <node id="${gid}-node" name="${esc(name)}"><instance_geometry url="#${gid}"><bind_material><technique_common><instance_material symbol="${matId}" target="#${matId}"/></technique_common></bind_material></instance_geometry></node>`)
    }
    if (children.length) nodes.push(`      <node id="grp${nodes.length}-${idSafe(group.name).slice(0, 40)}" name="${esc(group.name)}">\n${children.join('\n')}\n      </node>`)
  }
  const effects = [...colors].map(([hex, id]) => {
    const c = new THREE.Color(hex)
    return `    <effect id="${id}-fx"><profile_COMMON><technique sid="common"><lambert><diffuse><color>${num(c.r)} ${num(c.g)} ${num(c.b)} 1</color></diffuse></lambert></technique></profile_COMMON></effect>`
  })
  const materials = [...colors].map(([hex, id]) => `    <material id="${id}" name="${hex.slice(1)}"><instance_effect url="#${id}-fx"/></material>`)
  return `<?xml version="1.0" encoding="utf-8"?>
<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">
  <asset>
    <contributor><authoring_tool>Kubiox</authoring_tool></contributor>
    <title>${esc(title)}</title>
    <created>${new Date().toISOString()}</created>
    <unit name="meter" meter="1"/>
    <up_axis>Z_UP</up_axis>
  </asset>
  <library_effects>
${effects.join('\n')}
  </library_effects>
  <library_materials>
${materials.join('\n')}
  </library_materials>
  <library_geometries>
${geometries.join('\n')}
  </library_geometries>
  <library_visual_scenes>
    <visual_scene id="scene" name="${esc(title)}">
${nodes.join('\n')}
    </visual_scene>
  </library_visual_scenes>
  <scene><instance_visual_scene url="#scene"/></scene>
</COLLADA>
`
}

// Arma los grupos desde los objetos del visor (ver ThreeViewer → exportGroups()).
// Solo mallas visibles y opacas (deja afuera cajas guía, etiquetas y líneas).
export function groupsFromViewer(exp, project) {
  // Las cajas guía de los accesorios son casi invisibles (opacidad < 0,2); el vidrio sí sale.
  const isSolid = (o) => o.isMesh && o.visible && !o.isLineSegments &&
    ((Array.isArray(o.material) ? o.material[0] : o.material)?.opacity ?? 1) >= 0.2
  const out = []
  for (const modGroup of exp.modules?.children || []) {
    const mod = project.modules.find((m) => m.id === modGroup.userData.moduleId)
    if (!mod || mod.isWall) continue
    const meshes = []
    modGroup.traverse((o) => { if (isSolid(o)) meshes.push({ name: o.userData.pieceName || o.parent?.userData?.pieceName || 'Pieza', mesh: o }) })
    out.push({ name: mod.name, meshes })
  }
  const loose = []
  for (const o of exp.detached?.children || []) {
    if (!isSolid(o)) continue
    const p = project.detachedPieces.find((d) => d.id === o.userData.detachedPieceId)
    loose.push({ name: p?.name || 'Pieza suelta', mesh: o })
  }
  if (loose.length) out.push({ name: 'Piezas sueltas', meshes: loose })
  const deco = []
  for (const box of exp.accessories?.children || []) {
    const acc = project.accessories.find((a) => a.id === box.userData.accessoryId)
    box.traverse((o) => { if (o !== box && isSolid(o)) deco.push({ name: acc?.name || 'Objeto', mesh: o }) })
  }
  if (deco.length) out.push({ name: 'Decoración', meshes: deco })
  return out
}
