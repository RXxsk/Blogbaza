# Auditoría general de seguridad y registro consolidado

**Proyecto:** Blogbaza  
**Rama revisada:** `version2`  
**Commit de referencia:** `fdd69a63f4c91a55daa68d98fdad7e67e0528b67`  
**Fecha de revisión:** 23 de diciembre de 2026  
**Tipo:** auditoría estática del código fuente

## 1. Alcance y límites

Se revisaron el Worker de Cloudflare, funciones de Pages, scripts públicos, panel de administración, páginas HTML, configuración de proyecto y archivos relacionados con perfiles, repositorios, publicaciones, vídeos, noticias, notificaciones y tickets.

La revisión no incluyó:
- explotación activa ni pruebas contra usuarios;
- pruebas de navegador o automatización E2E;
- integración real con Cloudflare D1;
- revisión de secretos o ajustes privados del Dashboard de Cloudflare;
- confirmación de que el antiguo `server.js` esté desplegado o expuesto públicamente.

Por tanto, los hallazgos de este documento son resultados de inspección estática. No se afirma que una vulnerabilidad haya sido explotada en producción.

## 2. Resumen de prioridades

| ID | Hallazgo | Prioridad | Estado |
|---|---|---:|---|
| BB-SEC-001 | XSS en el modal de repositorios de la página principal por datos externos insertados como HTML | Alta | Pendiente |
| BB-SEC-002 | Contexto JavaScript inseguro en acción inline del panel admin al usar el ID externo de catálogo | Alta potencial | Pendiente |
| BB-SEC-003 | Inserción de datos de vídeos en manejadores inline con escape HTML insuficiente para JavaScript | Media potencial | Pendiente |
| BB-SEC-004 | URL de banner +18 disponible antes de aceptar la advertencia | Media | Pendiente |
| BB-SEC-005 | Sesiones Discord sin revocación server-side | Media | Pendiente |
| BB-SEC-006 | Cuerpos de petición sin límite en varias rutas, incluidas rutas de perfil e interacciones | Media | Pendiente |
| BB-SEC-007 | Descarga pública de imágenes sin limitación específica de frecuencia | Media | Pendiente |
| BB-SEC-008 | Respuesta RSS completa en memoria antes de comprobar el máximo de 5 MB | Media | Pendiente |
| BB-SEC-009 | Endpoint de salud expone nombres de tablas D1 | Baja | Pendiente |
| BB-SEC-010 | CSP ausente y encabezados de seguridad con validación efectiva pendiente | Configuración pendiente | Mitigación parcial: headers base + HSTS en código; CSP, verificación HTTP desplegada y revisión integral de rutas dinámicas pendientes; headers añadidos a Pages share |
| BB-SEC-011 | Dependencia Lucide cargada desde CDN con etiqueta `latest` y sin SRI visible | Baja / defensa en profundidad | Pendiente |
| BB-SEC-012 | Riesgos de atomicidad y concurrencia en operaciones compuestas de tickets/reportes | Media / integridad | Por validar |
| BB-SEC-013 | Rutas heredadas de `server.js` con controles más débiles que el Worker | No aplicable al runtime activo | Código legado no desplegado según contexto operativo confirmado |
| BB-SEC-014 | Contexto JavaScript inseguro en tarjetas de vídeos | Media potencial | Pendiente |
| BB-SEC-015 | Paginación pública de YouTube susceptible a abuso upstream | Media potencial | Pendiente |
| BB-SEC-016 | Cuerpos JSON sin límite en varias rutas autenticadas | Baja-media | Pendiente |
| BB-SEC-017 | Actualizaciones de contenido destacado no atómicas | Baja-media | Pendiente |
| BB-SEC-018 | Renombrado de taxonomía y contenido relacionado en pasos separados | Baja-media | Mitigado en código; validación D1 pendiente |
| BB-SEC-019 | Vista previa administrativa inserta HTML sin sanitizar | Media potencial | Pendiente |
| BB-SEC-020 | IDs de posts interpolados en manejadores JavaScript inline | Media potencial | Pendiente |\n| BB-SEC-021 | Enlaces del catálogo externo sin validación de protocolo en el modal de Inicio | Media potencial | Pendiente |
| BB-SEC-022 | Dependencias Node heredadas afectadas en el runtime Express antiguo | No aplicable al runtime activo | `server.js` no forma parte de Cloudflare Pages/Worker/D1; riesgo solo si se ejecuta manualmente el legado |
| BB-SEC-023 | `readBodyLimited()` comprueba el tamaño real después de materializar el cuerpo completo | Media | Riesgo de memoria/CPU si el tamaño no viene declarado o no coincide |
| BB-SEC-024 | Respuestas upstream se materializan antes de comprobar tamaño o carecen de límite | Media | Riesgo de memoria/CPU; incluye rutas públicas de YouTube y catálogo |
| BB-SEC-025 | Validación de URLs no comprueba las IPs resultantes de la resolución DNS | Media potencial | Posible SSRF condicionada a la política egress del runtime; no confirmada |
| BB-SEC-026 | Escrituras repetibles sin rate limit en interacciones y typing | Media potencial | Abuso de escrituras D1 por cuentas autenticadas; no medido |
| BB-SEC-027 | Resumen público de interacciones sin rate limit visible | Baja-media potencial | Lecturas D1 repetidas por lotes de hasta 100 IDs; no medido |
| BB-SEC-028 | Token administrativo almacenado en localStorage y accesible a JavaScript | Media potencial | Robo posible ante XSS; no se ha observado extracción |
| BB-SEC-029 | Logout no comprueba confirmación HTTP de revocación administrativa | Media | El token puede seguir válido si D1 falla; no reproducido |
| BB-SEC-030 | `.gitignore` no excluye variantes de archivos locales de secretos | Baja / preventiva | No se encontró archivo secreto versionado en el árbol inspeccionado |
| BB-SEC-031 | Entrada directa pública del Worker y divergencia potencial de controles de borde | Media / configuración | Superficie confirmada; bypass no demostrado; revisar WAF/rate limits y migración del origen |
| BB-SEC-032 | Mutaciones autenticadas con sesión Discord aceptaban Origin ausente sin exigir Fetch Metadata | Media / defensa CSRF | Mitigado en código con `isTrustedProfileWrite()` en cinco grupos; pruebas HTTP/browser pendientes |
| BB-SEC-033 | Endpoint de configuración inicial sin rate limit específico | Baja / endurecimiento | Pendiente; depende de entropía/custodia de ADMIN_SETUP_KEY |

