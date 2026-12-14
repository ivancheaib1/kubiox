import { describe, it, expect, beforeEach } from 'vitest'
import * as THREE from 'three'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project'
import { evalExpr, resolveParameters, parameterUsage } from '../src/engine/Parameters.js'
import { findInterferences, planOverlap } from '../src/engine/Interference.js'
import { indexed, buildSTL, build3MF, buildSTEP } from '../src/exporters/model3d.js'
import { unzipSync, strFromU8 } from 'three/examples/jsm/libs/fflate.module.js'

describe('parámetros del proyecto', () => {
  it('fórmulas con prioridad, paréntesis y referencias; errores claros', () => {
    expect(evalExpr('720 + 30 * 2', () => 0)).toBe(780)
    expect(evalExpr('(720 + 30) * 2', () => 0)).toBe(1500)
    expect(evalExpr('-a / 2', (n) => ({ a: 10 })[n])).toBe(-5)
    expect(evalExpr('1,5 * 2', () => 0)).toBe(3)
    expect(() => evalExpr('2 +', () => 0)).toThrow()
    expect(() => evalExpr('alert(1)', () => { throw new Error('x') })).toThrow()
    const { values, errors } = resolveParameters([
      { name: 'a', expr: '700' }, { name: 'b', expr: 'a + 30' }, { name: 'c', expr: 'd + 1' }, { name: 'd', expr: 'c' }, { name: 'e', expr: 'zzz' }
    ])
    expect(values).toMatchObject({ a: 700, b: 730 })
    expect(errors.c).toMatch(/circular/)
    expect(errors.e).toMatch(/No existe/)
  })

  describe('en el proyecto', () => {
    let s
    beforeEach(() => { setActivePinia(createPinia()); s = useProjectStore() })
    it('vincular por tipo y cambiar alto_bajo rehace los bajos (no las alacenas)', () => {
      const bajo = s.addModule('base_2_puertas')
      const caj = s.addModule('base_cajonera_3')
      const ala = s.addModule('alto_2_puertas')
      s.ensureParameters()
      expect(s.autoBindParameters()).toBe(3)
      expect(bajo.param_bindings).toMatchObject({ height: 'alto_bajo', depth: 'prof_bajo', thickness: 'espesor' })
      expect(ala.param_bindings).toMatchObject({ y: 'altura_alacena', height: 'alto_alacena' })
      expect(ala.transform.y).toBe(700 + 750) // altura_alacena = alto_bajo + 750 (alacena a 1450)
      const i = s.current.parameters.findIndex((q) => q.name === 'alto_bajo')
      expect(s.updateParameter(i, { expr: '800' })).toBe(3) // 2 bajos + la alacena que sube
      expect(bajo.parameters.height).toBe(800)
      expect(caj.parameters.height).toBe(800)
      expect(bajo.pieces.find((p) => p.name === 'Lateral izquierdo').dimensions.height).toBe(800)
      expect(ala.parameters.height).toBe(700)
      expect(ala.transform.y).toBe(1550)
      expect(parameterUsage(s.current.parameters, s.modules).alto_bajo).toBe(2)
    })
    it('renombrar sigue a los vínculos y fórmulas; vincular a mano y desvincular', () => {
      const m = s.addModule('base_2_puertas')
      s.ensureParameters()
      s.bindParameter([m.id], 'width', 'alto_bajo')
      expect(m.parameters.width).toBe(700)
      const i = s.current.parameters.findIndex((q) => q.name === 'alto_bajo')
      s.updateParameter(i, { name: 'alto_bajos' })
      expect(m.param_bindings.width).toBe('alto_bajos')
      expect(s.current.parameters.find((q) => q.name === 'altura_alacena').expr).toBe('alto_bajos + 750')
      s.bindParameter([m.id], 'width', '')
      expect(m.param_bindings.width).toBeUndefined()
    })
  })
})

