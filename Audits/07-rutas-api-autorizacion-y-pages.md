# Auditoría de rutas API, autorización y funciones Cloudflare Pages

**Proyecto:** Blogbaza  
**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Tipo:** revisión estática de rutas, autenticación, autorización, proxies y límites de entrada.

## 1. Alcance

Se revisaron las 3.002 líneas actuales de `cloudflare/worker.js`, los proxies de Pages y la función de perfil:

- `functions/api/[[path]].js`
- `functions/api/auth/[[path]].js`
- `functions/api/repos/interactions/[[path]].js`
- `functions/profile/[username].js`
- `wrangler.toml`, `package.json` y `server.js` para contexto de ejecución.

Se siguieron los grupos de rutas: salud/configuración/login; OAuth Discord; perfiles; contenido público; interacciones y reportes; notificaciones/tickets; taxonomía; mantenimiento; fuentes de noticias; catálogo de emuladores; CRUD administrativo de contenido.

## 2. Resultado

**No se eleva un nuevo hallazgo de autorización/IDOR confirmado en esta fase.** Las rutas bajo `/api/admin/` pasan por `requireAdmin()` antes de ejecutar sus operaciones. Esa función exige un JWT firmado válido con `role === "admin"`, rechaza sesiones `provider === "discord"`, requiere D1 y comprueba la tabla de revocaciones.

Los endpoints de Discord que modifican perfiles comprueban sesión y origen confiable mediante `isTrustedProfileWrite()`. Las rutas de reportes, tickets, notificaciones e interacciones limitan las consultas por el identificador `viewer.sub` de la sesión; los reportes y tickets de usuario no se consultan únicamente por un ID suministrado por el cliente.

Las funciones de Pages revisadas actúan como proxies hacia el Worker o sirven el asset de perfil. No se identificó en su código una ruta alternativa que omita la autorización implementada en el Worker.

Este resultado es estático y no constituye una certificación de ausencia de vulnerabilidades.

## 3. Controles observados

### 3.1 Administración

- Todas las rutas que empiezan por `/api/admin/` se agrupan bajo una única comprobación `requireAdmin()`.
- La sesión admin se valida por firma HMAC y expiración.
- Se exige rol `admin`; los tokens de Discord no son aceptados como tokens de administración.
- Los tokens revocados se comparan mediante huella SHA-256 almacenada en D1.
- El login administrativo usa `readBodyLimited()`, longitud máxima de credenciales y límite de intentos.
- Las operaciones de creación, actualización, borrado, taxonomía, avisos, tickets y mantenimiento permanecen dentro del bloque protegido.

### 3.2 Discord y perfiles

- OAuth utiliza estado aleatorio de 32 bytes y compara el estado recibido con la cookie temporal.
- La cookie de sesión se configura HttpOnly, Secure y SameSite=Lax.
- Los cambios de perfil requieren sesión Discord y origen confiable.
- La lectura y modificación de perfiles se vincula al `session.sub`.
- Los tickets y notificaciones filtran por el Discord ID de la sesión.
- Los enlaces de imagen de perfil se validan como HTTPS y se vuelven a validar en cada redirección manual de la descarga.

### 3.3 Consultas públicas

- `listContent()` limita los resultados a un máximo de 500.
- Las rutas de detalle de noticias/posts consultan únicamente contenido publicado.
- Los IDs de reportes/tickets tienen patrones UUID en las rutas de usuario.
- La consulta de interacciones limita el conjunto de IDs a 100.
- La ruta de salud revela nombres de tablas D1, ya documentado en BB-SEC-009.

## 4. Hallazgos existentes que siguen pendientes de validación/corrección

Esta fase no vuelve a numerar ni duplica los hallazgos ya registrados:

- **BB-SEC-005:** las sesiones Discord no tienen revocación server-side equivalente a la de administración.
- **BB-SEC-006:** hay endpoints que usan `readBody()` sin límite explícito, incluidos endpoints públicos de imagen y operaciones autenticadas.
- **BB-SEC-007:** descarga de imágenes públicas sin rate limit específico.
- **BB-SEC-008:** el RSS se lee completamente antes de verificar el límite de 5 MB.
- **BB-SEC-009:** `/api/health` devuelve nombres de tablas.
- **BB-SEC-010:** no se encontró archivo `_headers` ni CSP en el repositorio; deben verificarse los encabezados efectivos de Pages/Worker.
- **BB-SEC-012:** concurrencia y atomicidad de ciertas operaciones de reportes/tickets requieren pruebas D1.
- **BB-SEC-013:** `server.js` contiene controles más débiles; su exposición depende de que ese servidor legacy siga desplegado o accesible.
- **BB-SEC-015:** paginación pública de YouTube permite continuations de hasta 12.000 caracteres y puede originar solicitudes upstream con tokens distintos.
- **BB-SEC-016/017/018:** límites y riesgos de las operaciones administrativas/D1 ya detallados en el informe 04.
- **BB-SEC-021:** URLs del catálogo externo llegan a atributos `href` del modal de Inicio sin validación de esquema.

No se confirmó explotación de estos puntos en producción.

## 5. Observaciones de alcance y límites

- Los proxies Pages revisados conservan el request entrante y lo reenvían al Worker. La autorización efectiva sigue residiendo en el Worker; no se observó bypass en el proxy.
- `Access-Control-Allow-Origin: *` está presente en respuestas JSON del Worker. Por sí solo no concede a un origen externo el token Bearer guardado en localStorage. Las escrituras de perfil y varias operaciones con cookies comprueban Origin/Sec-Fetch-Site; no se eleva como vulnerabilidad independiente sin una ruta concreta de explotación.
- `/api/setup` usa lectura de cuerpo sin límite, pero requiere `ADMIN_SETUP_KEY` y solo funciona cuando todavía no existe administrador. Se considera hardening pendiente, no una vulnerabilidad pública demostrada.
- Las operaciones autenticadas que aún usan `readBody()` se mantienen dentro del hallazgo general BB-SEC-006; no se fragmenta el mismo problema en múltiples hallazgos.
- El servidor legacy `server.js` no se considera ruta de producción confirmada. Su riesgo depende de comprobar si está desplegado y expuesto.

## 6. Estado de verificación

- Revisión estática de Worker y rutas Pages: realizada.
- Mapa de autorización de rutas admin: revisado.
- Revisión de ownership en perfiles, reportes, tickets y notificaciones: realizada estáticamente.
- Pruebas de requests HTTP: no realizadas.
- Pruebas de sesión/CSRF en navegador: no realizadas.
- Pruebas de concurrencia y transacciones D1: no realizadas.
- Verificación de configuración externa Cloudflare: no realizada.
- Build: no ejecutado.
- Despliegue: no realizado.
- Código funcional modificado: no.