## 3. Detalle de hallazgos

### BB-SEC-001 — XSS en el modal de repositorios de la página principal

**Prioridad:** Alta  
**Tipo:** defecto estático con explotación potencial dependiente de una fuente externa.

**Ubicación principal:** `public/js/home.js`, aproximadamente líneas 710–787; datos obtenidos desde `/api/emuladores`. El Worker reenvía campos del catálogo externo en `cloudflare/worker.js`, función `getEmulatorCatalog`, aproximadamente líneas 410–430.

**Observación:** el modal construye HTML dinámico con valores del catálogo, incluidos título, descripción extendida, autor, metadatos, enlaces e imágenes. Parte de esos valores se interpolan en `innerHTML` sin una sanitización contextual suficiente.

**Impacto posible:** si el catálogo remoto entrega contenido malicioso o se compromete la fuente, un visitante podría ejecutar JavaScript en el origen de Blogbaza. El impacto sería especialmente importante si una sesión administrativa está abierta en ese navegador.

**Condición:** requiere que el atacante consiga influir en el contenido remoto consumido por la aplicación. No se ha reproducido una carga útil.

**Dirección de corrección:** construir nodos con `textContent` y propiedades DOM; para contenido enriquecido, aplicar un sanitizador de allowlist robusto en el punto de entrada y evitar interpolar contenido no confiable en HTML.

### BB-SEC-002 — Contexto JavaScript inseguro en acción inline del panel de administración

**Prioridad:** Alta potencial  
**Tipo:** defecto estático; explotación depende de la posibilidad de controlar un ID externo.

**Ubicación:** `public/js/admin.js`, aproximadamente líneas 1371–1374.

**Observación:** el ID de un elemento del catálogo externo se procesa con `encodeURIComponent` y después se inserta dentro de una cadena JavaScript delimitada por comillas simples en un atributo `onclick`. `encodeURIComponent` no codifica el apóstrofo (`'`), por lo que no es un escape seguro para ese contexto.

**Impacto posible:** un ID externo especialmente manipulado podría romper la cadena del manejador inline y ejecutar código al abrir la gestión del catálogo en el panel administrativo.

**Condición:** requiere que el ID controlado por la fuente externa llegue al panel. No se ha probado en navegador.

**Dirección de corrección:** eliminar manejadores inline generados con datos. Crear botones mediante DOM, guardar el ID en `dataset` y asociar eventos con `addEventListener`.

### BB-SEC-003 — Datos de vídeos insertados en manejadores inline

**Prioridad:** Media potencial  
**Ubicación:** `public/js/videos.js`, aproximadamente líneas 175–180 y 242–249.

**Observación:** valores relacionados con vídeos se insertan en atributos `onclick` usando un escape HTML. El escape HTML no protege el contexto de una cadena JavaScript delimitada por comillas. La validación del ID se realiza más tarde, al ejecutar la acción.

