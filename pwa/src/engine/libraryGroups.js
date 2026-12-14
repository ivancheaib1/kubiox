// Biblioteca de la Interfaz Pro: categorías y SUBcategorías de los módulos y
// accesorios (la galería que se despliega debajo de la cinta). Las subcategorías
// salen del tipo de cada plantilla (esquinero, cajones, corredizas…), así un
// módulo nuevo entra solo en la que le toca.

export const CATEGORY_ORDER = [
  'Cocina inferior', 'Cocina superior', 'Cocina torres', 'Islas de cocina', 'Cajoneros', 'Placares',
  'Puertas', 'Dormitorio', 'Living', 'Oficina', 'Mesas', 'Zócalos', 'Estructura', 'Aberturas', 'Accesorios', 'Figuras', 'Custom'
]
export const CATEGORY_LABEL = { Custom: 'Mis módulos', Estructura: 'Paredes' }

const APPLIANCES = new Set(['heladera', 'refrigerador', 'freezer', 'cocina', 'anafe', 'campana', 'horno_electrico', 'microondas', 'horno_digital'])
const has = (t, re) => re.test(`${t.id} ${t.name}`.toLowerCase())

export function subcategoryOf(t) {
  const s = t.structure || {}
  const comp = s.compartment?.type
  switch (t.category) {
    case 'Cocina inferior':
      if (s.corner) return 'Esquineros'
      if (has(t, /mesada|zocalo/)) return 'Mesadas y zócalos'
      if (has(t, /fregadero/)) return 'Fregadero'
      if (comp === 'drawers') return 'Cajoneras'
      return 'Con puertas'
    case 'Cocina superior':
      if (s.corner) return 'Esquineros'
      if (has(t, /abatible/)) return 'Abatibles'
      if (has(t, /vitrina/)) return 'Vitrinas'
      if (has(t, /campana/)) return 'Para campana'
      return 'Con puertas'
    case 'Cocina torres':
      return s.corner ? 'Esquineras' : 'Rectas'
    case 'Islas de cocina':
      if (has(t, /granito|hierro|cascada/)) return 'Granito y hierro'
      return comp === 'drawers' ? 'Con cajones' : 'Con puertas'
    case 'Cajoneros':
      if (has(t, /cubertero|grande/)) return 'Especiales'
      return (s.compartment?.count || 0) <= 3 ? 'Hasta 3 cajones' : '4 cajones o más'
    case 'Placares':
      return comp === 'sliding_doors' ? 'Corredizos' : 'Batientes'
    case 'Puertas':
      if (has(t, /corrediza/)) return 'Corredizas'
      if (has(t, /vidrio|vitrina/)) return 'Con vidrio'
      return 'Batientes'
    case 'Mesas':
      if (has(t, /ratona|auxiliar|tv/)) return 'Ratonas y auxiliares'
      if (s.legs?.style && s.legs.style !== 'straight') return 'Bases de hierro'
      if (has(t, /alta|barra|taller|trabajo/)) return 'Altas y de trabajo'
      return has(t, /cuadrada/) ? 'Cuadradas' : 'Rectangulares'
    case 'Zócalos':
      return has(t, /armado/) ? 'Armados' : 'Solo frente'
    case 'Oficina':
      if (!has(t, /escritorio/)) return 'Estantes'
      if (s.table) return 'Escritorios con patas de hierro'
      if (s.pedestal?.side === 'both') return 'Escritorios dobles'
      return s.pedestal || s.center_drawer ? 'Escritorios con cajonera' : 'Escritorios'
    case 'Aberturas':
      return t.opening?.type === 'window' ? 'Ventanas' : 'Puertas de paso'
    case 'Figuras':
      if (t.height <= 30) return 'Planas (tapas y placas)'
      return 'Volúmenes'
    case 'Accesorios':
      if (t.decor) return 'Ambientación'
      return APPLIANCES.has(t.id) ? 'Electrodomésticos' : 'Vajilla y cubiertos'
    default:
      return null // categorías chicas: sin subcategorías
  }
}

// -> [{ category, label, subs: [{ name, items }] , count }] en el orden de CATEGORY_ORDER.
export function libraryTree(items) {
  const byCat = new Map()
  for (const t of items) {
    if (!byCat.has(t.category)) byCat.set(t.category, [])
    byCat.get(t.category).push(t)
  }
  const cats = [...byCat.keys()].sort((a, b) => {
    const ia = CATEGORY_ORDER.indexOf(a), ib = CATEGORY_ORDER.indexOf(b)
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b)
  })
  return cats.map((category) => {
    const list = byCat.get(category)
    const subs = new Map()
    for (const t of list) {
      const sub = subcategoryOf(t) || 'Todos'
      if (!subs.has(sub)) subs.set(sub, [])
      subs.get(sub).push(t)
    }
    return { category, label: CATEGORY_LABEL[category] || category, count: list.length, subs: [...subs].map(([name, items]) => ({ name, items })) }
  })
}
