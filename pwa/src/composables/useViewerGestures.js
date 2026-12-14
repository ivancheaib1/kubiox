// Clasificador puro de gestos del visor. La tabla vive en el spec A8.
// NOTA: `resolveGesture` es puro y está cubierto por los tests de la Task 4. El
// composable de abajo NO lo llama (el fallback sancionado de la Task 9 solo
// clasifica por nº de dedos crudo); se mantiene exportado como interfaz pública.
export function resolveGesture({ pointerCount, tool, startedOnEmpty, fromRightEdge }) {
  if (pointerCount >= 3) return 'pan'
  if (pointerCount === 2) return 'orbit-zoom-pan'
  if (pointerCount === 1) {
    if (fromRightEdge) return 'tray-drag'
    const isSelect = tool === 'select' || tool === null || tool === undefined
    if (isSelect && startedOnEmpty) return 'none'
    return 'tool-action'
  }
  return 'none'
}

// Centroide (promedio) de una lista de puntos {x, y}. Puro y testeable — lo usa
// el paneo de 3 dedos para seguir el "centro de masa" de los dedos apoyados.
export function centroidOf(points) {
  if (!points || !points.length) return { x: 0, y: 0 }
  let sx = 0
  let sy = 0
  for (const p of points) {
    sx += p.x
    sy += p.y
  }
  return { x: sx / points.length, y: sy / points.length }
}

