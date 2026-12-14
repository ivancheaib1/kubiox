// pwa/tests/cutGeometry.test.js
import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { Evaluator, Brush, SUBTRACTION } from 'three-bvh-csg'
import { cutPrism, bboxIntersects, cutWorldBBox, throughDepthForBBox } from '../src/engine/cutGeometry.js'

// plano del piso: origin en (0,0,0) mm, normal +Y, xAxis +X → yAxis = +Y × +X = -Z...
// ojo: yAxis = cross(normal, xAxis). Con normal=[0,1,0], xAxis=[1,0,0] → yAxis=[0,0,-1].
const floorPlane = { origin: [0, 0, 0], normal: [0, 1, 0], xAxis: [1, 0, 0] }
const rect = [[-600, -400], [600, -400], [600, 400], [-600, 400]] // 1200 x 800 mm

const rangeAlong = (positions, axis) => {
  let lo = Infinity, hi = -Infinity
  for (let i = axis; i < positions.length; i += 3) { lo = Math.min(lo, positions[i]); hi = Math.max(hi, positions[i]) }
  return [lo, hi]
}

describe('cutGeometry — cutPrism', () => {
  it('nicho ciego: prisma va del frente (y=0) al fondo (y=-depth·0.001) sobre -normal', () => {
    const { positions, indices, uvs } = cutPrism(floorPlane, rect, 150) // 150 mm hacia -Y
    expect(positions.length % 3).toBe(0)
    expect(indices.length % 3).toBe(0)
    expect(indices.length).toBeGreaterThan(0)
    // el Evaluator de three-bvh-csg exige el atributo uv en AMBOS brushes
    expect(uvs.length).toBe(positions.length / 3 * 2)
    const [yLo, yHi] = rangeAlong(positions, 1)
    expect(yHi).toBeCloseTo(0, 6)       // frente en el plano
    expect(yLo).toBeCloseTo(-0.15, 6)   // fondo a 150 mm
    // extensión en X ≈ 1200 mm = 1.2 m
    const [xLo, xHi] = rangeAlong(positions, 0)
    expect(xHi - xLo).toBeCloseTo(1.2, 4)
  })

  it("'through': prisma centrado en el plano, rango ≈ CUT_THROUGH_MM·0.001 sobre la normal", () => {
    const { positions, uvs } = cutPrism(floorPlane, rect, 'through')
    const [yLo, yHi] = rangeAlong(positions, 1)
    expect(yHi).toBeCloseTo(50, 0)   // +50 m
    expect(yLo).toBeCloseTo(-50, 0)  // -50 m
    expect(uvs.length).toBe(positions.length / 3 * 2)
  })

  it('uvs: 2 por vértice, anillo frontal y trasero comparten el uv del perfil', () => {
    const { positions, uvs } = cutPrism(floorPlane, rect, 150)
    const N = rect.length
    expect(positions.length / 3).toBe(2 * N)
    expect(uvs.length).toBe(4 * N)
    for (let i = 0; i < N; i++) {
      expect(uvs[i * 2]).toBeCloseTo(rect[i][0] / 1000, 9)
      expect(uvs[i * 2 + 1]).toBeCloseTo(rect[i][1] / 1000, 9)
      // el anillo trasero repite el mismo uv
      expect(uvs[(N + i) * 2]).toBeCloseTo(uvs[i * 2], 9)
      expect(uvs[(N + i) * 2 + 1]).toBeCloseTo(uvs[i * 2 + 1], 9)
    }
  })

  it('profile con < 3 puntos → vacío', () => {
    expect(cutPrism(floorPlane, [[0, 0], [10, 0]], 100)).toEqual({ positions: [], indices: [], uvs: [] })
  })

  it('pared en X (normal +X): un vértice del frente ≈ planeToWorld del perfil', () => {
    const wallPlane = { origin: [1000, 0, 500], normal: [1, 0, 0], xAxis: [0, 0, 1] }
    const { positions } = cutPrism(wallPlane, [[0, 0], [100, 0], [100, 200], [0, 200]], 90)
    // el frente del perfil [0,0] es exactamente origin → (1.0, 0, 0.5) m
    // buscar ese vértice
    let found = false
    for (let i = 0; i < positions.length; i += 3) {
      if (Math.abs(positions[i] - 1.0) < 1e-6 && Math.abs(positions[i + 1]) < 1e-6 && Math.abs(positions[i + 2] - 0.5) < 1e-6) found = true
    }
    expect(found).toBe(true)
  })
})

