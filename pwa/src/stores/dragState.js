import { ref } from 'vue'

// Id del template que se está arrastrando desde la biblioteca hacia el visor 3D.
// dataTransfer.getData() no es confiable durante "dragover" en todos los
// navegadores, así que se comparte acá en vez de leerlo del evento.
export const draggingTemplateId = ref(null)
