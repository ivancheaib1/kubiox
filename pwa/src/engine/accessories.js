// Accesorios: cajas con medidas reales + ícono/etiqueta para planificar espacio
// (heladera, cocina, vajilla, etc.). No son muebles paramétricos: sin piezas de
// corte, sin BOM, sin presupuesto — solo referencia visual de tamaño y lugar.
export const ACCESSORIES = [
  { id: 'heladera', name: 'Heladera', icon: '🧊', defaults: { width: 700, height: 1800, depth: 700 } },
  { id: 'refrigerador', name: 'Refrigerador', icon: '❄️', defaults: { width: 600, height: 850, depth: 600 } },
  { id: 'freezer', name: 'Freezer', icon: '🥶', defaults: { width: 600, height: 850, depth: 650 } },
  { id: 'cocina', name: 'Cocina', icon: '🍳', defaults: { width: 600, height: 850, depth: 600 } },
  { id: 'anafe', name: 'Anafe', icon: '🔥', defaults: { width: 600, height: 50, depth: 520 } },
  // Campana integrable (va adentro de la alacena de campana). Medidas estándar
  // de ancho y profundidad en el panel; igual se puede poner cualquier medida.
  { id: 'campana', name: 'Campana', icon: '💨', defaults: { width: 600, height: 180, depth: 350 }, sizes: { width: [600, 800, 900], depth: [350, 400, 500, 550] } },
  { id: 'horno_electrico', name: 'Horno eléctrico sencillo', icon: '♨️', defaults: { width: 450, height: 350, depth: 400 } },
  { id: 'microondas', name: 'Microondas', icon: '📦', defaults: { width: 480, height: 280, depth: 400 } },
  { id: 'horno_digital', name: 'Horno moderno digital', icon: '⏲️', defaults: { width: 560, height: 450, depth: 550 } },
  { id: 'cubiertos', name: 'Cubiertos (set)', icon: '🧰', defaults: { width: 250, height: 50, depth: 150 } },
  { id: 'cuchillos', name: 'Cuchillos varios', icon: '🔪', defaults: { width: 250, height: 30, depth: 100 } },
  { id: 'tenedores', name: 'Tenedores', icon: '🍴', defaults: { width: 200, height: 30, depth: 100 } },
  { id: 'platos', name: 'Platos (set)', icon: '🍽️', defaults: { width: 270, height: 150, depth: 270 } },
  { id: 'vasos', name: 'Vasos', icon: '🥛', defaults: { width: 70, height: 120, depth: 70 } },
  { id: 'copas', name: 'Copas', icon: '🍷', defaults: { width: 80, height: 180, depth: 80 } },
  // Ambientación (Diseñá con IA arma dormitorios, living y comedor con estos).
  // decor: sin etiqueta en el visor salvo cuando están seleccionados (son muchos).
  { id: 'cama_1_plaza', name: 'Cama 1 plaza', icon: '🛏️', defaults: { width: 900, height: 550, depth: 1950 } , decor: true },
  { id: 'cama_2_plazas', name: 'Cama 2 plazas', icon: '🛏️', defaults: { width: 1400, height: 550, depth: 1950 } , decor: true },
  { id: 'cama_queen', name: 'Cama queen', icon: '🛏️', defaults: { width: 1600, height: 550, depth: 2000 } , decor: true },
  { id: 'cama_king', name: 'Cama king', icon: '🛏️', defaults: { width: 2000, height: 550, depth: 2000 } , decor: true },
  { id: 'sofa_3', name: 'Sofá 3 cuerpos', icon: '🛋️', defaults: { width: 2100, height: 850, depth: 900 } , decor: true },
  { id: 'sofa_2', name: 'Sofá 2 cuerpos', icon: '🛋️', defaults: { width: 1600, height: 850, depth: 900 } , decor: true },
  { id: 'sillon', name: 'Sillón', icon: '💺', defaults: { width: 850, height: 850, depth: 850 } , decor: true },
  { id: 'silla', name: 'Silla', icon: '🪑', defaults: { width: 450, height: 900, depth: 500 } , decor: true },
  { id: 'tv', name: 'Televisor 55"', icon: '📺', defaults: { width: 1240, height: 720, depth: 80 } , decor: true }
]

export function getAccessory(id) {
  return ACCESSORIES.find((a) => a.id === id) || null
}
