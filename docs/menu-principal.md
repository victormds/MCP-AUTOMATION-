# Menú principal Mi Claro Web – casos automatizados

Estado al 4 de diciembre de 2026.

> **Pendiente de ejecución.** Los 82 casos están implementados y compilan (`tsc` y `playwright test --list`), pero **no se han ejecutado** contra el portal: durante la implementación había servicios del backend caídos y el login dejó de responder. El resultado esperado de cada caso viene de la inspección manual de la aplicación hecha el mismo día, con la cuenta de prueba y sus tres servicios. Hay que ejecutar la suite y confirmar o corregir esta tabla.

## Cómo se ejecuta

```bash
npx playwright test --project=authenticated tests/dashboard   # solo el menú principal
npx playwright test tests/dashboard/04-internet.spec.ts        # una sección
npx playwright show-report                                     # resultados y anotaciones
```

En el reporte, cada caso lleva anotaciones con su situación: **No aplica**, **Bloqueado**, **Defecto**, **Simulado** u **Observación**. Los casos "No aplica" y "Bloqueado" aparecen como *skipped*, con el motivo.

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

### Resumen esperado (sin ejecutar)

| Total | ✅ Exitosos | ❌ Fallidos | ⛔ Bloqueados | ➖ No aplica | ❓ Sin confirmar |
|---|---|---|---|---|---|
| 82 | 66 | 6 | 6 | 3 | 1 |

Los casos ➖ dependen de los datos del momento: si un servicio agota o recupera saldo, pasan a ejecutarse solos.

## Defectos encontrados durante la inspección

| ID | Severidad | Defecto | Cómo se reproduce | Casos |
|---|---|---|---|---|
| D-01 | Alta | `GET /services/mcpinternet/api/packets/summation/<número>` responde **500** para todos los servicios, y el código no controla la respuesta nula: `TypeError: Cannot read properties of null (reading 'offers')` en `getPackageSummationOffers`. | Abrir el menú principal con las herramientas de desarrollo abiertas. | TC-082 |
| D-02 | Alta | **"Ver detalles del plan" no abre el detalle** cuando la página ya terminó de cargar. El clic lanza el `TypeError` de D-01 y el modal no aparece, ni con el navegador visible. Solo abre si se pulsa durante la carga, antes de que falle la consulta de D-01. | Esperar a que cargue el menú y pulsar "Ver detalles del plan". | TC-022 (bloquea TC-023 y TC-025) |
| D-03 | Media | En la pestaña Internet, **"Ver más" no hace nada**: su contenedor está vacío y el botón no tiene `data-target` (en Minutos y SMS sí lo tiene). | Servicio Postpago → Internet → "Ver más". | TC-039, TC-040 (bloquea TC-041) |
| D-04 | Media | El detalle de **SMS muestra dos bloques "Rollover de meses anteriores"** con valores distintos (4,000 y 3,000). El primero repite el total, así que el desglose no cuadra: 1,000 contratados + 3,000 de rollover = 4,000 de total. | Servicio Postpago → SMS → "Ver más". | TC-056 |
| D-05 | Alta | Si falla la consulta de facturación (`/mcpbilling/api/info`), la sección Factura muestra **«¡Tu servicio está al día!»** aunque no hay datos, y la fecha de corte queda vacía. El cliente puede creer que no debe nada. | Simular un 500 en esa consulta (TC-080). | TC-080 |
| D-06 | Baja | El detalle del plan **Multiplan se abre sin contenido**: solo tiene el título y el nombre del plan. | Servicio Multiplan → "Ver detalles del plan" (cuando abre). | TC-023 |

## Observaciones (no son fallos de un caso)

- El menú lateral no se cierra con la tecla Escape, solo con un clic fuera.
- El enlace del logo no tiene nombre accesible (`alt=""`).
- En Internet aparece el texto "Contratado:" sin ningún valor a continuación.
- El mes de la fecha de corte aparece con mayúscula ("16 de Diciembre") y en el detalle de SMS con minúscula ("16 de diciembre").
- En Prepago, "Comprar internet" y "Recargar" aparecen deshabilitados. No se pudo confirmar si es intencional.
- Un error en la consulta de consumos reemplaza todo el menú principal por la página de error, aunque el resto de la información sí se podía mostrar.
- Al cargar la página, la pestaña Internet muestra un momento "No tienes paquete de Internet vigente" antes de mostrar los datos reales. Las pruebas esperan a que termine la carga para no leer ese estado.

## Sección 10 – Navegación del menú lateral (TC-083 a TC-104)

Archivo: `tests/dashboard/10-menu-lateral.spec.ts`. Componente: `pages/side-menu.component.ts`.

