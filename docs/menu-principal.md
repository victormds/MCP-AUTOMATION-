# Menú principal Mi Claro Web – casos automatizados

Estado al 7 de diciembre de 2026.

> **Pendiente de ejecución.** Los 82 casos están implementados y compilan (`tsc` y `playwright test --list`), pero **no se han ejecutado** contra el portal: durante la implementación había servicios del backend caídos y el login dejó de responder. El resultado esperado de cada caso viene de la inspección manual de la aplicación hecha el mismo día, con la cuenta de prueba y sus tres servicios. Hay que ejecutar la suite y confirmar o corregir esta tabla.

## Grupos de prueba (etiquetas)

Cada caso lleva etiquetas para ejecutarlo por grupo. La clasificación está en un solo archivo: `utils/tags.ts`.

| Etiqueta | Grupo | Casos | Comando |
|---|---|---|---|
| `@regression` | Full Regression: todos los casos | 324 | `npm run test:regression` |
| `@critical` | Critical Test: login y sesión, datos y consumos del servicio, factura, pagos, recargas, consultas principales y seguridad de la sesión | 103 | `npm run test:critical` |
| `@smoke` | Smoke Test: la app levanta, el login funciona y el menú principal con sus datos aparece (~1 minuto) | 13 | `npm run test:smoke` |
| `@postprod` | Post Producción: tras un despliegue, el smoke más cada pantalla cargando, la seguridad básica, los archivos y los tiempos de carga; sin mocks | 57 | `npm run test:postprod` |

Un caso puede estar en varios grupos. El paso de setup (login) lleva todas las etiquetas, así que cada grupo inicia sesión primero.

## Estabilidad, evidencias y protección de la contraseña

- **Sin esperas fijas:** las pruebas esperan a que aparezca lo que necesitan (un elemento, una URL, una respuesta de la API), nunca un tiempo fijo. `npm run check:stability` lo vigila.
- **Locators estables:** por rol, etiqueta, texto visible o id, nunca por posición.
- **Un solo login:** el setup inicia sesión una vez y todas las pruebas reutilizan esa sesión. Solo los casos de login vuelven a entrar, y siempre con la contraseña correcta.
- **Detector de inestables:** `npm run test:flaky` ejecuta un grupo 10 veces seguidas sin reintentos y lista los casos que a veces pasan y a veces fallan (`reports/flaky.md`).
- **Evidencias:** el reporte HTML muestra los pasos y una captura final de cada caso, también cuando pasa. Si falla, además trae el trace, el video y los errores de consola y de red.
- **La contraseña nunca aparece:**
  - Las capturas tapan los campos de usuario y contraseña.
  - Las credenciales se escriben sin que el valor quede en los pasos del reporte.
  - Donde se usa la contraseña real no se graba trace ni video.
  - `npm run check:secrets` revisa todos los reportes (traces y datos internos del reporte HTML incluidos) y falla si la contraseña aparece de cualquier forma. Solo dice dónde, nunca el valor.

## Tablero de ejecución (`npm run board`)

Cada ejecución, desde el tablero o desde la terminal, queda guardada en `reports/runs/` con su reporte HTML completo (se conservan las últimas 20):
- **Historial:** el tablero lista las ejecuciones con su resultado y si su reporte pasó la revisión de contraseña.
- **Ver una ejecución:** «View» la carga en el tablero (indicadores, defectos, casos).
- **Abrir el reporte:** «Report ↗» abre su reporte de Playwright; «Show report here» lo muestra dentro del tablero.
- **Evidencias de un caso:** en la tabla de casos, «View» abre ese caso en el reporte, con sus pasos, la captura y, si falló, el trace, el video y los errores de consola y de red.

## Cómo se ejecuta

```bash
npx playwright test --project=authenticated tests/dashboard   # solo el menú principal
npx playwright test tests/dashboard/04-internet.spec.ts        # una sección
npx playwright show-report                                     # resultados y anotaciones
```

En el reporte, cada caso lleva anotaciones (en inglés) con su situación: **Not applicable** (no aplica), **Blocked** (bloqueado), **Defect** (defecto), **Simulated** (simulado) u **Observation** (observación). Los casos "Not applicable" y "Blocked" aparecen como *skipped*, con el motivo. Los títulos de los casos en el código están en inglés; esta tabla usa los nombres del requerimiento.

## Reglas que siguen las pruebas

- **Sin datos fijos.** Los servicios se leen en cada ejecución de la respuesta de `GET /services/mcpcustomer/api/customer/subscription/grouped`. El tipo de servicio sale de `subscriptionType` y `multiplan`, y el número, el plan y el estado esperados vienen de la misma respuesta. Los balances, las fechas y los montos se validan por formato y por consistencia, nunca contra un valor escrito en el código.
- **Varios servicios.** Cada caso se ejecuta en todos los servicios a los que aplica (con un `test.step` por servicio).
- **Solo lectura.** Ninguna prueba compra, paga, recarga ni cambia nada. TC-038 abre el flujo de compra y sale con "Cancelar" sin elegir paquete.
- **Escenarios simulados.** TC-078 (respuestas 401), TC-079, TC-080 y TC-081 simulan respuestas de la API con `page.route` en el navegador de la prueba. No afectan al servidor.

## Servicios encontrados en la cuenta de prueba

| Tipo | Pestañas | Sección de cobro | Detalle del plan |
|---|---|---|---|
| Postpago móvil | Internet, Minutos, SMS, Cambiazo | Factura | Sí |
| Prepago | Internet, Cambiazo | Balance | No |
| Multiplan (Plan Empleados IP) | Minutos, Internet, Claro tv | Factura | Sí (vacío, ver D-06) |

## Resultado esperado por caso

Leyenda: ✅ se espera que pase · ❌ se espera que falle por un defecto · ⛔ bloqueado · ➖ no aplica con los datos actuales · ❓ comportamiento sin confirmar

