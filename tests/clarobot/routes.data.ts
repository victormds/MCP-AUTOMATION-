// ClaroBot option tree: one route per entry, the data of clarobot-routes.spec.ts.
//
// Mapped from the production bot on 2026-12-22 by following every option
// (except those that hand the chat to a human agent, log in, register, rate
// the bot or ask for personal data). When the bot changes, update an entry by
// hand or map the tree again.
//
//   id       CB-<branch><n>: 1xx Productos y Servicios, 2xx Muévete a Claro,
//            3xx Ofertas y Promociones, 4xx Mis Servicios, 5xx Tienda en Línea,
//            6xx Ayuda, 7xx Tutorial Uso ClaroBot
//   path     options chosen, from the main menu
//   says     start of the answer at the end of the route
//   options  options offered next, in order
//   links    sites the answer or its options link to

export interface Route {
  id: string;
  path: string[];
  says: string;
  options: string[];
  links: { text: string; host: string }[];
}

export const ROUTES: Route[] = [
  {
    id: "CB-101",
    path: [
      "Productos y Servicios"
    ],
    says: "¡Descubre la variedad de Productos y Servicios que",
    options: [
      "Planes Móviles",
      "Planes Hogar",
      "Internet",
      "Roaming",
      "Entretenimiento",
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-102",
    path: [
      "Productos y Servicios",
      "Planes Móviles"
    ],
    says: "¡En Claro tenemos un plan para todos!",
    options: [
      "Postpago",
      "Prepago",
      "Cambiazo",
      "Cobertura Móvil",
      "Ayuda Servicio Móvil",
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-103",
    path: [
      "Productos y Servicios",
      "Planes Hogar"
    ],
    says: "¡En Claro tenemos un plan para todos!",
    options: [
      "Multiplan",
      "Claro tv",
      "Voz Residencial",
      "Cómodas Cuotas",
      "Ayuda Servicio Hogar",
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-104",
    path: [
      "Productos y Servicios",
      "Internet"
    ],
    says: "¡Conecta tu hogar con la velocidad que necesitas!",
    options: [
      "Ayuda Internet Fijo"
    ],
    links: [
      {
        text: "aquí.",
        host: "www.claro.com.do"
      }
    ]
  },
  {
    id: "CB-105",
    path: [
      "Productos y Servicios",
      "Roaming"
    ],
    says: "¡Viaja conectado por el mundo con Roaming Claro!",
    options: [
      "Como activar Roaming",
      "Ayuda Roaming",
      "Ir a Planes Móviles",
      "Asesor"
    ],
    links: [
      {
        text: "Roaming postpago",
        host: "www.claro.com.do"
      }
    ]
  },
  {
    id: "CB-106",
    path: [
      "Productos y Servicios",
      "Entretenimiento"
    ],
    says: "Tengo para ti estas opciones de Entretenimiento",
    options: [
      "Claro Video",
      "Prime Video",
      "Claro Música",
      "Catálogo de Contenido",
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-107",
    path: [
      "Productos y Servicios",
      "Planes Móviles",
      "Postpago"
    ],
    says: "Tenemos los mejores planes postpago",
    options: [
      "Plan Smart Libre",
      "Plan Smart Especial",
      "Ir a Planes Móviles"
    ],
    links: []
  },
  {
    id: "CB-108",
    path: [
      "Productos y Servicios",
      "Planes Móviles",
      "Prepago"
    ],
    says: "¡Tenemos los mejores planes prepago disponibles para ti!",
    options: [
      "Planes Prepago",
      "Pasatiempo",
      "Recarga tu balance",
      "Compra tus paquetes",
      "Validación de línea Prepago",
      "Ir a Planes Móviles"
    ],
    links: []
  },
  {
    id: "CB-109",
    path: [
      "Productos y Servicios",
      "Planes Móviles",
      "Cambiazo"
    ],
    says: "El Cambiazo es un programa de lealtad que",
    options: [
      "Consultar Cambiazo",
      "Ayuda Servicio Móvil",
      "Califícame aquí"
    ],
    links: [
      {
        text: "Equipos disponibles en Tienda en Línea",
        host: "tienda.claro.com.do"
      },
      {
        text: "Cambiazo Postpago",
        host: "www.claro.com.do"
      }
    ]
  },
  {
    id: "CB-110",
    path: [
      "Productos y Servicios",
      "Planes Móviles",
      "Cobertura Móvil"
    ],
    says: "¡Experimenta la Red 5G 1 del país con",
    options: [
      "Califícame aquí",
      "Ir a Planes Móviles"
    ],
    links: [
      {
        text: "haz clic  aquí",
        host: "www.claro.com.do"
      }
    ]
  },
  {
    id: "CB-111",
    path: [
      "Productos y Servicios",
      "Planes Hogar",
      "Multiplan"
    ],
    says: "¡Ahorra más con las combinaciones de Multiplan!",
    options: [
      "Planes Dobles",
      "Planes Triples"
    ],
    links: []
  },
  {
    id: "CB-112",
    path: [
      "Productos y Servicios",
      "Planes Hogar",
      "Claro tv"
    ],
    says: "¡Encuentra el plan de Claro tv Satelital ideal",
    options: [
      "Claro tv+",
      "Menú Planes Hogar"
    ],
    links: [
      {
        text: "aquí",
        host: "www.claro.com.do"
      }
    ]
  },
  {
    id: "CB-113",
    path: [
      "Productos y Servicios",
      "Planes Hogar",
      "Voz Residencial"
    ],
    says: "Tengo para ti estas opciones",
    options: [
      "Voz Alámbrica",
      "Voz Inalámbrica",
      "Servicios Opcionales",
      "Menú Planes Hogar"
    ],
    links: []
  },
  {
    id: "CB-114",
    path: [
      "Productos y Servicios",
      "Planes Hogar",
      "Cómodas Cuotas"
    ],
    says: "Con Cómodas Cuotas puedes llevarte el equipo que",
    options: [
      "Pago Inicial",
      "Equipos disponibles",
      "Cancelar financiamiento",
      "Menú principal"
    ],
    links: []
  },
  {
    id: "CB-115",
    path: [
      "Productos y Servicios",
      "Planes Hogar",
      "Ayuda Servicio Hogar"
    ],
    says: "Tengo para ti estas opciones de Ayuda Servicio",
    options: [
      "Reportar avería",
      "Ayuda Internet Fijo",
      "Ayuda Claro tv",
      "Ir a Soporte"
    ],
    links: []
  },
  {
    id: "CB-116",
    path: [
      "Productos y Servicios",
      "Internet",
      "Ayuda Internet Fijo"
    ],
    says: "Tengo para ti estas opciones",
    options: [
      "Mide tu velocidad",
      "Módem no enciende",
      "Internet lento",
      "Ayuda"
    ],
    links: []
  },
  {
    id: "CB-117",
    path: [
      "Productos y Servicios",
      "Roaming",
      "Como activar Roaming"
    ],
    says: "Activa tu servicio de Roaming fácil y rápido",
    options: [
      "Ayuda Roaming",
      "Menú Principal",
      "Califícame aquí"
    ],
    links: []
  },
  {
    id: "CB-118",
    path: [
      "Productos y Servicios",
      "Roaming",
      "Ayuda Roaming"
    ],
    says: "Si necesitas asistencia adicional con tu servicio Roaming,",
    options: [
      "Asistencia Móvil",
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-119",
    path: [
      "Productos y Servicios",
      "Roaming",
      "Ir a Planes Móviles"
    ],
    says: "¡En Claro tenemos un plan para todos!",
    options: [
      "Postpago",
      "Prepago",
      "Cambiazo",
      "Cobertura Móvil",
      "Ayuda Servicio Móvil",
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-120",
    path: [
      "Productos y Servicios",
      "Entretenimiento",
      "Claro Video"
    ],
    says: "¡Disfruta las mejores películas, series y documentales! Más",
    options: [
      "Ir a Entretenimiento",
      "Califícame aquí"
    ],
    links: [
      {
        text: "aquí.",
        host: "www.clarovideo.com"
      }
    ]
  },
  {
    id: "CB-121",
    path: [
      "Productos y Servicios",
      "Entretenimiento",
      "Prime Video"
    ],
    says: "Disfruta Prime Video con Claro. Accede a miles",
    options: [
      "Cómo activar Prime Video",
      "Ir a Entretenimiento",
      "Menú Principal",
      "Califícame aquí"
    ],
    links: [
      {
        text: "aquí",
        host: "www.claro.com.do"
      }
    ]
  },
  {
    id: "CB-201",
    path: [
      "Muévete a Claro"
    ],
    says: "¡Muévete a la familia Claro! Trae tu mismo",
    options: [
      "Portabilidad Móvil",
      "Portabilidad Hogar",
      "Requisitos",
      "Ayuda Portabilidad",
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-202",
    path: [
      "Muévete a Claro",
      "Portabilidad Móvil"
    ],
    says: "Si deseas Moverte a Claro completa el formulario",
    options: [
      "Ir a Muévete a Claro",
      "Menú Principal",
      "Califícame aquí"
    ],
    links: [
      {
        text: "¡Quiero ser Claro!",
        host: "www.claro.com.do"
      }
    ]
  },
  {
    id: "CB-203",
    path: [
      "Muévete a Claro",
      "Portabilidad Hogar"
    ],
    says: "Si deseas Moverte a Claro completa el formulario",
    options: [
      "Ir a Muévete a Claro",
      "Menú Principal",
      "Califícame aquí"
    ],
    links: [
      {
        text: "¡Quiero ser Claro!",
        host: "www.claro.com.do"
      }
    ]
  },
  {
    id: "CB-204",
    path: [
      "Muévete a Claro",
      "Requisitos"
    ],
    says: "Para iniciar el trámite de Portabilidad debes tener",
    options: [
      "Asesor",
      "Ir a Muévete a Claro",
      "Califícame aquí"
    ],
    links: []
  },
  {
    id: "CB-205",
    path: [
      "Muévete a Claro",
      "Ayuda Portabilidad"
    ],
    says: "¡Muévete a la familia Claro! Trae tu mismo",
    options: [
      "Asesor",
      "Ir a Muévete a Claro",
      "Califícame aquí"
    ],
    links: [
      {
        text: "¡Muévete a la familia Claro!",
        host: "www.claro.com.do"
      }
    ]
  },
  {
    id: "CB-301",
    path: [
      "Ofertas y Promociones"
    ],
    says: "¡Conoce las promociones y ofertas de temporada que",
    options: [
      "Menú Principal"
    ],
    links: [
      {
        text: "Más detalles     aquí",
        host: "www.claro.com.do"
      }
    ]
  },
  {
    id: "CB-401",
    path: [
      "Mis Servicios"
    ],
    says: "Aquí están las opciones de tus servicios",
    options: [
      "Consulta tu balance",
      "Paga tu factura",
      "Descarga tu factura",
      "Compara tus facturas",
      "Recarga tu balance",
      "Compra tus paquetes",
      "Estatus de avería",
      "Consulta de reclamaciones",
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-402",
    path: [
      "Mis Servicios",
      "Consulta tu balance"
    ],
    says: "Para ayudarte con tu consulta, por favor inicia",
    options: [
      "Iniciar sesión",
      "Quiero registrarme",
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-403",
    path: [
      "Mis Servicios",
      "Paga tu factura"
    ],
    says: "Para ayudarte con tu pago, por favor inicia",
    options: [
      "Iniciar sesión",
      "Quiero registrarme",
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-404",
    path: [
      "Mis Servicios",
      "Descarga tu factura"
    ],
    says: "Para ayudarte con tu descarga, por favor inicia",
    options: [
      "Iniciar sesión",
      "Quiero registrarme",
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-405",
    path: [
      "Mis Servicios",
      "Compara tus facturas"
    ],
    says: "Para ayudarte con tu consulta, primero debes Iniciar",
    options: [
      "Iniciar sesión",
      "Quiero registrarme",
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-406",
    path: [
      "Mis Servicios",
      "Recarga tu balance"
    ],
    says: "Para ayudarte con tu recarga, por favor inicia",
    options: [
      "Iniciar sesión",
      "Quiero registrarme",
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-407",
    path: [
      "Mis Servicios",
      "Compra tus paquetes"
    ],
    says: "Para ayudarte con tu compra, por favor inicia",
    options: [
      "Iniciar sesión",
      "Quiero registrarme",
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-408",
    path: [
      "Mis Servicios",
      "Estatus de avería"
    ],
    says: "Para consultar el estado de tu avería, ingresa",
    options: [
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-409",
    path: [
      "Mis Servicios",
      "Consulta de reclamaciones"
    ],
    says: "Para consultar el estado de tu Reclamación, ingresa",
    options: [
      "Menú Principal"
    ],
    links: []
  },
  {
    id: "CB-501",
    path: [
      "Tienda en Línea"
    ],
    says: "Aprovecha las mejores ofertas de equipos visitando nuestra",
    options: [
      "Migración a eSIM",
      "Ayuda Tienda en Línea",
      "Menú principal"
    ],
    links: [
      {
        text: "Tienda en línea",
        host: "tienda.claro.com.do"
      }
    ]
  },
  {
    id: "CB-502",
    path: [
      "Tienda en Línea",
      "Migración a eSIM"
    ],
    says: "¡Migra tu línea a eSIM gratis! Antes de",
    options: [
      "Pasos eSIM",
      "Ir a eSIM Claro"
    ],
    links: [
      {
        text: "Migración eSIM",
        host: "tienda.claro.com.do"
      }
    ]
  },
  {
    id: "CB-503",
    path: [
      "Tienda en Línea",
      "Ayuda Tienda en Línea"
    ],
    says: "Si necesitas soporte relacionado a nuestra Tienda en",
    options: [
      "Cómo crear mi cuenta",
      "Asistencia mi orden",
      "Pago no procesado",
      "Entrega Tienda en Línea",
      "Ir a Soporte"
    ],
    links: []
  },
  {
    id: "CB-601",
    path: [
      "Ayuda"
    ],
    says: "Es un placer poder brindarte mi ayuda. ¿En",
    options: [
      "Ayuda Servicio Hogar",
      "Ayuda Servicio Móvil",
      "Ayuda Portabilidad",
      "Ayuda App Mi Claro",
      "Ayuda Tienda en Línea",
      "Cambia tu Contraseña",
      "Menú principal"
    ],
    links: []
  },
  {
    id: "CB-602",
    path: [
      "Ayuda",
      "Ayuda Servicio Hogar"
    ],
    says: "Tengo para ti estas opciones de Ayuda Servicio",
    options: [
      "Reportar avería",
      "Ayuda Internet Fijo",
      "Ayuda Claro tv",
      "Ir a Soporte"
    ],
    links: []
  },
  {
    id: "CB-603",
    path: [
      "Ayuda",
      "Ayuda Servicio Móvil"
    ],
    says: "Tengo para ti estas opciones de Ayuda Servicio",
    options: [
      "Falla Equipo Móvil",
      "Ayuda Roaming",
      "eSIM Claro",
      "Ir a Soporte"
    ],
    links: []
  },
  {
    id: "CB-604",
    path: [
      "Ayuda",
      "Ayuda Portabilidad"
    ],
    says: "¡Muévete a la familia Claro! Trae tu mismo",
    options: [
      "Asesor",
      "Ir a Muévete a Claro",
      "Califícame aquí"
    ],
    links: [
      {
        text: "¡Muévete a la familia Claro!",
        host: "www.claro.com.do"
      }
    ]
  },
  {
    id: "CB-605",
    path: [
      "Ayuda",
      "Ayuda App Mi Claro"
    ],
    says: "Tengo para ti estas opciones",
    options: [
      "Registro Mi Claro",
      "Olvidé clave Mi Claro",
      "Inscribir tarjetas",
      "Fallas App Mi Claro",
      "Ir a Ayuda"
    ],
    links: []
  },
  {
    id: "CB-606",
    path: [
      "Ayuda",
      "Ayuda Tienda en Línea"
    ],
    says: "Si necesitas soporte relacionado a nuestra Tienda en",
    options: [
      "Cómo crear mi cuenta",
      "Asistencia mi orden",
      "Pago no procesado",
      "Entrega Tienda en Línea",
      "Ir a Soporte"
    ],
    links: []
  },
  {
    id: "CB-701",
    path: [
      "Tutorial Uso ClaroBot"
    ],
    says: "Aquí te muestro algunos tips para ayudarte:",
    options: [
      "Menú principal"
    ],
    links: []
  }
];
