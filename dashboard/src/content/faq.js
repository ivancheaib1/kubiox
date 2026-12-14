// Preguntas frecuentes: UNA sola fuente para la landing (landing/v2/KxFaq.vue) y para los
// datos estructurados FAQPage que se generan al compilar (scripts/prerender.mjs).
// `countries` es el texto de países (la landing lo arma con banderas desde la API;
// el prerender usa el valor por defecto).
export function faqItems(countries = 'Paraguay') {
  return [
    { q: '¿Qué es Kubiox?', a: 'Kubiox es un sistema web para carpinterías y fábricas de muebles a medida: diseñás el mueble en 3D y obtenés al instante la lista de cortes, el plano de corte optimizado de cada placa, los planos de armado, las etiquetas de piezas y el presupuesto para el cliente. Funciona en el navegador, en tablet y en el celular, sin instalar nada.' },
    { q: '¿Cómo pago y cuándo se activa mi cuenta?', a: 'Creás tu cuenta, elegís tu plan y pagás por transferencia o en efectivo. Nos enviás el comprobante y lo aprobamos en el día (máximo 24 hs). El plan se renueva mes a mes.' },
    { q: '¿Puedo cancelar cuando quiera?', a: 'Sí, desde "Mi Plan", sin llamadas ni trámites. Seguís usando Kubiox hasta el fin del mes que ya pagaste y no se te cobra nada más.' },
    { q: '¿Cuánto tardo en hacer un presupuesto?', a: 'Menos de 1 hora. No dibujás pieza por pieza: estirás módulos pre-hechos y parametrizados, ajustás las medidas, agregás accesorios y Kubiox calcula solo la lista de corte, los cantos y el precio. Si el cliente lo aprueba, los cortes pueden estar listos para retirar en 24 hs.' },
    { q: '¿Kubiox tiene CRM para mis clientes?', a: 'Sí. Con un plan activo tenés un CRM interno para manejar todo el flujo de cada cliente: etapas, pasos, cobros y datos completos, sin perder información en el proceso.' },
    { q: '¿Hacen envíos o ponen carpinteros?', a: 'Sí, con un costo adicional: envío con delivery a tu carpintería, obra o taller, y carpinteros disponibles para trabajar directamente en tu proyecto (el costo depende del proyecto).' },
    { q: '¿Kubiox funciona sin internet?', a: 'El diseñador 3D es instalable como app (PWA) y funciona offline en el taller. La sincronización con la nube se hace automáticamente cuando volvés a tener conexión.' },
    { q: '¿En qué países funciona Kubiox?', a: `Por ahora: ${countries}.` },
    { q: '¿Qué pasa si supero el límite de clientes de mi plan?', a: 'No podés cargar clientes nuevos hasta liberar un cupo (borrando alguno) o pasarte a un plan superior. Tus datos existentes nunca se pierden.' },
    { q: '¿Qué métodos de pago aceptan?', a: 'Transferencia bancaria o efectivo (coordinando con nosotros). Muy pronto también pago online con tarjeta de crédito o débito a través de Bancard.' }
  ]
}
