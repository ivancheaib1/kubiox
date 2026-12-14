// Contenido editable de la landing (kubiox.com): video, imágenes y textos de las
// secciones. Cambiar acá, no en los componentes.

// Video de presentación. Por ahora uno de muestra libre (CC0, MDN); reemplazar
// por el video oficial (mp4 en /public/landing/ o un link directo a un .mp4).
export const PRESENTATION_VIDEO = {
  src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
  type: 'video/mp4',
  poster: ''
}

// Fotos libres de Unsplash y Pexels (se enlazan directo desde sus CDN).
const unsplash = (id, w = 1200) => `https://images.unsplash.com/photo-${id}?w=${w}&q=70&auto=format&fit=crop`
const pexels = (id, w = 1200) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${w}`
export const IMG = {
  cocina: unsplash('1556911220-bff31c812dba', 1600),
  cocina2: unsplash('1565183928294-7063f23ce0f8'),
  living: unsplash('1600607687939-ce8a6c25118c'),
  mueble: unsplash('1595515106969-1ce29566ff1c'),
  desarrollo: unsplash('1550439062-609e1531270e'),
  interiores: unsplash('1581092160562-40aa08e78837'),
  // Fotos libres de Pexels (se enlazan directo desde su CDN)
  carpinteria: pexels(32357250),
  taller: pexels(6790066, 1600),
  cnc: pexels(10119309),
  seccionadora: pexels(37178415),
  canteado: pexels(5059649)
}

// "De tu diseño a la máquina": lo que Kubiox genera solo, sin pasar nada a mano.
export const MACHINE_FLOW = [
  {
    tag: 'CNC',
    title: 'Archivos para tu CNC',
    text: 'CSV de mecanizado y pedido Corte Certo: bisagras, ranuras y guías, pieza por pieza.',
    img: IMG.cnc
  },
  {
    tag: 'Seccionadora',
    title: 'Plano de corte optimizado',
    text: 'Cada placa aprovechada al máximo, respetando sierra y veta.',
    img: IMG.seccionadora
  },
  {
    tag: 'Canteadora',
    title: 'Tapacantos sin errores',
    text: 'Qué cantos lleva cada pieza y los metros por color. Solo los que se ven.',
    img: IMG.canteado
  }
]

export const EXPERTS = [
  { title: 'Expertos en desarrollo', text: 'Desarrolladores con años de experiencia en programación construyeron Kubiox con profesionalismo, con funciones increíbles: 3D en tiempo real, lista de corte y presupuesto automáticos, y archivos listos para tus máquinas.', img: IMG.desarrollo },
  { title: 'Diseñadores de interiores', text: '¡Hecho para que diseñes tu mueble en minutos! Mostrale a tu cliente cómo queda su mueble al instante, con sus medidas y materiales.', img: IMG.interiores },
  { title: 'Carpinteros profesionales', text: 'Hoy diseñar y armar un mueble es tan fácil como hacer clic, arrastrar y enviar a corte.', img: IMG.carpinteria }
]

// "No pelees más con softwares complicados": antes / con Kubiox y los pasos.
// El detalle largo (para buscadores y motores de IA) va en index.html (JSON-LD)
// y en las respuestas de src/content/faq.js — en pantalla, frases cortas.
export const BEFORE = [
  'Diseñar pieza por pieza',
  'Interfaces imposibles de entender',
  'Planillas para pasar medidas'
]
export const AFTER = [
  'Módulos pre-hechos y parametrizados',
  'Cortes, cantos y precio automáticos'
]
export const STEPS = [
  { t: 'Estirá un módulo', d: 'Al ancho, alto y fondo que necesitás.' },
  { t: 'Ajustá las medidas', d: 'Cajones y puertas se acomodan solos.' },
  { t: 'Sumá accesorios', d: 'Herrajes, tiradores y LED, con precio.' },
  { t: 'Enviá el presupuesto', d: 'En unos clics, listo para aprobar.' }
]

// Todo lo que incluye (grilla de funciones).
export const FEATURES = [
  { key: 'crm', big: true, title: 'CRM interno para tus clientes', text: 'Etapas, cobros y datos de cada cliente en un solo lugar. Incluido con tu plan.' },
  { key: 'quote', title: 'Cotizador automático', text: 'El precio sale solo del diseño, con tus precios.' },
  { key: 'ai', title: 'Diseñador con IA', text: 'Describí el ambiente y la IA arma el diseño.' },
  { key: 'engine', title: 'Motor 3D ultra veloz', text: 'Fácil de usar, en el navegador y sin internet.' },
  { key: 'delivery', extra: true, title: 'Envíos con delivery', text: 'A tu carpintería, obra o taller.' },
  { key: 'carpenter', extra: true, title: 'Carpinteros para tu proyecto', text: 'Profesionales que lo fabrican por vos.' }
]

// Para los partners (proveedores de placas y corte).
export const PARTNER_FEATURES = [
  'Pedidos de tus clientes en un panel',
  'Archivos CSV directo a la máquina de corte',
  'Precios de placas, herrajes y cantos automáticos'
]
