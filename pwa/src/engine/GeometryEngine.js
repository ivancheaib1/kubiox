// Convierte piezas del motor (mm, coords de módulo) a objetos de render (metros, coords de mundo).
// Aplica rotación del módulo (rotation_y en grados, alrededor del centro del módulo).
import { ledGeometry, LED_COLORS } from './Led.js'
import { panelOverlap } from './Hinges.js'

const MM = 1 / 1000

export const TYPE_COLORS = {
  back: 0xd2b48c,
  french_cleat: 0xc9a876,
  drawer_box: 0xc8b89a,
  handle: 0x9ca3af,
  leg_square_tube: 0x1c1c1c,
  leg_round_tube: 0x1c1c1c,
  // Isla de cocina
  stone_top: 0x3b3b3b,
  cooktop: 0x0d0d0d,
  stool_seat: 0x6b4f3a,
  stool_post: 0x1c1c1c,
  iron_tube: 0x1c1c1c,
  angle_bracket: 0x8a8f96, // escuadras metálicas bajo la tapa
  slide_rail: 0xb8bcc2, // riel de aluminio de las corredizas
  drawer_slide: 0xa9adb3, // guías de cajón (acero zincado)
  leg_adjustable: 0x2a2c30, // patas regulables (plástico negro)
  default: 0xf5f5f0
}

export const parseHex = (hex) => parseInt(hex.replace('#', ''), 16)
export const GLASS_TINT_HEX = { clear: '#cfe8ef', bronze: '#b08d57', grey: '#8a9199' }

// Offset (mm) de un punto local (cx,cz, en coords de módulo) respecto al
// centro del módulo, después de rotar rotation_y — misma cuenta que usa
// toRenderObjects para posicionar cada pieza, extraída para reusarla en
// pieceWorldPosition (anclaje del push/pull, ver ThreeViewer.vue).
function rotatedLocalOffset(cx, cz, width, depth, rotationYDeg) {
  const theta = ((rotationYDeg || 0) * Math.PI) / 180
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  const WC = (width || 0) / 2
  const DC = (depth || 0) / 2
  const ox = cx - WC
  const oz = cz - DC
  return {
    rx: WC + ox * cos + oz * sin,
    rz: DC - ox * sin + oz * cos
  }
}

// Posición mundial (mm) de un punto local (cx,cy,cz) de un módulo — mismo
// cálculo que ubica cada pieza en toRenderObjects, pero para un punto
// cualquiera (no necesariamente una pieza real). La usa el push/pull para
// anclar el extremo que NO se arrastra: en vez de asumir a ciegas "el módulo
// crece siempre desde su esquina de origen" (falso para una pieza `single`
// como una pared — su geometría es una caja centrada, así que estirar el
// ancho corre AMBOS extremos por igual, ver bug 2026-09-1X), se calcula la
// posición real del punto ancla antes y después del cambio de medida y se
// corrige transform.x/y/z para que esa posición no se mueva ni un mm.
export function pieceWorldPosition({ cx, cy, cz, width, depth, transform }) {
  const { rx, rz } = rotatedLocalOffset(cx, cz, width, depth, transform.rotation_y)
  return { x: transform.x + rx, y: (transform.y || 0) + cy, z: transform.z + rz }
}

function boardTextureFor(p, module, boardTextures, isBack) {
  const bt = boardTextures?.[p.material_id]
  if (!bt?.image || p.type === 'handle' || p.custom_color || p.glass) return null
  // El color o la textura propios del mueble mandan (salvo en los fondos de otra placa).
  if (!isBack && (module.parameters?.custom_color || module.parameters?.custom_texture)) return null
  return { image: bt.image, grain: bt.grain || 'vertical', sizeMm: +bt.size_mm > 0 ? +bt.size_mm : 800, axis: grainAxisOf(p) }
}

