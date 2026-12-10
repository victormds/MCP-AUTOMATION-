# Defectos de Mi Claro Web – reportes para desarrollo

Encontrados por la suite automatizada (Playwright) contra producción, del 4 de diciembre de 2026. Cada defecto tiene un caso automatizado que lo reproduce en cada ejecución; cuando se corrija, ese caso avisa con *"Expected to fail, but passed"*.

- **Ambiente:** `https://miclaro.claro.com.do` (app) y `https://usuario.claro.com.do` (SSO), Chrome de escritorio 1366×900.
- **Cuenta:** cuenta de pruebas con tres servicios: Postpago móvil, Prepago y Multiplan (Plan Empleados IP). Los números se omiten en este documento.
- **Evidencia:** al fallar, cada caso guarda captura y traza (`npx playwright show-trace`). El resumen de cada ejecución queda en `reports/summary.md`.

**Prioridad recomendada:** D-01 primero, porque causa D-02, D-07, D-08, D-09 y D-10 (confirmado en TC-112: con `packets/summation` respondiendo, esos defectos desaparecen). Después, los de seguridad: D-17, D-14 y D-16.

| ID | Severidad | Resumen | Caso |
|---|---|---|---|
| D-01 | Alta | `packets/summation` responde 500 y la app no controla la respuesta nula | TC-082 |
| D-02 | Alta | "Ver detalles del plan" no abre | TC-022 |
| D-03 | Media | "Ver más" de Internet no hace nada | TC-039, TC-040 |
| D-04 | Media | SMS: dos bloques "Rollover" con valores distintos | TC-056 |
| D-05 | Alta | Si falla la facturación, se muestra "¡Tu servicio está al día!" | TC-080 |
| D-06 | Baja | Detalle del plan Multiplan vacío | TC-023 |
| D-07 | Alta | No se puede volver a elegir el servicio predeterminado | TC-017 y otros |
| D-08 | Alta | "Consultas" no abre su submenú | TC-092, TC-098 |
| D-09 | Alta | Volver a "Mis servicios" deja la página en blanco | TC-008, TC-085, TC-102 |
| D-10 | Media | Cambiar rápido de servicio lleva a la página de error | TC-075 |
| D-11 | Media | "Perfil" no hace nada | TC-115 |
| D-12 | Media | Servicios de tercero sin fecha ni monto | TC-144 |
| D-14 | Alta | Cookies de sesión sin `Secure` | TC-149 |
| D-15 | Baja | Número en Recargas con guion de más | TC-127, TC-268 |
| D-16 | Media | La API de login revela qué usuarios existen | LOGIN-014 |
| D-17 | Alta | Cerrar sesión no termina la sesión en el servidor | LOGIN-022 |
| D-18 | Baja | "Solicitudes" tarda de 6 a 10 s en mostrar su contenido | TC-191 |
| D-19 | Media | La página de la app no envía cabeceras de seguridad (HSTS, anti-marcos, CSP, Referrer-Policy) | TC-194 |
| D-20 | Baja | Script de cdnjs sin integridad (SRI) | TC-199 |
| D-21 | Media | Los errores 500 revelan un servidor interno | TC-201 |
| D-22 | Media | La API de la cuenta responde sin `Cache-Control: no-store` | TC-196 |
| D-23 | Media | El registro de tarjeta acepta un mes inválido (13) y una fecha vencida | TC-209, TC-210 |
| D-24 | Media | El registro de tarjeta limita el CVV a 3 dígitos aunque reconoce American Express (4 dígitos) | TC-211 |
| D-25 | Baja | Error ortográfico en el mensaje de registro exitoso: «contarseña» | REG-001 |

D-13 se retiró: "Comprar Internet" deshabilitado en la vista móvil se debe a que la cuenta no tiene tarjeta de crédito.

---

## D-01 – `packets/summation` responde 500 y la app lanza un TypeError
- **Severidad:** Alta. Es la causa de D-02, D-07, D-08, D-09 y D-10.
- **Pasos:** iniciar sesión y abrir "Mis servicios" con las herramientas de desarrollo abiertas.
- **Esperado:** `GET /services/mcpinternet/api/packets/summation/<número>` responde 200, y si falla, la app lo controla sin romperse.
- **Obtenido:** responde **500** para todos los servicios. El detalle del error es `[503 Service Unavailable] during [GET] to [.../sm/readSubscriber?msisdn=...] [SummationClient#get(String)]`. La app lanza `TypeError: Cannot read properties of null (reading 'offers')` en `getPackageSummationOffers`, de forma repetida.
- **Corrección sugerida:** restablecer `readSubscriber` en el backend y, en el frontend, controlar la respuesta nula en `getPackageSummationOffers` / `getInternetFeatureUsages`.