> **Implementado sin ejecutar y sin inspeccionar los destinos.** El servicio de autenticación de Claro no responde: `POST /services/ssouaa/api/authenticate` queda sin respuesta. Lo confirmado del menú son las opciones, el submenú Consultas, el cierre con clic fuera y "Mis servicios" resaltado en el inicio. A qué pantalla lleva cada opción **no está confirmado**, así que no se escribió en las pruebas.

Cómo se valida cada opción:

- **Siempre (sin depender de la inspección):** la app deja el menú (cambia la URL o abre otra pestaña), la sesión sigue activa (no vuelve al login), no aparece la página de error, la pantalla muestra contenido (un título o un diálogo) y no hay errores nuevos de JavaScript.
- **Cuando el destino está confirmado:** además se comprueba la URL (`route`) y un elemento principal de la pantalla (`ready`) definidos en `SIDE_MENU_OPTIONS` / `CONSULTAS_OPTIONS`. Hoy solo están confirmados "Mis servicios" y "Servicios de tercero".
- **Mientras falte confirmar:** la prueba deja la anotación **"Pendiente de inspección"** con la URL a la que llegó. Para completarla basta con rellenar `route` y `ready` en la tabla del componente.

| Caso | Escenario | Estado |
|---|---|---|
| TC-083 | Botón de menú hamburguesa visible | Sin ejecutar |
| TC-084 | Apertura y cierre consecutivo (5 ciclos) | Sin ejecutar |
| TC-085 | Navegación a Mis servicios | Sin ejecutar · destino confirmado |
| TC-086 | Navegación a Servicios de tercero | Sin ejecutar · destino confirmado |
| TC-087 | Navegación a Pagos | Sin ejecutar · destino pendiente de inspección |
| TC-088 | Navegación a Recargas | Sin ejecutar · destino pendiente de inspección |
| TC-089 | Navegación a Averías | Sin ejecutar · destino pendiente de inspección |
| TC-090 | Navegación a Roaming | Sin ejecutar · destino pendiente de inspección |
| TC-091 | Navegación a Comprar Internet | Sin ejecutar · destino pendiente de inspección |
| TC-092 | Apertura del submenú Consultas | Sin ejecutar |
| TC-093 | Consultas > Pagos | Sin ejecutar · destino pendiente de inspección |
| TC-094 | Consultas > Facturas | Sin ejecutar · destino pendiente de inspección |
| TC-095 | Consultas > Llamadas salientes | Sin ejecutar · destino pendiente de inspección |
| TC-096 | Consultas > Solicitudes | Sin ejecutar · destino pendiente de inspección |
| TC-097 | Consultas > Equipos en reparación | Sin ejecutar · destino pendiente de inspección |
| TC-098 | Regreso de Consultas al menú principal | Sin ejecutar · el selector de "← Consultas" está por confirmar |
| TC-099 | Opción seleccionada resaltada, cuando corresponde | Sin ejecutar · confirmado solo para "Mis servicios" |
| TC-100 | El menú se abre de nuevo tras navegar | Sin ejecutar |
| TC-101 | Navegación consecutiva por todas las opciones | Sin ejecutar |
| TC-102 | Regreso a Mis servicios desde cada sección | Sin ejecutar |
| TC-103 | La sesión permanece activa | Sin ejecutar |
| TC-104 | Sin errores críticos durante la navegación del menú | Sin ejecutar · solo cuentan los errores nuevos; los del inicio son de TC-082 (D-01) |

Puntos del requerimiento que no generan un caso nuevo, para no duplicar:

| Punto del requerimiento | Cubierto por |
|---|---|
| Apertura del menú lateral | TC-004 |
| Visualización de todas las opciones del menú | TC-004 (ampliado para incluir "Mis servicios" y "Servicios de tercero"; el ID no cambia) |
| Cierre del menú al presionar fuera | TC-004 |
| Cada opción redirecciona a la pantalla correspondiente | TC-085 a TC-091 y TC-093 a TC-097 |
| El contenido de cada pantalla carga correctamente | TC-085 a TC-091 y TC-093 a TC-097 |

Para no hacer pagos, recargas, compras ni reportes de averías, las pruebas solo abren cada pantalla y no envían ningún formulario.

## Pendiente para la revalidación

1. Ejecutar `npm run auth` si la sesión guardada caducó. El setup vuelve a entrar sin SMS gracias al dispositivo de confianza.
2. Ejecutar la suite completa y comparar con la tabla de arriba.
3. Confirmar TC-038: adónde lleva "Cancelar" en `#/Seleccion-Paquetes`.
4. Confirmar que estos locators funcionan en una ejecución real: el nombre del plan (`p` siguiente a "Plan") y la fecha (`p` siguiente a "Fecha de corte:").
5. Revisar si D-01 y D-02 siguen ocurriendo una vez restablecidos los servicios caídos.
6. Menú lateral: inspeccionar cada opción y cada opción de Consultas, completar `route` y `ready` en `pages/side-menu.component.ts` y confirmar el selector de "← Consultas" (TC-098).
