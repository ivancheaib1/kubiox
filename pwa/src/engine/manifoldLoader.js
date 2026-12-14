// Motor de booleanas manifold (Apache-2.0) en WebAssembly: se descarga una sola
// vez y solo cuando se usa una herramienta de sólidos (engine/solidTools.js).
let wasmPromise = null
export function loadManifold() {
  wasmPromise ||= (async () => {
    const [{ default: Module }, { default: wasmUrl }] = await Promise.all([
      import('manifold-3d'),
      import('manifold-3d/manifold.wasm?url')
    ])
    const w = await Module({ locateFile: () => wasmUrl })
    w.setup()
    return w
  })().catch((e) => { wasmPromise = null; throw e })
  return wasmPromise
}
