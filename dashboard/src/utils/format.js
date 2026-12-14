// Formatos compartidos de los paneles.

// Texto para buscar: minúsculas y sin tildes.
export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

// El backend manda fechas en UTC sin zona ("2026-12-08T17:20:00"): se leen como UTC,
// no como hora local (si no, en Paraguay todo aparece 3 horas corrido).
export function toDate(d) {
  if (d instanceof Date) return d
  const s = String(d)
  return new Date(/T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s) ? `${s}Z` : s)
}

// "hace 3 días", "ayer", "recién".
const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' })
const UNITS = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]
export function timeAgo(d) {
  if (!d) return '—'
  const s = (toDate(d) - Date.now()) / 1000
  for (const [unit, sec] of UNITS) if (Math.abs(s) >= sec) return rtf.format(Math.round(s / sec), unit)
  return 'recién'
}

export const fmtDate = (d) => (d ? toDate(d).toLocaleDateString('es-PY') : '—')
export const fmtDateTime = (d) => (d ? toDate(d).toLocaleString('es-PY', { dateStyle: 'short', timeStyle: 'short' }) : '—')
export const fmtNum = (n, digits = 0) => Number(n || 0).toLocaleString('es-PY', { maximumFractionDigits: digits })

// Iniciales para el avatar (nombre o email).
export const initials = (s) => String(s || '?').split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'

export const waLink = (phone, text = '') => `https://wa.me/${String(phone || '').replace(/\D/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`

// Descarga un CSV (con BOM para que Excel respete las tildes).
export function downloadCsv(filename, rows) {
  const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }))
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
