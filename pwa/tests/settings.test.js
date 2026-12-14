import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useSettingsStore, comboFromEvent, comboLabel, DEFAULT_SHORTCUTS } from '../src/stores/settings.js'

const key = (k, mods = {}) => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods })

describe('atajos de teclado configurables', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('comboFromEvent normaliza tecla y modificadores', () => {
    expect(comboFromEvent(key('P'))).toBe('p')
    expect(comboFromEvent(key(' '))).toBe('space')
    expect(comboFromEvent(key('z', { ctrlKey: true }))).toBe('ctrl+z')
    expect(comboFromEvent(key('Z', { metaKey: true, shiftKey: true }))).toBe('ctrl+shift+z')
    expect(comboFromEvent(key('Shift', { shiftKey: true }))).toBeNull()
  })

  it('comboLabel muestra el atajo legible', () => {
    expect(comboLabel('ctrl+shift+z')).toBe('Ctrl + Shift + Z')
    expect(comboLabel('space')).toBe('Espacio')
    expect(comboLabel('')).toBe('')
  })

  it('arranca con los atajos de siempre (P empujar, T medir, Supr eliminar)', () => {
    const s = useSettingsStore()
    expect(s.actionByCombo.p).toBe('push')
    expect(s.actionByCombo.t).toBe('ruler')
    expect(s.actionByCombo.delete).toBe('delete')
    expect(s.shortcuts).toEqual(DEFAULT_SHORTCUTS)
  })

  it('asignar una tecla ocupada se la quita a la otra acción', () => {
    const s = useSettingsStore()
    const displaced = s.setShortcut('tape', 'p')
    expect(displaced).toBe('push')
    expect(s.shortcuts.push).toBe('')
    expect(s.actionByCombo.p).toBe('tape')
  })

  it('restaurar vuelve a los atajos por defecto', () => {
    const s = useSettingsStore()
    s.setShortcut('move', 'x')
    s.resetShortcuts()
    expect(s.shortcuts.move).toBe('m')
  })
})
