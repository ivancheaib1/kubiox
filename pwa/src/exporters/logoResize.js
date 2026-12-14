// Copia de dashboard/src/utils/logo.js: mismo tamaño/formato de logo que al subirlo desde Mi Perfil.
// Caja máxima (px) del logo subido — 500×500 si es tipo ícono/redondo (ancho
// y alto casi iguales), 300×200 si es más ancho que alto. Nunca agranda un
// logo más chico, solo achica los que se pasan de la caja.
const _LOGO_ICON_BOX = { maxW: 500, maxH: 500 }
const _LOGO_WORDMARK_BOX = { maxW: 300, maxH: 200 }

// Redimensiona en el navegador antes de subir, y re-codifica siempre como
// PNG (simplifica: el backend siempre recibe el mismo formato, y evita dejar
// logos huérfanos en MinIO si antes se subió con otra extensión). Si algo
// falla (imagen corrupta, canvas no disponible), devuelve null — quien llama
// sube el archivo original tal cual, nunca se bloquea la subida por esto.
export async function resizeLogoForUpload(file) {
  try {
    const objectUrl = URL.createObjectURL(file)
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = reject
      el.src = objectUrl
    })
    URL.revokeObjectURL(objectUrl)
    const { naturalWidth: w, naturalHeight: h } = img
    if (!w || !h) return null
    const isIcon = w / h >= 0.85 && w / h <= 1.15
    const box = isIcon ? _LOGO_ICON_BOX : _LOGO_WORDMARK_BOX
    const scale = Math.min(box.maxW / w, box.maxH / h, 1)
    const outW = Math.round(w * scale)
    const outH = Math.round(h * scale)
    const canvas = document.createElement('canvas')
    canvas.width = outW
    canvas.height = outH
    canvas.getContext('2d').drawImage(img, 0, 0, outW, outH)
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  } catch {
    return null
  }
}
