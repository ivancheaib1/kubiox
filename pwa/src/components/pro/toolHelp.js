// Fichas de las herramientas de la barra (como el Instructor de SketchUp): qué hace
// cada una y cómo se usa en Kubiox. Las muestra ProToolbar.vue al pasar el mouse o
// manteniendo apretado con el dedo. Si cambia cómo funciona una herramienta,
// actualizar acá su ficha.
export const TOOL_HELP = {
  select: {
    what: 'Elige un mueble, una pieza, un sólido o una pared para ver y cambiar sus propiedades.',
    how: ['Tocá o hacé clic sobre lo que quieras elegir.', 'Doble clic sobre un mueble: entra a elegir sus piezas.', 'Arrastrá en un lugar vacío para elegir varios con un recuadro.']
  },
  multi: {
    what: 'Junta varios elementos en un grupo para moverlos, borrarlos o usar las herramientas de sólidos.',
    how: ['Activalo y tocá cada elemento (en PC también con Ctrl+clic).', 'Tocá de nuevo uno elegido para sacarlo del grupo.']
  },
  erase: {
    what: 'Borra lo que está elegido: mueble, sólido, accesorio, corte, guía o abertura.',
    how: ['Elegí lo que querés borrar.', 'Tocá Borrar (o la tecla Supr). Se deshace con Ctrl+Z.'],
    disabledWhy: 'Primero elegí algo para borrar.'
  },
  paint: {
    what: 'Pinta muebles, piezas, sólidos, paredes y piso con un color o una placa del catálogo.',
    how: ['Elegí el color o la placa en la paleta.', 'Tocá lo que quieras pintar.']
  },
  'draw:line': {
    what: 'Dibuja una figura con líneas rectas sobre el piso, una pared o la cara de un mueble.',
    how: ['Tocá el primer punto.', 'Tocá cada esquina (podés tipear el largo y Enter).', 'Cerrá en el primer punto: se vuelve un sólido que se empuja.']
  },
  'draw:rect': {
    what: 'Dibuja un rectángulo sobre la superficie que toques.',
    how: ['Tocá la primera esquina.', 'Tocá la esquina opuesta.', 'Tirá hacia afuera para darle altura, o empujá hacia adentro de un mueble o sólido para hacerle un hueco.']
  },
  'draw:circle': {
    what: 'Dibuja un círculo sobre la superficie que toques.',
    how: ['Tocá el centro.', 'Tocá para fijar el radio.', 'Después tirá de la cara para hacerlo un cilindro.']
  },
  'draw:arc': {
    what: 'Dibuja un arco: una figura con un lado curvo.',
    how: ['Tocá el inicio y el final de la cuerda.', 'Tocá para fijar la curva.']
  },
  'draw:polygon': {
    what: 'Dibuja un polígono regular (hexágono, octógono…).',
    how: ['Elegí la cantidad de lados en la barra de opciones.', 'Tocá el centro y después el radio.']
  },
  push: {
    what: 'Empuja o tira de una cara para cambiar la medida: el ancho, alto o fondo de un mueble, o la altura de un sólido dibujado.',
    how: ['Tocá la cara y arrastrá.', 'Una figura dibujada sobre un mueble o sólido: empujala hacia adentro y se vuelve un hueco solo en ese objeto (al llegar al fondo queda pasante).', 'Mientras arrastrás podés tipear la medida exacta y Enter.']
  },
  move: {
    what: 'Mueve muebles, sólidos, accesorios y piezas, enganchando esquina con esquina (como SketchUp).',
    how: ['Agarrá el elemento desde una esquina o una arista: queda pegado al dedo.', 'Agarrado del frente o un costado también sube y baja.', 'Las flechas X/Y/Z mueven en un solo eje; durante el arrastre ↑ pasa a vertical, → a X y ← a Z.']
  },
  rotate: {
    what: 'Gira el mueble o el sólido elegido.',
    how: ['Elegí el elemento.', 'Arrastrá el aro de giro: gira de a 15°.']
  },
  duplicate: {
    what: 'Hace una copia del mueble o sólido elegido, al lado del original.',
    how: ['Elegí el mueble o sólido.', 'Tocá Duplicar.'],
    disabledWhy: 'Primero elegí un mueble o un sólido.'
  },
  tape: {
    what: 'Metro: mide entre dos puntos y deja guías para dibujar y ubicar a medida.',
    how: ['Tocá el primer punto y el segundo: muestra la distancia.', 'Desde una arista, arrastrá para dejar una guía paralela (podés tipear la distancia).']
  },
  ruler: {
    what: 'Cota: deja una medida dibujada en el modelo, que se puede editar.',
    how: ['Tocá el primer punto y el segundo.', 'Tocá la cota para cambiar su valor.']
  },
  hole: {
    what: 'Hace un hueco o abertura (ventana, pase, calado) en una pared, una pieza o un sólido: corta solo el objeto donde lo dibujás.',
    how: ['Dibujá la forma sobre la cara.', 'Arrastrá la profundidad (al llegar al fondo se imanta pasante) o tipeala, y confirmá.']
  },
  section: {
    what: 'Corta el modelo con un plano para ver por dentro.',
    how: ['Tocá una cara para ubicar el plano de corte.', 'Movelo o giralo desde el panel de sección.']
  },
  'solid:outer_shell': {
    what: 'Envoltura exterior: junta los sólidos en uno solo y saca todo lo que queda adentro.',
    how: ['Elegí dos o más sólidos (Seleccionar varios).', 'Tocá Envoltura exterior.'],
    disabledWhy: 'Elegí dos o más sólidos con Seleccionar varios.'
  },
  'solid:union': {
    what: 'Unión: junta los sólidos en uno solo (conserva los huecos de adentro).',
    how: ['Elegí dos o más sólidos.', 'Tocá Unión.'],
    disabledWhy: 'Elegí dos o más sólidos con Seleccionar varios.'
  },
  'solid:subtract': {
    what: 'Restar: el primer sólido elegido corta al segundo y desaparece.',
    how: ['Elegí primero el que corta y después el que se corta.', 'Tocá Restar.'],
    disabledWhy: 'Elegí exactamente dos sólidos, en orden: el que corta y el que se corta.'
  },
  'solid:trim': {
    what: 'Recortar: el primer sólido recorta al segundo y queda como estaba.',
    how: ['Elegí primero el que recorta y después el otro.', 'Tocá Recortar.'],
    disabledWhy: 'Elegí exactamente dos sólidos, en orden.'
  },
  'solid:intersect': {
    what: 'Intersecar: deja solo la parte que comparten los sólidos.',
    how: ['Elegí dos o más sólidos que se toquen.', 'Tocá Intersecar.'],
    disabledWhy: 'Elegí dos o más sólidos con Seleccionar varios.'
  },
  'solid:split': {
    what: 'Dividir: separa dos sólidos en tres partes (lo de cada uno y lo compartido).',
    how: ['Elegí los dos sólidos.', 'Tocá Dividir.'],
    disabledWhy: 'Elegí exactamente dos sólidos.'
  },
  orbit: {
    what: 'Gira la vista alrededor del modelo.',
    how: ['Arrastrá en el visor.', 'También con la rueda del mouse apretada, o dos dedos en tablet.']
  },
  pan: {
    what: 'Corre la vista de costado, sin girarla.',
    how: ['Arrastrá en el visor.', 'También con Mayús + rueda apretada, o tres dedos en tablet.']
  },
  zoom: {
    what: 'Acerca o aleja la vista.',
    how: ['Arrastrá hacia arriba o abajo.', 'También con la rueda del mouse o pellizcando en tablet.']
  },
  zoomExtents: {
    what: 'Encuadra todo el modelo en la pantalla.',
    how: ['Tocalo y la vista se acomoda para ver todo.']
  },
  front: {
    what: 'Pone la vista de frente al ambiente.',
    how: ['Tocalo y la cámara va al frente.']
  }
}

// Atajo de teclado de una herramienta, para mostrar en la ficha y en los menús
// ("M", "Mayús+Z"…). `shortcuts` = settings.shortcuts.
const SHORTCUT_ID = { select: 'select', move: 'move', rotate: 'rotate', push: 'push', ruler: 'ruler', tape: 'tape', paint: 'paint',
  section: 'section', hole: 'hole', 'draw:line': 'sketch', orbit: 'orbit', pan: 'pan', zoom: 'zoom', zoomExtents: 'zoomExtents',
  erase: 'delete', undo: 'undo', redo: 'redo' }
export function shortcutLabel(shortcuts, id) {
  const k = shortcuts?.[SHORTCUT_ID[id] || id]
  return k ? k.replace('space', 'Espacio').replace('shift+', 'Mayús+').replace('ctrl+', 'Ctrl+').replace('delete', 'Supr').toUpperCase().replace('ESPACIO', 'Espacio').replace('MAYÚS', 'Mayús').replace('SUPR', 'Supr') : ''
}
