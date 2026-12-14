import { describe, it, expect } from 'vitest'
import { resolveInstallState } from '../src/composables/useInstallPrompt.js'

describe('resolveInstallState', () => {
  it('ya instalada (standalone) → hidden', () => {
    expect(resolveInstallState({ isStandalone: true })).toBe('hidden')
  })
  it('evento listo, no standalone, no iOS → install', () => {
    expect(resolveInstallState({ deferredPrompt: {}, isStandalone: false, isIOS: false })).toBe('install')
  })
  it('iOS sin evento → ios-hint', () => {
    expect(resolveInstallState({ deferredPrompt: null, isStandalone: false, isIOS: true })).toBe('ios-hint')
  })
  it('no iOS, sin evento, no standalone → hidden', () => {
    expect(resolveInstallState({ deferredPrompt: null, isStandalone: false, isIOS: false })).toBe('hidden')
  })
  it('standalone gana aunque haya evento', () => {
    expect(resolveInstallState({ deferredPrompt: {}, isStandalone: true, isIOS: true })).toBe('hidden')
  })
})