**Impacto posible:** ejecución de código si un valor de origen externo puede contener caracteres que rompan el manejador inline.

**Condición:** la explotabilidad depende de los valores que realmente devuelva la API de YouTube y de si pueden controlarse. No se considera XSS confirmada.

**Dirección de corrección:** quitar los manejadores inline, validar los IDs antes de renderizar y conectar los eventos con `addEventListener`.

### BB-SEC-004 — La URL de banner +18 se entrega antes de aceptar la advertencia

**Prioridad:** Media  
**Ubicación:** `cloudflare/worker.js`, ruta GET de perfiles, aproximadamente líneas 1226–1227; consumo en `public/js/public-profile.js`.

**Observación:** cuando el banner está marcado como adulto y no es privado, la respuesta pública incluye `bannerPreviewUrl`. El cliente aplica desenfoque mediante CSS y muestra una advertencia, pero la URL ya está disponible en la respuesta de red y el navegador puede cargar el recurso antes de que la persona confirme.

Además, la ruta POST `/api/profiles/:username/banner` devuelve las URLs completas cuando recibe `consent: true`, sin autenticación ni verificación de edad.

**Impacto:** la advertencia funciona como aviso de interfaz, no como control real de acceso ni como comprobación de edad. No es una exposición de perfiles configurados como privados: la consulta sigue comprobando la visibilidad del perfil y del campo.

**Dirección de corrección:** definir primero el objetivo del control. Si es una advertencia visual, documentar que no es una barrera de acceso. Si se pretende restringir el recurso, no entregar la URL ni cargar el contenido antes de aplicar un mecanismo de autorización apropiado. Una casilla de consentimiento no constituye verificación de edad.

### BB-SEC-005 — Las sesiones Discord no tienen revocación del lado del servidor

**Prioridad:** Media  
**Ubicación:** `cloudflare/worker.js`, funciones `createDiscordSession` y `verifyDiscordSession`, aproximadamente líneas 760–781; logout en 1383–1390.

**Observación:** la sesión Discord es un JWT firmado con expiración de 30 días. El logout elimina la cookie del navegador, pero no invalida el token en el servidor ni mantiene una lista de revocación para sesiones Discord.

**Impacto:** si alguien roba una cookie de sesión, podría reutilizarla hasta que expire, incluso después de que la persona legítima cierre sesión en su propio navegador.

**Controles positivos observados:** cookie `HttpOnly`, `Secure`, `SameSite=Lax`; validación OAuth de `state`; operaciones de escritura del perfil protegidas con comprobación de origen.

**Dirección de corrección:** introducir revocación o rotación server-side de sesiones Discord, con un diseño compatible con el volumen y el almacenamiento D1. Revisar expiración y limpieza de registros.

### BB-SEC-006 — Cuerpos de petición sin límite de tamaño en rutas seleccionadas

**Prioridad:** Media  
**Ubicaciones principales:**
- `cloudflare/worker.js`: PUT `/api/auth/profile`, aproximadamente línea 1297, usa `readBody(request)`.
- POST `/api/profiles/:username/banner`, aproximadamente línea 1199.
- POST `/api/profiles/:username/image-download`, aproximadamente línea 1136.
- POST `/api/repos/interactions/heart` y `vote`, aproximadamente línea 2319.
- Hay rutas que sí usan `readBodyLimited`, como login, reportes y mensajes de tickets.

**Observación:** `readBody` consume y parsea el JSON completo sin comprobar un máximo de bytes. Algunas de las rutas son accesibles públicamente o mediante una sesión normal.

**Impacto posible:** consumo excesivo de memoria y CPU mediante solicitudes con cuerpos enormes. En el caso de las rutas de consentimiento, los datos útiles del cuerpo son mínimos.

**Dirección de corrección:** usar `readBodyLimited` con límites proporcionales a cada endpoint, devolver 413 al excederlos y validar tipos/campos después del parseo.

### BB-SEC-007 — Descarga pública de imágenes sin límite específico de frecuencia

**Prioridad:** Media  
**Ubicación:** `cloudflare/worker.js`, POST `/api/profiles/:username/image-download`, aproximadamente líneas 1131–1192.

**Observación:** la ruta permite descargar imágenes asociadas a perfiles públicos. Tiene límites de redirección y un límite de 15 MB para la respuesta, lo cual es positivo, pero no se observa un límite de frecuencia por IP o usuario.

**Impacto posible:** abuso del ancho de banda, memoria y solicitudes salientes del Worker mediante descargas repetidas. La ruta obtiene URLs guardadas en perfiles; no se ha demostrado un bypass de validación de URL ni acceso a redes internas.