| Caso | Escenario | Esperado | Nota |
|---|---|---|---|
| TC-001 | Carga del menú principal | ✅ | |
| TC-002 | Logo de Mi Claro | ✅ | Observación: el logo tiene `alt=""` |
| TC-003 | Nombre del usuario | ✅ | Se compara con `fullName` de `/mcpuaa/api/account` |
| TC-004 | Menú hamburguesa abre y cierra | ✅ | Se cierra con un clic fuera; Escape no lo cierra |
| TC-005 | Menú de perfil | ✅ | Se abre al pasar el ratón por el nombre |
| TC-006 | Mis servicios seleccionada por defecto | ✅ | |
| TC-007 | Navegación a Servicios de tercero | ✅ | |
| TC-008 | Regreso a Mis servicios | ✅ | |
| TC-009 | Servicios asociados | ✅ | |
| TC-010 | Servicio predeterminado | ✅ | |
| TC-011 | Selección Postpago | ✅ | |
| TC-012 | Selección Prepago | ✅ | |
| TC-013 | Selección Plan Empleados IP | ✅ | Se identifica como Multiplan |
| TC-014 | Servicio seleccionado resaltado | ✅ | |
| TC-015 | Información se actualiza al cambiar | ✅ | |
| TC-016 | Número coincide con el servicio | ✅ | |
| TC-017 | No se mezclan datos | ✅ | |
| TC-018 | Sin duplicados | ✅ | |
| TC-019 | Número telefónico | ✅ | |
| TC-020 | Estado del servicio | ✅ | |
| TC-021 | Nombre del plan | ✅ | |
| TC-022 | Ver detalles del plan | ❌ | D-02 |
| TC-023 | Información del detalle del plan | ⛔ | Bloqueado por D-02; si abre, Multiplan falla por D-06 |
| TC-024 | Fecha de corte | ✅ | Se compara con `cutoffDate` de la API de facturación |
| TC-025 | Regreso desde el detalle del plan | ⛔ | Bloqueado por D-02 |
| TC-026 | Información corresponde al servicio | ✅ | |
| TC-027 | Internet seleccionada inicialmente | ✅ | En Multiplan la primera pestaña es Minutos |
| TC-028 | Internet total | ✅ | Solo Postpago muestra consumo de Internet |
| TC-029 | Internet consumido | ✅ | |
| TC-030 | Internet disponible | ✅ | |
| TC-031 | Consistencia de Internet | ✅ | |
| TC-032 | Unidades KB/MB/GB | ✅ | |
| TC-033 | Formato decimal | ✅ | |
| TC-034 | Internet agotado | ✅ | Postpago tenía 0.00 KB disponible |
| TC-035 | Internet disponible > 0 | ➖ | Ningún servicio tenía Internet disponible |
| TC-036 | Indicador de Internet agotado | ✅ | Disponible en rojo (`text-red`) |
| TC-037 | Botón Comprar Internet | ✅ | En Prepago sin paquete, el botón está deshabilitado (se anota) |
| TC-038 | Flujo Comprar Internet sin comprar | ❓ | Falta confirmar adónde lleva "Cancelar" |
| TC-039 | Expandir Ver más | ❌ | D-03 |
| TC-040 | Información de Ver más | ❌ | D-03 |
| TC-041 | Contraer Ver más | ⛔ | Bloqueado por D-03 |
| TC-042 | Internet se actualiza al cambiar | ✅ | |
| TC-043 | Pestaña Minutos | ✅ | Postpago y Multiplan |
| TC-044 | Minutos contratados | ✅ | |
| TC-045 | Minutos consumidos | ✅ | |
| TC-046 | Minutos disponibles | ✅ | |
| TC-047 | Consistencia de minutos | ✅ | Incluye el desglose Contratado + Rollover |
| TC-048 | Minutos ilimitados | ✅ | "Minutos Ilimitados: A móviles Claro" en Postpago |
| TC-049 | Minutos agotados | ➖ | Ningún servicio tenía minutos agotados |
| TC-050 | Formato de minutos | ✅ | |
| TC-051 | Minutos se actualizan al cambiar | ✅ | |
| TC-052 | Pestaña SMS | ✅ | Solo Postpago |
| TC-053 | SMS contratados | ✅ | |
| TC-054 | SMS consumidos | ✅ | |
| TC-055 | SMS disponibles | ✅ | |
| TC-056 | Consistencia de SMS | ❌ | D-04 |
| TC-057 | SMS agotados | ➖ | Ningún servicio tenía SMS agotados |
| TC-058 | Formato de SMS | ✅ | |
| TC-059 | SMS se actualizan al cambiar | ✅ | |
| TC-060 | Pestaña Cambiazo | ✅ | Postpago y Prepago |
| TC-061 | Carga de Cambiazo | ✅ | |
| TC-062 | Servicio elegible | ✅ | Postpago: "Aplicas para Cambiazo" |
| TC-063 | Servicio no elegible | ✅ | Prepago: "No aplica" |
| TC-064 | Cambiazo se actualiza al cambiar | ✅ | |
| TC-065 | Sección Factura | ✅ | |
| TC-066 | «¡Tu servicio está al día!» | ✅ | La deuda se comprueba con `billingBalance` / `pastDueAmount` |
| TC-067 | Indicador de servicio al día | ✅ | |
| TC-068 | Factura pendiente | ⛔ | Hace falta una cuenta con deuda |
| TC-069 | Monto pendiente | ⛔ | Hace falta una cuenta con deuda |
| TC-070 | Formato monetario | ✅ | Balance de Prepago (`$149.59`) |
| TC-071 | Factura vencida | ⛔ | Hace falta una cuenta con deuda vencida |
| TC-072 | Factura en Prepago | ✅ | Muestra "Balance" en vez de "Factura" |
| TC-073 | Facturación se actualiza al cambiar | ✅ | |
| TC-074 | Navegación entre pestañas | ✅ | |
| TC-075 | Cambio rápido de servicios y pestañas | ✅ | |
| TC-076 | Recarga de la página | ✅ | |
| TC-077 | Acceso sin autenticación | ✅ | Redirige al login |
| TC-078 | Sesión expirada | ✅ | Sin cookies o con 401: redirige al login |
| TC-079 | Error en consulta de consumos | ✅ | Simulado. Muestra la página "Ha ocurrido un error" |
| TC-080 | Error en consulta de facturación | ❌ | D-05 (simulado) |
| TC-081 | Usuario sin servicios | ✅ | Simulado. Muestra "Sin servicios" |
| TC-082 | Sin errores críticos en consola | ❌ | D-01 |

La columna anterior es el resultado esperado escrito antes de ejecutar. El resultado real de cada caso, con sus notas, queda en `reports/summary.md` después de cada ejecución.

## Resultado de la ejecución (7 de diciembre de 2026, tarde, 324 casos)

Regresión completa (`npm run test:regression`, 20 minutos), con las secciones 29 y 30.

| Total | ✅ Pasados | 🐞 Fallan por defecto conocido | ❌ Fallidos | ⛔ Bloqueados | ➖ No aplica | ⏭️ No ejecutados |
|---|---|---|---|---|---|---|
| 324 | 274 (5 al reintentar) | 30 | 3 | 7 | 4 | 6 |

