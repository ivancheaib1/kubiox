// Aberturas de la biblioteca (categoría "Aberturas"): puertas de paso y
// ventanas que se embuten en una pared del ambiente (environment.openings).
// Cada una trae su `opening` de partida; después se edita todo (medidas, lado
// de la bisagra, hacia dónde abre, color, tipo) en el panel de la abertura y se
// arrastra a lo largo de la pared (o se cambia de pared). defaults = el tamaño
// que usa la biblioteca para mostrarla y el arrastre al 3D (depth = espesor).
//
// opening.style:
//   puertas:  'hinged' (de abrir, 1 o 2 hojas) | 'sliding' (corrediza)
//   ventanas: 'sliding' (corrediza 2 hojas) | 'casement' (de abrir, 1 o 2 hojas) |
//             'fixed' (paño fijo) | 'awning' (banderola, abre arriba) | 'hung' (guillotina)
const DOOR = { type: 'door', style: 'hinged', leaves: 1, sill: 0, hinge: 'left', swing: 'in', color: '#a47148', frame_color: '#f1ece4', handle: 'picaporte' }
const WIN = { type: 'window', leaves: 2, frame_color: '#f5f5f4' }

const door = (id, name, w, extra = {}) => ({
  id, name, icon: '🚪', category: 'Aberturas', isOpening: true,
  defaults: { width: w, height: 2100, depth: 100 },
  opening: { ...DOOR, width: w, height: 2100, ...extra }
})
const win = (id, name, w, h, sill, style, extra = {}) => ({
  id, name, icon: '🪟', category: 'Aberturas', isOpening: true,
  defaults: { width: w, height: h, depth: 100 },
  opening: { ...WIN, style, width: w, height: h, sill, ...extra }
})

export const OPENING_ITEMS = [
  door('ab_puerta_80', 'Puerta de habitación 80×210', 800),
  door('ab_puerta_70', 'Puerta de baño 70×210', 700),
  door('ab_puerta_90', 'Puerta de entrada 90×210', 900, { color: '#5c3d24' }),
  door('ab_puerta_doble', 'Puerta doble 120×210', 1200, { leaves: 2 }),
  door('ab_puerta_corrediza', 'Puerta corrediza 80×210', 800, { style: 'sliding', handle: 'embutido' }),
  win('ab_ventana_corrediza', 'Ventana corrediza 120×110', 1200, 1100, 900, 'sliding'),
  win('ab_ventana_corrediza_150', 'Ventana corrediza 150×110', 1500, 1100, 900, 'sliding'),
  win('ab_ventana_abrir_1', 'Ventana de abrir 1 hoja 60×110', 600, 1100, 900, 'casement', { leaves: 1, hinge: 'left' }),
  win('ab_ventana_abrir_2', 'Ventana de abrir 2 hojas 120×110', 1200, 1100, 900, 'casement'),
  win('ab_pano_fijo', 'Paño fijo 100×100', 1000, 1000, 1000, 'fixed', { leaves: 1 }),
  win('ab_banderola', 'Banderola 60×40', 600, 400, 1700, 'awning', { leaves: 1 }),
  win('ab_guillotina', 'Ventana guillotina 80×120', 800, 1200, 900, 'hung')
]

export function getOpeningItem(id) {
  return OPENING_ITEMS.find((o) => o.id === id) || null
}

export const OPENING_STYLES = {
  door: [{ v: 'hinged', label: 'De abrir' }, { v: 'sliding', label: 'Corrediza' }],
  window: [
    { v: 'sliding', label: 'Corrediza' }, { v: 'casement', label: 'De abrir' }, { v: 'fixed', label: 'Paño fijo' },
    { v: 'awning', label: 'Banderola' }, { v: 'hung', label: 'Guillotina' }
  ]
}