// Eje del mueble (x ancho, y alto, z profundo) por el que corre la veta de la pieza:
// 'vertical' = a lo alto, 'horizontal' = a lo ancho; si ese eje es el espesor, de
// frente a fondo. Sin veta elegida: a lo largo de la medida mayor de su cara.
export function grainAxisOf(p) {
  const b = p.box || {}
  const size = { x: b.sx || 0, y: b.sy || 0, z: b.sz || 0 }
  const thin = ['x', 'y', 'z'].reduce((a, k) => (size[k] < size[a] ? k : a), 'x')
  if (p.grain_direction === 'vertical' || p.grain_direction === 'horizontal') {
    const axis = p.grain_direction === 'vertical' ? 'y' : 'x'
    return axis === thin ? 'z' : axis
  }
  return ['x', 'y', 'z'].filter((k) => k !== thin).reduce((a, k) => (size[k] > size[a] ? k : a))
}

// boardTextures: texturas de las placas de la cuenta ({ código: { image, grain, size_mm } },
// Materiales y precios): cada pieza de esa placa la lleva, orientada según su veta.
export function toRenderObjects(module, materialColors = {}, boardTextures = {}) {
  const t = module.transform || { x: 0, y: 0, z: 0, rotation_y: 0 }
  const theta = ((t.rotation_y || 0) * Math.PI) / 180
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  const WC = (module.parameters?.width || 0) / 2
  const HC = (module.parameters?.height || 0) / 2
  const DC = (module.parameters?.depth || 0) / 2
  const DEG = Math.PI / 180
  const moduleRotation = [(t.rotation_x || 0) * DEG, (t.rotation_y || 0) * DEG, (t.rotation_z || 0) * DEG]
  const moduleCenter = [(t.x + WC) * MM, ((t.y || 0) + HC) * MM, (t.z + DC) * MM]
  const customColor = module.parameters?.custom_color

  return module.pieces.map((p) => {
    let color = TYPE_COLORS[p.type] ?? TYPE_COLORS.default
    const hex = materialColors[p.material_id]
    if (hex && p.type !== 'handle') color = parseHex(hex)
    // El color/textura del mueble no pinta el fondo ni los fondos de cajón de otra placa
    // (MDF 3mm); el fondo de cajón de la misma placa del mueble sí lleva su color.
    const isBack = p.type === 'back' || (/^Fondo cajón/.test(p.name) && p.material_id !== module.parameters?.material_id)
    if (customColor && p.type !== 'handle' && !isBack) color = parseHex(customColor)
    if (p.custom_color && p.type !== 'handle') color = parseHex(p.custom_color)
    // Vidrio: siempre translúcido, con su tinte (no se pinta con el color del mueble).
    if (p.glass) color = parseHex(GLASS_TINT_HEX[p.glass_tint] || GLASS_TINT_HEX.clear)

    // Offset local del punto de bisagra (para que el tirador gire con su puerta)
    let hingeOffsetX = null
    let hingeOffsetY = null
    if (p.type === 'handle' && p.hinge_ref && (p.hinge_ref.hinge === 'top' || p.hinge_ref.hinge === 'bottom')) {
      // Tirador de puerta abatible: gira con la puerta sobre su canto de arriba/abajo
      const edge = p.hinge_ref.hinge === 'top' ? p.hinge_ref.cy + p.hinge_ref.sy / 2 : p.hinge_ref.cy - p.hinge_ref.sy / 2
      hingeOffsetY = (edge - p.box.cy) * MM
    } else if (p.type === 'handle' && p.hinge_ref) {
      const edge = p.hinge_ref.hinge === 'left'
        ? p.hinge_ref.cx - p.hinge_ref.sx / 2
        : p.hinge_ref.cx + p.hinge_ref.sx / 2
      hingeOffsetX = (edge - p.box.cx) * MM
    }

    const ox = p.box.cx - WC
    const oz = p.box.cz - DC
    const rx = WC + ox * cos + oz * sin
    const rz = DC - ox * sin + oz * cos

    return {
      id: p.id,
      moduleId: module.id,
      moduleDepth: module.parameters?.depth || 560,
      name: p.name,
      type: p.type,
      hinge: p.hinge || 'left',
      sliding: !!p.sliding,
      slideDistance: (p.slideDistance || 0) * MM,
      dims: `${p.dimensions.width}×${p.dimensions.height}×${p.dimensions.depth}`,
      size: [p.box.sx * MM, p.box.sy * MM, p.box.sz * MM],
      position: [
        (t.x + rx) * MM,
        (t.y + p.box.cy) * MM,
        (t.z + rz) * MM
      ],
      rotationY: theta,
      // Luz LED empotrada: ranura y tira en coordenadas de la pieza (m), con su color.
      led: p.led ? (() => {
        const g = ledGeometry(p.box, p.led, { x: WC, y: HC, z: DC })
        const toM = (v) => [v.x * MM, v.y * MM, v.z * MM]
        // normal: hacia afuera de la cara donde está la ranura (para dibujar la luz por delante de la placa).
        const normal = [0, 0, 0]
        normal[['x', 'y', 'z'].indexOf(g.thin)] = g.faceSign
        return { groove: { pos: toM(g.channel.pos), size: toM(g.channel.size) }, strip: { pos: toM(g.strip.pos), size: toM(g.strip.size) }, normal, across: ['x', 'y', 'z'].indexOf(g.across), color: (LED_COLORS[p.led.color] || LED_COLORS.warm).hex }
      })() : null,
      // Cazoletas de bisagra (puertas): centros en la cara de adentro, en m desde el centro de la pieza.
      // Para dibujar la bisagra completa: lado (edge), cuánto entra el panel detrás del
      // canto (overlap), dónde va la placa (setback desde la cara de adentro) y los tornillos.
      hingeCups: p.type === 'door' && p.hinges?.holes?.length && p.box.sz <= Math.min(p.box.sx, p.box.sy)
        ? {
            d: p.hinges.cup * MM, edge: p.hinges.edge,
            overlap: panelOverlap(p.hinges.type, module.parameters?.thickness || 18) * MM,
            setback: p.hinges.plate_setback * MM, spacing: p.hinges.plate_spacing * MM,
            pts: p.hinges.holes.map((h) => [(h.x - p.box.sx / 2) * MM, (h.y - p.box.sy / 2) * MM])
          }
        : null,
      // Tornillos a marcar (ej. armado del zócalo interno): posición en la pieza (m) y normal.
      screws: (p.machining || []).filter((m) => m.type === 'screw').map((m) => ({ p: [m.pos.x * MM, m.pos.y * MM, m.pos.z * MM], n: m.normal })),
      banding: p.banding_thickness > 0 && p.edge_banding?.length
        ? { sides: p.banding_sides_3d || p.edge_banding, color: p.banding_color || '#84cc16', profile: p.banding_profile || 'flat' }
        : null,
      drawerIndex: p.drawer_index || null,
      tray: !!p.tray,
      glass: !!p.glass,
      hingeOffsetX,
      hingeOffsetY,
      hingeAxis: p.hinge_axis || 'x',
      mirrored: !!p.mirrored,
      swingMax: p.swing_max || null,
      joined: p.joined || null,
      joinedWith: p.joined_with || p.joined?.with || null,
      cleatSide: p.cleat_side || null,
      edgeBevel: p.edge_bevel || null,
      calado: p.calado || null,
      pieceRotY: p.box.ry || 0,
      // Caños inclinados de las patas de hierro (trapecio, en X): giro sobre el eje X.
      pieceRotX: p.box.rx || 0,
      // Perfil tirador (p/ placa o Versatile): forma propia; y los tiradores de las
      // puertas del esquinero van colgados de su puerta (attach_to).
      handleProfile: p.handle_profile || null,
      profileAxis: p.profile_axis || 'x',
      attachTo: p.attach_to || null,
      cutAngleStart: p.cutAngleStart ?? 90,
      cutAngleEnd: p.cutAngleEnd ?? 90,
      shape: p.shape || null,
      // Posición local respecto al centro del módulo (para rotación en 3 ejes en el visor)
      local: [(p.box.cx - WC) * MM, (p.box.cy - HC) * MM, (p.box.cz - DC) * MM],
      moduleCenter,
      moduleRotation,
      // Un color libre por pieza (B2 Pintar) gana también sobre la textura de
      // módulo — si no, pintar una pieza en un módulo con textura no se vería.
      texture: (module.parameters?.custom_texture && !p.custom_color && p.type !== 'handle' && p.type !== 'back' && !(/^Fondo cajón/.test(p.name) && p.material_id !== module.parameters?.material_id)) ? module.parameters.custom_texture : null,
      boardTexture: boardTextureFor(p, module, boardTextures, isBack),
      color
    }
  })
}