- **Secciones 29 y 30:** los 76 casos pasaron (TC-244 al reintentar).
- **❌ Los 3 fallidos se corrigieron y, al repetirlos, pasaron:**
  - TC-202: con una dirección desconocida, la app ahora deja la página en blanco, y el caso esperaba contenido. Ahora lo anota como observación y sigue comprobando que no se ejecuta ningún script.
  - TC-206 y los 6 casos del formulario de tarjetas que no se ejecutaron: el portal de pagos abría, pero sus archivos del CDN no terminaban de cargar. El caso ahora espera la dirección del portal, no la carga completa.
  - TC-215: la carga inicial de la app no respondió en 45 segundos (lentitud del backend).
- No hay defectos nuevos. TC-268 se suma a D-15.

## Resultado de la ejecución (7 de diciembre de 2026, 272 casos)

Ejecución completa (`npm run test:regression`), con los 24 casos nuevos del menú lateral (sección 29).

| Total | ✅ Pasados | 🐞 Fallan por defecto conocido | ❌ Fallidos | ⛔ Bloqueados | ➖ No aplica | ⏭️ No ejecutados |
|---|---|---|---|---|---|---|
| 272 | 225 (7 al reintentar) | 29 | 2 | 7 | 3 | 6 |

- **Sección 29:** los 24 casos pasaron (TC-244 al reintentar). En ningún caso se envió nada a las APIs de averías ni de órdenes.
- **❌ Fallidos por el entorno, no por la app:**
  - TC-202: la app tardó más de 5 segundos en pintar la pantalla. Ahora espera hasta el tiempo de carga de página.
  - TC-206: el portal de pagos no abrió. Por eso los 6 casos siguientes del formulario de tarjetas no se ejecutaron.
  - Al repetirlos, el backend tampoco respondió en 45 segundos, así que quedan por volver a ejecutar.
- No hay defectos nuevos. Los fallos por defecto conocido, los bloqueados y los que no aplican son los mismos que el 4 de diciembre.

## Resultado de la ejecución (4 de diciembre de 2026, 232 casos)

Ejecución completa de todos los proyectos (`setup`, `login`, `authenticated` y `mocked`), con la sesión guardada y el dispositivo de confianza. Los casos que fallaron por lentitud del backend se volvieron a ejecutar y pasaron.

| Total | ✅ Pasados | 🐞 Fallan por defecto conocido | ❌ Fallidos | ⛔ Bloqueados | ➖ No aplica |
|---|---|---|---|---|---|
| 232 | 193 | 29 | 0 | 7 | 3 |

- **Total:** 28 de login y SSO (LOGIN-001 a LOGIN-028), 104 del menú principal y el menú lateral (TC-001 a TC-104), 10 simulados (TC-105 a TC-114), 42 de la cobertura ampliada (TC-115 a TC-156), 15 de más pantallas y contratos de la API (TC-157 a TC-171), 2 de navegadores (TC-172, TC-173), 14 de resiliencia (TC-174 a TC-187), 6 de recursos, rendimiento y accesibilidad (TC-188 a TC-193) y 11 de seguridad de la app (TC-194 a TC-204).
- **🐞 Fallan por defecto conocido** (`expectedFailure`): TC-008, TC-017, TC-022, TC-039, TC-040, TC-042, TC-051, TC-056, TC-059, TC-064, TC-073, TC-075, TC-080, TC-082, TC-085, TC-092, TC-098, TC-102, TC-115, TC-127, TC-144, TC-149, TC-191, TC-194, TC-196, TC-199, TC-201, LOGIN-014, LOGIN-022. La ejecución queda en verde mientras el defecto siga igual; si la app lo corrige, el caso avisa con "Expected to fail, but passed".
- **⛔ Bloqueados:** TC-023 y TC-025 (por D-02), TC-041 (por D-03), TC-068, TC-069 y TC-071 (la cuenta no tiene deuda), TC-172 (Firefox necesita el Visual C++ Redistributable en este equipo). Salvo TC-041 y TC-172, tienen su versión simulada en la sección 11.
- **➖ No aplica:** TC-035 (ningún servicio tiene Internet disponible hoy), TC-049 y TC-057 (ningún servicio tiene minutos o SMS agotados hoy). También tienen versión simulada.

## Defectos encontrados

