let counter = 0

// Compartimento: espacio interior de un módulo con su tipo de frente (spec §4.2).
export class Compartment {
  constructor({ type = 'open', space, count = 0 }) {
    this.id = `comp-${++counter}`
    this.type = type // 'open' | 'doors' | 'drawers'
    this.space = space // {x, y, z, width, height, depth} esquina inferior-izq-trasera
    this.count = count // cantidad de puertas o cajones
  }
}
