// El editor PWA corre en un origen distinto al dashboard:
//  - En dev por IP/localhost: mismo host, puerto 17300.
//  - Bajo el dominio: subdominio `app.` del dominio base (dashboard = dominio base,
//    editor = app.<dominio base>). Funciona con cualquier dominio, sin hardcodear.
export function pwaOrigin() {
  const { origin, hostname, protocol } = window.location
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname === 'localhost') {
    return origin.replace(/:\d+$/, ':17300')
  }
  const base = hostname.replace(/^(www\.|app\.)/, '')
  return `${protocol}//app.${base}`
}
