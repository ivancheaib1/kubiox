let counter = 0

// Pieza según spec §4.2. `dimensions` = medidas de corte (width×height×thickness);
// `box` = caja en coordenadas del módulo para render: tamaño (sx,sy,sz) y centro (cx,cy,cz).
export class Piece {
  constructor({ name, type = 'panel', dimensions, material_id = null, box, grain_direction = 'vertical', edge_banding = [], machining = [], banding_thickness = 0, custom_color = null }) {
    // El contador se reinicia en cada recarga de página, pero un proyecto
    // guardado trae sus IDs viejos ya grabados en el JSON — con suficientes
    // regenerate() en una sesión, un ID nuevo puede colisionar por pura
    // casualidad con un ID viejo de OTRO módulo (project.selectedPieceId
    // coincide con dos piezas distintas a la vez, resaltando una pieza
    // "random" ajena al hacer clic). Timestamp+random hace la colisión
    // prácticamente imposible sin depender de crypto.randomUUID() (no
    // disponible en contexto no seguro, ej. http:// sin TLS).
    this.id = `p-${Date.now().toString(36)}-${(++counter).toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    this.name = name
    this.type = type
    this.dimensions = dimensions
    this.material_id = material_id
    this.custom_color = custom_color // color libre por pieza (B2 Pintar); null = usa material/módulo
    this.box = box
    this.grain_direction = grain_direction
    this.edge_banding = edge_banding
    this.banding_thickness = banding_thickness
    this.machining = machining
  }

  toJSON() {
    return { ...this }
  }
}
