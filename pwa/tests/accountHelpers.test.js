import { describe, it, expect } from 'vitest'
import { filterByName, sortRecent, friendlyError, clientPayload, exportFileName } from '../src/views/accountHelpers.js'

describe('filterByName', () => {
  const l = [{ name: 'Cocina García' }, { name: 'Placard dormitorio' }, { name: 'Escritorio' }]
  it('vacío devuelve todo', () => { expect(filterByName(l, '  ')).toHaveLength(3) })
  it('sin distinguir mayúsculas ni tildes', () => {
    expect(filterByName(l, 'garcia').map((x) => x.name)).toEqual(['Cocina García'])
    expect(filterByName(l, 'PLACARD')).toHaveLength(1)
  })
  it('sin coincidencias -> vacío', () => { expect(filterByName(l, 'zzz')).toEqual([]) })
})

describe('sortRecent', () => {
  it('más recientes primero y no muta', () => {
    const l = [{ id: 1, updated_at: '2026-01-01' }, { id: 2, updated_at: '2026-09-01' }, { id: 3, created_at: '2026-05-01' }]
    expect(sortRecent(l).map((x) => x.id)).toEqual([2, 3, 1])
    expect(l[0].id).toBe(1)
  })
})

describe('friendlyError', () => {
  it('sin respuesta = sin conexión', () => { expect(friendlyError(new Error('x')).kind).toBe('offline') })
  it('403 = falta plan, usando el detalle del servidor', () => {
    const e = friendlyError({ response: { status: 403, data: { detail: 'Necesitás un plan activo para usar el sistema' } } })
    expect(e.kind).toBe('plan'); expect(e.message).toContain('plan activo')
  })
  it('401 = sesión vencida', () => { expect(friendlyError({ response: { status: 401 } }).kind).toBe('auth') })
  it('otro error', () => { expect(friendlyError({ response: { status: 500, data: {} } }).kind).toBe('other') })
})

describe('clientPayload', () => {
  it('recorta y manda null en lo vacío', () => {
    expect(clientPayload({ name: '  Ana ', email: '', phone: ' 0981 ', address: undefined })).toEqual({ name: 'Ana', email: null, phone: '0981', address: null, notes: null })
  })
})

describe('exportFileName', () => {
  it('seguro para archivos', () => {
    expect(exportFileName('Cocina / García 2')).toBe('Cocina_García_2.kubiox.json')
    expect(exportFileName('')).toBe('proyecto.kubiox.json')
  })
})
