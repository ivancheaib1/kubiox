import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { extractBoards, normalizeObject, classifyBoard, guessUnit, connectedComponents, nearestBoard } from '../src/importers/modelImport.js'
import { buildCollada } from '../src/exporters/ColladaExporter.js'
import { mergeVertices as mergeVerticesForTest } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Caja de w×h×d metros con su esquina mínima en (x,y,z).
function board(name, w, h, d, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: 0xdddddd }))
  m.position.set(x + w / 2, y + h / 2, z + d / 2)
  const g = new THREE.Group()
  g.name = name
  g.add(m)
  return g
}

// Mueble simple de SketchUp: 2 laterales, base y tapa (18 mm), en metros.
function cabinet() {
  const root = new THREE.Group()
  root.add(board('Lateral', 0.018, 0.72, 0.56, 0, 0, 0))
  root.add(board('Lateral', 0.018, 0.72, 0.56, 0.582, 0, 0))
  root.add(board('Base', 0.564, 0.018, 0.56, 0.018, 0, 0))
  root.add(board('Tapa', 0.564, 0.018, 0.56, 0.018, 0.702, 0))
  return root
}

describe('importar 3D: placas', () => {
  it('detecta cada placa con sus medidas en mm y nombres numerados', () => {
    const { root, sizeMm } = normalizeObject(cabinet(), 1)
    expect(sizeMm).toEqual({ w: 600, h: 720, d: 560 })
    const { boards, others } = extractBoards(root)
    expect(others).toHaveLength(0)
    expect(boards).toHaveLength(4)
    const byName = Object.fromEntries(boards.map((b) => [b.name, b]))
    expect(Object.keys(byName).sort()).toEqual(['Base', 'Lateral 1', 'Lateral 2', 'Tapa'])
    expect(byName['Lateral 1'].dims).toEqual([720, 560, 18])
    expect(byName.Base.dims).toEqual([564, 560, 18])
    expect(byName.Tapa.center.y).toBeCloseTo(711, 0)
    expect(byName.Base.sizes).toEqual({ sx: 564, sy: 18, sz: 560 })
  })

  it('separa placas que vienen juntas en una sola malla (sin agrupar)', () => {
    const a = new THREE.BoxGeometry(0.6, 0.018, 0.4).translate(0, 0, 0)
    const b = new THREE.BoxGeometry(0.6, 0.018, 0.4).translate(0, 0.3, 0)
    const merged = new THREE.BufferGeometry()
    const pa = a.toNonIndexed().attributes.position.array
    const pb = b.toNonIndexed().attributes.position.array
    const all = new Float32Array(pa.length + pb.length)
    all.set(pa); all.set(pb, pa.length)
    merged.setAttribute('position', new THREE.BufferAttribute(all, 3))
    expect(connectedComponents(merged)).toHaveLength(2)
    const { root } = normalizeObject(new THREE.Mesh(merged), 1)
    expect(extractBoards(root).boards).toHaveLength(2)
  })

  it('una placa girada en planta conserva sus medidas y el giro', () => {
    const g = board('Puerta', 0.4, 0.7, 0.018, 0, 0, 0)
    g.rotation.y = Math.PI / 2
    const { root } = normalizeObject(g, 1)
    const [b] = extractBoards(root).boards
    expect(b.dims).toEqual([700, 400, 18])
    expect(Math.abs(b.rotY)).toBeCloseTo(90, 0)
  })

  it('lo que no es placa (cilindro, cubo macizo) queda aparte', () => {
    const root = new THREE.Group()
    root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 24)))
    root.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3)))
    const { root: r } = normalizeObject(root, 1)
    const { boards, others } = extractBoards(r)
    expect(boards).toHaveLength(0)
    expect(others).toHaveLength(2)
  })

  it('un pedazo fino de malla escaneada (sillón) no es placa', () => {
    // 260×12×255 mm con la superficie ondulada, como sale de un escaneo.
    const geo = new THREE.BoxGeometry(0.26, 0.012, 0.255, 20, 1, 20)
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0) p.setY(i, p.getY(i) + 0.003 * Math.sin(i * 1.7) * Math.cos(i * 0.9))
    }
    const root = new THREE.Group()
    root.add(new THREE.Mesh(mergeVerticesForTest(geo)))
    const { root: r } = normalizeObject(root, 1)
    expect(extractBoards(r).boards).toHaveLength(0)
  })

  it('reglas: placa, unidades y placa del catálogo por espesor', () => {
    expect(classifyBoard([18, 600, 400], 2 * (18 * 600 + 600 * 400 + 400 * 18))).toBe(true)
    expect(classifyBoard([100, 600, 400], 2 * (100 * 600 + 600 * 400 + 400 * 100))).toBe(false)
    expect(classifyBoard([18, 600, 400], 2 * (18 * 600 + 600 * 400 + 400 * 18), 0.6)).toBe(false)
    expect(guessUnit(2.4)).toBe('m')
    expect(guessUnit(94)).toBe('in')
    expect(guessUnit(2400)).toBe('mm')
    const mats = [{ code: 'MEL-BLA-18', thickness_mm: 18 }, { code: 'MDF-CRU-3', thickness_mm: 3 }, { code: 'MEL-BLA-15', thickness_mm: 15 }]
    expect(nearestBoard(mats, 3, 'MEL-BLA-18')).toBe('MDF-CRU-3')
    expect(nearestBoard(mats, 18.2, 'MEL-BLA-18')).toBe('MEL-BLA-18')
    expect(nearestBoard(mats, 16, 'MEL-BLA-18')).toBe('MEL-BLA-15')
  })
})

describe('exportar para SketchUp (.dae)', () => {
  it('cada mueble es un grupo y cada pieza un nodo, en metros y Z arriba', () => {
    const root = cabinet()
    root.updateMatrixWorld(true)
    const meshes = []
    root.traverse((o) => { if (o.isMesh) meshes.push({ name: o.parent.name, mesh: o }) })
    const xml = buildCollada([{ name: 'Bajo mesada 600', meshes }], { title: 'Cocina <test>' })
    expect(xml).toContain('<up_axis>Z_UP</up_axis>')
    expect(xml).toContain('<unit name="meter" meter="1"/>')
    expect(xml).toContain('name="Bajo mesada 600"')
    expect((xml.match(/<geometry /g) || []).length).toBe(4)
    expect((xml.match(/<instance_geometry /g) || []).length).toBe(4)
    expect(xml).toContain('Cocina &lt;test&gt;')
    // la tapa (y = 0,702..0,72 m) queda arriba en Z
    const tapaGeo = xml.split('<geometry ').find((g) => g.includes('name="Tapa"'))
    const nums = tapaGeo.match(/<float_array[^>]*>([^<]*)</)[1].split(' ').map(Number)
    const zs = nums.filter((_, i) => i % 3 === 2)
    expect(Math.min(...zs)).toBeCloseTo(0.702, 3)
    expect(Math.max(...zs)).toBeCloseTo(0.72, 3)
  })
})
