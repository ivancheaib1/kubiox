// Setup global de Vitest. El entorno de test es 'node' (no hay jsdom
// instalado en el proyecto), que no expone `localStorage`. Varios stores
// (auth.js, project.js) lo usan para persistir tokens/preferencias en su
// state() — necesitan un `localStorage` global aunque los tests no lo usen
// directamente, porque Pinia ejecuta el factory de state al instanciar
// cualquier store. Shim mínimo en memoria, con la misma semántica de la
// Web Storage API (getItem devuelve null si no existe, todo se guarda como
// string).
if (typeof globalThis.localStorage === 'undefined') {
  globalThis.localStorage = (() => {
    let store = {}
    return {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v) },
      removeItem: (k) => { delete store[k] },
      clear: () => { store = {} }
    }
  })()
}
