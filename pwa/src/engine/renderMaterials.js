// pwa/src/engine/renderMaterials.js
//
// Mapa de material de catálogo (database/seeds/materials.sql) → textura
// real para el Estudio de render (spec render-studio-design.md §3).
// Solo produce DESCRIPTORES de material — sin depender de three.js — para
// que sea testeable sin DOM; ThreeViewer.vue arma el THREE.Material real
// a partir de esto (ver renderStudioMaterialFor en la Task 3).
//
// Texturas bajo pwa/public/textures/, CC0 (sin atribución obligatoria):
// - melamina-blanca.jpg: ambientCG "Plastic010" (plástico blanco liso),
//   mapa Color extraído de https://ambientcg.com/get?file=Plastic010_1K-JPG.zip
//   (ficha: https://ambientcg.com/view?id=Plastic010). No existe un
//   material "melamina/laminado" propiamente dicho en el banco; este
//   plástico blanco liso es el más parecido a un laminado claro sin veta.
// - melamina-negra.jpg: ambientCG "Plastic006" (plástico negro liso/brillante),
//   mapa Color extraído de https://ambientcg.com/get?file=Plastic006_1K-JPG.zip
//   (ficha: https://ambientcg.com/view?id=Plastic006).
// - melamina-roble.jpg: Poly Haven "Oak Veneer 01" (veta de roble clara/rubia),
//   https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/oak_veneer_01/oak_veneer_01_diff_1k.jpg
//   (ficha: https://polyhaven.com/a/oak_veneer_01).
// - melamina-nogal.jpg: Poly Haven "Natural Walnut Veneer" (veta de nogal oscura/rojiza),
//   https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/natural_walnut_veneer/natural_walnut_veneer_diff_1k.jpg
//   (ficha: https://polyhaven.com/a/natural_walnut_veneer).
// - mdf-crudo.jpg: Poly Haven "Oriented Strand Board" (OSB — tablero de
//   fibra/viruta prensada sin recubrimiento). Ni Poly Haven ni ambientCG
//   tienen un material "MDF" propiamente dicho; este OSB es la textura de
//   aglomerado/fibra cruda más parecida disponible en ambos bancos,
//   https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/oriented_strand_board/oriented_strand_board_diff_1k.jpg
//   (ficha: https://polyhaven.com/a/oriented_strand_board).

export const RENDER_MATERIAL_SPECS = {
  'MEL-BLA-18': { kind: 'grain', textureUrl: '/textures/melamina-blanca.jpg', tileScaleM: 0.6, roughness: 0.55 },
  'MEL-BLA-15': { kind: 'grain', textureUrl: '/textures/melamina-blanca.jpg', tileScaleM: 0.6, roughness: 0.55 },
  'MEL-NEG-18': { kind: 'grain', textureUrl: '/textures/melamina-negra.jpg', tileScaleM: 0.6, roughness: 0.5 },
  'MEL-ROB-18': { kind: 'grain', textureUrl: '/textures/melamina-roble.jpg', tileScaleM: 0.5, roughness: 0.6 },
  'MEL-NOG-18': { kind: 'grain', textureUrl: '/textures/melamina-nogal.jpg', tileScaleM: 0.5, roughness: 0.6 },
  'MDF-CRU-18': { kind: 'grain', textureUrl: '/textures/mdf-crudo.jpg', tileScaleM: 0.4, roughness: 0.9 },
  'MDF-CRU-5': { kind: 'grain', textureUrl: '/textures/mdf-crudo.jpg', tileScaleM: 0.4, roughness: 0.9 },
  'MDF-CRU-3': { kind: 'grain', textureUrl: '/textures/mdf-crudo.jpg', tileScaleM: 0.4, roughness: 0.9 },
  // Vidrio/espejo: material físico, no textura de imagen (spec §3.2).
  'VID-TRA-4': { kind: 'glass', roughness: 0.05, transmission: 0.9, ior: 1.5 },
  'ESP-PLA-3': { kind: 'mirror', roughness: 0.05, metalness: 1 },
}

// Devuelve el descriptor para un código de catálogo, o null si no hay
// entrada (la pieza cae al tratamiento "sin textura" — spec §3.3/§5,
// nunca debe lanzar).
export function renderMaterialSpecFor(materialId) {
  return RENDER_MATERIAL_SPECS[materialId] || null
}

// repeatX/repeatY para que el RepeatWrapping cubra la pieza con mosaicos
// del tamaño real elegido (tileScaleM, en metros) — mismo cálculo que ya
// usa la textura de módulo custom en ThreeViewer.vue
// (env.dimensions.length / texSizeMm). sizeM es [ancho, alto, profundo]
// en metros (dimensiones reales de la pieza). Solo aplica a materiales
// 'grain' — vidrio/espejo no tienen textura que tilear.
export function tileRepeatFor(spec, sizeM) {
  if (!spec || spec.kind !== 'grain' || !spec.tileScaleM) return [1, 1]
  const [w, , d] = sizeM
  return [Math.max(1, w / spec.tileScaleM), Math.max(1, d / spec.tileScaleM)]
}