describe('cutGeometry — cutPrism produce un sólido con normales hacia afuera (CSG real)', () => {
  // Bug real (encontrado en vivo, 2026-09-16): las caras LATERALES del prisma
  // quedaban con la normal apuntando hacia ADENTRO (solo las tapas frente/fondo
  // estaban bien). three-bvh-csg SUBTRACTION con un brush "con fugas" así no
  // tira error — devuelve una malla con MÁS volumen del que tenía la pared en
  // vez de menos. Se detecta comparando contra un BoxGeometry de control en la
  // MISMA posición/tamaño exacto que el cutPrism (normales conocidas-buenas):
  // ambos deben restar el mismo volumen de la pared.
  const withUV = (geo) => {
    if (!geo.getAttribute('uv')) {
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2))
    }
    return geo
  }
  const volumeOf = (geo) => {
    const pos = geo.attributes.position, idx = geo.index
    const n = idx ? idx.count / 3 : pos.count / 3
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
    let vol = 0
    for (let i = 0; i < n; i++) {
      const i0 = idx ? idx.getX(i * 3) : i * 3, i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1, i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2
      a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2)
      vol += a.dot(b.clone().cross(c)) / 6
    }
    return vol
  }

  it('restar un hueco ciego de una pared quita exactamente el volumen del hueco', () => {
    const wallGeo = new THREE.BoxGeometry(3.0, 2.4, 0.1)
    wallGeo.translate(1.5, 1.2, 0.05)
    const wallVolume = volumeOf(wallGeo)

    const plane = { origin: [1500, 1200, 100], normal: [0, 0, 1], xAxis: [1, 0, 0] }
    const profile = [[-300, -300], [300, -300], [300, 300], [-300, 300]] // 600×600mm, CCW
    // nicho ciego de 300mm: más profundo que el espesor de la pared (100mm) a
    // propósito, para que lo que limite el volumen quitado sea la pared, no
    // el corte — así el resultado esperado es simple (perfil × espesor).
    const { positions, indices, uvs } = cutPrism(plane, profile, 300)

    const cutGeo = new THREE.BufferGeometry()
    cutGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    cutGeo.setIndex(indices)
    cutGeo.computeVertexNormals()
    cutGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))

    const evaluator = new Evaluator()
    evaluator.useGroups = false
    const wallBrush = new Brush(withUV(wallGeo.clone()))
    wallBrush.updateMatrixWorld()
    const cutBrush = new Brush(cutGeo)
    cutBrush.updateMatrixWorld()
    const result = evaluator.evaluate(wallBrush, cutBrush, SUBTRACTION)

    // el corte (300mm) es más profundo que la pared (100mm de espesor), así
    // que lo quitado es el perfil completo × el espesor de la pared, no ×
    // la profundidad del corte
    const expectedRemoved = 0.6 * 0.6 * 0.1 // m3
    const actualRemoved = wallVolume - volumeOf(result.geometry)
    expect(actualRemoved).toBeCloseTo(expectedRemoved, 3)
  })

  // Bug real (encontrado en vivo, 2026-09-16): applyCuts() asignaba la pose
  // mundial de la malla vía `brush.matrix.copy(base); matrixAutoUpdate=false`
  // en vez de hornearla en los vértices. three-bvh-csg no tiraba error, pero
  // el SUBTRACTION contra una malla ROTADA y fina (cualquier pared izquierda/
  // derecha, siempre a ±90°) no restaba nada — 0 efecto, silencioso. Horneando
  // la misma transformación en la geometría (geometry.applyMatrix4(base)) en
  // vez de en brush.matrix, el mismo corte sí funciona. Este test fija ese
  // comportamiento contra una regresión futura.
  it('restar un hueco de una pared ROTADA (±90°) sí quita material cuando la pose se hornea en la geometría', () => {
    // pared "izquierda" típica: 3m de largo × 2.6m alto × 0.08m espesor,
    // rotada -90° alrededor de Y (como boundaryWall: 'left' en el motor real)
    const wallGeo = new THREE.BoxGeometry(3, 2.6, 0.08) // local: ancho=X, alto=Y, espesor=Z
    const base = new THREE.Matrix4().makeRotationY(-Math.PI / 2)
    base.setPosition(-0.041, 1.3, 1.5) // pose mundo real de una pared "left" sin migrar
    const wallVolume = volumeOf(wallGeo.clone().applyMatrix4(base))

    // corte grande (1.4 × 1.2 m) atravesando el espesor de la pared ya rotada
    const cutGeo = new THREE.BoxGeometry(0.18, 1.4, 1.2)
    cutGeo.translate(-0.041, 1.3, 1.5)

    const evaluator = new Evaluator()
    evaluator.useGroups = false

    // camino CORRECTO: hornear `base` en la geometría antes de crear el Brush
    const bakedGeo = wallGeo.clone().applyMatrix4(base)
    const bakedBrush = new Brush(withUV(bakedGeo))
    bakedBrush.updateMatrixWorld()
    const cutBrush = new Brush(withUV(cutGeo.clone()))
    cutBrush.updateMatrixWorld()
    const bakedResult = evaluator.evaluate(bakedBrush, cutBrush, SUBTRACTION)
    const bakedRemoved = wallVolume - volumeOf(bakedResult.geometry)
    expect(bakedRemoved).toBeGreaterThan(0.05) // se restó una porción real, no un no-op

    // camino VIEJO (roto): brush.matrix + matrixAutoUpdate=false — se deja acá,
    // documentado, para que quede registrado el contraste si alguien lo reintroduce
    const matrixBrush = new Brush(withUV(wallGeo.clone()))
    matrixBrush.matrix.copy(base); matrixBrush.matrixAutoUpdate = false; matrixBrush.updateMatrixWorld()
    const cutBrush2 = new Brush(withUV(cutGeo.clone()))
    cutBrush2.updateMatrixWorld()
    const matrixResult = evaluator.evaluate(matrixBrush, cutBrush2, SUBTRACTION)
    const matrixRemoved = wallVolume - volumeOf(matrixResult.geometry)
    expect(matrixRemoved).toBeCloseTo(0, 6) // documenta el no-op del camino viejo
  })
})