## D-02 – "Ver detalles del plan" no abre el detalle
- **Severidad:** Alta.
- **Pasos:** esperar a que cargue el menú principal y pulsar "Ver detalles del plan".
- **Esperado:** se abre el modal "Detalles del plan".
- **Obtenido:** no se abre. El clic lanza el TypeError de D-01. Solo abre si se pulsa mientras la página todavía carga.

## D-03 – "Ver más" de la pestaña Internet no hace nada
- **Severidad:** Media.
- **Pasos:** Postpago → pestaña Internet → "Ver más".
- **Esperado:** se despliega el detalle, como en Minutos y SMS.
- **Obtenido:** no se despliega nada. El contenedor está vacío y el botón no tiene `data-target`, a diferencia de Minutos y SMS.

## D-04 – SMS: dos bloques "Rollover de meses anteriores" con valores distintos
- **Severidad:** Media.
- **Pasos:** Postpago → SMS → "Ver más".
- **Esperado:** un solo bloque de rollover, con el desglose cuadrando con el total.
- **Obtenido:** aparecen dos bloques, por ejemplo con 4,000 y 3,000. `consumption/voice` envía un bloque `ROLLOVER` de resumen ("Suma de contrtado más rollover", con una errata, y la unidad "Mins" en vez de "SMS") que la pantalla muestra como otro rollover.

## D-05 – Si falla la facturación, la pantalla dice que el servicio está al día
- **Severidad:** Alta. El cliente puede creer que no debe nada.
- **Pasos:** hacer que `GET /services/mcpbilling/api/info/<número>` responda 500 (TC-080 lo simula).
- **Esperado:** un mensaje de que no se pudo consultar la factura.
- **Obtenido:** "¡Tu servicio está al día!", con la fecha de corte vacía.

## D-06 – El detalle del plan Multiplan se abre vacío
- **Severidad:** Baja.
- **Pasos:** Multiplan → "Ver detalles del plan" (cuando abre; ver D-02).
- **Esperado:** las características del plan.
- **Obtenido:** solo el título y el nombre del plan.

## D-07 – No se puede volver a elegir el servicio predeterminado
- **Severidad:** Alta.
- **Pasos:** en "Administrar servicios", elegir Prepago y después volver a elegir el Postpago.
- **Esperado:** la tarjeta muestra el Postpago.
- **Obtenido:** no cambia nada. El cambio se corta en el TypeError de D-01.

## D-08 – "Consultas" no abre su submenú
- **Severidad:** Alta. Bloquea Pagos, Facturas, Llamadas salientes, Solicitudes y Equipos en reparación desde el menú.
- **Pasos:** con la página cargada, menú lateral → "Consultas".
- **Esperado:** se abre el submenú.
- **Obtenido:** no se abre (TypeError de D-01). Solo funciona si se pulsa durante la carga.

## D-09 – Volver a "Mis servicios" deja la página en blanco
- **Severidad:** Alta.
- **Pasos:** ir a "Servicios de tercero" (o a cualquier sección) y volver a "Mis servicios" con la pestaña superior, el menú lateral o el botón de volver de Pagos, Recargas o Comprar Internet.
- **Esperado:** el menú principal con los servicios.
- **Obtenido:** la página queda en blanco, con `TypeError: Cannot convert undefined or null to object` y el error de D-01. El logo de Mi Claro sí vuelve bien (TC-160).

## D-10 – Cambiar rápido entre servicios termina en la página de error
- **Severidad:** Media.
- **Pasos:** pulsar varios servicios seguidos en "Administrar servicios" sin esperar.
- **Esperado:** la tarjeta muestra el último servicio elegido.
- **Obtenido:** la página "Ha ocurrido un error. Error 500", provocada por el 500 de D-01.

## D-11 – "Perfil" no hace nada
- **Severidad:** Media.
- **Pasos:** pasar el cursor por el nombre del usuario → "Perfil".
- **Esperado:** se abre el perfil del usuario.
- **Obtenido:** la página sigue en "Mis servicios". El enlace es `javascript:void(0)` sin acción. "Mis Tarjetas", del mismo menú, sí funciona.

## D-12 – "Servicios de tercero" sin fecha límite ni monto
- **Severidad:** Media.
- **Pasos:** abrir "Servicios de tercero".
- **Esperado:** cada línea muestra su fecha límite de pago y su monto, como en Pagos.
- **Obtenido:** "Fecha límite de pago" vacío y "Total a pagar RD" sin monto. La consulta de facturación de esa línea (`mcpbilling/api/info/<número del tercero>`) responde **403**. Pagos sí muestra fecha y monto.

