import axios from 'axios'

// Arma el bloque de marca para los exportadores a partir del usuario logueado.
// logoDataUrl queda null si no hay logo o si falla la descarga (nunca bloquea
// la exportación por esto — el PDF/Excel sale igual, sin logo). logoWidth/
// logoHeight son el tamaño real (px) del logo, medido acá una sola vez, para
// que quien lo dibuje (PDFExporter) lo ajuste sin deformarlo.
export async function buildExportProfile(user, accessToken) {
  const businessName = user?.business_name || user?.full_name || 'Kubiox'
  const profile = {
    businessName,
    phone: user?.phone || '',
    address: user?.address || '',
    website: user?.website || '',
    ruc: user?.ruc || '',
    city: user?.city || '',
    logoDataUrl: null,
    logoWidth: 0,
    logoHeight: 0
  }
  if (!user?.has_logo) return profile
  try {
    const { data } = await axios.get('/api/v1/users/me/logo', {
      responseType: 'blob',
      headers: { Authorization: `Bearer ${accessToken}` }
    })
    profile.logoDataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = reject
      reader.readAsDataURL(data)
    })
    const size = await measureImage(profile.logoDataUrl)
    profile.logoWidth = size.width
    profile.logoHeight = size.height
  } catch {
    // sin logo esta vez, no es motivo para cortar la exportación
  }
  return profile
}

// Tamaño real de una imagen data: URL. Nunca rechaza: si falla (navegador
// raro, imagen corrupta), devuelve 0×0 y quien dibuja el logo cae a un
// tamaño por defecto en vez de romper la exportación.
function measureImage(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => resolve({ width: 0, height: 0 })
    img.src = dataUrl
  })
}