**Dirección de corrección:** valorar rate limit por IP y por recurso, conservar el límite de bytes y aplicar timeout/controles de contenido adecuados. No convertir la ruta en un proxy genérico.

### BB-SEC-008 — Límite RSS comprobado después de descargar el cuerpo completo

**Prioridad:** Media  
**Ubicación:** `cloudflare/worker.js`, función `fetchRssNewsFeed`.

**Observación:** la respuesta se lee completa mediante `arrayBuffer()` y después se comprueba si supera 5 MB. El límite no evita que el cuerpo completo se haya descargado y reservado en memoria.

**Impacto posible:** presión de memoria si una fuente RSS devuelve un cuerpo excesivo.

**Dirección de corrección:** comprobar `Content-Length` cuando esté disponible y leer el stream por fragmentos con un máximo duro antes de acumular el contenido.

### BB-SEC-009 — El endpoint de salud expone nombres de tablas D1

**Prioridad:** Baja  
**Ubicación:** `cloudflare/worker.js`, `/api/health`, aproximadamente líneas 2020–2030.

**Observación:** la respuesta incluye nombres de tablas obtenidos de `sqlite_master`.

**Impacto:** facilita reconocimiento de la estructura interna de la base de datos. No revela por sí solo los registros.

**Dirección de corrección:** devolver únicamente el estado de salud necesario para el monitoreo público y reservar diagnósticos detallados para una ruta protegida.

### BB-SEC-010 — Política CSP y cabeceras de seguridad no visibles en el repositorio

**Prioridad:** Configuración pendiente  
**Observación:** en el árbol revisado no se encontró un archivo `_headers` con CSP, `X-Content-Type-Options`, `Referrer-Policy` o política de frame. Tampoco se identificó una política equivalente en el código inspeccionado.

**Importante:** Cloudflare puede estar configurando estas cabeceras desde el Dashboard o una regla externa. No se afirma que estén ausentes en producción.

**Dirección de verificación:** revisar las respuestas HTTP reales de Pages y Worker y los ajustes del Dashboard antes de introducir una política. Una CSP debe probarse primero en modo report-only o en un entorno de pruebas para no romper recursos legítimos.

### BB-SEC-011 — Dependencia Lucide desde CDN con etiqueta latest y sin SRI visible

**Prioridad:** Baja / defensa en profundidad  
**Observación:** se detectó una referencia a una versión flotante de Lucide desde CDN. No se observó integridad SRI en el HTML revisado.

**Impacto posible:** la versión servida podría cambiar sin un cambio explícito del repositorio. El riesgo depende del CDN y de la forma de carga.

**Dirección de corrección:** fijar una versión concreta y valorar alojar el recurso localmente o añadir SRI si el proveedor y el método de carga lo permiten.

### BB-SEC-012 — Atomicidad y concurrencia en operaciones compuestas de tickets/reportes

**Prioridad:** Media / integridad  
**Observación:** hay operaciones de mantenimiento y limpieza que afectan varias tablas o registros. Algunas se agrupan con `DB.batch`, mientras que otras se ejecutan en pasos separados. El alta de tickets también debe revisarse frente a solicitudes simultáneas y restricciones únicas.

**Impacto posible:** registros huérfanos o estados parcialmente actualizados si una operación falla entre pasos; posibles errores de concurrencia.

**Estado:** no se declara un fallo confirmado. Hace falta revisar las restricciones e índices D1 y probar los flujos con fallos controlados.

**Dirección de corrección:** transacciones/batches donde proceda, restricciones únicas como última defensa y pruebas de idempotencia y concurrencia.

### BB-SEC-013 — Servidor heredado con controles diferentes

**Prioridad:** Condicional  
**Ubicación:** `server.js`.

**Observación:** el servidor heredado presenta CORS abierto, middleware JWT sin una comprobación explícita de rol en el punto revisado, rutas administrativas con nombres de archivo dinámicos y ausencia del rate limit de login que sí se añadió al Worker.

**Condición:** no se ha demostrado que `server.js` esté desplegado o expuesto. La configuración principal revisada apunta a Pages/Worker.

**Dirección de verificación:** confirmar si existe algún proceso, hosting o servicio que ejecute `npm start`/ `server.js`. Si no se utiliza, planificar su retirada solo después de comprobar que ningún entorno depende de él.

## 4. Controles positivos observados

- `requireAdmin` exige rol `admin`, rechaza sesiones Discord y consulta revocaciones de tokens administrativos.
- El login administrativo tiene rate limit en D1.
- Las rutas administrativas revisadas pasan por autenticación administrativa.
- Los tickets de usuario consultan el ticket por ID y por el Discord ID de la sesión.
- La lectura de reportes de usuario limita la consulta al propietario.
- Las operaciones de escritura de perfil verifican el origen de la petición.
- La validación de enlaces sociales limita dominios y exige HTTPS.
- La descarga de imágenes limita redirecciones y bytes recibidos.

