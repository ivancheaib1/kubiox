// Textos legales del sitio (páginas /privacidad, /terminos, /cookies, /reembolso).
// Única fuente: los usa la vista LegalPage.vue, el pre-generado (scripts/prerender.mjs)
// y el sitemap. Cada sección: { h: título, body: [párrafo | [ítems de lista]] }.
//
export const LEGAL_ENTITY = {
  name: 'Kubiox',
  country: 'Paraguay',
  email: 'hola@kubiox.com',
  salesEmail: 'ventas@kubiox.com'
}

export const LEGAL_UPDATED = '15 de octubre de 2026'

const E = LEGAL_ENTITY

export function entityLine() {
  return `${E.name} (${E.country})`
}

export const LEGAL_PAGES = [
  {
    slug: 'privacidad',
    title: 'Política de Privacidad',
    description: 'Qué datos personales recopila Kubiox, para qué los usa, con quién los comparte y cómo ejercer tus derechos de acceso, rectificación y eliminación.',
    sections: [
      {
        h: 'Quién es el responsable',
        body: [
          `El responsable del tratamiento de tus datos es ${entityLine()}. Para cualquier consulta sobre privacidad escribinos a ${E.email}.`,
          'Esta política aplica al sitio kubiox.com, al panel web y al editor de diseño app.kubiox.com (incluida la app instalable).'
        ]
      },
      {
        h: 'Qué datos recopilamos',
        body: [
          [
            'Datos de la cuenta: nombre, correo electrónico, contraseña (guardada cifrada, nunca en texto plano) y, si los cargás, teléfono y datos de tu negocio.',
            'Datos de facturación: plan contratado, forma de pago, montos, fechas y los comprobantes de transferencia o pago que subís para activar o renovar tu plan.',
            'Tu trabajo: proyectos, diseños, catálogo de placas, tapacantos y herrajes, presupuestos, y la información de clientes y seguimientos que cargues en el sistema o en el CRM.',
            'Datos técnicos: dirección IP, tipo de navegador y dispositivo, y registros de acceso y errores necesarios para la seguridad y el funcionamiento del servicio.'
          ],
          'No recopilamos datos de tarjetas. Cuando habilitemos el pago con tarjeta, los datos de la tarjeta los procesará directamente Bancard; Kubiox no los ve ni los guarda.'
        ]
      },
      {
        h: 'Para qué los usamos',
        body: [
          [
            'Prestar el servicio: crear y mantener tu cuenta, guardar y sincronizar tus proyectos entre dispositivos y generar listas de corte, planos y presupuestos.',
            'Gestionar tu plan: verificar pagos, emitir avisos de vencimiento, renovar, suspender o dar de baja según los Términos y Condiciones.',
            'Comunicarnos con vos: correos de bienvenida, instrucciones de pago, confirmaciones, avisos del servicio y respuestas a tus consultas.',
            'Seguridad: prevenir accesos indebidos, fraudes y abusos, y resolver fallas.'
          ],
          'No vendemos ni alquilamos tus datos, y no los usamos para publicidad de terceros.'
        ]
      },
      {
        h: 'Datos de tus clientes',
        body: [
          'Los datos de tus propios clientes que cargues en Kubiox (nombres, teléfonos, direcciones, presupuestos, cobros) son tuyos. Kubiox solo los guarda y procesa para prestarte el servicio, siguiendo tus indicaciones. Vos sos responsable de tener el consentimiento de tus clientes para cargarlos.'
        ]
      },
      {
        h: 'Con quién los compartimos',
        body: [
          'Solo con los proveedores que necesitamos para funcionar, cada uno limitado a su tarea:',
          [
            'Contabo: servidores donde se aloja la aplicación y la base de datos.',
            'Cloudflare: red de distribución y protección del sitio (todo el tráfico pasa cifrado por su red).',
            'Brevo: envío de los correos del servicio.',
            'Bancard: procesamiento de pagos con tarjeta, cuando esté disponible.'
          ],
          'Algunos de estos proveedores pueden procesar datos fuera de Paraguay. También podemos entregar datos si lo exige una orden judicial o una autoridad competente.'
        ]
      },
      {
        h: 'Cuánto tiempo los guardamos',
        body: [
          'Mientras tu cuenta exista. Si suspendés o das de baja tu plan, tus proyectos no se borran, para que puedas volver cuando quieras. Si querés que eliminemos tu cuenta y todos tus datos, pedilo a ' + E.email + ' y lo hacemos dentro de los 30 días, salvo los registros de pagos que la ley nos obligue a conservar.',
          'Las copias de seguridad diarias se guardan 14 días y después se eliminan automáticamente.'
        ]
      },
      {
        h: 'Cómo los protegemos',
        body: [
          'Las conexiones viajan cifradas (HTTPS), las contraseñas se guardan con hash, el acceso a los servidores está restringido y hacemos copias de seguridad diarias. Ningún sistema es 100 % invulnerable: si detectamos un incidente que afecte tus datos, te avisamos.'
        ]
      },
      {
        h: 'Tus derechos',
        body: [
          `Conforme a la Constitución Nacional (artículos 33 y 135) y a la legislación paraguaya de protección de datos, podés pedir acceso a tus datos, su corrección, su actualización o su eliminación, y oponerte a su uso para fines distintos de la prestación del servicio. Escribinos a ${E.email} desde el correo de tu cuenta y te respondemos dentro de los 10 días hábiles. Muchos datos los podés corregir vos mismo desde "Mi Perfil".`
        ]
      },
      {
        h: 'Menores de edad',
        body: ['Kubiox es una herramienta profesional para mayores de 18 años. No recopilamos a sabiendas datos de menores.']
      },
      {
        h: 'Cambios en esta política',
        body: ['Si hacemos cambios importantes te avisamos por correo o dentro de la aplicación antes de que entren en vigencia. La fecha de la última actualización figura al inicio de esta página.']
      }
    ]
  },
  {
    slug: 'terminos',
    title: 'Términos y Condiciones',
    description: 'Condiciones de uso de Kubiox: cuenta, planes, pagos, renovación, baja, suspensión, propiedad de tus diseños y responsabilidades.',
    sections: [
      {
        h: 'Aceptación',
        body: [
          `Estos términos regulan el uso de Kubiox, servicio ofrecido por ${entityLine()}. Al crear una cuenta o usar el servicio aceptás estos términos, la Política de Privacidad, la Política de Cookies y la Política de Reembolso. Si no estás de acuerdo, no uses el servicio.`
        ]
      },
      {
        h: 'Qué es Kubiox',
        body: [
          'Kubiox es un software en la nube, por suscripción, para diseñar muebles a medida en 3D y generar listas de cortes, planos de corte de placas, planos de armado, etiquetas y presupuestos. Se usa desde el navegador o como app instalable, y puede trabajar sin conexión, sincronizando cuando vuelve internet.',
          'Las funciones de cada plan (cantidad de clientes, usuarios de equipo, CRM y otras) son las que se publican en kubiox.com al momento de contratar.'
        ]
      },
      {
        h: 'Tu cuenta',
        body: [
          [
            'Tenés que ser mayor de 18 años y cargar datos verdaderos.',
            'Sos responsable de cuidar tu contraseña y de todo lo que se haga desde tu cuenta y las de tu equipo.',
            'Una cuenta es para un negocio. No podés revender, alquilar ni compartir el acceso fuera de los usuarios de equipo que incluye tu plan.'
          ]
        ]
      },
      {
        h: 'Planes, precios y pagos',
        body: [
          [
            'Los planes son mensuales y se pagan por adelantado. Los precios se publican en dólares (USD) y pueden pagarse en guaraníes al tipo de cambio informado al momento del pago.',
            'Formas de pago: transferencia bancaria o efectivo, enviando el comprobante desde la plataforma. El plan se activa cuando verificamos el pago (normalmente en el día, como máximo en 24 horas hábiles). Cuando esté disponible el pago con tarjeta (Bancard), podrá cobrarse en forma automática cada mes.',
            'Podemos cambiar los precios. Un cambio de precio nunca afecta el mes que ya pagaste y te lo avisamos por correo con al menos 15 días de anticipación.'
          ]
        ]
      },
      {
        h: 'Renovación, vencimiento y suspensión',
        body: [
          [
            'El plan se renueva cada mes en la misma fecha de vencimiento. Con pago manual te avisamos por correo unos días antes.',
            'Si al vencer no se registró el pago, tenés 3 días de margen en los que seguís usando Kubiox con normalidad.',
            'Si pasa el margen sin pago, la cuenta se suspende: no podés entrar al editor, pero no borramos tus proyectos. Al pagar se reactiva y el nuevo período corre desde la fecha de vencimiento.'
          ]
        ]
      },
      {
        h: 'Baja',
        body: [
          'Podés dar de baja tu plan cuando quieras desde "Mi Plan", sin penalidades. Seguís usando Kubiox hasta el final del período ya pagado y no se te cobra nada más. Si pedís la baja con un pago vencido, ese monto sigue pendiente. Las devoluciones se rigen por la Política de Reembolso.'
        ]
      },
      {
        h: 'Tus diseños y datos',
        body: [
          'Los proyectos, diseños, catálogos, presupuestos y datos de clientes que cargás son tuyos. Nos das el permiso necesario para guardarlos, procesarlos y mostrártelos con el único fin de prestarte el servicio. No los publicamos ni los usamos para otros fines.',
          'El software, la marca Kubiox, el diseño de la plataforma y sus contenidos son propiedad de Kubiox. Tu suscripción te da una licencia de uso personal, no exclusiva e intransferible mientras esté vigente.'
        ]
      },
      {
        h: 'Uso aceptable',
        body: [
          'No está permitido: intentar acceder a cuentas o datos ajenos, vulnerar la seguridad, hacer ingeniería inversa del software, sobrecargar el servicio de forma automatizada, ni usarlo para actividades ilegales. Podemos suspender cuentas que incumplan estas reglas.'
        ]
      },
      {
        h: 'Verificá antes de cortar',
        body: [
          'Kubiox calcula medidas, cortes, cantidades y precios a partir de los datos que vos cargás (medidas, espesores, luces, materiales, precios). Antes de cortar material o pasar un presupuesto, revisá que la información sea correcta. Kubiox no se hace responsable por material cortado, errores de fabricación o presupuestos basados en datos mal cargados o no verificados.'
        ]
      },
      {
        h: 'Disponibilidad y responsabilidad',
        body: [
          'Trabajamos para que Kubiox funcione siempre, pero puede haber interrupciones por mantenimiento, fallas de proveedores o causas ajenas. Hacemos copias de seguridad diarias; aun así te recomendamos exportar los documentos importantes.',
          'En la medida que permita la ley, la responsabilidad total de Kubiox por cualquier reclamo se limita al monto que pagaste en los últimos 3 meses de servicio. Nada de esto limita los derechos que te reconoce la Ley 1334/98 de Defensa del Consumidor y del Usuario.'
        ]
      },
      {
        h: 'Cambios en el servicio y en estos términos',
        body: [
          'Podemos mejorar, cambiar o retirar funciones. Si cambiamos estos términos de forma importante, te avisamos por correo o dentro de la aplicación antes de que rijan; si seguís usando Kubiox después, se entiende que los aceptás.'
        ]
      },
      {
        h: 'Ley aplicable',
        body: [
          'Estos términos se rigen por las leyes de la República del Paraguay, incluidas la Ley 1334/98 de Defensa del Consumidor y del Usuario y la Ley 4868/13 de Comercio Electrónico. Cualquier conflicto se somete a los tribunales de la ciudad de Asunción, sin perjuicio de los derechos que la ley otorga al consumidor.',
          `Consultas: ${E.email} · Ventas: ${E.salesEmail}.`
        ]
      }
    ]
  },
  {
    slug: 'cookies',
    title: 'Política de Cookies',
    description: 'Kubiox no usa cookies de publicidad ni de seguimiento. Qué almacenamiento local usa la aplicación y para qué.',
    sections: [
      {
        h: 'Resumen',
        body: ['Kubiox no usa cookies de publicidad, de seguimiento ni de analítica de terceros. Solo usamos lo estrictamente necesario para que el sitio funcione y sea seguro. Por eso no te mostramos un aviso de cookies para aceptar.']
      },
      {
        h: 'Qué son las cookies y el almacenamiento local',
        body: ['Las cookies son pequeños archivos que un sitio guarda en tu navegador. El almacenamiento local (localStorage e IndexedDB) cumple una función parecida y es lo que usa Kubiox para recordar tu sesión y guardar tu trabajo en el dispositivo.']
      },
      {
        h: 'Qué usamos',
        body: [
          [
            'Sesión: guardamos en el almacenamiento local de tu navegador los datos de acceso que te mantienen conectado. Se borran al cerrar sesión.',
            'Trabajo sin conexión: el editor guarda tus proyectos y su catálogo en el dispositivo (IndexedDB) para que puedas trabajar sin internet y sincronizar después.',
            'Preferencias: atajos de teclado, ajustes de cámara, secciones abiertas o cerradas y otras opciones del editor.',
            'Seguridad (Cloudflare): Cloudflare puede colocar cookies técnicas (por ejemplo __cf_bm) para distinguir personas de robots y proteger el sitio de ataques. No se usan para publicidad.'
          ]
        ]
      },
      {
        h: 'Contenido de terceros',
        body: [
          'Las tipografías del sitio se cargan desde Google Fonts, que recibe tu dirección IP para entregarlas. Si abrís un tutorial de YouTube o el botón de WhatsApp, esos servicios aplican sus propias políticas de cookies y privacidad.'
        ]
      },
      {
        h: 'Cómo controlarlas',
        body: ['Podés borrar las cookies y el almacenamiento local desde la configuración de tu navegador. Si lo hacés, se cerrará tu sesión y se perderán los cambios del editor que todavía no se hayan sincronizado con la nube.']
      }
    ]
  },
  {
    slug: 'reembolso',
    title: 'Política de Reembolso',
    description: 'Cuándo corresponde una devolución en Kubiox: hasta 30 días desde el pago y antes del próximo cobro, pagos duplicados o por error, y cómo pedirla.',
    sections: [
      {
        h: 'Cómo funciona el cobro',
        body: ['Los planes de Kubiox son mensuales y se pagan por adelantado. Podés dar de baja tu plan cuando quieras desde "Mi Plan": seguís usándolo hasta el final del período ya pagado y no se te cobra el mes siguiente.']
      },
      {
        h: 'Devolución dentro de los 30 días',
        body: ['Podés pedir la devolución del 100 % del mes pagado dentro de los 30 días desde ese pago, siempre que lo pidas antes de que se cobre el mes siguiente. Al aprobarse la devolución, el plan se da de baja y la cuenta vuelve a quedar sin plan. Esto amplía el derecho de arrepentimiento de 7 días que prevé la Ley 1334/98 de Defensa del Consumidor y del Usuario.']
      },
      {
        h: 'Otros casos con devolución',
        body: [
          [
            'Pago duplicado o por un monto mayor al que correspondía: devolvemos la diferencia.',
            'Cobro de un período después de haber pedido la baja a tiempo: devolvemos ese período completo.',
            'Falla de Kubiox que te impida usar el servicio por más de 72 horas seguidas: te acreditamos los días afectados en tu próximo período o, si preferís, te devolvemos la parte proporcional.'
          ]
        ]
      },
      {
        h: 'Cuándo no hay devolución',
        body: ['Una vez que se cobró el mes siguiente, o pasados los 30 días desde el pago, ese pago ya no se puede devolver (salvo los casos de la sección anterior). Si das de baja tu plan, seguís teniendo acceso hasta el final del período pagado.']
      },
      {
        h: 'Cómo pedirla',
        body: [
          `Escribinos a ${E.salesEmail} desde el correo de tu cuenta indicando el pago (fecha y monto) y el motivo. Te respondemos dentro de los 5 días hábiles. Si corresponde, la devolución se hace por transferencia bancaria a la cuenta que nos indiques, dentro de los 10 días hábiles siguientes a la aprobación. Los pagos en efectivo se devuelven por transferencia.`
        ]
      }
    ]
  }
]

export const LEGAL_BY_SLUG = Object.fromEntries(LEGAL_PAGES.map((p) => [p.slug, p]))
