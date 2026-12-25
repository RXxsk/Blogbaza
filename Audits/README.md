# Auditorías de seguridad de Blogbaza

Esta carpeta conserva el registro de auditorías, hallazgos y su estado de seguimiento. Los informes se realizan sobre la rama `version2`, salvo que un documento indique otra referencia.

## Estado general

- **Última revisión documentada:** 24 de diciembre de 2026.
- **Método:** inspección estática del código fuente y revisión de flujos. No se han ejecutado pruebas de explotación ni pruebas integradas contra Cloudflare D1.
- **Remediación:** iniciada; la primera tanda del bloque A está archivada en el informe 19. Los cambios están aplicados en código, pero las pruebas dinámicas siguen pendientes.
- **Despliegue:** no realizado.

## Informes

1. [Auditoría general y registro consolidado de hallazgos](./01-auditoria-general-y-hallazgos.md)
2. [Auditoría de autenticación, sesiones y perfiles](./02-autenticacion-sesiones-y-perfiles.md)
3. [Renderizado, contenido externo y endpoints públicos](./03-renderizado-y-endpoints-publicos.md)
4. [Rutas administrativas, D1 y concurrencia](./04-rutas-admin-d1-y-concurrencia.md)
5. [Renderizado HTML y contextos inseguros](./05-renderizado-html-y-contextos-inseguros.md)
6. [Flujos de ingesta y publicación](./06-flujos-ingesta-y-publicacion.md)
7. [Rutas API, autorización y Pages](./07-rutas-api-autorizacion-y-pages.md)
8. [Configuración Cloudflare y cadena de suministro](./08-configuracion-cloudflare-y-cadena-de-suministro.md)
9. [Validación de arquitectura Cloudflare y legado Render](./09-validacion-arquitectura-cloudflare-y-legado-render.md)
10. [Límites efectivos de entrada y respuestas upstream](./10-limites-efectivos-de-entrada-y-respuestas-upstream.md)
11. [Autorización, aislamiento entre cuentas y D1](./11-autorizacion-aislamiento-entre-cuentas-y-d1.md)
12. [Métodos HTTP, CSRF, cookies y OAuth](./12-metodos-http-csrf-cookies-y-oauth.md)
13. [Trazabilidad HTML, sanitizadores y renderizado](./13-trazabilidad-html-sanitizadores-y-renderizado.md)
14. [Validación de URLs, SSRF y egress](./14-validacion-urls-ssrf-y-egress.md)
15. [Rate limits y abuso de recursos](./15-rate-limits-y-abuso-de-recursos.md)
16. [Ciclo de vida de credenciales administrativas](./16-ciclo-de-vida-credenciales-admin.md)
17. [Higiene de secretos y configuración Git](./17-higiene-de-secretos-y-configuracion-git.md)
18. [Cierre, priorización y plan de remediación](./18-cierre-priorizacion-y-plan-de-remediacion.md)
19. [Remediación inicial del bloque A — XSS y contextos inseguros](./19-remediacion-inicial-bloque-a-xss.md)
20. [Remediación de sesión administrativa — logout seguro](./20-remediacion-sesion-admin-y-logout.md)
21. [Remediación de límites de cuerpos HTTP — lectura streaming](./21-remediacion-limite-streaming-request-body.md)
22. [Remediación de sesión administrativa — cookie HttpOnly y protección CSRF](./22-remediacion-sesion-admin-cookie-httponly-csrf.md)
23. [Remediación de higiene de secretos y configuración Git](./23-remediacion-gitignore-secretos.md)
24. [Remediación inicial de encabezados HTTP de seguridad](./24-remediacion-encabezados-http-base.md)
25. [Remediación de límites de frecuencia — interacciones y typing](./25-remediacion-rate-limits-interacciones-typing.md)
26. [Endurecimiento de validación de destinos HTTP salientes](./26-remediacion-validacion-hostnames-egress.md)
27. [Minimización de información en el endpoint de salud](./27-remediacion-endpoint-health-minimo.md)
28. [Remediación de atomicidad en contenido destacado](./28-remediacion-atomicidad-contenido-destacado.md)
29. [Remediación de operaciones compuestas de tickets y reportes](./29-remediacion-atomicidad-tickets-reportes.md)
30. [Remediación de caché y límite de entrada del resumen público de interacciones](./30-remediacion-cache-resumen-interacciones.md)
31. [Remediación de caché de páginas públicas de YouTube](./31-remediacion-cache-youtube.md)
32. [Remediación parcial del timeout de descarga de imágenes de perfil](./32-remediacion-timeout-descarga-imagenes.md)
33. [Remediación de atomicidad al renombrar taxonomía](./33-remediacion-atomicidad-renombrado-taxonomia.md)
34. [Revisión complementaria de cadena de suministro y recursos de terceros](./34-revision-cadena-suministro-lucide.md)
35. [Remediación de encabezados en páginas dinámicas de compartir](./35-remediacion-headers-pages-share.md)