Estos controles deben preservarse durante las correcciones.

## 5. Orden recomendado de corrección

1. BB-SEC-001 y BB-SEC-002: XSS con impacto potencial sobre visitantes y administración.
2. BB-SEC-003: eliminar el contexto JavaScript inline inseguro.
3. BB-SEC-004 y BB-SEC-005: aclarar el control +18 y mejorar revocación de sesión.
4. BB-SEC-006 y BB-SEC-007: límites de cuerpos y abuso de recursos.
5. BB-SEC-008: lectura RSS acotada.
6. BB-SEC-009 a BB-SEC-013: endurecimiento, configuración y validación adicional.

El orden puede cambiar si una prueba controlada demuestra un impacto mayor o si una dependencia técnica obliga a corregir primero otro componente.

## 6. Estado de ejecución

- Inspección estática: realizada.
- Pruebas de explotación: no realizadas.
- Pruebas de navegador: no realizadas.
- Build: no ejecutado durante esta auditoría.
- Pruebas D1: no ejecutadas.
- Despliegue: no realizado.
- Código de la aplicación modificado: no.


## 7. Hallazgos históricos y correcciones previas

Estos puntos se detectaron en fases anteriores y ya cuentan con cambios en el historial de `version2`. Se conservan aquí para que el archivo de auditoría incluya también el seguimiento de lo corregido.

| Tema | Cambio registrado | Referencia | Estado de auditoría |
|---|---|---|---|
| Confusión entre JWT administrativo y sesión Discord | `requireAdmin` exige rol `admin` y rechaza proveedor Discord; login exige usuario admin | `8f82bd1ebae0b8f61809b9f782b1b1d219e759e1` | Corregido en código; falta prueba runtime |
| Sanitización del catálogo en repositorios | Se añadió validación de URLs y sanitización HTML con allowlist | `ca3c3cd495b4f520cc13a67715d84513344980bb`, `96630ab40918e187bb5904faeaa826de00b0928f` | Corregido en código; falta prueba navegador |
| Intentos repetidos de login admin | Rate limit en D1 por IP/usuario, ventana de 15 minutos y limpieza tras login válido | `b5adfd93ab6bcda3f34a8845cacf3c112eb97825` | Corregido en código; falta prueba D1 real |
| Revocación de sesión administrativa | Tabla de revocaciones y ruta de logout que registra hash del token | Implementación presente antes del commit de referencia | Corregido en código; falta prueba D1/browser |

**Importante:** “Corregido en código” significa que el cambio está presente en la rama inspeccionada. No significa que se haya validado en el Worker desplegado ni que exista una prueba de integración satisfactoria.

## 8. Observaciones revisadas que no se clasifican como XSS confirmada

- **Noticias e imágenes:** `public/js/news.js` inserta una URL de imagen en el HTML generado, pero el flujo revisado pasa por `getNewsImageUrl` en `public/js/news-preview.js`, que parsea la URL y solo acepta protocolos HTTP/HTTPS antes de devolverla. Se mantiene como punto de endurecimiento, pero no se clasifica como XSS confirmada con la evidencia actual.
- **Vista previa HTML del panel:** existen zonas que renderizan HTML enriquecido introducido para publicaciones. El uso de HTML parece intencional; su seguridad depende de la ruta exacta de sanitización y del origen del contenido. No se eleva a vulnerabilidad confirmada sin completar esa trazabilidad.
- **Tarjetas de publicaciones:** `public/js/posts.js` usa `innerHTML` para construir tarjetas, pero escapa varios campos de texto y mantiene un sanitizador separado para contenido enriquecido del modal. Los IDs se interpolan en manejadores inline; conviene migrarlos a eventos DOM, aunque no se ha demostrado que un atacante externo pueda controlar esos IDs en el flujo revisado.

## 9. Próximas áreas de auditoría

- Revisar en detalle todos los campos HTML enriquecidos de publicaciones y noticias, desde el punto de entrada administrativo hasta el render público.
- Trazar cada dato de catálogo externo que termina en atributos HTML, CSS, URL o manejadores de eventos.
- Completar la matriz de autenticación/autorización de todas las rutas Worker y Pages, incluyendo métodos HTTP no esperados.
- Verificar límites y rate limits en endpoints públicos y autenticados.
- Revisar cabeceras reales de despliegue y confirmar si `server.js` tiene algún uso activo.


## 10. Auditoría adicional de renderizado y endpoints públicos

