// pwa/src/engine/SpaceTree.js
// Árbol binario de subdivisión del interior de un mueble — funciones puras,
// sin THREE.js, mismo patrón que engine/Placement.js. Un espacio es una hoja
// vacía ({split:null}) o un nodo dividido en 2 hijos (split:'h' = estante
// horizontal, apila arriba/abajo; split:'v' = divisor vertical, lado a lado).
// `ratio` es la fracción de alto ('h') o ancho ('v') que le toca a children[0].
// Los "path" son arrays de 0/1 que ubican un nodo siguiendo children[path[0]],
// children[path[1]]... desde la raíz — path:[] es la raíz misma.

export function shelvesToTree(count) {
  function build(leavesLeft) {
    if (leavesLeft <= 1) return { split: null }
    const ratio = 1 / leavesLeft
    return { split: 'h', ratio, children: [{ split: null }, build(leavesLeft - 1)] }
  }
  return build(count + 1)
}

// `thickness` es el espesor (mm) del panel/estante que ocupa físicamente el
// límite del corte: cada hijo pierde thickness/2 del lado que da contra ese
// corte, así una pieza ANIDADA no se superpone con el panel del corte padre
// (los valores de `dimensions` van directo al BOM / optimizador de corte).
// El boundaryBox de la pieza y el parentBox NO cambian: siguen centrados en la
// posición exacta del corte.
export function layoutSpaceTree(node, box, thickness, path = []) {
  if (!node.split) return { pieces: [], leaves: [{ path, box }] }
  const isH = node.split === 'h'
  const dim = isH ? 'height' : 'width'
  const sizeA = box[dim] * node.ratio
  const half = thickness / 2
  const childABox = isH
    ? { x: box.x, y: box.y, width: box.width, height: sizeA - half }
    : { x: box.x, y: box.y, width: sizeA - half, height: box.height }
  const childBBox = isH
    ? { x: box.x, y: box.y + sizeA + half, width: box.width, height: box.height - sizeA - half }
    : { x: box.x + sizeA + half, y: box.y, width: box.width - sizeA - half, height: box.height }
  const boundaryBox = isH
    ? { x: box.x, y: box.y + sizeA, width: box.width, height: 0 }
    : { x: box.x + sizeA, y: box.y, width: 0, height: box.height }
  const a = layoutSpaceTree(node.children[0], childABox, thickness, [...path, 0])
  const b = layoutSpaceTree(node.children[1], childBBox, thickness, [...path, 1])
  return {
    pieces: [{ path, orientation: node.split, box: boundaryBox, parentBox: box }, ...a.pieces, ...b.pieces],
    leaves: [...a.leaves, ...b.leaves]
  }
}

export function splitAt(tree, path, orientation) {
  if (path.length === 0) {
    // Guardia defensiva: dividir "la raíz" de un subárbol YA dividido
    // devolvería un árbol nuevo de 2 hojas, descartando todo lo que había
    // debajo (los estantes existentes desaparecerían sin explicación).
    if (tree.split) {
      throw new Error('splitAt: el nodo en este path ya está dividido — path inválido o desincronizado con el árbol real')
    }
    return { split: orientation, ratio: 0.5, children: [{ split: null }, { split: null }] }
  }
  const [head, ...rest] = path
  const children = [tree.children[0], tree.children[1]]
  children[head] = splitAt(children[head], rest, orientation)
  return { ...tree, children }
}

export function removeSplit(tree, path) {
  if (path.length === 0) return { split: null }
  const [head, ...rest] = path
  const children = [tree.children[0], tree.children[1]]
  children[head] = removeSplit(children[head], rest)
  return { ...tree, children }
}

export function updateRatio(tree, path, ratio) {
  const clamped = Math.min(0.98, Math.max(0.02, ratio))
  if (path.length === 0) return { ...tree, ratio: clamped }
  const [head, ...rest] = path
  const children = [tree.children[0], tree.children[1]]
  children[head] = updateRatio(children[head], rest, ratio)
  return { ...tree, children }
}
