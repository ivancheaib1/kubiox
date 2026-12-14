// Mueble agrupado / desagrupado: cerrado se elige y se mueve entero; al elegir una
// pieza (doble clic, clic derecho → Desagrupar, navegador) queda abierto hasta que
// se elige otra cosa, se aprieta Esc o se vuelve a agrupar.
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../src/stores/project.js'

describe('mueble agrupado', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('elegir una pieza lo desagrupa; elegir otro mueble o agrupar lo cierra', () => {
    const s = useProjectStore()
    const a = s.addModule('base_2_puertas', { x: 0, y: 0, z: 0 })
    const b = s.addModule('base_2_puertas', { x: 1500, y: 0, z: 0 })
    expect(s.openModuleId).toBe(null)
    s.selectModule(a.id)
    expect(s.openModuleId).toBe(null)
    s.selectPiece(a.id, a.pieces[0].id)
    expect(s.openModuleId).toBe(a.id)
    // Elegir el mismo mueble (p. ej. rotar desde el menú) no lo cierra
    s.selectModule(a.id)
    expect(s.openModuleId).toBe(a.id)
    s.selectModule(b.id)
    expect(s.openModuleId).toBe(null)
    s.selectPiece(b.id, b.pieces[1].id)
    s.closeModule()
    expect(s.openModuleId).toBe(null)
    expect(s.selectedPieceId).toBe(null)
    expect(s.selectedModuleId).toBe(b.id)
    s.openModule(a.id)
    expect(s.openModuleId).toBe(a.id)
    s.selectModule(null)
    expect(s.openModuleId).toBe(null)
  })
})