La tercera fase está archivada en [03-renderizado-y-endpoints-publicos.md](./03-renderizado-y-endpoints-publicos.md). Añade BB-SEC-014 y BB-SEC-015, y precisa el alcance de BB-SEC-006.


## 11. Auditoría de rutas administrativas, D1 y concurrencia

La cuarta fase está archivada en [04-rutas-admin-d1-y-concurrencia.md](./04-rutas-admin-d1-y-concurrencia.md). Revisa la matriz de autorización administrativa, los límites de cuerpos JSON, el uso de consultas parametrizadas, las operaciones compuestas y los riesgos de consistencia BB-SEC-016 a BB-SEC-018. La inspección no encontró evidencia estática de SQL injection en las consultas dinámicas examinadas y confirmó que las rutas administrativas pasan por el control central de rol y revocación.


## 12. Auditoría de renderizado HTML y contextos inseguros

La quinta fase está archivada en [05-renderizado-html-y-contextos-inseguros.md](./05-renderizado-html-y-contextos-inseguros.md). Añade BB-SEC-019 y BB-SEC-020: la vista previa administrativa usa `innerHTML` con el HTML crudo del editor, y las tarjetas públicas interpolan IDs dentro de manejadores JavaScript inline. Ambos hallazgos son potenciales y requieren trazabilidad de origen y pruebas controladas; no se ha confirmado explotación.\n\n\n## 13. Auditoría de flujos de ingesta y publicación\n\nLa sexta fase está archivada en [06-flujos-ingesta-y-publicacion.md](./06-flujos-ingesta-y-publicacion.md). Añade BB-SEC-021: el modal de Inicio inserta destinos del catálogo externo en atributos `href` sin validar que el esquema sea HTTP/HTTPS. El escenario requiere manipulación de la fuente externa y activación del enlace; no se ha reproducido. La trazabilidad también permitió precisar BB-SEC-020: el endpoint administrativo de creación acepta un `payload.id` suministrado por el cliente, aunque el formulario normal deja que el servidor genere el ID. El informe 05 se actualizó con esta evidencia y sus límites de autorización.


## 14. Auditoría de rutas API, autorización y Pages

La séptima fase está archivada en [07-rutas-api-autorizacion-y-pages.md](./07-rutas-api-autorizacion-y-pages.md). Se revisaron las rutas del Worker y los proxies de Cloudflare Pages. No se elevó un nuevo hallazgo de autorización/IDOR: las rutas administrativas están protegidas por `requireAdmin()`, las operaciones de perfil exigen sesión y origen confiable, y los recursos de usuario se consultan asociados a `session.sub`. Se mantienen pendientes los riesgos ya registrados sobre sesiones Discord, límites de cuerpo, rate limiting, RSS, health endpoint, CSP, concurrencia y server.js legacy. Esta conclusión es estática; no hubo pruebas HTTP, D1 ni navegador.


## 15. Auditoría de configuración Cloudflare y cadena de suministro

La octava fase está archivada en [08-configuracion-cloudflare-y-cadena-suministro.md](./08-configuracion-cloudflare-y-cadena-suministro.md). Añade **BB-SEC-022**: el lockfile fija `body-parser@1.20.6`, afectado por GHSA-27r3-jxmh-p828 / CVE-2026-111181, y `server.js` activa `express.json()` sin opciones. La severidad alta aplica si el servidor Node heredado está desplegado y expuesto; esa exposición no se ha confirmado. También se documentan `proxy-addr@2.0.7` y `qs@6.15.3` como dependencias que requieren actualización/revisión de alcanzabilidad, sin afirmar explotación actual. No se encontraron workflows de GitHub Actions, configuración de Dependabot ni archivo `_headers` en el árbol. La ausencia de `_headers` no demuestra que falten cabeceras en producción, porque pueden configurarse desde Cloudflare Dashboard.

Esta fase fue estática: no se ejecutó `npm audit`, `npm ci`, build, pruebas de runtime ni acceso al Dashboard. No se modificó código funcional ni se desplegó.


## 16. Recalificación de los riesgos del runtime heredado

La fase 9, documentada en [09-validacion-arquitectura-cloudflare-y-legado-render.md](./09-validacion-arquitectura-cloudflare-y-legado-render.md), confirma mediante la revisión de `version2` que Wrangler usa `cloudflare/worker.js`, Pages Functions actúan como proxy hacia `blogbaza-api`, y el frontend inspeccionado consume el Worker. El responsable del proyecto confirma además que Render y el runtime Node/Express ya no se utilizan y pertenecen a la versión antigua.