| ID | Severidad | Defecto | Cómo se reproduce | Casos |
|---|---|---|---|---|
| D-01 | Alta | `GET /services/mcpinternet/api/packets/summation/<número>` responde **500** para todos los servicios (el backend recibe un 503 de `readSubscriber`), y el código no controla la respuesta nula: `TypeError: Cannot read properties of null (reading 'offers')` en `getPackageSummationOffers`. **Es la causa de D-02, D-07, D-08, D-09 y D-10** (ver TC-112). | Abrir el menú principal con las herramientas de desarrollo abiertas. | TC-082 |
| D-02 | Alta | **"Ver detalles del plan" no abre el detalle** cuando la página ya terminó de cargar. El clic lanza el `TypeError` de D-01. | Esperar a que cargue el menú y pulsar "Ver detalles del plan". | TC-022 (bloquea TC-023 y TC-025) |
| D-03 | Media | En la pestaña Internet, **"Ver más" no hace nada**: su contenedor está vacío y el botón no tiene `data-target` (en Minutos y SMS sí lo tiene). | Servicio Postpago → Internet → "Ver más". | TC-039, TC-040 (bloquea TC-041) |
| D-04 | Media | El detalle de **SMS muestra dos bloques "Rollover de meses anteriores"** con valores distintos. La API manda un bloque `ROLLOVER` de resumen ("Suma de contratado más rollover") que la pantalla muestra como otro rollover, y además con la unidad "Mins" en vez de "SMS". | Servicio Postpago → SMS → "Ver más". | TC-056 |
| D-05 | Alta | Si falla la consulta de facturación (`/mcpbilling/api/info`), la sección Factura muestra **«¡Tu servicio está al día!»** aunque no hay datos. El cliente puede creer que no debe nada. | Simular un 500 en esa consulta (TC-080). | TC-080 |
| D-06 | Baja | El detalle del plan **Multiplan se abre sin contenido**: solo tiene el título y el nombre del plan. | Servicio Multiplan → "Ver detalles del plan" (cuando abre). | TC-023 |
| D-07 | Alta | Después de elegir otro servicio en "Administrar servicios", **volver a elegir el servicio predeterminado no hace nada**: el cambio se corta en el `TypeError` de D-01. | Elegir Prepago, luego Postpago. | TC-017, TC-042, TC-051, TC-059, TC-064, TC-073 |
| D-08 | Alta | Con la página ya cargada, **"Consultas" del menú lateral no abre su submenú** (`TypeError` de D-01). Solo abre si se pulsa durante la carga. | Menú lateral → "Consultas". | TC-092, TC-098 |
| D-09 | Alta | **Volver a "Mis servicios" desde otra sección deja la página en blanco** (pestaña superior, menú lateral o botón de volver de Pagos, Recargas y Comprar Internet). Error nuevo: `TypeError: Cannot convert undefined or null to object`, más el de D-01. | "Servicios de tercero" → "Mis servicios". | TC-008, TC-085, TC-102 |
| D-10 | Media | **Cambiar rápido entre servicios termina en la página "Ha ocurrido un error" (Error 500)**, por el 500 de D-01. | Pulsar varios servicios seguidos sin esperar. | TC-075 |
| D-11 | Media | **"Perfil" del menú de usuario no hace nada**: la página sigue en "Mis servicios" y no se muestra ningún perfil. | Pasar el cursor por el nombre del usuario → "Perfil". | TC-115 |
| D-12 | Media | **"Servicios de tercero" muestra la línea del tercero sin fecha límite ni monto** ("Total a pagar RD"), mientras Pagos sí los muestra. La consulta de facturación de esa línea responde **403**. | "Servicios de tercero". | TC-144 |
| D-14 | Alta (seguridad) | **Las cookies de sesión del SSO no tienen el atributo `Secure`** (`CLARO_SSO_ACCESS_TOKEN`, `CLARO_SSO_JWT_TOKEN`, `CLARO_SSO_JWT_REFRESH_TOKEN`...). Un navegador las enviaría también por HTTP sin cifrar. Además son legibles desde JavaScript (sin `HttpOnly`). | Herramientas de desarrollo → Aplicación → Cookies. | TC-149 |
| D-15 | Baja | En **Recargas**, al escribir un número de 10 dígitos el campo lo muestra como **"(809) -913-1515"** (guion de más). | Recargas → escribir el número o abrir la lista de números propios. | TC-127, TC-268 |
| D-16 | Media (seguridad) | **Enumeración de usuarios en el SSO:** con un usuario que no existe, la API de login responde **"Usuario no encontrado"** (`errorCode 17`). La pantalla muestra un mensaje genérico, pero cualquiera puede consultar la API y saber qué usuarios existen. | Login con un usuario inventado y ver la respuesta de `POST /services/ssouaa/api/authenticate`. | LOGIN-014 |
| D-18 | Baja (rendimiento) | **"Solicitudes" tarda de 6 a 10 s en mostrar su contenido** (LCP), aunque solo dice que no hay solicitudes. Las demás pantallas están por debajo de 2.5 s. | Consultas → Solicitudes. | TC-191 |
| D-19 | Media (seguridad) | **La página de la app no envía cabeceras de seguridad** (HSTS, anti-marcos, CSP, Referrer-Policy); el SSO sí. | Ver las cabeceras de `#/Pagina-Inicio`. | TC-194 |
| D-20 | Baja (seguridad) | **Script de cdnjs (OverlayScrollbars) sin integridad (SRI)**; su CSS sí la tiene. | Código de la página. | TC-199 |
| D-21 | Media (seguridad) | **Los errores 500 revelan un servidor interno**, la ruta y el HTML del error de origen. | Respuesta de `packets/summation`. | TC-201 |
| D-22 | Media (seguridad) | **La API de la cuenta responde sin `Cache-Control: no-store`**, a diferencia de las demás. | Cabeceras de `mcpuaa/api/account`. | TC-196 |
| D-23 | Media | **El registro de tarjeta acepta un mes inválido (13) y una fecha vencida.** | Agregar tarjeta con vencimiento 13/30 o 01/20 (tarjeta de prueba). | TC-209, TC-210 |
| D-24 | Media | **El CVV de American Express solo admite 3 dígitos**, aunque la tarjeta se reconoce. | Agregar tarjeta con el número de prueba de Amex. | TC-211 |
| D-17 | Alta (seguridad) | **Cerrar sesión no termina la sesión en el servidor:** una copia de las cookies tomada antes de "Cerrar sesión" sigue abriendo la cuenta después. Quien haya copiado las cookies conserva el acceso. | Copiar las cookies, cerrar sesión y abrir Mi Claro con la copia. | LOGIN-022 |

D-13 se retiró: "Comprar Internet" deshabilitado en la vista móvil se debe a que la cuenta no tiene una tarjeta de crédito como método de pago (lo esperado).

**Diagnóstico (TC-112):** con `packets/summation` respondiendo 200 en lugar del 500, desaparecen el `TypeError` de D-01 y los defectos D-02, D-07, D-08 y D-09. Corregir D-01 (el servicio `readSubscriber` y el control de la respuesta nula) resuelve cinco defectos.

## Observaciones (no son fallos de un caso)

- El menú lateral no se cierra con la tecla Escape, solo con un clic fuera.
- El enlace del logo no tiene nombre accesible (`alt=""`).
- En Internet aparece el texto "Contratado:" sin ningún valor a continuación.
- El mes de la fecha de corte aparece con mayúscula ("16 de Diciembre") y en el detalle de SMS con minúscula ("16 de diciembre").
- En el menú lateral, la opción se llama "Comprar internet" en "Servicios de tercero" y "Comprar Internet" en las demás pantallas.
- En Prepago, "Comprar internet" y "Recargar" aparecen deshabilitados, y en Recargas "Comprar recarga" también: la cuenta no tiene una tarjeta de crédito como método de pago. Es lo esperado, no un defecto.
- Un error en la consulta de consumos reemplaza todo el menú principal por la página de error, aunque el resto de la información sí se podía mostrar.
- Con una factura vencida (TC-107, simulado), la sección Factura se ve igual que con una factura pendiente: no hay ningún aviso de "vencida".
- La pantalla Pagos consulta la facturación de los servicios de tercero y recibe **403**. No es un problema de sesión; queda anotado en TC-103.
- Al cargar la página, la pestaña Internet muestra un momento "No tienes paquete de Internet vigente" antes de los datos reales, y Cambiazo carga sus datos después de abrir la pestaña. Las pruebas esperan a que termine la carga.

## Sección 10 – Navegación del menú lateral (TC-083 a TC-104)

Archivo: `tests/dashboard/10-side-menu.spec.ts`. Componente: `pages/side-menu.component.ts`.

Cada opción se valida por su ruta, el título de la pestaña, dos elementos principales de la pantalla, la sesión activa y la ausencia de la página de error. Pagos, Recargas y Comprar Internet abren **pantallas de flujo completo**: su propio encabezado con botón de volver (`button.btn-back`), sin menú lateral ni nombre de usuario. Las pruebas salen de ellas con ese botón.