## D-14 – Las cookies de sesión no tienen el atributo `Secure`
- **Severidad:** Alta (seguridad).
- **Pasos:** iniciar sesión y revisar las cookies (herramientas de desarrollo → Aplicación → Cookies).
- **Esperado:** las cookies de sesión con `Secure` y, si la app no necesita leerlas, `HttpOnly`.
- **Obtenido:** `CLARO_SSO_ACCESS_TOKEN`, `CLARO_SSO_JWT_TOKEN`, `CLARO_SSO_JWT_REFRESH_TOKEN` y las demás `CLARO_SSO_*` **no** tienen `Secure` ni `HttpOnly`. Un navegador las enviaría por HTTP sin cifrar, y cualquier script de la página puede leerlas.

## D-15 – Recargas muestra el número con un guion de más
- **Severidad:** Baja.
- **Pasos:** Recargas → escribir un número de 10 dígitos en "Número del servicio".
- **Esperado:** `(809) 555-0101`.
- **Obtenido:** `(809) -555-0101`.
- **También ocurre en:**
  - la lista de números propios que ofrece Recargas (TC-268);
  - el campo «Número de servicio» del formulario para agregar un servicio de tercero.

## D-16 – La API de login revela qué usuarios existen (enumeración)
- **Severidad:** Media (seguridad).
- **Pasos:** intentar entrar con un usuario que no existe y ver la respuesta de `POST /services/ssouaa/api/authenticate`.
- **Esperado:** una respuesta genérica, igual a la de cualquier otro fallo.
- **Obtenido:** `401 {"success":false,"errorMessage":"Usuario no encontrado","errorCode":17}`. La pantalla muestra un mensaje genérico, pero la API deja saber qué usuarios existen.

## D-17 – Cerrar sesión no termina la sesión en el servidor
- **Severidad:** Alta (seguridad).
- **Pasos:** iniciar sesión, copiar las cookies, pulsar "Cerrar sesión" y abrir Mi Claro con las cookies copiadas.
- **Esperado:** la sesión anterior ya no sirve y se pide iniciar sesión.
- **Obtenido:** las cookies copiadas siguen abriendo la cuenta. Quien las haya obtenido (por ejemplo, por D-14) conserva el acceso después del cierre de sesión.
- **Corrección sugerida:** invalidar en el servidor el token y el refresh token al cerrar sesión.

## D-18 – "Solicitudes" tarda de 6 a 10 segundos en mostrar su contenido
- **Severidad:** Baja (rendimiento).
- **Pasos:** Consultas → Solicitudes.
- **Esperado:** el contenido principal en menos de 4 s (umbral "malo" de Core Web Vitals).
- **Obtenido:** LCP de 6.2 a 9.5 s, aunque la pantalla solo muestra "Actualmente no tienes ninguna solicitud". La consulta es `GET /services/mcporder/api/orders`. El resto de pantallas está por debajo de 2.5 s.

---

## Observaciones para el equipo (no son defectos)

- **Accesibilidad (WCAG 2.1 AA, axe-core, TC-192 y TC-193):**
  - Imágenes sin texto alternativo, campos sin etiqueta y roles ARIA incompletos (impacto crítico).
  - Contraste insuficiente en 10 pantallas.
  - Enlaces sin texto en todas las pantallas.
  - El zoom está deshabilitado en la etiqueta `meta viewport`.
  - Varios botones se nombran solo con su ícono (`more_vert`, `get_app`, `arrow_back`).
- **Errores sin aviso:** cuando falla su consulta, Servicios de tercero, Pagos, Recargas, Comprar Internet y Consultas > Pagos se muestran vacías, sin ningún mensaje (TC-175 a TC-181).
- **Sin conexión:** la página se queda como estaba, sin avisar de que no hay conexión (TC-187).
- **SSO:**
  - La CSP permite `unsafe-inline` y `unsafe-eval`.
  - El campo de usuario no tiene límite de longitud.
  - La contraseña queda escrita después de un login fallido.
  - Un pasaporte de 2 caracteres se puede enviar.
  - Con una cédula incompleta, el campo no se marca en rojo.
- **Otros:**
  - El menú lateral no se cierra con Escape.
  - "Comprar internet" y "Comprar Internet": la mayúscula cambia según la pantalla.
  - Los enlaces de Roaming tienen `href="null"`.
  - Con una factura vencida (simulada), no hay ningún aviso de "vencida".

---

## Seguridad de la app (sección 26)

## D-19 – La página de la app no envía cabeceras de seguridad
- **Severidad:** Media (seguridad).
- **Pasos:** abrir `https://miclaro.claro.com.do/#/Pagina-Inicio` y revisar las cabeceras de la respuesta del documento.
- **Esperado:** las mismas protecciones que ya tiene el SSO: `Strict-Transport-Security`, `X-Frame-Options` (o CSP `frame-ancestors`), `Content-Security-Policy` y `Referrer-Policy`.
- **Obtenido:** solo `X-Content-Type-Options: nosniff` y `Cache-Control: no-store`; las demás faltan. Hoy, si otro sitio enmarca la app, no se ve la cuenta: las cookies `SameSite=Lax` no viajan, la app manda al SSO y el SSO se niega a ser enmarcado (TC-195). Pero esa protección es indirecta y depende del SSO.