describe('cutGeometry — throughDepthForBBox', () => {
  // Caso real (2026-09-16): un corte pasante creado cerca de x≈0.3m NO debía
  // alcanzar una pared a x≈2.5m — pero con CUT_THROUGH_MM fijo en 100 m,
  // cualquier pieza alineada con la normal, sin importar la distancia, quedaba
  // dentro del prisma. Este helper acota el corte a la pieza que realmente toca.
  const plane = { origin: [300, 0, 0], normal: [1, 0, 0], xAxis: [0, 1, 0] }

  it('pieza tocada justo enfrente (espesor 80mm, cara cercana a 20mm del origen)', () => {
    // pared de 80mm de espesor entre x=0.32 y x=0.40 (en metros)
    const bboxM = { min: [0.32, -1, -1], max: [0.40, 1, 1] }
    const depth = throughDepthForBBox(plane, bboxM, 20)
    // maxAbs = |0.40 - 0.30| = 0.10m = 100mm -> depth = 100*2 + 20 = 220mm
    expect(depth).toBeCloseTo(220, 6)
  })

  it('NO devuelve un valor que alcance una pieza lejana (2.5m) cuando se pide para la cercana', () => {
    const nearBBox = { min: [0.32, -1, -1], max: [0.40, 1, 1] }
    const farBBox = { min: [2.46, -1, -1], max: [2.54, 1, 1] }
    const depthNear = throughDepthForBBox(plane, nearBBox, 20)
    const depthFar = throughDepthForBBox(plane, farBBox, 20)
    // el corte pensado para la pieza cercana (radio total ~220mm) no llega ni
    // cerca del radio que haría falta para tocar la lejana (~4460mm)
    expect(depthNear).toBeLessThan(depthFar)
    expect(depthNear).toBeLessThan(1000) // ni remotamente cerca de los 2.5m de distancia
  })

  it('margen por defecto es 20mm si no se pasa', () => {
    const bboxM = { min: [0.3, -1, -1], max: [0.3, 1, 1] } // grosor cero, exactamente en el plano
    expect(throughDepthForBBox(plane, bboxM)).toBeCloseTo(20, 6)
  })
})

describe('cutGeometry — bboxIntersects', () => {
  const a = { min: [0, 0, 0], max: [1, 1, 1] }
  it('solapan', () => { expect(bboxIntersects(a, { min: [0.5, 0.5, 0.5], max: [2, 2, 2] })).toBe(true) })
  it('se tocan en un borde (inclusivo)', () => { expect(bboxIntersects(a, { min: [1, 0, 0], max: [2, 1, 1] })).toBe(true) })
  it('disjuntos', () => { expect(bboxIntersects(a, { min: [2, 2, 2], max: [3, 3, 3] })).toBe(false) })
})

describe('cutGeometry — cutWorldBBox', () => {
  it('coincide con min/max de los vértices de cutPrism (nicho ciego)', () => {
    const { positions } = cutPrism(floorPlane, rect, 150)
    const bb = cutWorldBBox(floorPlane, rect, 150)
    for (let ax = 0; ax < 3; ax++) {
      const [lo, hi] = rangeAlong(positions, ax)
      expect(bb.min[ax]).toBeCloseTo(lo, 5)
      expect(bb.max[ax]).toBeCloseTo(hi, 5)
    }
  })
})
