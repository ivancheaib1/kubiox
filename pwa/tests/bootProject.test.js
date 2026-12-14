import { describe, it, expect } from 'vitest'
import { pickBootSource } from '../src/views/bootProject.js'

describe('pickBootSource', () => {
  it('con ?project=<id> en la URL, prioriza la nube aunque haya autoguardado local', () => {
    expect(pickBootSource('abc123', true)).toBe('cloud')
  })

  it('sin id en la URL pero con autoguardado local, restaura el local', () => {
    expect(pickBootSource(null, true)).toBe('local')
  })

  it('sin id y sin autoguardado local, arranca en blanco', () => {
    expect(pickBootSource(null, false)).toBe('blank')
  })

  it('con ?new=1, arranca en blanco aunque haya un id de nube o autoguardado local', () => {
    expect(pickBootSource('abc123', true, true)).toBe('blank')
  })

  it('sin forceNew (default), se comporta como antes', () => {
    expect(pickBootSource(null, true)).toBe('local')
  })
})

import { remoteBootPlan } from '../src/views/bootProject.js'

describe('remoteBootPlan: abrir un proyecto de la nube sin perder lo hecho sin internet', () => {
  const local = (id, synced) => ({ data: { metadata: { remote_id: id } }, synced })
  it('la copia del dispositivo tiene cambios sin subir: se abre la copia', () => {
    expect(remoteBootPlan('p1', local('p1', false), true)).toBe('local')
  })
  it('sin conexión y la copia es de ese proyecto: la copia', () => {
    expect(remoteBootPlan('p1', local('p1', true), false)).toBe('local')
  })
  it('copia al día: la nube, y si falla la copia', () => {
    expect(remoteBootPlan('p1', local('p1', true), true)).toBe('cloud-or-local')
  })
  it('la copia es de otro proyecto (o no hay): la nube', () => {
    expect(remoteBootPlan('p1', local('p2', false), true)).toBe('cloud')
    expect(remoteBootPlan('p1', null, false)).toBe('cloud')
  })
})