36. [Auditoría de entrada pública del Worker y automatización CI](./36-auditoria-entrada-worker-y-ci.md)

37. [Remediación CSRF en mutaciones autenticadas con Discord](./37-remediacion-csrf-mutaciones-discord.md)
38. [Auditoría de setup, rate limiting y límites de cuerpos](./38-auditoria-setup-rate-limit-y-cuerpos.md)

## Convenciones

La severidad no equivale a confirmación de explotación. Cada informe diferencia defectos estáticos, explotabilidad potencial y configuración externa pendiente. Un hallazgo solo se marcará corregido después de implementar el cambio y ejecutar las verificaciones adecuadas.

## Estado de la fase 9

El responsable confirma que Render y `server.js` ya no se utilizan en `version2`; la arquitectura activa es Cloudflare Pages + Pages Functions + Worker API + D1. BB-SEC-013 y BB-SEC-022 se reclasifican como no aplicables al runtime activo. Los artefactos heredados permanecen en el repositorio y su limpieza se debe tratar en un cambio separado. La fase 10 añadió BB-SEC-023 y BB-SEC-024 sobre límites efectivos de lectura de cuerpos y respuestas externas. No se modificó código funcional ni se desplegó.

## Estado de la fase 11

La fase 11 revisó autorización y aislamiento entre cuentas en el Worker. No se identificó un nuevo IDOR de forma estática: perfiles, reportes, notificaciones y tickets vinculan las operaciones al Discord ID de la sesión; las rutas administrativas pasan por `requireAdmin()`. Se recomienda completar pruebas controladas con dos cuentas y uniformar la protección CSRF. No se ejecutaron pruebas HTTP/D1, build ni despliegue, y no se modificó código funcional.

## Estado de la fase 12

La fase 12 revisó métodos HTTP, CSRF, cookies, CORS, OAuth de Discord y proxies de Pages. No se identificó un bypass OAuth ni CSRF confirmado. Se documentó una observación de endurecimiento en `POST /api/repos/interactions/heart` y `vote`: se rechaza un `Origin` incorrecto, pero se admite la ausencia de `Origin` sin comprobar `Sec-Fetch-Site`. Se recomienda unificar esa validación. No se modificó código funcional, no se ejecutaron pruebas dinámicas ni se desplegó.

## Estado de la fase 13

La fase 13 trazó el HTML dinámico en Inicio, Repos, Posts y Noticias. Amplió la evidencia de BB-SEC-001: el modal de repositorios de Inicio interpola descripción, metadatos, etiquetas y URLs del catálogo externo sin sanitización contextual. Los renderizadores de Repos, Posts y Noticias muestran controles positivos estáticos; BB-SEC-020 y otros manejadores inline siguen pendientes. No se ejecutaron pruebas de navegador ni se modificó código funcional.

## Estado de la fase 14

La fase 14 revisó URLs controladas por usuarios/administración y solicitudes salientes. Añade BB-SEC-025, riesgo SSRF potencial porque las validaciones comprueban sintaxis del hostname pero no la resolución DNS ni que todas las IPs resultantes sean públicas. La explotación depende de la política egress de Cloudflare, no verificada. También se anotó que la descarga pública de imágenes no fija timeout explícito. No se realizaron pruebas de red ni se modificó código funcional.

## Estado de la fase 15

