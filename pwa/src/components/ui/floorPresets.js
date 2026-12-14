// Pisos listos para elegir (panel Piso): se dibujan en un canvas y se guardan
// como imagen (dataURL), igual que una textura subida por el usuario, así el 3D,
// el render y el guardado los tratan igual. size = mm reales que cubre la imagen.
const PX = 512

function rng(seed) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}
function noise(ctx, amount, seed) {
  const r = rng(seed)
  const img = ctx.getImageData(0, 0, PX, PX)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * amount
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n
  }
  ctx.putImageData(img, 0, 0)
}
function tiles(ctx, n, base, grout, vary, seed) {
  const r = rng(seed)
  const t = PX / n
  ctx.fillStyle = grout
  ctx.fillRect(0, 0, PX, PX)
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const k = Math.round((r() - 0.5) * vary)
    ctx.fillStyle = shade(base, k)
    ctx.fillRect(i * t + 2, j * t + 2, t - 4, t - 4)
  }
}
function planks(ctx, rows, base, seed) {
  const r = rng(seed)
  const h = PX / rows
  for (let j = 0; j < rows; j++) {
    let x = -r() * PX * 0.5
    while (x < PX) {
      const w = PX * (0.35 + r() * 0.4)
      ctx.fillStyle = shade(base, Math.round((r() - 0.5) * 30))
      ctx.fillRect(x, j * h, w, h)
      ctx.strokeStyle = 'rgba(0,0,0,0.09)'
      for (let g = 0; g < 7; g++) {
        const y = j * h + r() * h
        ctx.beginPath(); ctx.moveTo(x, y)
        ctx.bezierCurveTo(x + w / 3, y + (r() - 0.5) * 6, x + 2 * w / 3, y + (r() - 0.5) * 6, x + w, y)
        ctx.stroke()
      }
      ctx.fillStyle = 'rgba(0,0,0,0.35)'
      ctx.fillRect(x, j * h, 2, h)
      x += w
    }
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    ctx.fillRect(0, j * h, PX, 2)
  }
}
function shade(hex, k) {
  const v = parseInt(hex.slice(1), 16)
  const c = (x) => Math.max(0, Math.min(255, x + k))
  return `rgb(${c(v >> 16)},${c((v >> 8) & 255)},${c(v & 255)})`
}

export const FLOOR_PRESETS = [
  { key: 'porcelanato_gris', label: 'Porcelanato gris', size: 1200, draw: (c) => { tiles(c, 2, '#b9bcbf', '#8f9296', 10, 1); noise(c, 10, 2) } },
  { key: 'porcelanato_blanco', label: 'Porcelanato blanco', size: 1200, draw: (c) => { tiles(c, 2, '#eceae6', '#c9c6c0', 8, 3); noise(c, 6, 4) } },
  { key: 'ceramica_beige', label: 'Cerámica beige', size: 1350, draw: (c) => { tiles(c, 3, '#d8c8aa', '#a8987c', 14, 5); noise(c, 12, 6) } },
  { key: 'madera_clara', label: 'Madera clara', size: 1200, draw: (c) => { planks(c, 6, '#c9a26b', 7); noise(c, 10, 8) } },
  { key: 'madera_roble', label: 'Roble', size: 1200, draw: (c) => { planks(c, 6, '#9c6b3c', 9); noise(c, 12, 10) } },
  { key: 'madera_oscura', label: 'Madera oscura', size: 1200, draw: (c) => { planks(c, 6, '#5b3a22', 11); noise(c, 10, 12) } },
  { key: 'cemento', label: 'Cemento alisado', size: 2000, draw: (c) => { c.fillStyle = '#a3a19c'; c.fillRect(0, 0, PX, PX); noise(c, 28, 13) } },
  { key: 'damero', label: 'Damero', size: 600, draw: (c) => {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#2b2b2b' : '#f1f1ef'; c.fillRect(i * PX / 2, j * PX / 2, PX / 2, PX / 2) }
    noise(c, 8, 14)
  } }
]

const cache = new Map()
export function floorPresetImage(key) {
  if (cache.has(key)) return cache.get(key)
  const p = FLOOR_PRESETS.find((x) => x.key === key)
  if (!p || typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = PX
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  p.draw(ctx)
  const url = canvas.toDataURL('image/jpeg', 0.85)
  cache.set(key, url)
  return url
}
