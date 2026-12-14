// Después de `vite build`: mete el HTML de la landing dentro de dist/index.html
// (solo para "/"), genera el FAQPage (schema.org) desde src/content/faq.js, las
// páginas legales (dist/privacidad.html, ...) desde src/content/legal.js y el
// sitemap con la fecha de hoy. dist/app.html queda como cáscara vacía para el
// resto de las rutas del panel (nginx: "/" → index.html, "/privacidad" →
// privacidad.html, lo demás → app.html).
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { render } from '../dist-ssr/entry-ssr.js'
import { faqItems } from '../src/content/faq.js'
import { LEGAL_PAGES } from '../src/content/legal.js'

const SITE = 'https://kubiox.com'
const dist = new URL('../dist/', import.meta.url)
const indexPath = new URL('index.html', dist)
const shell = readFileSync(indexPath, 'utf8')
copyFileSync(indexPath, new URL('app.html', dist))

function inject(html, body) {
  const out = html.replace('<div id="app"></div>', `<div id="app">${body}</div>`)
  if (!out.includes(body.slice(0, 40))) throw new Error('No se pudo insertar el HTML pre-generado')
  return out
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

// Landing
const landing = await render('/')
const faqLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqItems().map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } }))
}
writeFileSync(indexPath, inject(shell, landing)
  .replace('<!--FAQ_JSONLD-->', `<script type="application/ld+json">${JSON.stringify(faqLd)}</script>`))

// Páginas legales: mismo <head> con título, descripción, canonical y og propios.
for (const p of LEGAL_PAGES) {
  const url = `${SITE}/${p.slug}`
  const title = esc(`${p.title} — Kubiox`)
  const desc = esc(p.description)
  let html = shell
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(/(<meta name="description" content=")[^"]*"/, `$1${desc}"`)
    .replace(/(<link rel="canonical" href=")[^"]*"/, `$1${url}"`)
    .replace(/(<meta property="og:url" content=")[^"]*"/, `$1${url}"`)
    .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${title}"`)
    .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${desc}"`)
    .replace(/(<meta name="twitter:title" content=")[^"]*"/, `$1${title}"`)
    .replace(/(<meta name="twitter:description" content=")[^"]*"/, `$1${desc}"`)
    .replace('<!--FAQ_JSONLD-->', '')
  if (!html.includes(`<link rel="canonical" href="${url}"`)) throw new Error(`Head sin canonical en ${p.slug}`)
  writeFileSync(new URL(`${p.slug}.html`, dist), inject(html, await render(`/${p.slug}`)))
}

// Partners: el texto va pre-generado; los logos los trae el navegador.
{
  const url = `${SITE}/partners`
  const title = 'Partners — Kubiox'
  const desc = 'Empresas con las que Kubiox trabaja directamente: placas, cortes a medida, herrajes y accesorios para carpinterías.'
  const html = shell
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(/(<meta name="description" content=")[^"]*"/, `$1${desc}"`)
    .replace(/(<link rel="canonical" href=")[^"]*"/, `$1${url}"`)
    .replace(/(<meta property="og:url" content=")[^"]*"/, `$1${url}"`)
    .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${title}"`)
    .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${desc}"`)
    .replace('<!--FAQ_JSONLD-->', '')
  writeFileSync(new URL('partners.html', dist), inject(html, await render('/partners')))
}

const today = new Date().toISOString().slice(0, 10)
const urls = [
  { loc: `${SITE}/`, freq: 'weekly', prio: '1.0' },
  { loc: `${SITE}/partners`, freq: 'weekly', prio: '0.6' },
  ...LEGAL_PAGES.map((p) => ({ loc: `${SITE}/${p.slug}`, freq: 'yearly', prio: '0.3' }))
]
writeFileSync(new URL('sitemap.xml', dist), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.freq}</changefreq>
    <priority>${u.prio}</priority>
  </url>`).join('\n')}
</urlset>
`)
console.log(`Landing pre-generada (${Math.round(landing.length / 1024)} KB de HTML) + FAQPage + ${LEGAL_PAGES.length} páginas legales + sitemap.`)