En consecuencia, **BB-SEC-013 y BB-SEC-022 no son vulnerabilidades aplicables al runtime activo Cloudflare**. Se conservan en el inventario como referencias de código heredado: `server.js`, scripts `start`/`dev` y dependencias Express siguen presentes en el repositorio, pero no forman parte del flujo de solicitudes de Pages, Worker o D1. La limpieza de esos artefactos debe realizarse en un cambio separado, con revisión de dependencias y build, no como parte de una corrección de vulnerabilidad del Worker.

La revisión no ejecutó pruebas dinámicas ni despliegues. La ausencia de `_headers` sigue siendo una verificación pendiente independiente.


## 17. Auditoría de límites efectivos de entrada y respuestas upstream

La fase 10 está archivada en [10-limites-efectivos-de-entrada-y-respuestas-upstream.md](./10-limites-efectivos-de-entrada-y-respuestas-upstream.md). Añade **BB-SEC-023**: el helper `readBodyLimited()` ejecuta `request.text()` antes de comprobar el tamaño real, por lo que el rechazo 413 no evita materializar un cuerpo grande cuando `Content-Length` falta o no es fiable. Añade **BB-SEC-024**: varios fetch externos usan `text()`, `arrayBuffer()` o `json()` sin límites streaming efectivos; la superficie incluye YouTube y el catálogo público, además de flujos administrativos RSS/X y extracción de imágenes. Ambos son riesgos potenciales de disponibilidad; no se reprodujo agotamiento de memoria ni se modificó código funcional.


## 18. Auditoría de autorización y aislamiento entre cuentas

La fase 11 está archivada en [11-autorizacion-aislamiento-entre-cuentas-y-d1.md](./11-autorizacion-aislamiento-entre-cuentas-y-d1.md). Se revisaron perfiles, reportes, notificaciones, tickets, interacciones de repositorios y rutas administrativas. No se identificó un nuevo IDOR de forma estática: las operaciones de usuario vinculan los recursos a `session.sub` y las rutas administrativas pasan por `requireAdmin()`. Se recomienda completar pruebas con dos cuentas Discord y uniformar la protección CSRF. La conclusión no está validada mediante pruebas HTTP o D1 reales.


## 19. Auditoría de métodos HTTP, CSRF, cookies y OAuth

La fase 12 está archivada en [12-metodos-http-csrf-cookies-y-oauth.md](./12-metodos-http-csrf-cookies-y-oauth.md). No se identificó un bypass OAuth ni una vulnerabilidad CSRF confirmada. El flujo OAuth comprueba un estado aleatorio almacenado en cookie y las mutaciones de perfil verifican el origen. Se documentó una observación de endurecimiento en los endpoints de corazón y voto de Repos: si `Origin` falta, no se exige `Sec-Fetch-Site`. Se recomienda unificar esa comprobación. La fase fue estática; no hubo pruebas de navegador, OAuth real, D1, build ni despliegue.


## 20. Auditoría de trazabilidad HTML y sanitizadores

La fase 13 está archivada en [13-trazabilidad-html-sanitizadores-y-renderizado.md](./13-trazabilidad-html-sanitizadores-y-renderizado.md). Amplía la evidencia de BB-SEC-001: el modal de repositorios de Inicio inserta descripción extendida, metadatos, etiquetas y enlaces del catálogo externo en `innerHTML` sin sanitización contextual. Los flujos de Repos, Posts y Noticias muestran validaciones/sanitizadores positivos en los puntos revisados. BB-SEC-020 y los manejadores inline relacionados permanecen pendientes. No se ejecutaron pruebas de navegador ni se modificó código funcional.


## 21. Auditoría de validación de URLs, SSRF y egress

La fase 14 está archivada en [14-validacion-urls-ssrf-y-egress.md](./14-validacion-urls-ssrf-y-egress.md). Añade **BB-SEC-025**: las validaciones de URLs bloquean varias formas de IP literal y nombres locales, pero no comprueban la resolución DNS ni que todas las direcciones resultantes sean públicas. La ruta pública de descarga de imágenes obtiene una URL HTTPS guardada en el perfil y realiza `fetch()`; la explotabilidad depende de las restricciones de salida de Cloudflare Workers, que no se probaron. También se observó ausencia de timeout explícito en esa descarga. Se mantienen límites de redirección y 15 MB de cuerpo. No hubo pruebas de red, D1, build ni despliegue.


## 22. Auditoría de rate limits y abuso de recursos

La fase 15 está archivada en [15-rate-limits-y-abuso-de-recursos.md](./15-rate-limits-y-abuso-de-recursos.md). Añade **BB-SEC-026** por escrituras repetibles sin rate limit visible en `heart` y `typing`, y **BB-SEC-027** por consultas públicas repetibles del resumen de interacciones (hasta 100 IDs). Se confirman controles positivos de frecuencia en login admin, reportes y mensajes de tickets. No se inspeccionaron reglas externas WAF/Cloudflare ni se ejecutaron pruebas de carga.


