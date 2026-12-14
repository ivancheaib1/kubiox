import { shelvesToTree } from './SpaceTree.js'
// Biblioteca de módulos prehechos (spec §8.1). Medidas en mm.
export const MODULE_TEMPLATES = [
  {
    id: 'base_1_puerta', name: 'Base 1 puerta', category: 'Cocina inferior',
    defaults: { width: 400, height: 700, depth: 550, thickness: 18 },
    structure: { top: 'rails', back: 'outside', shelves: 1, compartment: { type: 'doors', count: 1 } }
  },
  {
    id: 'base_2_puertas', name: 'Base 2 puertas', category: 'Cocina inferior',
    defaults: { width: 800, height: 700, depth: 550, thickness: 18 },
    structure: { top: 'rails', back: 'outside', shelves: 1, compartment: { type: 'doors', count: 2 } }
  },
  {
    id: 'base_cajonera_3', name: 'Cajonera 3 cajones', category: 'Cocina inferior',
    defaults: { width: 400, height: 700, depth: 550, thickness: 18 },
    structure: { top: 'rails', back: 'outside', shelves: 0, compartment: { type: 'drawers', count: 3 } }
  },
  {
    id: 'base_cajonera_4', name: 'Cajonera 4 cajones', category: 'Cocina inferior',
    defaults: { width: 600, height: 700, depth: 550, thickness: 18 },
    structure: { top: 'rails', back: 'outside', shelves: 0, compartment: { type: 'drawers', count: 4 } }
  },
  {
    id: 'alto_1_puerta', name: 'Alto 1 puerta', category: 'Cocina superior',
    defaults: { width: 400, height: 700, depth: 350, thickness: 18 },
    structure: { mount: 'wall', back: 'outside', shelves: 2, compartment: { type: 'doors', count: 1 } }
  },
  // Alacena para campana: con puertas, sin estantes, sin base ni fondo (la
  // campana va adentro, abajo, y el caño sale por atrás/arriba). Anchos de
  // campana estándar: 60, 80 y 90 cm.
  ...[600, 800, 900].map((w) => ({
    id: `alto_campana_${w / 10}`, name: `Alacena campana ${w / 10}`, category: 'Cocina superior',
    defaults: { width: w, height: 700, depth: 350, thickness: 18 },
    structure: { mount: 'wall', back: 'none', shelves: 0, removed: ['Base'], compartment: { type: 'doors', count: w >= 800 ? 2 : 1 } }
  })),
  {
    id: 'alto_2_puertas', name: 'Alto 2 puertas', category: 'Cocina superior',
    defaults: { width: 800, height: 700, depth: 350, thickness: 18 },
    structure: { mount: 'wall', back: 'outside', shelves: 2, compartment: { type: 'doors', count: 2 } }
  },
  {
    id: 'placard_2_puertas_bat', name: 'Placard 2 puertas', category: 'Placares',
    defaults: { width: 1600, height: 2400, depth: 600, thickness: 18 },
    structure: { inner_plinth: { enabled: true, height: 100, setback: 50 }, back: 'outside', shelves: 4, compartment: { type: 'doors', count: 2 } }
  },
  {
    id: 'placard_corredizo_2', name: 'Placard 2 corredizas', category: 'Placares',
    defaults: { width: 1800, height: 2400, depth: 600, thickness: 18 },
    structure: { inner_plinth: { enabled: true, height: 100, setback: 50 }, back: 'outside', shelves: 4, compartment: { type: 'sliding_doors', count: 2 }, slide_rail: 'standard' }
  },
  {
    id: 'placard_corredizo_3', name: 'Placard 3 corredizas', category: 'Placares',
    defaults: { width: 2400, height: 2400, depth: 600, thickness: 18 },
    structure: { inner_plinth: { enabled: true, height: 100, setback: 50 }, back: 'outside', shelves: 4, compartment: { type: 'sliding_doors', count: 3 }, slide_rail: 'standard' }
  },
  {
    id: 'biblioteca_modulo', name: 'Biblioteca', category: 'Living',
    defaults: { width: 800, height: 2100, depth: 350, thickness: 18 },
    structure: { back: 'outside', shelves: 4, compartment: { type: 'open', count: 0 } }
  },
  {
    id: 'rack_tv', name: 'Rack TV', category: 'Living',
    defaults: { width: 1800, height: 500, depth: 400, thickness: 18 },
    structure: { back: 'outside', shelves: 0, compartment: { type: 'doors', count: 2 } }
  },
  {
    id: 'base_fregadero', name: 'Base fregadero', category: 'Cocina inferior',
    defaults: { width: 800, height: 700, depth: 550, thickness: 18 },
    structure: { top: 'rails', back: 'outside', shelves: 0, compartment: { type: 'doors', count: 2 } }
  },
  {
    id: 'alto_abatible', name: 'Alto abatible', category: 'Cocina superior',
    defaults: { width: 600, height: 400, depth: 350, thickness: 18 },
    // Puerta abatible: bisagra arriba, se levanta desde abajo (con pistones).
    structure: { mount: 'wall', back: 'outside', shelves: 0, compartment: { type: 'doors', count: 1 }, door_hinge: 'top' }
  },
  {
    id: 'alto_vitrina', name: 'Alto vitrina', category: 'Cocina superior',
    defaults: { width: 600, height: 700, depth: 350, thickness: 18 },
    structure: { mount: 'wall', back: 'outside', shelves: 2, compartment: { type: 'doors', count: 1 } }
  },
  // Torres con puertas por espacio (space_doors): todo editable desde el panel.
  {
    id: 'torre_puertas_arriba', name: 'Torre con puertas arriba', category: 'Cocina torres',
    defaults: { width: 600, height: 2100, depth: 550, thickness: 18 },
    // Abajo estantes abiertos; arriba 2 puertas batientes.
    structure: { back: 'outside', shelves: 0, compartment: { type: 'open', count: 0 },
      space_tree: { split: 'h', ratio: 0.68, children: [shelvesToTree(2), { split: null }] },
      space_doors: { '1': { kind: 'hinged', mount: 'outside', leaves: 2 } } }
  },
  {
    id: 'torre_puertas_abajo', name: 'Torre con puertas abajo', category: 'Cocina torres',
    defaults: { width: 600, height: 2100, depth: 550, thickness: 18 },
    // Abajo 2 puertas batientes (con un estante adentro); arriba estantes abiertos.
    structure: { back: 'outside', shelves: 0, compartment: { type: 'open', count: 0 },
      space_tree: { split: 'h', ratio: 0.45, children: [shelvesToTree(1), shelvesToTree(2)] },
      space_doors: { '0.0': { kind: 'hinged', mount: 'outside', leaves: 2, up: 1 } } }
  },
  {
    id: 'torre_basculante', name: 'Torre con basculante arriba', category: 'Cocina torres',
    defaults: { width: 600, height: 2100, depth: 550, thickness: 18 },
    // Abajo 2 puertas batientes con estantes; arriba una puerta basculante (abre hacia arriba).
    structure: { back: 'outside', shelves: 0, compartment: { type: 'open', count: 0 },
      space_tree: { split: 'h', ratio: 0.8, children: [shelvesToTree(3), { split: null }] },
      space_doors: { '0.0': { kind: 'hinged', mount: 'outside', leaves: 2, up: 1 }, '1': { kind: 'hinged', mount: 'outside', leaves: 1, hinge: 'top' } } }
  },
  {
    id: 'torre_horno_micro', name: 'Torre horno y microondas', category: 'Cocina torres',
    defaults: { width: 600, height: 2100, depth: 550, thickness: 18 },
    // De abajo hacia arriba: 2 puertas, hueco del horno (~600), hueco del microondas
    // (~390) y basculante arriba. El fondo queda abierto 60mm debajo de la tapa para
    // que respire el calor.
    structure: { back: 'outside', back_vent: 60, shelves: 0, compartment: { type: 'open', count: 0 },
      space_tree: { split: 'h', ratio: 0.38, children: [{ split: null }, { split: 'h', ratio: 0.48, children: [{ split: null }, { split: 'h', ratio: 0.6, children: [{ split: null }, { split: null }] }] }] },
      space_doors: { '0': { kind: 'hinged', mount: 'outside', leaves: 2 }, '1.1.1': { kind: 'hinged', mount: 'outside', leaves: 1, hinge: 'top' } } }
  },
  {
    id: 'torre_horno', name: 'Torre horno', category: 'Cocina torres',
    defaults: { width: 600, height: 2100, depth: 550, thickness: 18 },
    structure: { back: 'outside', shelves: 3, compartment: { type: 'open', count: 0 } }
  },
  {
    id: 'mesa_luz', name: 'Mesa de luz', category: 'Dormitorio',
    defaults: { width: 500, height: 650, depth: 400, thickness: 18 },
    structure: { back: 'outside', shelves: 1, compartment: { type: 'doors', count: 1 } }
  },
  {
    id: 'comoda_4_cajones', name: 'Cómoda 4 cajones', category: 'Dormitorio',
    defaults: { width: 600, height: 800, depth: 500, thickness: 18 },
    structure: { back: 'outside', shelves: 0, compartment: { type: 'drawers', count: 4 } }
  },
  {
    id: 'zapatero', name: 'Zapatero', category: 'Dormitorio',
    defaults: { width: 600, height: 1200, depth: 350, thickness: 18 },
    structure: { back: 'outside', shelves: 3, compartment: { type: 'doors', count: 1 } }
  },
  {
    id: 'escritorio_simple', name: 'Escritorio simple', category: 'Oficina',
    defaults: { width: 1400, height: 750, depth: 600, thickness: 18 },
    structure: { back: 'none', shelves: 0, desk: true, faja: 0.4, top_mount: 'outside', compartment: { type: 'open', count: 0 } }
  },
  {
    id: 'escritorio_cajonera', name: 'Escritorio con cajonera', category: 'Oficina',
    defaults: { width: 1400, height: 750, depth: 600, thickness: 18 },
    structure: { back: 'none', shelves: 0, desk: true, faja: 0.4, top_mount: 'outside', compartment: { type: 'open', count: 0 }, pedestal: { side: 'left', drawers: 3, width: 400 } }
  },
  {
    id: 'escritorio_2_cajones', name: 'Escritorio 2 cajones', category: 'Oficina',
    defaults: { width: 1200, height: 750, depth: 550, thickness: 18 },
    structure: { back: 'none', shelves: 0, desk: true, faja: 0.4, top_mount: 'outside', compartment: { type: 'open', count: 0 }, pedestal: { side: 'right', drawers: 2, width: 380 } }
  },
  // Más escritorios: cajoneras a los dos lados, cajón central, biblioteca lateral.
  // Todo editable en el panel (lado, cajones, ancho, estantes, cajón central).
  {
    id: 'escritorio_cajonera_der', name: 'Escritorio con cajonera derecha', category: 'Oficina',
    defaults: { width: 1400, height: 750, depth: 600, thickness: 18 },
    structure: { back: 'none', shelves: 0, desk: true, faja: 0.4, top_mount: 'outside', compartment: { type: 'open', count: 0 }, pedestal: { side: 'right', drawers: 3, width: 400 } }
  },
  {
    id: 'escritorio_doble_cajonera', name: 'Escritorio doble cajonera', category: 'Oficina',
    defaults: { width: 1600, height: 750, depth: 650, thickness: 18 },
    structure: { back: 'none', shelves: 0, desk: true, faja: 0.4, top_mount: 'outside', compartment: { type: 'open', count: 0 }, pedestal: { side: 'both', drawers: 3, width: 400 } }
  },
  {
    id: 'escritorio_ejecutivo', name: 'Escritorio ejecutivo (2 cajoneras + cajón central)', category: 'Oficina',
    defaults: { width: 1800, height: 750, depth: 750, thickness: 18 },
    structure: { back: 'none', shelves: 0, desk: true, faja: 0.4, top_mount: 'outside', compartment: { type: 'open', count: 0 }, pedestal: { side: 'both', drawers: 3, width: 420 }, center_drawer: { height: 100 } }
  },
  {
    id: 'escritorio_cajon_central', name: 'Escritorio con cajón central', category: 'Oficina',
    defaults: { width: 1200, height: 750, depth: 600, thickness: 18 },
    structure: { back: 'none', shelves: 0, desk: true, faja: 0.4, top_mount: 'outside', compartment: { type: 'open', count: 0 }, center_drawer: { height: 100 } }
  },
  {
    id: 'escritorio_compacto', name: 'Escritorio compacto 1 cajón', category: 'Oficina',
    defaults: { width: 1000, height: 750, depth: 500, thickness: 18 },
    structure: { back: 'none', shelves: 0, desk: true, faja: 0.4, top_mount: 'outside', compartment: { type: 'open', count: 0 }, pedestal: { side: 'right', drawers: 1, width: 350 } }
  },
  {
    id: 'escritorio_biblioteca', name: 'Escritorio con biblioteca lateral', category: 'Oficina',
    defaults: { width: 1400, height: 750, depth: 600, thickness: 18 },
    structure: { back: 'none', shelves: 0, desk: true, faja: 0.4, top_mount: 'outside', compartment: { type: 'open', count: 0 }, pedestal: { side: 'right', kind: 'shelves', shelves: 2, width: 400 } }
  },
  {
    id: 'escritorio_doble_biblioteca', name: 'Escritorio con estantes a ambos lados', category: 'Oficina',
    defaults: { width: 1600, height: 750, depth: 600, thickness: 18 },
    structure: { back: 'none', shelves: 0, desk: true, faja: 0.4, top_mount: 'outside', compartment: { type: 'open', count: 0 }, pedestal: { side: 'both', kind: 'shelves', shelves: 2, width: 380 } }
  },
  // Escritorios de oficina sobre base de hierro (tapa + patas/marcos de caño). Modelo,
  // medida del caño, entrada del marco y travesaño se cambian en el panel (Patas).
  {
    id: 'escritorio_hierro_marco', name: 'Escritorio de oficina patas de hierro (marco)', category: 'Oficina',
    defaults: { width: 1400, height: 750, depth: 700, thickness: 25 },
    structure: { table: true, legs: { profile: 'square_tube', size: 40, style: 'frame', inset: 60 } }
  },
  {
    id: 'escritorio_hierro_u', name: 'Escritorio patas de hierro en U', category: 'Oficina',
    defaults: { width: 1400, height: 750, depth: 700, thickness: 25 },
    structure: { table: true, legs: { profile: 'square_tube', size: 50, style: 'u', inset: 50 } }
  },
  {
    id: 'escritorio_hierro_trapecio', name: 'Escritorio patas de hierro trapecio', category: 'Oficina',
    defaults: { width: 1500, height: 750, depth: 700, thickness: 25 },
    structure: { table: true, legs: { profile: 'square_tube', size: 40, style: 'trapezoid', inset: 80 } }
  },
  {
    id: 'escritorio_hierro_x', name: 'Escritorio patas de hierro en X', category: 'Oficina',
    defaults: { width: 1500, height: 750, depth: 700, thickness: 25 },
    structure: { table: true, legs: { profile: 'square_tube', size: 40, style: 'x', inset: 80 } }
  },
  {
    id: 'escritorio_industrial', name: 'Escritorio industrial (marco + travesaño)', category: 'Oficina',
    defaults: { width: 1600, height: 750, depth: 750, thickness: 25 },
    structure: { table: true, legs: { profile: 'square_tube', size: 40, style: 'frame', inset: 60, stretcher: true } }
  },
  {
    id: 'escritorio_patas_cuadradas', name: 'Escritorio patas fijas de caño cuadrado', category: 'Oficina',
    defaults: { width: 1200, height: 750, depth: 600, thickness: 25 },
    structure: { table: true, legs: { profile: 'square_tube', size: 40, style: 'straight' } }
  },
  {
    id: 'escritorio_patas_redondas', name: 'Escritorio patas fijas de caño redondo', category: 'Oficina',
    defaults: { width: 1200, height: 750, depth: 600, thickness: 25 },
    structure: { table: true, legs: { profile: 'round_tube', size: 40, style: 'straight' } }
  },
  {
    id: 'escritorio_gamer', name: 'Escritorio amplio con cajonera y cajón', category: 'Oficina',
    defaults: { width: 1800, height: 750, depth: 700, thickness: 18 },
    structure: { back: 'none', shelves: 0, desk: true, faja: 0.4, top_mount: 'outside', compartment: { type: 'open', count: 0 }, pedestal: { side: 'left', drawers: 3, width: 420 }, center_drawer: { height: 90 } }
  },
  {
    id: 'esquinero_inferior', name: 'Esquinero inferior L derecho', category: 'Cocina inferior',
    defaults: { width: 900, height: 700, depth: 550, thickness: 18 },
    structure: { top: 'rails', corner: { arm: 900, side: 'right', type: 'L' }, back: 'none', shelves: 1, compartment: { type: 'doors', count: 2 } }
  },
  {
    id: 'esquinero_inferior_izq', name: 'Esquinero inferior L izquierdo', category: 'Cocina inferior',
    defaults: { width: 900, height: 700, depth: 550, thickness: 18 },
    structure: { top: 'rails', corner: { arm: 900, side: 'left', type: 'L' }, back: 'none', shelves: 1, compartment: { type: 'doors', count: 2 } }
  },
  // Puerta en L con doble bisagra: las dos hojas unidas abren juntas.
  {
    id: 'esquinero_l_doble_der', name: 'Esquinero L puerta doble bisagra (derecho)', category: 'Cocina inferior',
    defaults: { width: 900, height: 700, depth: 550, thickness: 18 },
    structure: { top: 'rails', corner: { arm: 900, side: 'right', type: 'L', doors: 'joined' }, back: 'none', shelves: 1, compartment: { type: 'doors', count: 2 } }
  },
  {
    id: 'esquinero_l_doble_izq', name: 'Esquinero L puerta doble bisagra (izquierdo)', category: 'Cocina inferior',
    defaults: { width: 900, height: 700, depth: 550, thickness: 18 },
    structure: { top: 'rails', corner: { arm: 900, side: 'left', type: 'L', doors: 'joined' }, back: 'none', shelves: 1, compartment: { type: 'doors', count: 2 } }
  },
  // Bisagras de gran apertura (160°, codo curvo): acceso total al interior.
  {
    id: 'esquinero_l_160_der', name: 'Esquinero L bisagra 160° (derecho)', category: 'Cocina inferior',
    defaults: { width: 900, height: 700, depth: 550, thickness: 18 },
    structure: { top: 'rails', corner: { arm: 900, side: 'right', type: 'L', hinge_type: 'wide160' }, back: 'none', shelves: 1, compartment: { type: 'doors', count: 2 } }
  },
  {
    id: 'esquinero_l_160_izq', name: 'Esquinero L bisagra 160° (izquierdo)', category: 'Cocina inferior',
    defaults: { width: 900, height: 700, depth: 550, thickness: 18 },
    structure: { top: 'rails', corner: { arm: 900, side: 'left', type: 'L', hinge_type: 'wide160' }, back: 'none', shelves: 1, compartment: { type: 'doors', count: 2 } }
  },
  {
    id: 'esquinero_diamante', name: 'Esquinero diamante', category: 'Cocina inferior',
    defaults: { width: 900, height: 700, depth: 550, thickness: 18 },
    structure: { corner: { arm: 900, side: 'right', type: 'diamond' }, back: 'none', shelves: 1, compartment: { type: 'doors', count: 1 } }
  },
  {
    id: 'esquinero_superior', name: 'Esquinero superior L', category: 'Cocina superior',
    defaults: { width: 700, height: 700, depth: 350, thickness: 18 },
    structure: { mount: 'wall', corner: { arm: 700, side: 'right', type: 'L' }, back: 'none', shelves: 1, compartment: { type: 'doors', count: 2 } }
  },
  {
    id: 'esquinero_torre', name: 'Torre esquinera L', category: 'Cocina torres',
    defaults: { width: 900, height: 2100, depth: 550, thickness: 18 },
    structure: { corner: { arm: 900, side: 'right', type: 'L' }, back: 'none', shelves: 3, compartment: { type: 'doors', count: 2 } }
  },
  {
    id: 'torre_diamante', name: 'Torre diamante', category: 'Cocina torres',
    defaults: { width: 900, height: 2100, depth: 550, thickness: 18 },
    structure: { corner: { arm: 900, side: 'right', type: 'diamond' }, back: 'none', shelves: 4, compartment: { type: 'doors', count: 1 } }
  },
  {
    id: 'estante_flotante', name: 'Estante flotante', category: 'Oficina',
    defaults: { width: 800, height: 250, depth: 200, thickness: 18 },
    structure: { mount: 'wall', back: 'none', shelves: 0, compartment: { type: 'open', count: 0 } }
  },
  {
    id: 'placard_3_puertas_bat', name: 'Placard 3 puertas', category: 'Placares',
    defaults: { width: 2400, height: 2400, depth: 600, thickness: 18 },
    structure: { inner_plinth: { enabled: true, height: 100, setback: 50 }, back: 'outside', shelves: 4, compartment: { type: 'doors', count: 3 } }
  },
  {
    id: 'mesa_rect_madera', name: 'Mesa rectangular (patas de madera)', category: 'Mesas',
    defaults: { width: 1400, height: 750, depth: 800, thickness: 25 },
    structure: { table: true, legs: { profile: 'wood', size: 70, style: 'straight' } }
  },
  {
    id: 'mesa_rect_cano_cuadrado', name: 'Mesa rectangular (patas caño cuadrado)', category: 'Mesas',
    defaults: { width: 1400, height: 750, depth: 800, thickness: 25 },
    structure: { table: true, legs: { profile: 'square_tube', size: 30, style: 'straight' } }
  },
  {
    id: 'mesa_rect_cano_redondo', name: 'Mesa rectangular (patas caño redondo)', category: 'Mesas',
    defaults: { width: 1400, height: 750, depth: 800, thickness: 25 },
    structure: { table: true, legs: { profile: 'round_tube', size: 30, style: 'straight' } }
  },
  {
    id: 'mesa_cuadrada_madera', name: 'Mesa cuadrada (patas de madera)', category: 'Mesas',
    defaults: { width: 900, height: 750, depth: 900, thickness: 25 },
    structure: { table: true, legs: { profile: 'wood', size: 70, style: 'straight' } }
  },
  {
    id: 'mesa_cuadrada_cano_cuadrado', name: 'Mesa cuadrada (patas caño cuadrado)', category: 'Mesas',
    defaults: { width: 900, height: 750, depth: 900, thickness: 25 },
    structure: { table: true, legs: { profile: 'square_tube', size: 30, style: 'straight' } }
  },
  {
    id: 'mesa_ratona_cano_redondo', name: 'Mesa ratona (patas caño redondo)', category: 'Mesas',
    defaults: { width: 1100, height: 400, depth: 600, thickness: 25 },
    structure: { table: true, legs: { profile: 'round_tube', size: 25, style: 'straight' } }
  },
  {
    id: 'mesa_comedor_trapecio', name: 'Mesa de comedor base de hierro trapecio', category: 'Mesas',
    defaults: { width: 1800, height: 760, depth: 900, thickness: 25 },
    structure: { table: true, legs: { profile: 'square_tube', size: 50, style: 'trapezoid', inset: 100 } }
  },
  {
    id: 'mesa_comedor_hierro_u', name: 'Mesa de comedor base de hierro en U', category: 'Mesas',
    defaults: { width: 1600, height: 760, depth: 900, thickness: 25 },
    structure: { table: true, legs: { profile: 'square_tube', size: 60, style: 'u', inset: 80 } }
  },
  {
    id: 'mesa_ratona_hierro_x', name: 'Mesa ratona base de hierro en X', category: 'Mesas',
    defaults: { width: 1100, height: 420, depth: 600, thickness: 25 },
    structure: { table: true, legs: { profile: 'square_tube', size: 30, style: 'x', inset: 60 } }
  },
  {
    id: 'banco_industrial', name: 'Banco industrial base de hierro', category: 'Mesas',
    defaults: { width: 1200, height: 450, depth: 350, thickness: 25 },
    structure: { table: true, legs: { profile: 'square_tube', size: 30, style: 'frame', inset: 60 } }
  },
  {
    id: 'mesa_comedor_bastidor', name: 'Mesa de comedor con bastidor', category: 'Mesas',
    defaults: { width: 1600, height: 760, depth: 900, thickness: 25 },
    structure: { table: true, legs: { profile: 'wood', size: 70, style: 'straight' }, apron: { height: 90 } }
  },
  {
    id: 'mesa_ratona_estante', name: 'Mesa ratona con estante', category: 'Mesas',
    defaults: { width: 1100, height: 420, depth: 600, thickness: 25 },
    structure: { table: true, legs: { profile: 'wood', size: 50, style: 'straight' }, lower_shelf: { height: 110 } }
  },
  {
    id: 'mesa_auxiliar', name: 'Mesa auxiliar con estante', category: 'Mesas',
    defaults: { width: 500, height: 600, depth: 500, thickness: 18 },
    structure: { table: true, legs: { profile: 'square_tube', size: 25, style: 'straight' }, lower_shelf: { height: 150 } }
  },
  {
    id: 'mesa_alta_barra', name: 'Mesa alta / barra', category: 'Mesas',
    defaults: { width: 1400, height: 1050, depth: 600, thickness: 25 },
    structure: { table: true, legs: { profile: 'square_tube', size: 40, style: 'straight' }, apron: { height: 80 } }
  },
  {
    id: 'mesa_tv_estante', name: 'Mesa de TV con estante', category: 'Mesas',
    defaults: { width: 1600, height: 500, depth: 450, thickness: 25 },
    structure: { table: true, legs: { profile: 'square_tube', size: 30, style: 'straight' }, lower_shelf: { height: 120 } }
  },
  {
    id: 'mesa_trabajo_taller', name: 'Mesa de trabajo (bastidor + estante)', category: 'Mesas',
    defaults: { width: 1800, height: 900, depth: 800, thickness: 25 },
    structure: { table: true, legs: { profile: 'wood', size: 80, style: 'straight' }, apron: { height: 100 }, lower_shelf: { height: 180 } }
  },
  {
    id: 'mesada_cocina', name: 'Mesada de cocina', category: 'Cocina inferior',
    defaults: { width: 2400, height: 30, depth: 600, thickness: 18 },
    structure: { countertop: { top: 'granite', color: '#3b3b3b' } }
  },
  {
    id: 'zocalo_cocina', name: 'Zócalo de cocina', category: 'Cocina inferior',
    defaults: { width: 2400, height: 150, depth: 18, thickness: 18 },
    structure: { single: true }
  },
  // --- Zócalos armados: frente, fondo, laterales y listones para apoyar los
  // módulos encima (al ponerlos arriba se apilan solos a la altura del zócalo).
  {
    id: 'zocalo_armado_10', name: 'Zócalo armado 10 cm', category: 'Zócalos',
    defaults: { width: 1200, height: 100, depth: 500, thickness: 18 },
    structure: { plinth_frame: { slats: 2, back: true } }
  },
  {
    id: 'zocalo_armado_15', name: 'Zócalo armado 15 cm', category: 'Zócalos',
    defaults: { width: 1200, height: 150, depth: 500, thickness: 18 },
    structure: { plinth_frame: { slats: 2, back: true } }
  },
  {
    id: 'zocalo_armado_largo', name: 'Zócalo armado 2,4 m (5 listones)', category: 'Zócalos',
    defaults: { width: 2400, height: 100, depth: 500, thickness: 18 },
    structure: { plinth_frame: { slats: 5, back: true } }
  },
  {
    id: 'zocalo_armado_sin_fondo', name: 'Zócalo armado sin fondo', category: 'Zócalos',
    defaults: { width: 1200, height: 100, depth: 500, thickness: 18 },
    structure: { plinth_frame: { slats: 2, back: false } }
  },
  {
    id: 'zocalo_frente', name: 'Zócalo (solo frente)', category: 'Zócalos',
    defaults: { width: 1200, height: 100, depth: 18, thickness: 18 },
    structure: { single: true }
  },
  // --- Islas de cocina (generateIsland en ModuleTemplate.js). Todo editable en el
  // panel "Isla": base (mueble / hierro / cascada), mesada (granito / placa),
  // voladizo, zócalo, anafe, barra a doble altura, banquetas y esquinas redondeadas.
  // El cuerpo con mueble se edita en "Estructura" (cajones, puertas, estantes).
  {
    id: 'isla_pequena', name: 'Isla pequeña con puertas', category: 'Islas de cocina',
    defaults: { width: 1200, height: 900, depth: 800, thickness: 18 },
    structure: { back: 'none', shelves: 1, compartment: { type: 'doors', count: 2 }, island: { overhang: 250, seats: { enabled: true, count: 2 } } }
  },
  {
    id: 'isla_mediana_cajones', name: 'Isla mediana con cajones', category: 'Islas de cocina',
    defaults: { width: 1800, height: 900, depth: 1000, thickness: 18 },
    structure: { back: 'none', shelves: 0, compartment: { type: 'drawers', count: 3 }, island: { overhang: 300 } }
  },
  {
    id: 'isla_grande_anafe', name: 'Isla grande con anafe', category: 'Islas de cocina',
    defaults: { width: 2400, height: 900, depth: 1100, thickness: 18 },
    structure: { back: 'none', shelves: 0, compartment: { type: 'drawers', count: 3 }, island: { overhang: 350, cooktop: { enabled: true }, seats: { enabled: true, count: 3 } } }
  },
  {
    id: 'isla_doble_altura', name: 'Isla con barra a doble altura', category: 'Islas de cocina',
    defaults: { width: 2000, height: 900, depth: 1000, thickness: 18 },
    structure: { back: 'none', shelves: 1, compartment: { type: 'doors', count: 3 }, island: { overhang: 300, bar: { enabled: true, height: 1100, depth: 350 } } }
  },
  {
    id: 'isla_hierro_granito', name: 'Isla de hierro y granito', category: 'Islas de cocina',
    defaults: { width: 1600, height: 900, depth: 800, thickness: 18 },
    structure: { back: 'none', shelves: 0, compartment: { type: 'open', count: 0 }, island: { base: 'iron', lower_shelf: true, overhang: 250, plinth: { enabled: false }, seats: { enabled: true, count: 2 } } }
  },
  {
    id: 'isla_cascada', name: 'Isla cascada de granito', category: 'Islas de cocina',
    defaults: { width: 1800, height: 900, depth: 900, thickness: 18 },
    structure: { back: 'none', shelves: 0, compartment: { type: 'open', count: 0 }, island: { base: 'waterfall', top_thickness: 30, overhang: 0, plinth: { enabled: false }, seats: { enabled: true, count: 3 } } }
  },
  {
    id: 'isla_redondeada', name: 'Isla redondeada sin asientos', category: 'Islas de cocina',
    defaults: { width: 1600, height: 900, depth: 900, thickness: 18 },
    structure: { back: 'none', shelves: 1, compartment: { type: 'doors', count: 2 }, island: { overhang: 0, corner_radius: 150, seats: { enabled: false } } }
  },
  {
    id: 'isla_simple_placa', name: 'Isla simple (mesada de placa)', category: 'Islas de cocina',
    defaults: { width: 1400, height: 900, depth: 700, thickness: 18 },
    structure: { back: 'none', shelves: 1, compartment: { type: 'doors', count: 2 }, island: { top: 'board', overhang: 0, plinth: { enabled: false }, seats: { enabled: false } } }
  },
  // --- Cajoneros (categoría propia). Todo editable como cualquier mueble: medidas,
  // cantidad y proporción de cajones, tipo (tirador / push open), cubertero, etc.
  {
    id: 'cajonero_1', name: 'Cajonero 1 cajón', category: 'Cajoneros',
    defaults: { width: 600, height: 350, depth: 500, thickness: 18 },
    structure: { back: 'outside', shelves: 0, compartment: { type: 'drawers', count: 1 } }
  },
  {
    id: 'cajonero_2', name: 'Cajonero 2 cajones', category: 'Cajoneros',
    defaults: { width: 600, height: 500, depth: 500, thickness: 18 },
    structure: { back: 'outside', shelves: 0, compartment: { type: 'drawers', count: 2 } }
  },
  {
    id: 'cajonero_3', name: 'Cajonero 3 cajones', category: 'Cajoneros',
    defaults: { width: 600, height: 700, depth: 500, thickness: 18 },
    structure: { back: 'outside', shelves: 0, compartment: { type: 'drawers', count: 3 } }
  },
  {
    id: 'cajonero_4', name: 'Cajonero 4 cajones', category: 'Cajoneros',
    defaults: { width: 600, height: 800, depth: 500, thickness: 18 },
    structure: { back: 'outside', shelves: 0, compartment: { type: 'drawers', count: 4 } }
  },
  {
    id: 'cajonero_5', name: 'Cajonero 5 cajones', category: 'Cajoneros',
    defaults: { width: 600, height: 1000, depth: 500, thickness: 18 },
    structure: { back: 'outside', shelves: 0, compartment: { type: 'drawers', count: 5 } }
  },
  {
    id: 'cajonero_2p_1g', name: 'Cajonero 2 chicos + 1 grande', category: 'Cajoneros',
    defaults: { width: 600, height: 700, depth: 500, thickness: 18 },
    // Proporciones de arriba hacia abajo: dos cajones chicos y uno grande abajo.
    structure: { back: 'outside', shelves: 0, drawer_heights: [1, 1, 2], compartment: { type: 'drawers', count: 3 } }
  },
  {
    id: 'cajonero_cubertero_push', name: 'Cajonero con cubertero (push open)', category: 'Cajoneros',
    defaults: { width: 600, height: 700, depth: 500, thickness: 18 },
    // Sin tiradores (push open). El frente de arriba tapa dos cajones independientes:
    // el cubertero (arriba) y el cajón de abajo.
    structure: { back: 'outside', shelves: 0, drawer_heights: [2, 1.5, 1.5], drawer_push_open: true, drawer_cutlery: true, compartment: { type: 'drawers', count: 3 } }
  },
  // --- Módulos de puertas (categoría Puertas): cada espacio lleva su propia puerta
  // (structure.space_doors). Todo editable: se puede cambiar el tipo de puerta, el montaje,
  // el vidrio, agregar estantes/divisores y poner puertas en cualquier otro espacio.
  {
    id: 'mod_puerta_1', name: 'Módulo 1 puerta batiente', category: 'Puertas',
    defaults: { width: 500, height: 900, depth: 400, thickness: 18 },
    structure: { back: 'outside', shelves: 0, space_tree: { split: null }, compartment: { type: 'open', count: 0 },
      space_doors: { root: { kind: 'hinged', mount: 'inside', leaves: 1, hinge: 'left' } } }
  },
  {
    id: 'mod_puertas_2_ext', name: 'Módulo 2 puertas batientes (exterior)', category: 'Puertas',
    defaults: { width: 900, height: 900, depth: 400, thickness: 18 },
    structure: { back: 'outside', shelves: 0, space_tree: { split: null }, compartment: { type: 'open', count: 0 },
      space_doors: { root: { kind: 'hinged', mount: 'outside', leaves: 2 } } }
  },
  {
    id: 'mod_vitrina_vidrio', name: 'Módulo vitrina (2 puertas de vidrio)', category: 'Puertas',
    defaults: { width: 800, height: 1200, depth: 350, thickness: 18 },
    // Un estante en el medio; la puerta de vidrio cubre los dos espacios (up: 1).
    structure: { back: 'outside', shelves: 0, compartment: { type: 'open', count: 0 },
      space_tree: { split: 'h', ratio: 0.5, children: [{ split: null }, { split: null }] },
      space_doors: { '0': { kind: 'hinged', mount: 'inside', leaves: 2, material: 'glass', glassThickness: 6, up: 1 } } }
  },
  {
    id: 'mod_corredizas_vidrio', name: 'Módulo corredizas de vidrio (colgantes)', category: 'Puertas',
    defaults: { width: 1200, height: 900, depth: 400, thickness: 18 },
    structure: { back: 'outside', shelves: 0, space_tree: { split: null }, compartment: { type: 'open', count: 0 },
      space_doors: { root: { kind: 'sliding', hanging: true, mount: 'outside', leaves: 2, material: 'glass', glassThickness: 6 } } }
  },
  {
    id: 'mod_puertas_mixto', name: 'Módulo 3 espacios (puerta, vidrio y abierto)', category: 'Puertas',
    defaults: { width: 1200, height: 900, depth: 400, thickness: 18 },
    structure: { back: 'outside', shelves: 0, compartment: { type: 'open', count: 0 },
      space_tree: { split: 'v', ratio: 0.34, children: [{ split: null }, { split: 'v', ratio: 0.5, children: [{ split: null }, { split: null }] }] },
      space_doors: {
        '0': { kind: 'hinged', mount: 'inside', leaves: 1, hinge: 'right' },
        '1.0': { kind: 'hinged', mount: 'inside', leaves: 1, hinge: 'left', material: 'glass', glassThickness: 4 }
      } }
  },
  {
    id: 'mod_puertas_abajo', name: 'Módulo con puertas abajo y estante arriba', category: 'Puertas',
    defaults: { width: 800, height: 1800, depth: 400, thickness: 18 },
    structure: { back: 'outside', shelves: 0, compartment: { type: 'open', count: 0 },
      space_tree: { split: 'h', ratio: 0.5, children: [{ split: null }, { split: null }] },
      space_doors: { '0': { kind: 'hinged', mount: 'outside', leaves: 2 } } }
  },
  {
    id: 'pared_simple', name: 'Agregar Pared', category: 'Estructura', isWall: true,
    defaults: { width: 2400, height: 2600, depth: 18, thickness: 18 },
    structure: { single: true }
  }
]

export function getTemplate(id) {
  const t = MODULE_TEMPLATES.find((t) => t.id === id)
  if (!t) throw new Error(`Template desconocido: ${id}`)
  return t
}