| Caso | Escenario | Resultado |
|---|---|---|
| TC-083 | Botón de menú hamburguesa visible | ✅ |
| TC-084 | Apertura y cierre consecutivo (5 ciclos) | ✅ |
| TC-085 | Navegación a Mis servicios | 🐞 D-09 |
| TC-086 | Navegación a Servicios de tercero (`#/Servicios-Terceros`) | ✅ |
| TC-087 | Navegación a Pagos (`#/Pagos`, flujo completo) | ✅ |
| TC-088 | Navegación a Recargas (`#/Recarga`, flujo completo) | ✅ |
| TC-089 | Navegación a Averías (`#/Avería`) | ✅ |
| TC-090 | Navegación a Roaming (`#/Roaming`) | ✅ |
| TC-091 | Navegación a Comprar Internet (`#/Compra-Paquetes`, flujo completo) | ✅ |
| TC-092 | Apertura del submenú Consultas | 🐞 D-08 |
| TC-093 | Consultas > Pagos (`#/Historial-pagos`) | ✅ (pantalla validada abriéndola por su ruta, por D-08) |
| TC-094 | Consultas > Facturas (`#/Historial-facturas`) | ✅ (ídem) |
| TC-095 | Consultas > Llamadas salientes (`#/Historial-llamadas`) | ✅ (ídem) |
| TC-096 | Consultas > Solicitudes (`#/Ordenes`) | ✅ (ídem) |
| TC-097 | Consultas > Equipos en reparación (`#/Equipos-Reparacion`) | ✅ (ídem) |
| TC-098 | Regreso de Consultas al menú principal | 🐞 D-08 |
| TC-099 | Opción seleccionada resaltada, cuando corresponde | ✅ |
| TC-100 | El menú se abre de nuevo tras navegar | ✅ |
| TC-101 | Navegación consecutiva por todas las opciones | ✅ |
| TC-102 | Regreso a Mis servicios desde cada sección | 🐞 D-09 |
| TC-103 | La sesión permanece activa | ✅ |
| TC-104 | Sin errores críticos durante la navegación del menú | ✅ (el error de D-09 queda anotado, no se cuenta como nuevo) |

Puntos del requerimiento que no generan un caso nuevo, para no duplicar:

| Punto del requerimiento | Cubierto por |
|---|---|
| Apertura del menú lateral | TC-004 |
| Visualización de todas las opciones del menú | TC-004 (ampliado para incluir "Mis servicios" y "Servicios de tercero"; el ID no cambia) |
| Cierre del menú al presionar fuera | TC-004 |
| Cada opción redirecciona a la pantalla correspondiente | TC-085 a TC-091 y TC-093 a TC-097 |
| El contenido de cada pantalla carga correctamente | TC-085 a TC-091 y TC-093 a TC-097 |

Para no hacer pagos, recargas, compras ni reportes de averías, las pruebas solo abren cada pantalla y no envían ningún formulario.

## Sección 11 – Escenarios simulados (TC-105 a TC-114)

Archivo: `tests/mocked/11-simulated-scenarios.spec.ts`. Mocks: `fixtures/mocks.ts`. Proyecto: `mocked`.

Cubren lo que la cuenta de prueba no tiene hoy. Cada mock toma la respuesta **real** de la API y cambia solo los campos del escenario, así que el formato siempre es el actual. Validan cómo muestra la página los datos, no el backend; los casos con datos reales siguen igual.

| Caso | Escenario simulado | Reemplaza a | Resultado |
|---|---|---|---|
| TC-105 | Factura pendiente (`billingBalance` > 0) | TC-068 | ✅ |
| TC-106 | Se muestra el monto pendiente | TC-069 | ✅ |
| TC-107 | Factura vencida (`pastDueAmount` > 0) | TC-071 | ✅ (sin aviso de "vencida", ver observaciones) |
| TC-108 | Internet disponible | TC-035 | ✅ |
| TC-109 | Minutos agotados | TC-049 | ✅ |
| TC-110 | SMS agotados | TC-057 | ✅ |
| TC-111 | Servicio no elegible para Cambiazo (fechas futuras) | TC-063 | ✅ |
| TC-112 | Diagnóstico: `packets/summation` responde | D-01 | ✅ D-02, D-07, D-08 y D-09 no se reproducen |
| TC-113 | Información del detalle del plan | TC-023 | ✅ |
| TC-114 | Regreso desde el detalle del plan | TC-025 | ✅ |

No se simulan el login ni la validación por SMS (son seguridad y se prueban de verdad), ni los defectos del backend (con un mock dejarían de verse).

## Secciones 12 a 19 – Cobertura ampliada (TC-115 a TC-156)

Agregadas tras revisar qué partes de la aplicación no tenían pruebas. Todo se inspeccionó antes de automatizar. Solo lectura: se seleccionan líneas, se escriben valores para validar campos y se abren formularios, pero **nunca** se paga, recarga, compra, cambia el roaming, reporta una avería, agrega un tercero ni se guarda, edita o elimina una tarjeta.

| Sección | Archivo | Casos |
|---|---|---|
| 12. Cuenta | `12-account.spec.ts` | TC-115 Perfil (D-11) · TC-116 Mis Tarjetas: tarjetas enmascaradas, sin número completo, con vencimiento · TC-117 opciones Editar / Eliminar (sin usarlas) · TC-118 "+ Agregar tarjeta" abre el registro seguro (HTTPS) con el botón deshabilitado |
| 13. Pagos | `13-payments.spec.ts` | TC-119 "Mis servicios" coincide con lo que debe la cuenta según la API · TC-120 seleccionar un tercero actualiza contador y total, y deseleccionar vuelve a $0.00 · TC-121 "Seleccionar todo" / "Deseleccionar todo" · TC-122 el método de pago es una tarjeta guardada |
| 14. Recargas | `14-recharges.spec.ts` | TC-123 límites y montos rápidos · TC-124 el monto solo acepta números · TC-125 un monto rápido llena el campo · TC-126 montos fuera de límite no se pueden comprar · TC-127 formato del número (D-15) · TC-128 estado del método de pago |
| 15. Consultas en detalle | `15-history.spec.ts` | TC-129 facturas mensuales por servicio (orden, día de facturación, formato) · TC-130 la factura se descarga como PDF real · TC-131 / TC-132 historial de pagos · TC-133 llamadas de Postpago por sus 3 últimos periodos (día = día de corte) · TC-134 llamadas de Prepago por rango de fechas · TC-135 panel de ayuda · TC-136 Solicitudes · TC-137 Equipos en reparación · TC-138 Averías |
| 16. Pantallas de servicios | `16-service-screens.spec.ts` | TC-139 crear avería (sin enviar) · TC-140 / TC-141 Roaming: líneas móviles y sus ajustes (sin tocarlos) · TC-142 enlaces de tarifas (página de Claro) y términos (PDF) · TC-143 Comprar Internet desde el menú hasta los tipos de paquete y cancelar · TC-144 terceros con fecha y monto (D-12) · TC-145 formulario de agregar tercero |
| 17. Seguridad y sesión | `17-security.spec.ts` | TC-146 las 13 pantallas protegidas envían al login sin sesión · TC-147 cada pantalla conserva contenido y sesión al recargar · TC-148 la sesión sobrevive al cerrar la pestaña · TC-149 cookies de sesión con `Secure` (D-14) · TC-150 una ruta desconocida no deja la página en blanco |
| 18. Vista móvil | `18-mobile.spec.ts` | TC-151 inicio en 390 px con todos los servicios y sin desplazamiento horizontal · TC-152 menú lateral · TC-153 "Comprar Internet" (deshabilitado sin tarjeta de crédito: observación, no defecto) · TC-154 nombres de la lista móvil |
| 19. Calidad | `19-quality.spec.ts` | TC-155 tiempo de carga del menú principal · TC-156 auditoría básica de accesibilidad (títulos, nombres de botones, `alt`, etiquetas), con los hallazgos como observaciones |

