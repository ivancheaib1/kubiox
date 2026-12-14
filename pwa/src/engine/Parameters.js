// Parámetros del proyecto (Interfaz Pro → CONFIGURAR → Parámetros): variables con
// nombre (alto_bajo = 700) que pueden ser fórmulas (altura_alacena = alto_bajo + 750).
// Los muebles se vinculan a ellas (module.param_bindings = { height: 'alto_bajo', … }):
// al cambiar un parámetro se rehacen todos los que lo usan. Medidas en mm.
//
// Fórmulas: números, nombres de parámetros, + - * / y paréntesis. Sin eval().

export const BINDABLE = {
  width: 'Ancho', height: 'Alto', depth: 'Profundidad', thickness: 'Espesor', y: 'Altura desde el piso'
}

export const DEFAULT_PARAMETERS = [
  { name: 'alto_bajo', expr: '700', note: 'Alto de los muebles bajos' },
  { name: 'prof_bajo', expr: '560', note: 'Profundidad de los bajos' },
  { name: 'alto_alacena', expr: '700', note: 'Alto de las alacenas' },
  { name: 'prof_alacena', expr: '350', note: 'Profundidad de las alacenas' },
  { name: 'altura_alacena', expr: 'alto_bajo + 750', note: 'Desde el piso hasta abajo de la alacena' },
  { name: 'espesor', expr: '18', note: 'Espesor de la placa' }
]

// Vinculación automática por tipo de mueble (categoría de la biblioteca).
export const AUTO_BINDINGS = {
  'Cocina inferior': { height: 'alto_bajo', depth: 'prof_bajo', thickness: 'espesor' },
  Cajoneros: { height: 'alto_bajo', depth: 'prof_bajo', thickness: 'espesor' },
  'Cocina superior': { height: 'alto_alacena', depth: 'prof_alacena', y: 'altura_alacena', thickness: 'espesor' },
  'Cocina torres': { depth: 'prof_bajo', thickness: 'espesor' },
  '*': { thickness: 'espesor' }
}

export const NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]{0,39}$/

function tokenize(src) {
  const out = []
  const re = /\s*(?:(\d+(?:[.,]\d+)?)|([a-zA-Z_][a-zA-Z0-9_]*)|([-+*/()]))/y
  let i = 0
  const s = String(src ?? '')
  while (i < s.length) {
    if (/\s/.test(s[i])) { i++; continue }
    re.lastIndex = i
    const m = re.exec(s)
    if (!m) throw new Error(`No entiendo "${s.slice(i, i + 8)}"`)
    if (m[1] !== undefined) out.push({ t: 'n', v: parseFloat(m[1].replace(',', '.')) })
    else if (m[2] !== undefined) out.push({ t: 'id', v: m[2] })
    else out.push({ t: 'op', v: m[3] })
    i = re.lastIndex
  }
  return out
}

// Evalúa una fórmula. lookup(nombre) devuelve el valor de otro parámetro (o tira error).
export function evalExpr(src, lookup) {
  const toks = tokenize(src)
  if (!toks.length) throw new Error('Vacío')
  let p = 0
  const peek = () => toks[p]
  const expr = () => {
    let v = term()
    while (peek()?.t === 'op' && (peek().v === '+' || peek().v === '-')) { const op = toks[p++].v; const r = term(); v = op === '+' ? v + r : v - r }
    return v
  }
  const term = () => {
    let v = factor()
    while (peek()?.t === 'op' && (peek().v === '*' || peek().v === '/')) {
      const op = toks[p++].v
      const r = factor()
      if (op === '/' && r === 0) throw new Error('División por cero')
      v = op === '*' ? v * r : v / r
    }
    return v
  }
  const factor = () => {
    const t = toks[p++]
    if (!t) throw new Error('Falta un valor al final')
    if (t.t === 'n') return t.v
    if (t.t === 'id') return lookup(t.v)
    if (t.v === '-') return -factor()
    if (t.v === '+') return factor()
    if (t.v === '(') { const v = expr(); if (toks[p++]?.v !== ')') throw new Error('Falta cerrar un paréntesis'); return v }
    throw new Error(`Sobra "${t.v}"`)
  }
  const v = expr()
  if (p < toks.length) throw new Error(`Sobra "${toks[p].v}"`)
  if (!Number.isFinite(v)) throw new Error('Resultado inválido')
  return v
}

// Valores de todos los parámetros. -> { values: {nombre: número}, errors: {nombre: texto} }
export function resolveParameters(params = []) {
  const byName = Object.fromEntries(params.map((q) => [q.name, q]))
  const values = {}, errors = {}, visiting = new Set()
  const get = (name) => {
    if (name in values) return values[name]
    if (errors[name]) throw new Error(`${name} tiene un error`)
    const q = byName[name]
    if (!q) throw new Error(`No existe el parámetro "${name}"`)
    if (visiting.has(name)) throw new Error(`Fórmula circular en "${name}"`)
    visiting.add(name)
    try {
      values[name] = Math.round(evalExpr(q.expr, get) * 10) / 10
      return values[name]
    } finally {
      visiting.delete(name)
    }
  }
  for (const q of params) {
    try { get(q.name) } catch (e) { if (!(q.name in values)) errors[q.name] = e.message }
  }
  return { values, errors }
}

// Valor de una vinculación (nombre o fórmula) con los valores ya resueltos; null si no se puede.
export function bindingValue(expr, values) {
  try { return Math.round(evalExpr(expr, (n) => { if (!(n in values)) throw new Error(n); return values[n] }) * 10) / 10 } catch { return null }
}

// Cuántos muebles usan cada parámetro (directa o indirectamente vía fórmulas de vínculo).
export function parameterUsage(params, modules) {
  const count = Object.fromEntries(params.map((q) => [q.name, 0]))
  for (const m of modules) {
    const used = new Set()
    for (const expr of Object.values(m.param_bindings || {})) {
      try { for (const t of tokenize(expr)) if (t.t === 'id' && t.v in count) used.add(t.v) } catch { /* fórmula rota: no cuenta */ }
    }
    for (const n of used) count[n]++
  }
  return count
}
