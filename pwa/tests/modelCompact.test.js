import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { compactForExport, normalizeObject } from '../src/importers/modelImport.js'

// OBJ con muchas cajas (como exporta SketchUp: caras sueltas, con normales y UV).
function boxesObj(n) {
  const lines = []
  let v = 0
  for (let i = 0; i < n; i++) {
    const g = new THREE.BoxGeometry(0.4, 0.7, 0.5).translate((i % 20) * 0.5, 0, Math.floor(i / 20) * 0.6)
    const p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv
    for (let k = 0; k < p.count; k++) {
      lines.push(`v ${p.getX(k)} ${p.getY(k)} ${p.getZ(k)}`, `vn ${nn.getX(k)} ${nn.getY(k)} ${nn.getZ(k)}`, `vt ${uv.getX(k)} ${uv.getY(k)}`)
    }
    lines.push(`o caja${i}`)
    const idx = g.index
    for (let t = 0; t < idx.count; t += 3) {
      const f = [0, 1, 2].map((j) => idx.getX(t + j) + v + 1)
      lines.push(`f ${f.map((x) => `${x}/${x}/${x}`).join(' ')}`)
    }
    v += p.count
  }
  return lines.join('\n')
}

const bytesOf = (obj) => {
  let b = 0
  obj.traverse((o) => {
    if (!o.isMesh) return
    for (const a of Object.values(o.geometry.attributes)) b += a.array.byteLength
    if (o.geometry.index) b += o.geometry.index.array.byteLength
  })
  return b
}
const triCount = (obj) => {
  let t = 0
  obj.traverse((o) => { if (o.isMesh) t += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 })
  return t
}

describe('compactForExport', () => {
  it('achica un .obj importado sin perder triángulos ni medidas', async () => {
    const { root } = normalizeObject(new OBJLoader().parse(boxesObj(200)), 1)
    const before = bytesOf(root)
    const box0 = new THREE.Box3().setFromObject(root)
    const out = await compactForExport(root)
    expect(triCount(out)).toBe(triCount(root))
    expect(bytesOf(out)).toBeLessThan(before * 0.6)
    expect(out.children.length).toBe(1) // un solo material → una sola malla
    const box1 = new THREE.Box3().setFromObject(out)
    expect(box1.min.distanceTo(box0.min)).toBeLessThan(1e-6)
    expect(box1.max.distanceTo(box0.max)).toBeLessThan(1e-6)
    expect(out.children[0].geometry.attributes.uv).toBeUndefined() // sin textura no lleva UV
  })

  it('con flat: sin normales, mucho más liviano', async () => {
    const { root } = normalizeObject(new OBJLoader().parse(boxesObj(200)), 1)
    const before = bytesOf(root)
    const out = await compactForExport(root, { flat: true })
    expect(triCount(out)).toBe(triCount(root))
    expect(out.children[0].geometry.attributes.normal).toBeUndefined()
    expect(bytesOf(out)).toBeLessThan(before * 0.3)
  })

  it('un componente espejado conserva las caras hacia afuera', async () => {
    const root = new THREE.Group()
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), new THREE.MeshStandardMaterial())
    mesh.scale.x = -1
    root.add(mesh)
    const out = await compactForExport(root)
    const g = out.children[0].geometry
    const p = g.attributes.position, idx = g.index
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
    for (let t = 0; t < idx.count; t += 3) {
      a.fromBufferAttribute(p, idx.getX(t)); b.fromBufferAttribute(p, idx.getX(t + 1)); c.fromBufferAttribute(p, idx.getX(t + 2))
      const nrm = new THREE.Triangle(a, b, c).getNormal(new THREE.Vector3())
      const center = a.clone().add(b).add(c).divideScalar(3)
      expect(nrm.dot(center)).toBeGreaterThan(0)
    }
  })
})
