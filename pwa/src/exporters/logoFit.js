// Caja máxima (mm) para el logo en el encabezado de marca del PDF — 24×24 si
// el logo es tipo ícono/redondo (ancho y alto casi iguales), 34×20 si es más
// ancho que alto (wordmark). Sin proporción conocida (logo viejo sin medir, o
// medición fallida) se trata como ícono: es la caja más chica de las dos, así
// nunca se pasa de la página. Función pura, sin dependencias de jsPDF, para
// poder testearla sin cargar el resto del exportador.
export function fitLogo(naturalW, naturalH) {
  const isIcon = !naturalW || !naturalH || (naturalW / naturalH >= 0.85 && naturalW / naturalH <= 1.15)
  const box = isIcon ? { maxW: 24, maxH: 24 } : { maxW: 34, maxH: 20 }
  if (!naturalW || !naturalH) return { w: box.maxW, h: box.maxH }
  const scale = Math.min(box.maxW / naturalW, box.maxH / naturalH)
  return { w: naturalW * scale, h: naturalH * scale }
}
