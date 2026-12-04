# Menú principal Mi Claro Web – casos automatizados

Estado al 4 de diciembre de 2026.

> **Pendiente de ejecución.** Los 82 casos están implementados y compilan (`tsc` y `playwright test --list`), pero **no se han ejecutado** contra el portal: durante la implementación había servicios del backend caídos y el login dejó de responder. El resultado esperado de cada caso viene de la inspección manual de la aplicación hecha el mismo día, con la cuenta de prueba y sus tres servicios. Hay que ejecutar la suite y confirmar o corregir esta tabla.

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

## Resultado de la ejecución (4 de diciembre de 2026)

Ejecución completa de todos los proyectos (`setup`, `login`, `authenticated` y `mocked`), con la sesión guardada y el dispositivo de confianza. Los casos que fallaron por lentitud del backend se volvieron a ejecutar y pasaron.

| Total | ✅ Pasados | 🐞 Fallan por defecto conocido | ❌ Fallidos | ⛔ Bloqueados | ➖ No aplica |
|---|---|---|---|---|---|
| 119 | 92 | 18 | 0 | 6 | 3 |

- **Total:** 5 de login (LOGIN-001 a LOGIN-005), 104 del menú principal (TC-001 a TC-104) y 10 simulados (TC-105 a TC-114).
- **🐞 Fallan por defecto conocido** (`expectedFailure`): TC-008, TC-017, TC-022, TC-039, TC-040, TC-042, TC-051, TC-056, TC-059, TC-064, TC-073, TC-075, TC-080, TC-082, TC-085, TC-092, TC-098, TC-102. La ejecución queda en verde mientras el defecto siga igual; si la app lo corrige, el caso avisa con "Expected to fail, but passed".
- **⛔ Bloqueados:** TC-023 y TC-025 (por D-02), TC-041 (por D-03), TC-068, TC-069 y TC-071 (la cuenta no tiene deuda). Todos tienen su versión simulada en la sección 11.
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

**Diagnóstico (TC-112):** con `packets/summation` respondiendo 200 en lugar del 500, desaparecen el `TypeError` de D-01 y los defectos D-02, D-07, D-08 y D-09. Corregir D-01 (el servicio `readSubscriber` y el control de la respuesta nula) resuelve cinco defectos.

## Observaciones (no son fallos de un caso)

- El menú lateral no se cierra con la tecla Escape, solo con un clic fuera.
- El enlace del logo no tiene nombre accesible (`alt=""`).
- En Internet aparece el texto "Contratado:" sin ningún valor a continuación.
- El mes de la fecha de corte aparece con mayúscula ("16 de Diciembre") y en el detalle de SMS con minúscula ("16 de diciembre").
- En el menú lateral, la opción se llama "Comprar internet" en "Servicios de tercero" y "Comprar Internet" en las demás pantallas.
- En Prepago, "Comprar internet" y "Recargar" aparecen deshabilitados. No se pudo confirmar si es intencional.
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

## Tiempos de espera

Las cargas y los clics esperan como máximo `PAGE_LOAD_TIMEOUT` (45 s por defecto, configurable en `.env`); no es una pausa fija, la prueba sigue en cuanto la página está lista. Cada caso tiene 2 minutos y los recorridos por todas las pantallas (TC-099 a TC-104) 5 minutos. En momentos de lentitud del backend (respuestas de más de 45 s) algunos casos pueden fallar por tiempo; se vuelven a ejecutar y pasan.

## Pendiente

1. Reportar D-01 a D-10 al equipo de Mi Claro; empezar por D-01, que resuelve cinco.
2. Conseguir una cuenta con deuda, con minutos o SMS agotados y con un servicio no elegible para Cambiazo, para validar con datos reales lo que hoy está simulado.
3. Confirmar TC-038: adónde lleva "Cancelar" en `#/Seleccion-Paquetes`.
4. Cuando se corrija un defecto, poner `reproducible: false` en `utils/defects.ts` (o quitarlo) y actualizar este documento.