## 23. Auditoría del ciclo de vida de credenciales administrativas

La fase 16 está archivada en [16-ciclo-de-vida-credenciales-admin.md](./16-ciclo-de-vida-credenciales-admin.md). Añade **BB-SEC-028**: el bearer token se conserva en `localStorage` y es accesible a JavaScript, aumentando el impacto de los XSS pendientes. Añade **BB-SEC-029**: `handleLogout()` no comprueba `response.ok` ni la confirmación JSON del Worker, por lo que puede borrar el token local aunque la revocación D1 haya fallado; el token podría seguir válido hasta 12 horas. Se mantienen los controles positivos de firma HMAC, rol, expiración, rate limit y revocación. No hubo pruebas dinámicas.


## 24. Auditoría de higiene de secretos y configuración Git

La fase 17 está archivada en [17-higiene-de-secretos-y-configuracion-git.md](./17-higiene-de-secretos-y-configuracion-git.md). Añade **BB-SEC-030**, observación preventiva: `.gitignore` excluye `.env` exacto, pero no `.env.*` ni `.dev.vars*`, lo que puede facilitar la inclusión accidental de secretos locales. En el árbol completo de la rama no se encontraron archivos con nombres típicos de secretos y `wrangler.toml` solo contiene identificadores públicos, no secretos evidentes. No se ejecutó un escáner especializado ni se revisó el historial Git o los secretos del Dashboard.


## 25. Cierre y plan de remediación

La fase 18 está archivada en [18-cierre-priorizacion-y-plan-de-remediacion.md](./18-cierre-priorizacion-y-plan-de-remediacion.md). Consolida los 30 identificadores BB-SEC-001 a BB-SEC-030, separa BB-SEC-013 y BB-SEC-022 como riesgos del legado no aplicables al runtime Cloudflare activo y ordena la remediación por dependencias: XSS, credenciales/sesiones, límites/egress, abuso de recursos, consistencia D1 y defensa en profundidad. La auditoría estática queda cerrada como inventario y plan; la validación dinámica, D1/E2E, escaneo especializado de secretos y despliegue siguen pendientes.


## Actualización de estado — BB-SEC-018

El cambio de taxonomía y los payloads de contenido relacionado se agrupan ahora en una transacción D1 mediante `batch`; ver [Audits/33-remediacion-atomicidad-renombrado-taxonomia.md](./33-remediacion-atomicidad-renombrado-taxonomia.md). La mitigación está aplicada en código, pero no se cierra el hallazgo hasta probar rollback, concurrencia y compatibilidad con datos reales en D1.


## 15. Auditoría de entrada pública del Worker y automatización

La fase 36 está archivada en [36-auditoria-entrada-worker-y-ci.md](./36-auditoria-entrada-worker-y-ci.md). Confirma que `workers_dev = true` mantiene una entrada pública directa a la API y que Pages Functions la usan como upstream. No se ha demostrado bypass de autorización; queda pendiente verificar que WAF y rate limits cubran ambos orígenes. La rama `version2` no contiene workflows de GitHub Actions. No se modificó runtime, no se creó CI sin confirmar el build real de Pages y no se desplegó.


## 26. Remediación preventiva de CSRF en mutaciones Discord

La fase 37 está archivada en [37-remediacion-csrf-mutaciones-discord.md](./37-remediacion-csrf-mutaciones-discord.md). Se unificó la validación de origen en reportes, acciones de notificación, typing/mensajes de tickets y corazones/votos: Origin debe coincidir con el origen oficial o, si falta, `Sec-Fetch-Site` debe ser `same-origin`. BB-SEC-032 queda mitigado en código, pendiente de pruebas HTTP/navegador. No se desplegó.


## 26. Auditoría de configuración inicial y límites de entrada

La fase 38 está archivada en [38-auditoria-setup-rate-limit-y-cuerpos.md](./38-auditoria-setup-rate-limit-y-cuerpos.md). Añade **BB-SEC-033**: `POST /api/setup` no usa el rate limit del login ni valida Origin/Fetch Metadata. La ruta exige `ADMIN_SETUP_KEY` con longitud mínima de 32 caracteres y bloquea nuevas altas cuando ya existe un administrador; no se ha demostrado bypass ni toma de control. También se confirmó que `readBody()` consume el cuerpo mediante lectura streaming con máximo de 1 MiB; algunas rutas convierten el exceso en 400 en lugar de 413. No se modificó código funcional, no hubo pruebas HTTP/D1 ni despliegue.