La fase 15 revisó límites de frecuencia y abuso de recursos. Añade BB-SEC-026 (escrituras repetibles sin rate limit en corazones y typing) y BB-SEC-027 (consulta pública de interacciones por lotes sin rate limit visible). Se mantienen controles positivos para login admin, reportes y mensajes de tickets. No se revisaron reglas WAF/Cloudflare externas, no se hicieron pruebas de carga y no se modificó código funcional.

## Estado de la fase 16

La fase 16 revisó la emisión, almacenamiento y revocación de tokens administrativos. Añade BB-SEC-028 (token bearer almacenado en `localStorage`, accesible a JavaScript) y BB-SEC-029 (el logout no comprueba el estado HTTP de la revocación y puede borrar el token local aunque D1 no lo haya invalidado). Se mantienen controles positivos de firma, rol, expiración, rate limit y revocación D1. No se realizaron pruebas dinámicas ni se modificó código funcional.

## Estado de la fase 17

La fase 17 inspeccionó el árbol completo y configuración versionada. No se encontraron archivos con nombres típicos de secretos ni credenciales evidentes en `wrangler.toml`; los IDs visibles son identificadores públicos. Se añade BB-SEC-030, observación preventiva porque `.gitignore` excluye `.env` exacto pero no `.env.*` ni `.dev.vars*`. No se ejecutó un escáner especializado ni se revisó el historial Git/Cloudflare Dashboard. No se modificó código o configuración funcional.

## Cierre de auditoría estática

La fase 18 consolida los resultados de las 17 fases, ordena la remediación por dependencias y define la evidencia necesaria para cerrar cada hallazgo. El inventario registra BB-SEC-001 a BB-SEC-030; BB-SEC-013 y BB-SEC-022 no aplican al runtime Cloudflare activo y permanecen como legado. La auditoría estática queda cerrada como inventario/plan. La validación dinámica, pruebas D1/E2E, escaneo especializado de secretos y despliegue siguen pendientes.


## Estado de remediación — bloque A

La primera tanda de correcciones de XSS se documenta en [19-remediacion-inicial-bloque-a-xss.md](./19-remediacion-inicial-bloque-a-xss.md). Se modificaron Inicio, Admin, Posts y Vídeos para sanitizar contenido enriquecido, validar URLs y eliminar manejadores inline que interpolaban IDs o valores externos. Los cambios están presentes en `version2`; no se han ejecutado pruebas dinámicas, build ni despliegue. Los hallazgos permanecen pendientes de validación. El informe 20 documenta la comprobación de revocación en el logout administrativo (BB-SEC-029), y el informe 21 documenta la lectura streaming acotada de cuerpos HTTP (BB-SEC-023) la mitigación parcial de respuestas upstream (BB-SEC-024) y el límite genérico de 1 MiB para las lecturas JSON restantes (BB-SEC-006/016).


## Estado de remediación — sesión administrativa

El informe 22 documenta la migración de BB-SEC-028/029: JWT administrativo en cookie `HttpOnly` same-origin, eliminación del Bearer/localStorage, endpoint de restauración de sesión, validación de origen en mutaciones administrativas y logout con revocación D1 y limpieza de cookie. Se hicieron comprobaciones estáticas y análisis sintáctico de los dos archivos JS modificados. Build, pruebas de navegador, HTTP y D1 siguen pendientes; no se desplegó.


## Estado de remediación — higiene Git

El informe 23 documenta el endurecimiento de `.gitignore` para excluir archivos locales `.env.*`, `.dev.vars*` y `.wrangler/`, manteniendo plantillas de ejemplo permitidas. La inspección del árbol actual no detectó archivos de entorno ni claves privadas versionadas; esto no sustituye un escaneo del historial Git ni la revisión de secretos configurados en GitHub/Cloudflare.


## Estado de remediación — encabezados HTTP

El informe 24 documenta encabezados base de seguridad para assets Pages y respuestas JSON/preflight/redirecciones del Worker: `nosniff`, política de referrer y protección de framing same-origin. No se añadió CSP de bloqueo para evitar romper recursos y scripts inline sin un inventario completo. Se añadió después HSTS con `max-age=31536000` y sin `includeSubDomains`/`preload` en Pages, Worker y fallback de Pages Functions; la verificación de encabezados efectivos y TLS en Cloudflare sigue pendiente.


