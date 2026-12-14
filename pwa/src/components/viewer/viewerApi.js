// Registro simple para que los exportadores capturen el canvas del visor activo
let api = null

export const registerViewer = (a) => { api = a }
export const getViewerApi = () => api
