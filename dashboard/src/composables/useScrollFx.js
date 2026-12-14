// Animaciones de la landing, sin librerías:
//  - [data-scroll]: recibe --p (0 → 1) según cuánto entró en pantalla. El CSS lo
//    usa para giros 3D, escalas, cajones que se abren, palabras que se encienden…
//    data-start (fracción de la pantalla donde arranca, 1 = borde de abajo) y
//    data-span (cuánta pantalla dura) ajustan el recorrido. data-next: se mide el
//    elemento SIGUIENTE (pila de tarjetas sticky).
//  - [data-reveal]: suma la clase "in" la primera vez que aparece (entrada suave).
//  - [data-tilt]: con el mouse encima se inclina en 3D (--rx / --ry) y mueve el
//    brillo (--gx / --gy). Solo con mouse; en táctil no hace nada.
// Lo que aparece después (planes y partners llegan de la API) se toma solo
// (MutationObserver). Con "reducir movimiento" todo queda quieto en su estado
// final. Se activa en onMounted (en el pre-generado SSR no hay window).
import { onMounted, onBeforeUnmount } from 'vue'

export function useScrollFx(rootRef) {
  let raf = 0
  let items = []
  let io = null
  let mo = null
  let scanRaf = 0
  let reduce = false
  let canTilt = false
  const seenReveal = new WeakSet()
  const seenTilt = new WeakSet()
  const cleanups = []

  function update() {
    raf = 0
    const vh = window.innerHeight || 800
    for (const el of items) {
      const target = el.dataset.next !== undefined ? el.nextElementSibling : el
      if (!target) { el.style.setProperty('--p', '0'); continue }
      const r = target.getBoundingClientRect()
      if (r.bottom < -vh || r.top > vh * 2) continue // lejos: no se recalcula
      const start = parseFloat(el.dataset.start || '1')
      const span = parseFloat(el.dataset.span || '0.8')
      const p = Math.min(1, Math.max(0, (vh * start - r.top) / (vh * span)))
      el.style.setProperty('--p', p.toFixed(3))
    }
  }
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(update) }

  function addTilt(el) {
    const max = parseFloat(el.dataset.tilt || '8')
    const move = (e) => {
      const r = el.getBoundingClientRect()
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
      el.style.setProperty('--ry', `${((x - 0.5) * 2 * max).toFixed(2)}deg`)
      el.style.setProperty('--rx', `${((0.5 - y) * 2 * max).toFixed(2)}deg`)
      el.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`)
      el.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`)
    }
    const leave = () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg') }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    cleanups.push(() => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave) })
  }

  // Toma los elementos con efectos (también los que aparecen después).
  function scan() {
    scanRaf = 0
    const root = rootRef.value
    if (!root) return
    items = [...root.querySelectorAll('[data-scroll]')]
    for (const el of root.querySelectorAll('[data-reveal]')) {
      if (seenReveal.has(el)) continue
      seenReveal.add(el)
      if (reduce || !io) el.classList.add('in')
      else io.observe(el)
    }
    if (canTilt) {
      for (const el of root.querySelectorAll('[data-tilt]')) {
        if (seenTilt.has(el)) continue
        seenTilt.add(el)
        addTilt(el)
      }
    }
    if (reduce) { for (const el of items) el.style.setProperty('--p', el.dataset.next !== undefined ? '0' : '1') } else update()
  }

  onMounted(() => {
    const root = rootRef.value
    if (!root) return
    reduce = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    canTilt = !reduce && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
    root.classList.add('kx-js') // recién ahora se esconden las entradas (sin JS se ve todo)
    if (reduce) root.classList.add('kx-reduced')
    else {
      io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) }
        }
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 })
      window.addEventListener('scroll', onScroll, { passive: true })
      window.addEventListener('resize', onScroll, { passive: true })
      cleanups.push(() => {
        window.removeEventListener('scroll', onScroll)
        window.removeEventListener('resize', onScroll)
      })
    }
    scan()
    mo = new MutationObserver(() => { if (!scanRaf) scanRaf = requestAnimationFrame(scan) })
    mo.observe(root, { childList: true, subtree: true })
  })

  onBeforeUnmount(() => {
    if (raf) cancelAnimationFrame(raf)
    if (scanRaf) cancelAnimationFrame(scanRaf)
    io?.disconnect()
    mo?.disconnect()
    cleanups.forEach((f) => f())
  })
}
