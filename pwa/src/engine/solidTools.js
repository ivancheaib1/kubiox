// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Marco Sumari Tellez and IngeTrazo contributors.
// Copyright (C) 2026 Kubiox.
//
// Herramientas de sólidos (Solid Tools): Envoltura exterior, Unión, Restar,
// Recortar, Intersecar y Dividir. Port a JavaScript de core/solids.py de
// IngeTrazo (https://github.com/ingelibre/ingetrazo), con sus mismas reglas:
//
// * Un sólido es un volumen cerrado: cada arista entre exactamente dos caras.
// * El resultado es siempre un sólido nuevo (de forma libre, con malla).
// * Orden de elección: en Restar y Recortar el PRIMERO corta al SEGUNDO.
//   Restar: el primero desaparece. Recortar: el que corta queda. Dividir:
//   B−A, A−B y A∩B, tres sólidos. Envoltura exterior: la unión sin nada adentro
//   (se van los huecos interiores); Unión los conserva.
// * El resultado toma el color del sólido que recibe la operación.
//
// La aritmética es manifold (Apache-2.0, el núcleo de las booleanas de OpenSCAD
// y Blender), igual que en IngeTrazo, en su versión WebAssembly.
import * as THREE from 'three'
import { planeBasis, ensureCCW } from './sketchGeometry.js'
import { effectiveProfile } from './drawnSolidShape.js'

export const OUTER_SHELL = 'outer_shell'
export const UNION = 'union'
export const SUBTRACT = 'subtract'
export const TRIM = 'trim'
export const INTERSECT = 'intersect'
export const SPLIT = 'split'
export const OPS = [OUTER_SHELL, UNION, SUBTRACT, TRIM, INTERSECT, SPLIT]

export const RESULT_NAMES = {
  [OUTER_SHELL]: 'Envoltura', [UNION]: 'Unión', [SUBTRACT]: 'Diferencia',
  [TRIM]: 'Recortado', [INTERSECT]: 'Intersección', [SPLIT]: 'División'
}
export const OP_LABELS = {
  [OUTER_SHELL]: 'Envoltura exterior', [UNION]: 'Unión', [SUBTRACT]: 'Restar (el 1.º corta al 2.º)',
  [TRIM]: 'Recortar (el 1.º recorta al 2.º y queda)', [INTERSECT]: 'Intersecar', [SPLIT]: 'Dividir'
}

export class SolidError extends Error {}

// El motor (WASM) se carga aparte, en engine/manifoldLoader.js, solo al usarlo.

// --- Geometría de un sólido dibujado, en el mundo (mm) ---
// Prisma (perfil + altura) o sólido de forma libre (malla). -> { pos, tri }
export function solidWorldMesh(s) {
  if (s.mesh) {
    const o = s.plane.origin
    const th = ((s.rotationDeg || 0) * Math.PI) / 180
    const c = Math.cos(th), sn = Math.sin(th)
    const p = s.mesh.pos
    const pos = new Float32Array(p.length)
    for (let i = 0; i < p.length; i += 3) {
      // giro alrededor del eje vertical que pasa por el origen del sólido
      const x = p[i], z = p[i + 2]
      pos[i] = o[0] + x * c + z * sn
      pos[i + 1] = o[1] + p[i + 1]
      pos[i + 2] = o[2] - x * sn + z * c
    }
    return { pos, tri: Uint32Array.from(s.mesh.tri) }
  }
  const prof = ensureCCW(effectiveProfile(s))
  const shape = new THREE.Shape(prof.map(([u, v]) => new THREE.Vector2(u, v)))
  const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1, s.height || 1), bevelEnabled: false })
  const b = planeBasis(s.plane.origin, s.plane.normal, s.plane.xAxis)
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...b.xAxis), new THREE.Vector3(...b.yAxis), new THREE.Vector3(...b.normal))
  if (s.rotationDeg) m.multiply(new THREE.Matrix4().makeRotationZ((s.rotationDeg * Math.PI) / 180))
  m.setPosition(...s.plane.origin)
  geo.applyMatrix4(m)
  const out = indexedByPosition(geo.attributes.position.array, geo.index ? geo.index.array : null)
  geo.dispose()
  return out
}