## D-20 – Script de cdnjs sin integridad (SRI)
- **Severidad:** Baja (seguridad, cadena de suministro).
- **Pasos:** ver el código de la página y buscar `cdnjs.cloudflare.com`.
- **Esperado:** `integrity` y `crossorigin` en los archivos de CDN públicos.
- **Obtenido:** `overlayscrollbars/1.13.1/js/OverlayScrollbars.min.js` se carga **sin** `integrity`, aunque su CSS del mismo CDN sí lo tiene. Si el CDN fuera alterado, ese script correría dentro de Mi Claro con acceso a la sesión (ver D-14).

## D-21 – Los errores 500 revelan detalles internos
- **Severidad:** Media (seguridad, fuga de información).
- **Pasos:** ver la respuesta de `GET /services/mcpinternet/api/packets/summation/<número>` (D-01).
- **Esperado:** un error genérico, sin datos de la infraestructura.
- **Obtenido:** el cuerpo incluye el nombre de un servidor interno (`app-sm-prod-genesis-gateway-prod.apps.prod.cloudapps.claro.com.do`), la ruta interna (`/sm/readSubscriber`), la clase `SummationClient#get(String)` y parte del HTML del error de origen.

## D-22 – La API de la cuenta responde sin `Cache-Control: no-store`
- **Severidad:** Media (seguridad, datos personales).
- **Pasos:** ver las cabeceras de `GET /services/mcpuaa/api/account`.
- **Esperado:** `Cache-Control: no-store`, como todas las demás APIs de Mi Claro.
- **Obtenido:** sin `Cache-Control`. Los datos personales de la cuenta (nombre y demás) pueden quedar guardados en la caché del navegador o de un proxy.

**Observación de seguridad:** la cookie `CLARO_SSO_ACCESS_TOKEN` dura unos **45 días**. Sumado a D-17 (cerrar sesión no la invalida en el servidor) y a D-14 (sin `Secure`), un token copiado sigue sirviendo todo ese tiempo.

---

## Tarjetas de crédito (sección 27)

Probado solo con **números de prueba de las redes de tarjetas** (`4111 1111 1111 1111`, `5555 5555 5555 4444`, `3782 822463 10005`) y un documento inventado. Nunca se pulsó «Agregar tarjeta», y un bloqueo en el navegador respondía localmente cualquier envío al portal de pagos: no se registró ninguna tarjeta.

## D-23 – El registro de tarjeta acepta un mes inválido y una tarjeta vencida
- **Severidad:** Media.
- **Pasos:** Mis Tarjetas → «+ Agregar tarjeta» (pagos.claro.com.do) → número de prueba Visa, vencimiento `13/30` o `01/20`, CVV `123`, documento.
- **Esperado:** el vencimiento se marca como inválido y «Agregar tarjeta» sigue deshabilitado.
- **Obtenido:** «Agregar tarjeta» se habilita con el mes 13 y con una fecha de 2020. No se envió para ver qué haría el servidor.

## D-25 – Error ortográfico en el mensaje de registro exitoso
- **Severidad:** Baja.
- **Pasos:** login → «Regístrate» → completar el registro (documento, correo, perfil y validación) hasta la pantalla final.
- **Esperado:** «…puedes acceder con el usuario y contraseña que creaste.»
- **Obtenido:** «Has completado satisfactoriamente tu registro, puedes acceder con el usuario y **contarseña** que creaste.»
- **Nota:** se verificó con el backend de registro simulado en el navegador y datos ficticios, así que no se creó ninguna cuenta. El texto es el de la página real (`account/register/finish`).

## D-24 – El CVV de American Express solo admite 3 dígitos
- **Severidad:** Media.
- **Pasos:** el mismo formulario → número de prueba American Express (`378282246310005`) → escribir un código de 4 dígitos.
- **Esperado:** el campo acepta los 4 dígitos del código de American Express.
- **Obtenido:** el formulario reconoce la tarjeta (muestra el logo de American Express), pero el campo CVV tiene `maxlength="3"` y se queda con 3 dígitos. Un cliente con Amex no puede escribir su código.

**Observaciones:**
- El formulario no verifica el dígito de control (Luhn) del número: un número inválido también habilita el botón. Puede que lo valide el servidor.
- La API de tarjetas (`mcppayment/api/payment/method`) envía en `accountNumber` un token de 16 dígitos que termina en los últimos 4 de la tarjeta, no el número real (no pasa Luhn). Es correcto; TC-205 lo vigila.
- Con una factura vencida (simulada), Pagos muestra la fecha pasada, pero ningún aviso de «vencida».