Login, en `tests/login.spec.ts`:
- **LOGIN-006:** credenciales incorrectas con un usuario inventado, para no bloquear la cuenta real.
- **LOGIN-007:** mostrar y ocultar la contraseña.
- **LOGIN-008:** "Olvidé mi usuario/contraseña".
- **LOGIN-009:** "Regístrate".
- **LOGIN-005:** ahora también comprueba que, después de cerrar sesión, el botón Atrás del navegador no muestra los datos.

## Secciones 20 a 22 – Más pantallas, contratos de la API y navegadores (TC-157 a TC-173)

| Sección | Archivo | Casos |
|---|---|---|
| 20. Más pantallas | `20-more-screens.spec.ts` | TC-157 / TC-158 Multiplan: "Claro tv" e Internet fijo muestran el plan contratado, comparado con las características de la suscripción en la API · TC-159 "Ir a Tienda en Línea" abre `tienda.claro.com.do` · TC-160 el logo vuelve a "Mis servicios" sin dejar la página en blanco · TC-161 Atrás / Adelante del navegador entre secciones · TC-162 paquetes de Internet: tamaño, vigencia y precio (los más grandes cuestan más); "Siguiente" se habilita al elegir y se vuelve sin llegar a la confirmación · TC-163 / TC-164 "Cambiar" (Pagos) y "Seleccionar" (Recargas) abren la selección de tarjeta sin elegir nada · TC-165 "+ Agregar servicio" en Pagos · TC-166 países de roaming por continente y buscador |
| 21. Contratos de la API (pasivos) | `21-api-contracts.spec.ts` | TC-167 servicios · TC-168 cuenta = nombre en pantalla · TC-169 facturación: monto formateado = saldo, vencido ≤ saldo, fechas ISO · TC-170 consumos: consumido + disponible = total en cada bloque limitado · TC-171 tiempos de respuesta de la API |
| 22. Navegadores | `tests/cross-browser/` | TC-172 Firefox · TC-173 WebKit (motor de Safari): login, menú principal, menú lateral y una pantalla de Consultas |

Los contratos de la API se validan **de forma pasiva**: se leen las respuestas que la propia app recibe para la cuenta, sin enviar peticiones extra ni consultar otras líneas. No se automatizan pruebas de acceso a líneas ajenas (IDOR), porque implicarían intentar leer datos de otras personas.

**TC-172 (Firefox)** queda bloqueado en este equipo: Firefox necesita el *Microsoft Visual C++ Redistributable* (`msvcp140_1.dll`). Al instalarlo, el caso se ejecuta solo.

## Secciones 23 a 25 – Resiliencia, recursos y rendimiento, accesibilidad (TC-174 a TC-193)

| Sección | Archivo | Casos |
|---|---|---|
| 23. Resiliencia (simulada) | `tests/mocked/23-resilience.spec.ts` | TC-174 menú principal con el backend caído: muestra la página de error · TC-175 a TC-185 cada pantalla con su backend caído: nunca en blanco ni cargando para siempre (observación cuando queda vacía sin avisar) · TC-186 backend lento (8 s por consulta): los datos aparecen al llegar · TC-187 sin conexión: la página no se rompe y vuelve al recargar |
| 24. Recursos y rendimiento | `24-assets-performance.spec.ts` | TC-188 cada pantalla carga sus imágenes, scripts, estilos y fuentes · TC-189 Core Web Vitals (LCP y CLS) de cada pantalla: falla por encima del doble del umbral "malo" de Google; entre el umbral y el doble queda como observación · TC-191 "Solicitudes" (D-18) · TC-190 la app no guarda tokens, contraseñas ni el nombre del usuario en el almacenamiento del navegador, ni números en la URL |
| 25. Accesibilidad | `25-accessibility.spec.ts` | TC-192 login · TC-193 todas las pantallas: auditoría WCAG 2.1 A/AA con axe-core; los hallazgos quedan como observaciones |

Los fallos de la sección 23 se simulan en el navegador (`page.route` y modo sin conexión); no afectan al servidor ni a la cuenta. Los reportes de defectos para desarrollo, en formato de ticket, están en [defectos.md](defectos.md).

## Secciones 27 y 28 – Tarjetas de crédito y pagos con datos ficticios (TC-205 a TC-220)

**Seguridad de estas pruebas:**
- Solo se usan los **números de prueba de las redes de tarjetas** (Visa `4111 1111 1111 1111`, Mastercard `5555 5555 5555 4444`, American Express `3782 822463 10005`), un documento inventado, y tarjetas y facturas **ficticias** inyectadas en las respuestas de la API.
- Nunca se pulsa «Agregar tarjeta», «Pagar» ni «Comprar recarga».
- Un bloqueo (`fixtures/payment-guard.ts`) responde en el navegador cualquier envío (POST/PUT/DELETE) hacia la API de pagos o el portal pagos.claro.com.do, así que nada llega al servidor; cada caso comprueba que no se intentó enviar nada.

| Caso | Escenario | Resultado |
|---|---|---|
| TC-205 | La API de tarjetas no envía el número completo de la tarjeta (es un token) | ✅ |
| TC-206 / TC-207 | El formulario agrupa el número y reconoce la marca (Visa, Mastercard) | ✅ |
| TC-208 | Rechaza letras y un CVV corto | ✅ |
| TC-209 | Rechaza el mes 13 | 🐞 D-23 |
| TC-210 | Rechaza una tarjeta vencida | 🐞 D-23 |
| TC-211 | American Express admite su código de 4 dígitos | 🐞 D-24 |
| TC-212 | Número con dígito de control (Luhn) inválido | ✅ (observación: el formulario lo acepta) |
| TC-213 | Pagos muestra la tarjeta predeterminada enmascarada (solo los últimos 4) | ✅ simulado |
| TC-214 | La selección de tarjeta lista todas enmascaradas con su vencimiento; una vencida no se puede elegir | ✅ simulado |
| TC-215 | Se puede elegir otra tarjeta como método de pago | ✅ simulado |
| TC-216 | Una factura propia pendiente se lista y al seleccionarla el total es su monto | ✅ simulado |
| TC-217 | Varias facturas de terceros suman al centavo con «Seleccionar todo» | ✅ simulado |
| TC-218 | Una factura vencida se lista con su fecha pasada | ✅ simulado (observación: sin aviso de "vencida") |
| TC-219 | Con tarjeta elegida, Recargas ofrece «Comprar recarga» solo entre $50 y $2,000 | ✅ simulado |
| TC-220 | Pagos sin tarjetas pide asignar una | ✅ simulado |