// Suelda los vértices repetidos (misma posición, a 1e-4 mm): manifold necesita
// una malla con aristas compartidas para reconocer el volumen cerrado.
export function indexedByPosition(positions, index = null) {
  const map = new Map()
  const pos = []
  const n = index ? index.length : positions.length / 3
  const tri = new Uint32Array(n)
  for (let k = 0; k < n; k++) {
    const i = index ? index[k] : k
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2]
    const key = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`
    let v = map.get(key)
    if (v === undefined) { v = pos.length / 3; pos.push(x, y, z); map.set(key, v) }
    tri[k] = v
  }
  return { pos: Float32Array.from(pos), tri }
}

function toManifold(w, mesh) {
  const m = new w.Mesh({ numProp: 3, vertProperties: Float32Array.from(mesh.pos), triVerts: Uint32Array.from(mesh.tri) })
  m.merge()
  let man
  try {
    man = new w.Manifold(m)
  } catch {
    throw new SolidError('Uno de los elementos no es un sólido cerrado.')
  }
  if (man.status() !== 'NoError' || man.isEmpty()) throw new SolidError('Uno de los elementos no es un sólido cerrado.')
  return man
}

function fromManifold(man, dropVoids = false) {
  const m = man.getMesh()
  let tri = m.triVerts
  if (!tri.length) return null
  const np = m.numProp
  const pos = new Float32Array((m.vertProperties.length / np) * 3)
  for (let i = 0, j = 0; i < m.vertProperties.length; i += np, j += 3) {
    pos[j] = m.vertProperties[i]; pos[j + 1] = m.vertProperties[i + 1]; pos[j + 2] = m.vertProperties[i + 2]
  }
  if (dropVoids) {
    const keep = outerShellMask(pos, tri)
    const t = []
    for (let k = 0; k < keep.length; k++) if (keep[k]) t.push(tri[k * 3], tri[k * 3 + 1], tri[k * 3 + 2])
    tri = Uint32Array.from(t)
    if (!tri.length) return null
  }
  return compact(pos, tri)
}

// Triángulos de las cáscaras que encierran volumen desde afuera: un hueco
// interior es una cáscara conectada de volumen con signo negativo.
export function outerShellMask(pos, tri) {
  const parent = Array.from({ length: pos.length / 3 }, (_, i) => i)
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x] } return x }
  const n = tri.length / 3
  for (let k = 0; k < n; k++) {
    const ra = find(tri[k * 3]), rb = find(tri[k * 3 + 1]), rc = find(tri[k * 3 + 2])
    parent[rb] = ra
    parent[find(rc)] = ra
  }
  const vol = new Map()
  const roots = new Array(n)
  for (let k = 0; k < n; k++) {
    const a = tri[k * 3] * 3, b = tri[k * 3 + 1] * 3, c = tri[k * 3 + 2] * 3
    const v = pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) -
      pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) +
      pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])
    const r = find(tri[k * 3])
    roots[k] = r
    vol.set(r, (vol.get(r) || 0) + v)
  }
  return roots.map((r) => vol.get(r) >= 0)
}

// Saca los vértices que ya no usa ningún triángulo.
function compact(pos, tri) {
  const remap = new Int32Array(pos.length / 3).fill(-1)
  const p = []
  const t = new Uint32Array(tri.length)
  for (let k = 0; k < tri.length; k++) {
    const i = tri[k]
    if (remap[i] < 0) { remap[i] = p.length / 3; p.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) }
    t[k] = remap[i]
  }
  return { pos: Float32Array.from(p), tri: t }
}

// Corre `op` sobre las mallas (orden de elección; en Restar/Recortar la primera
// corta a la segunda). -> { removed: [índices de entrada que se van],
// results: [{ pos, tri, from: índice del que toma color }] }
export function runSolidOp(w, op, meshes) {
  if (!OPS.includes(op)) throw new Error(op)
  if (meshes.length < 2) throw new SolidError('Elegí dos sólidos (o más para Unión, Envoltura e Intersecar).')
  const mans = meshes.map((m) => toManifold(w, m))
  const all = meshes.map((_, i) => i)
  try {
    if (op === UNION || op === OUTER_SHELL) {
      const r = fromManifold(w.Manifold.union(mans), op === OUTER_SHELL)
      if (!r) throw new SolidError('El resultado quedó vacío.')
      return { removed: all, results: [{ ...r, from: 0 }] }
    }
    if (op === INTERSECT) {
      const r = fromManifold(w.Manifold.intersection(mans))
      if (!r) throw new SolidError('Los sólidos no se tocan.')
      return { removed: all, results: [{ ...r, from: 0 }] }
    }
    const [a, b] = mans
    if (a.intersect(b).isEmpty()) throw new SolidError('Los sólidos no se tocan.')
    if (op === SUBTRACT || op === TRIM) {
      const r = fromManifold(b.subtract(a))
      if (!r) throw new SolidError('El resultado quedó vacío.')
      return { removed: op === SUBTRACT ? [0, 1] : [1], results: [{ ...r, from: 1 }] }
    }
    // Dividir: B−A, A−B y A∩B.
    const made = [[fromManifold(b.subtract(a)), 1], [fromManifold(a.subtract(b)), 0], [fromManifold(a.intersect(b)), 0]]
    return { removed: [0, 1], results: made.filter(([r]) => r).map(([r, from]) => ({ ...r, from })) }
  } finally {
    for (const m of mans) m.delete?.()
  }
}

// Malla del mundo → datos de un sólido de forma libre: origen en la esquina de
// abajo de su caja (para moverlo como cualquier sólido) y vértices relativos.
export function meshToDrawnSolid(mesh) {
  let mx = Infinity, my = Infinity, mz = Infinity
  for (let i = 0; i < mesh.pos.length; i += 3) {
    mx = Math.min(mx, mesh.pos[i]); my = Math.min(my, mesh.pos[i + 1]); mz = Math.min(mz, mesh.pos[i + 2])
  }
  const r = (v) => Math.round(v * 100) / 100
  const pos = []
  for (let i = 0; i < mesh.pos.length; i += 3) pos.push(r(mesh.pos[i] - mx), r(mesh.pos[i + 1] - my), r(mesh.pos[i + 2] - mz))
  return {
    plane: { origin: [r(mx), r(my), r(mz)], normal: [0, 1, 0], xAxis: [1, 0, 0] },
    mesh: { pos, tri: Array.from(mesh.tri) },
    height: 0,
    rotationDeg: 0
  }
}

// Caja (mm, local) de un sólido de forma libre.
export function meshBounds(mesh) {
  const b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity }
  for (let i = 0; i < mesh.pos.length; i += 3) {
    b.minX = Math.min(b.minX, mesh.pos[i]); b.maxX = Math.max(b.maxX, mesh.pos[i])
    b.minY = Math.min(b.minY, mesh.pos[i + 1]); b.maxY = Math.max(b.maxY, mesh.pos[i + 1])
    b.minZ = Math.min(b.minZ, mesh.pos[i + 2]); b.maxZ = Math.max(b.maxZ, mesh.pos[i + 2])
  }
  return b
}