// Composable de gestos táctiles del visor (Task 9).
//
// IMPORTANTE — se cablea JUNTO a los handlers de puntero que YA tiene
// ThreeViewer (selección / mover / rotar / regla / extruir + long-press de 600ms
// + onDblClick de mouse). Este composable NO los reescribe ni los reemplaza:
// registra sus PROPIOS listeners en el mismo domElement, solo actúa sobre
// eventos `pointerType === 'touch'` y solo agrega lo que falta:
//
//   - 2 dedos  -> órbita + pellizco-zoom (pre-arma `controls.touches.TWO =
//     DOLLY_ROTATE`; OrbitControls 0.171 no soporta órbita+zoom+pan simultáneos
//     en 2 dedos, el pan queda para 3 dedos).
//   - 3 dedos  -> paneo (manual: OrbitControls 0.171 no tiene gesto de 3 dedos;
//     al haber 3 punteros OrbitControls queda en estado NONE por su cuenta, así
//     que deshabilitamos `controls.enabled` mientras dura y paneamos vía
//     callback `onPan(dx, dy)`).
//   - Doble-tap táctil (2 taps <300ms y <16px) -> `onDoubleTapObject` /
//     `onDoubleTapEmpty`.
//   - Swipe desde el borde derecho -> `onTrayEdgeSwipe`.
//
// El gesto de 1 dedo se deja INTACTO a los handlers existentes de ThreeViewer
// (orbitar arrastrando 1 dedo sigue funcionando; seleccionar/mover/rotar igual).
//
// `toolBusy()` -> true mientras un arrastre restringido de 1 dedo está en curso
// (mover módulo, esquina, borde, gizmo, rotar, extruir, mover/empujar abertura).
// Esos handlers ponen `controls.enabled = false` para su duración; ANTES de la
// Task 9 apoyar un 2º dedo era inocuo porque `OrbitControls.onPointerDown`
// cortaba en `enabled === false`. El composable NO debe volver a habilitar la
// cámara encima de esos arrastres: cada escritura a `controls.enabled` /
// `controls.touches` se salta si `toolBusy()`.
export function useViewerGestures(opts = {}) {
  const {
    domElement,
    controls,
    THREE,
    toolBusy = () => false,
    pickAt = () => null,
    onDoubleTapObject = () => {},
    onDoubleTapEmpty = () => {},
    onTrayEdgeSwipe = () => {},
    onPan = () => {},
    // false mientras el doble-tap no debe hacer zoom (ej. herramientas de
    // precisión: cada toque marca un punto y dos seguidos no son un zoom).
    doubleTapEnabled = () => true
  } = opts

  if (!domElement || !controls || !THREE) {
    return { dispose() {} }
  }

  const EDGE_PX = 24 // ancho de la zona "borde derecho" para el swipe de bandeja
  const TRAY_SWIPE_PX = 40 // desplazamiento hacia la izquierda que dispara la bandeja
  const DOUBLE_TAP_MS = 300
  const DOUBLE_TAP_PX = 16
  const TAP_MOVE_PX = 10 // más de esto y el tap ya no cuenta como tap

  const TOUCH = THREE.TOUCH || {}
  const ORIG_TWO = controls.touches ? controls.touches.TWO : undefined

  const pointers = new Map() // pointerId -> { x, y, sx, sy }
  let lastTap = { t: 0, x: 0, y: 0 }
  let trayArmed = false // el gesto de 1 dedo empezó pegado al borde derecho
  let trayFired = false
  let panPrev = null // centroide previo mientras hay >= 3 dedos

  const activePoints = () => Array.from(pointers.values()).map((p) => ({ x: p.x, y: p.y }))

  function onDown(e) {
    if (e.pointerType !== 'touch') return
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY })
    const count = pointers.size

    if (count === 1) {
      trayArmed = e.clientX >= domElement.clientWidth - EDGE_PX
      trayFired = false
    }

    // Un arrastre restringido de 1 dedo (mover/rotar/extruir/…) es el dueño de la
    // cámara ahora mismo: no tocar controls.
    if (toolBusy()) return

    if (count === 1 && controls.touches) {
      // Pre-armar la órbita de 2 dedos: si el usuario apoya un 2º dedo,
      // OrbitControls ya lee DOLLY_ROTATE (órbita + pellizco-zoom).
      controls.touches.TWO = TOUCH.DOLLY_ROTATE
    }

    if (count >= 3) {
      // OrbitControls 0.171 no maneja 3 dedos: queda en estado NONE solo.
      // Lo deshabilitamos explícitamente y paneamos a mano.
      controls.enabled = false
      panPrev = centroidOf(activePoints())
    } else if (count === 2) {
      // 2 dedos = navegar siempre; recuperar de cualquier estado atascado.
      controls.enabled = true
    }
  }

  function onMove(e) {
    const p = pointers.get(e.pointerId)
    if (!p) return
    p.x = e.clientX
    p.y = e.clientY
    const count = pointers.size

    if (count >= 3) {
      if (toolBusy()) return
      const c = centroidOf(activePoints())
      if (panPrev) onPan(c.x - panPrev.x, c.y - panPrev.y)
      panPrev = c
      return
    }

    if (count === 1 && trayArmed && !trayFired) {
      // Un arrastre restringido de 1 dedo (mover módulo, esquina, gizmo…) es el
      // dueño del gesto: no abrir la bandeja aunque haya empezado junto al borde.
      if (toolBusy()) return
      const dx = e.clientX - p.sx
      if (dx <= -TRAY_SWIPE_PX) {
        trayFired = true
        onTrayEdgeSwipe()
      }
    }
  }

  function endPointer(e) {
    const p = pointers.get(e.pointerId)
    if (!p) return
    const wasCount = pointers.size
    const moved = Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > TAP_MOVE_PX
    pointers.delete(e.pointerId)
    const now = pointers.size

    // Doble-tap táctil: solo si este era el único dedo, casi sin moverse y no
    // se consumió como swipe de bandeja.
    if (wasCount === 1 && !moved && !trayFired && e.type === 'pointerup' && doubleTapEnabled()) {
      const t = (typeof performance !== 'undefined' ? performance.now() : Date.now())
      if (
        t - lastTap.t < DOUBLE_TAP_MS &&
        Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < DOUBLE_TAP_PX
      ) {
        lastTap = { t: 0, x: 0, y: 0 }
        let hit = null
        try {
          hit = pickAt(e)
        } catch {
          hit = null
        }
        if (hit) onDoubleTapObject(hit)
        else onDoubleTapEmpty()
      } else {
        lastTap = { t, x: e.clientX, y: e.clientY }
      }
    }

    if (now < 3) panPrev = null
    else panPrev = centroidOf(activePoints())

    if (now === 0) {
      trayArmed = false
      trayFired = false
    }

    // No re-habilitar la cámara encima de un arrastre restringido en curso.
    if (toolBusy()) return
    if (now < 3) controls.enabled = true
    if (now === 0 && controls.touches) controls.touches.TWO = ORIG_TWO
  }

  domElement.addEventListener('pointerdown', onDown)
  domElement.addEventListener('pointermove', onMove)
  domElement.addEventListener('pointerup', endPointer)
  domElement.addEventListener('pointercancel', endPointer)

  return {
    dispose() {
      domElement.removeEventListener('pointerdown', onDown)
      domElement.removeEventListener('pointermove', onMove)
      domElement.removeEventListener('pointerup', endPointer)
      domElement.removeEventListener('pointercancel', endPointer)
      pointers.clear()
      // Restaurar SIEMPRE el estado base de OrbitControls (sin condicionar a
      // toolBusy): el componente se está desmontando.
      if (controls.touches) controls.touches.TWO = ORIG_TWO
      controls.enabled = true
    }
  }
}