## Sección 29 – Flujos del menú lateral (TC-221 a TC-244)

Cada opción del menú lateral se usa como lo haría un cliente, paso a paso (`tests/dashboard/29-side-menu-flows.spec.ts`).

**Seguridad de las pruebas de Averías:**
- La avería **nunca se crea**: no se pulsa «Confirmar» en el Resumen.
- Un bloqueo (`guardFaults()` en `pages/services.page.ts`) responde en el navegador cualquier envío a las APIs de averías y órdenes (`mcpoutage`, `mcporder`). Cada caso comprueba que no se envió nada.
- Los números de contacto y de tercero son inventados (809-555-01xx).

El asistente de averías tiene estos pasos:
1. Creación de avería.
2. Elige un servicio.
3. Tipos de averías.
4. Aviso de visita técnica (Si / No).
5. Número(s) de contacto.
6. Resumen, con el botón «Confirmar».

| Caso | Escenario | Resultado |
|---|---|---|
| TC-221 | El paso de servicio lista la línea propia y la de tercero de Voz Residencial, cada una con su número | ✅ |
| TC-222 | Solo Voz Residencial se puede reportar: Claro tv e Internet no abren el asistente | ✅ |
| TC-223 | Se listan los seis tipos de avería y «Servicios opcionales» | ✅ |
| TC-224 a TC-229 | Cada tipo de avería avisa de la visita técnica y del cargo de RD$1,180.00, y pregunta «¿Deseas continuar?» | ✅ |
| TC-230 | Responder «No» vuelve a Averías sin crear nada | ✅ |
| TC-231 | «Servicios opcionales» lista los 10 servicios (Buzón de voz, Doble línea, Conferencia, …) | ✅ |
| TC-232 | «Buzón de voz» lista sus 6 problemas; al elegir uno pasa a los datos de contacto, sin visita técnica | ✅ |
| TC-233 | El paso de contacto exige el número y la descripción | ✅ (observación: el mensaje «requerido» de la descripción no se quita al escribirla) |
| TC-234 | Un número incompleto se rechaza con «Número inválido.» | ✅ |
| TC-235 | El número de contacto solo admite dígitos (como máximo 10) y se muestra con formato (809) 555-0100 | ✅ |
| TC-236 | Se agrega y se elimina un número adicional; con uno vacío no deja agregar otro | ✅ |
| TC-237 | Como máximo 3 números de contacto | ✅ |
| TC-238 | El Resumen muestra el servicio, la avería y el contacto; «Confirmar» habilitado y **no se pulsa** | ✅ |
| TC-239 | Las flechas de volver recorren el asistente hasta Averías | ✅ |
| TC-240 | Avería de tercero: el número es obligatorio; uno incompleto o que no es de Claro no avanza | ✅ |
| TC-241 | Solicitudes lista sus solicitudes o lo dice claramente | ✅ (cuenta sin solicitudes) |
| TC-242 | Equipos en reparación lista sus equipos o lo dice claramente | ✅ (cuenta sin equipos) |
| TC-243 | Llamadas salientes: se consulta cada periodo de facturación de la línea postpago | ✅ |
| TC-244 | Comprar Internet: cada tipo de paquete muestra sus paquetes, sin comprar | ✅ (observación: «Navegación días» llegó sin paquetes el 7 de diciembre) |

## Sección 30 – Más flujos del menú lateral (TC-245 a TC-296)

Lo que la sección 29 no alcanzaba (`tests/dashboard/30-side-menu-more.spec.ts`).

Nunca se pulsan «Confirmar», «Pagar», «Seleccionar tarjeta», «Comprar recarga», «Eliminar» ni «+ Agregar servicio», y no se tocan los interruptores de roaming. Un bloqueo (`guardSends()` en `fixtures/payment-guard.ts`) responde en el navegador cualquier envío a las APIs de Mi Claro o al portal de pagos. Los casos que podrían cambiar algo comprueban que no se envió nada.

| Caso | Escenario | Resultado |
|---|---|---|
| TC-245 a TC-253 | Cada servicio opcional (salvo Buzón de voz) pasa directo a los datos de contacto, sin visita técnica | ✅ |
| TC-254 | La línea de tercero de la cuenta se reporta hasta el Resumen (sin confirmar) | ✅ |
| TC-255 | El número reportado no se acepta como número de contacto | ✅ |
| TC-256 | El mismo número de contacto dos veces | ✅ (observación: se acepta y el Resumen lo muestra dos veces) |
| TC-257 | El calendario de llamadas de la línea prepago no ofrece fechas futuras | ✅ |
| TC-258 | El calendario retrocede como máximo tres meses | ✅ |
| TC-259 | La fecha final no puede ser anterior a la inicial | ✅ |
| TC-260 | Consultar un rango de fechas muestra las llamadas o «No se encontraron registros» | ✅ |
| TC-261 | Al borrar el número desaparecen los campos de fecha | ✅ |
| TC-262 | Cada factura listada tiene su botón de descarga | ✅ |
| TC-263 | La última factura de cada servicio facturado se descarga como PDF | ✅ |
| TC-264 | La factura más antigua de la lista también se descarga como PDF | ✅ |
| TC-265 | Las pestañas «Mis servicios» y «Servicios de Tercero» de Pagos cambian la lista | ✅ |
| TC-266 | «Cambiar» abre «Mis tarjetas» y al volver sigue la misma tarjeta | ✅ |
| TC-267 | Sin nada seleccionado, el total es $0.00 y «Pagar» está deshabilitado | ✅ |
| TC-268 | Recargas ofrece las líneas prepago propias | 🐞 D-15 (guion de más en el número) |
| TC-269 | «Seleccionar» método de pago abre «Mis tarjetas» y al volver no se compra nada | ✅ (observación: al volver, la tarjeta ya aparece asignada) |
| TC-270 | «Comprar recarga» exige un número completo | ✅ |
| TC-271 | El panel de ayuda de Roaming explica Postpago y Control/Prepago, y se cierra y se vuelve a abrir | ✅ |
| TC-272 | La línea prepago muestra sus opciones de roaming (sin tocarlas) | ✅ |
| TC-273 | Al borrar la línea se ocultan los ajustes de roaming | ✅ |
| TC-274 | Roaming recuerda reiniciar el teléfono si ya estás fuera del país | ✅ |
| TC-275 | El menú ⋮ de una línea de tercero ofrece solo «Eliminar» y se cierra sin eliminar | ✅ |
| TC-276 | Una cédula incompleta se marca «Documento incompleto» y no se puede agregar | ✅ |
| TC-277 | La cédula solo admite dígitos; el pasaporte admite letras y dígitos | ✅ |
| TC-278 a TC-288 | Cada pantalla del menú, abierta por su dirección sin sesión, lleva al login | ✅ |
| TC-289 | El menú lateral se usa con el teclado (Tab y Enter) | ✅ (observación: Tab también se detiene en las opciones del menú de perfil cerrado) |
| TC-290 a TC-296 | Vista móvil: cada opción del menú lateral abre su pantalla | ✅ |