describe('interferencias', () => {
  const mod = (id, x, z, w, d, y = 0, h = 720, rot = 0, extra = {}) => ({ id, name: id, transform: { x, y, z, rotation_y: rot }, parameters: { width: w, height: h, depth: d }, ...extra })
  it('pegados no chocan; superpuestos sí, con cuánto se meten', () => {
    expect(findInterferences({ modules: [mod('A', 0, 0, 600, 560), mod('B', 600, 0, 600, 560)] })).toHaveLength(0)
    const hits = findInterferences({ modules: [mod('A', 0, 0, 600, 560), mod('B', 550, 0, 600, 560)] })
    expect(hits).toHaveLength(1)
    expect(hits[0].plan).toBe(50)
  })
  it('alacena arriba del bajo no choca; girados se detectan; paredes entre sí no', () => {
    expect(findInterferences({ modules: [mod('bajo', 0, 0, 800, 560), mod('alacena', 0, 0, 800, 350, 1450, 700)] })).toHaveLength(0)
    expect(findInterferences({ modules: [mod('A', 0, 0, 600, 560), mod('B', 500, 300, 600, 560, 0, 720, 45)] })).toHaveLength(1)
    expect(findInterferences({ modules: [mod('w1', 0, 0, 3000, 100, 0, 2600, 0, { isWall: true }), mod('w2', 2900, 0, 3000, 100, 0, 2600, 90, { isWall: true })] })).toHaveLength(0)
    expect(planOverlap([{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 1 }, { x: 0, z: 1 }], [{ x: 2, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 1 }, { x: 2, z: 1 }])).toBeLessThan(0)
  })
  it('un accesorio dentro de un mueble (campana en la alacena)', () => {
    const acc = { id: 'c', name: 'Campana', transform: { x: 100, y: 1400, z: 0, rotation_y: 0 }, dimensions: { width: 600, height: 400, depth: 450 } }
    const hits = findInterferences({ modules: [mod('alacena', 0, 0, 800, 350, 1450, 700)], accessories: [acc] })
    expect(hits).toHaveLength(1)
    expect(hits[0].b.name).toBe('Campana')
  })
})

describe('exportar STEP / 3MF / STL', () => {
  const box = () => {
    const g = new THREE.BoxGeometry(800, 720, 18).toNonIndexed()
    return { name: 'Bajo - Puerta', color: '#ECE8E0', tris: Float32Array.from(g.attributes.position.array) }
  }
  it('vértices compartidos: una caja = 8 vértices y 12 triángulos', () => {
    const { verts, faces } = indexed(box().tris)
    expect(verts).toHaveLength(8)
    expect(faces).toHaveLength(12)
  })
  it('STL binario: cabecera y cantidad de triángulos', () => {
    const b = buildSTL([box(), box()])
    expect(b.length).toBe(84 + 24 * 50)
    expect(new DataView(b.buffer).getUint32(80, true)).toBe(24)
  })
  it('3MF: zip con el modelo en mm, un objeto por pieza con nombre y color', () => {
    const files = unzipSync(build3MF([box()], { title: 'Cocina' }))
    expect(Object.keys(files).sort()).toEqual(['3D/3dmodel.model', '[Content_Types].xml', '_rels/.rels'])
    const xml = strFromU8(files['3D/3dmodel.model'])
    expect(xml).toMatch(/unit="millimeter"/)
    expect(xml).toMatch(/name="Bajo - Puerta"/)
    expect(xml.match(/<vertex /g)).toHaveLength(8)
    expect(xml.match(/<triangle /g)).toHaveLength(12)
    expect(xml).toMatch(/displaycolor="#ECE8E0"/)
  })
  it('STEP AP214: cabecera, unidades mm, un sólido facetado cerrado por pieza', () => {
    const txt = buildSTEP([box(), { ...box(), name: 'Bajo - Lateral ñandú' }], { title: 'Cocina Pérez', now: new Date('2026-10-21T00:00:00Z') })
    expect(txt.startsWith('ISO-10303-21;')).toBe(true)
    expect(txt).toMatch(/FILE_SCHEMA\(\('AUTOMOTIVE_DESIGN/)
    expect(txt).toMatch(/SI_UNIT\(\.MILLI\.,\.METRE\.\)/)
    expect(txt.match(/FACETED_BREP\('/g)).toHaveLength(2)
    expect(txt.match(/CLOSED_SHELL/g)).toHaveLength(2)
    expect(txt.match(/POLY_LOOP/g)).toHaveLength(24)
    expect(txt.match(/FACE_SURFACE/g)).toHaveLength(24)
    expect(txt).toMatch(/'Bajo - Lateral nandu'/) // sin caracteres fuera de ASCII
    expect(/[^\x00-\x7f]/.test(txt)).toBe(false)
    // cada #n se define una sola vez y toda referencia existe
    const defs = new Set([...txt.matchAll(/^#(\d+)=/gm)].map((m) => m[1]))
    for (const [, r] of txt.matchAll(/#(\d+)(?!=)/g)) expect(defs.has(r)).toBe(true)
  })
})