## Estado de remediación — rate limits

El informe 25 documenta los límites D1 por actor para corazones, votos y typing de usuario/Admin, con UPSERT atómico, ventana fija y respuestas 429/Retry-After. BB-SEC-027 y los límites por IP para descargas de imágenes/YouTube siguen pendientes. Las pruebas de concurrencia contra D1 desplegado no se han ejecutado.


## Estado de remediación — validación de destinos salientes

El informe 26 documenta la política compartida de bloqueo de IP literales, hosts locales y sufijos reservados en extracción de imágenes, RSS y descarga de imágenes de perfiles. La resolución DNS y egress real de Cloudflare siguen pendientes; BB-SEC-025 no se declara cerrado.


## Estado de remediación — endpoint de salud

El informe 27 documenta la retirada del listado de tablas D1 desde `GET /api/health`; el endpoint ahora devuelve solo el estado mínimo de conectividad/servicio. La compatibilidad con monitores y el comportamiento con D1 real siguen pendientes de prueba HTTP. No se desplegó.


## Estado de remediación — contenido destacado

El informe 28 documenta la sustitución del bucle de escrituras por una sentencia SQL atómica que cambia el destacado y desmarca los anteriores dentro del mismo tipo. La lógica se probó localmente con SQLite/JSON1; las pruebas concurrentes contra D1 desplegado siguen pendientes.


## Estado de remediación — tickets y reportes

El informe 29 documenta la creación atómica de ticket+mensaje inicial y el borrado atómico de datos relacionados+reporte. Los conflictos de apertura duplicada devuelven 409. Las pruebas de rollback/concurrencia contra D1 siguen pendientes y la notificación posterior a la apertura continúa siendo una operación separada.


## Estado de remediación — resumen público de interacciones

El informe 30 documenta una mitigación parcial de BB-SEC-027: límite de tamaño bruto del parámetro y caché compartida corta solo para agregados anónimos. Las respuestas con sesión se mantienen privadas/no-store. No es un rate limit duro por IP; la confirmación de caché efectiva, pruebas HTTP/D1 y posible regla de rate limiting en Cloudflare siguen pendientes. No se desplegó.


## Estado de remediación — paginación pública de YouTube

El informe 31 documenta caché compartida de 300 segundos para respuestas públicas de `GET /api/youtube/videos`, manteniendo el máximo existente de 12.000 caracteres para el token. Reduce llamadas repetidas a una misma página, pero no sustituye un rate limit por IP. La verificación de caché efectiva y pruebas HTTP siguen pendientes; no se desplegó.


## Estado de remediación — descarga de imágenes de perfil

El informe 32 documenta timeout de 15 segundos por solicitud saliente en la descarga de avatar/banner. El límite de 15 MiB y la validación de redirecciones se mantienen. El rate limit por IP sigue pendiente y no se desplegó.


## Estado de remediación — renombrado de taxonomía

El informe 33 documenta la agrupación del cambio de taxonomía y los payloads relacionados en una única transacción D1. Se mantiene la normalización de slugs y se usa JSON1 para modificar solo los campos de categoría. La semántica SQL/JSON1 y el rollback se simularon localmente con SQLite; la integración y concurrencia con D1 real siguen pendientes. No se desplegó.


## Actualización de encabezados — HSTS

Se añadió HSTS con `max-age=31536000` en Pages y en respuestas del Worker, incluidas redirecciones OAuth. No se usa `includeSubDomains` ni `preload` por falta de verificación de todos los hosts. CSP permanece pendiente de inventario completo y pruebas Report-Only; la comprobación HTTP del entorno publicado no se ha ejecutado. No se desplegó.


## Estado de la fase 38

La fase 38 detectó que `POST /api/setup` no comparte el rate limit del login administrativo ni valida Origin/Fetch Metadata. La ruta exige `ADMIN_SETUP_KEY` de al menos 32 caracteres y bloquea nuevas altas cuando ya existe un administrador; no se demostró bypass ni toma de control. Se confirmó además que `readBody()` usa lectura streaming limitada a 1 MiB; algunas rutas responden 400 en lugar de 413 cuando exceden el límite. No se modificó código funcional ni se desplegó.
