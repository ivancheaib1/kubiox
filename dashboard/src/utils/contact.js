import axios from 'axios'

// Datos públicos de contacto de ventas (WhatsApp, email, datos bancarios),
// cargados una sola vez por página: los usan el botón flotante y Mi Plan.
let pending = null

export function fetchContactSettings() {
  if (!pending) {
    pending = axios.get('/api/v1/subscriptions/billing-settings')
      .then(({ data }) => data)
      .catch(() => {
        pending = null
        return {}
      })
  }
  return pending
}

export function whatsappLink(number, text) {
  return number ? `https://wa.me/${number}?text=${encodeURIComponent(text)}` : ''
}

// "¿Ya tenés carpintero?": link de WhatsApp para pedir uno (número propio o el de ventas).
export const CARPENTER_TEXT = 'Hola Kubiox, quiero contratar un carpintero para fabricar mis muebles'
export async function carpenterWhatsappLink(text = CARPENTER_TEXT) {
  const s = await fetchContactSettings()
  return whatsappLink(s.carpenter_whatsapp || s.whatsapp_number || '', text)
}

// Botón de un plan "por consulta": correo o WhatsApp, como lo eligió el admin
// (destino vacío = el email o el WhatsApp de ventas).
export function planContact(plan, settings = {}) {
  const label = (plan.contact_label || '').trim() || 'Hablar con ventas'
  const text = `Hola Kubiox, quiero consultar por el plan ${plan.name}`
  if (plan.contact_channel === 'whatsapp') {
    const number = (plan.contact_value || settings.whatsapp_number || '').replace(/\D/g, '')
    if (number) return { label, href: whatsappLink(number, text), channel: 'whatsapp', external: true }
  }
  const email = (plan.contact_channel === 'email' && plan.contact_value?.trim()) || settings.sales_email || 'ventas@kubiox.com'
  return { label, href: `mailto:${email}?subject=${encodeURIComponent('Consulta plan ' + plan.name)}`, channel: 'email', external: false }
}