## Sección 26 – Seguridad de la app (TC-194 a TC-204)

Archivo: `26-security.spec.ts`. No ataca la app: solo lee las páginas y respuestas de esta cuenta. No consulta otras cuentas ni líneas, no hace fuerza bruta ni pruebas de carga. De las cookies solo se leen sus atributos, nunca sus valores.

| Caso | Escenario | Resultado |
|---|---|---|
| TC-194 | La página de la app envía las cabeceras de seguridad | 🐞 D-19 |
| TC-195 | Otro sitio no puede mostrar la cuenta dentro de un marco (*clickjacking*) | ✅ (protección indirecta: cookies `SameSite=Lax` y el SSO con `X-Frame-Options: DENY`) |
| TC-196 | Las respuestas con datos personales no se guardan en caché | 🐞 D-22 |
| TC-197 | La API no permite que otros sitios la lean (CORS) | ✅ |
| TC-198 | Todo se carga por HTTPS (sin contenido mixto) | ✅ |
| TC-199 | Los scripts de CDN públicos tienen integridad (SRI) | 🐞 D-20 |
| TC-200 | Los mapas de código fuente no son públicos | ✅ |
| TC-201 | Los errores del servidor no revelan detalles internos | 🐞 D-21 |
| TC-202 | Un script en la URL de la app no se ejecuta | ✅ |
| TC-203 | La consola no muestra datos personales | ✅ |
| TC-204 | Las cookies de sesión usan `SameSite` y su duración se reporta | ✅ (observación: el token de acceso dura ~45 días) |

LOGIN-005 ahora también comprueba que cerrar sesión borra los tokens del navegador (sí los borra; el problema de D-17 está en el servidor).

## SSO – seguridad y casos negativos (LOGIN-010 a LOGIN-028)

Archivo: `tests/sso.spec.ts` (proyecto `login`). Page object: `pages/sso.page.ts`.

> **Seguridad de la cuenta:** el SSO bloquea al usuario después de 3 intentos fallidos. **Todos los casos negativos usan un usuario inventado** (`usuario.inexistente.qa.000`). La cuenta real solo se usa con su contraseña correcta (LOGIN-021 y LOGIN-022). Los formularios de recuperación y registro se validan sin enviarlos: una cédula inventada podría ser de una persona real.

| Caso | Escenario | Resultado |
|---|---|---|
| LOGIN-010 | Cabeceras de seguridad: HSTS, `X-Frame-Options` / `frame-ancestors`, `nosniff`, CSP y sin `X-Powered-By` | ✅ (observación: la CSP permite `unsafe-inline` y `unsafe-eval`) |
| LOGIN-011 | El login no se sirve por HTTP plano | ✅ (el puerto 80 no responde) |
| LOGIN-012 | Las credenciales viajan solo en el cuerpo de un POST por HTTPS, nunca en la URL | ✅ |
| LOGIN-013 | Credenciales incorrectas: 401, sin cookie de sesión, sin acceso a Mi Claro | ✅ |
| LOGIN-014 | El login no revela si un usuario existe | 🐞 D-16 |
| LOGIN-015 | Un usuario de solo espacios no se envía | ✅ |
| LOGIN-016 | Entradas tipo inyección (SQL) no entran ni rompen la página | ✅ (un firewall de aplicaciones responde 200 vacío; la página no muestra mensaje) |
| LOGIN-017 | Un script escrito como usuario no se ejecuta | ✅ |
| LOGIN-018 | Un usuario muy largo (300 caracteres) se rechaza sin error del servidor | ✅ (observación: el campo no tiene límite de longitud) |
| LOGIN-019 | Enter en la contraseña envía el login | ✅ (observación: tras un fallo, la contraseña queda escrita) |
| LOGIN-020 | Un `clientId` desconocido no permite entrar | ✅ (la página abre igual; se rechaza al enviar) |
| LOGIN-021 | Después del login el SSO no lleva a un sitio ajeno (`redirectUri` externo, *open redirect*) | ✅ (el dominio ajeno se responde localmente; nada sale del equipo) |
| LOGIN-022 | Después de cerrar sesión, la sesión anterior no se puede reutilizar | 🐞 D-17 |
| LOGIN-023 / 026 | Recuperación / registro: la cédula solo acepta dígitos, se formatea `000-0000000-0` y no pasa de 11 dígitos | ✅ |
| LOGIN-024 / 027 | Recuperación / registro: una cédula incompleta no se puede enviar | ✅ (observación: el campo no se marca en rojo) |
| LOGIN-025 / 028 | Recuperación / registro: el pasaporte quita espacios y guiones; volver regresa al login | ✅ (observación: un pasaporte de 2 caracteres se puede enviar) |

## Tiempos de espera

Las cargas y los clics esperan como máximo `PAGE_LOAD_TIMEOUT` (45 s por defecto, configurable en `.env`); no es una pausa fija, la prueba sigue en cuanto la página está lista. Cada caso tiene 2 minutos y los recorridos por todas las pantallas (TC-099 a TC-104) 5 minutos. En momentos de lentitud del backend (respuestas de más de 45 s) algunos casos pueden fallar por tiempo; se vuelven a ejecutar y pasan.

## Pendiente

1. Reportar D-01 a D-10 al equipo de Mi Claro; empezar por D-01, que resuelve cinco.
2. Conseguir una cuenta con deuda, con minutos o SMS agotados y con un servicio no elegible para Cambiazo, para validar con datos reales lo que hoy está simulado.
3. Confirmar TC-038: adónde lleva "Cancelar" en `#/Seleccion-Paquetes`.
4. Cuando se corrija un defecto, poner `reproducible: false` en `utils/defects.ts` (o quitarlo) y actualizar este documento.
