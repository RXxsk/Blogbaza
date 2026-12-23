# Auditoría de autenticación, sesiones y perfiles

**Proyecto:** Blogbaza  
**Rama:** `version2`  
**Commit de referencia:** `fdd69a63f4c91a55daa68d98fdad7e67e0528b67`  
**Fecha:** 23 de diciembre de 2026  
**Tipo:** inspección estática

## 1. Flujo OAuth de Discord

### Controles que funcionan como defensa

En `cloudflare/worker.js`:

- `/api/auth/discord/start` genera un valor `state` aleatorio de 32 bytes y lo envía tanto a Discord como a una cookie temporal.
- `/api/auth/discord/callback` compara el parámetro recibido con la cookie antes de intercambiar el código OAuth.
- La cookie temporal usa `HttpOnly`, `Secure`, `SameSite=Lax`, ruta limitada a `/api/auth/discord` y una vida de 10 minutos.
- La cookie de sesión usa `HttpOnly`, `Secure`, `SameSite=Lax` y ruta raíz.
- El callback consulta la identidad a Discord y valida que el ID tenga formato numérico de 17 a 20 dígitos.
- La sesión se firma en el servidor con HMAC y se valida el proveedor `discord` y la expiración.

**Conclusión:** no se observó una omisión evidente de la comprobación de `state` en el flujo revisado. No se hicieron pruebas dinámicas del callback.

## 2. Hallazgo BB-SEC-005 — Falta de revocación server-side para sesiones Discord

**Prioridad:** Media

La función `createDiscordSession` emite una sesión con expiración de 30 días. `verifyDiscordSession` verifica firma, proveedor, sujeto y expiración, pero no consulta una tabla de sesiones revocadas.

La ruta `/api/auth/discord/logout` limpia la cookie del cliente. Eso cierra la sesión en ese navegador, pero un token copiado previamente podría continuar siendo válido hasta expirar.

**Corrección futura sugerida:** introducir un identificador de sesión o hash del token en un registro server-side, comprobarlo al autenticar y revocarlo al cerrar sesión. Evaluar el coste D1 y la estrategia de limpieza. No cambiar el formato de cookie ni el flujo OAuth hasta revisar compatibilidad con el frontend.

## 3. Protección CSRF de las operaciones de perfil

La función `isTrustedProfileWrite` compara el encabezado `Origin` con el origen oficial de Pages. Si no hay `Origin`, exige `Sec-Fetch-Site: same-origin`.

Las rutas de habilitar, actualizar, eliminar perfil, borrar estado y cerrar sesión aplican esta comprobación además de validar la sesión Discord.

**Conclusión:** se observó una defensa de origen para las escrituras principales. No se debe retirar durante las correcciones.

Las rutas públicas de consentimiento/descarga de imagen no son operaciones autenticadas de escritura de perfil; su problema principal es el diseño del control de contenido +18 y el abuso de recursos, no un bypass CSRF demostrado.

## 4. Aislamiento de datos e IDOR

Se observaron consultas vinculadas al sujeto de sesión:

- El perfil privado propio se consulta usando `session.sub`.
- La edición y eliminación de perfil usan el Discord ID de la sesión, no un ID enviado por el cliente.
- La consulta de un reporte exige simultáneamente el ID del reporte y el Discord ID propietario.
- La consulta de tickets exige el ID del ticket y el Discord ID propietario.
- Las acciones de notificación también filtran por Discord ID.

**Conclusión:** en los fragmentos revisados no se encontró un IDOR directo en esos flujos. Esta conclusión no sustituye pruebas de autorización dinámicas sobre todos los endpoints.

## 5. Privacidad de campos públicos

La ruta pública de perfil comprueba que el perfil no esté marcado como privado. También omite o vacía campos configurados como privados, entre ellos biografía, estado, redes sociales, avatar y banner.

Se observó una excepción de diseño en contenido +18:

- El avatar adulto se entrega como URL vacía en la respuesta pública.
- El banner adulto no privado puede incluir su URL en `bannerPreviewUrl` antes de aceptar la advertencia.
- El cliente aplica desenfoque CSS, que no impide inspeccionar la respuesta o recuperar la URL.

**Hallazgo:** BB-SEC-004. No es una fuga de perfiles privados; es una advertencia que no funciona como control de acceso al recurso.

## 6. Límites de petición y disponibilidad

`readBodyLimited` ya se usa en algunas rutas sensibles, como login administrativo, reportes y mensajes de tickets. Sin embargo, siguen existiendo rutas que llaman a `readBody` sin límite:

- PUT `/api/auth/profile`;
- POST público `/api/profiles/:username/banner`;
- POST público `/api/profiles/:username/image-download`;
- POST de interacciones de repositorio.

El endpoint de descarga limita la respuesta de imagen a 15 MB y sigue redirecciones de forma manual con un máximo de cuatro saltos. Esos límites son positivos, pero no sustituyen un límite del cuerpo entrante ni un rate limit.

**Hallazgos relacionados:** BB-SEC-006 y BB-SEC-007.

## 7. Validación de URLs de perfil

La función `validateProfileImageUrl` exige HTTPS, rechaza credenciales embebidas, hosts locales, direcciones IPv4 literales, hosts con dos puntos y puertos distintos del 443. Las URLs sociales se limitan a una lista de dominios oficiales y HTTPS.

**Conclusión:** hay controles explícitos que deben preservarse. La revisión estática no ha demostrado SSRF. Para descartar riesgos residuales harían falta pruebas controladas de resolución DNS, redirecciones y comportamiento de red en Cloudflare Workers; no deben probarse destinos internos reales.

## 8. Recomendaciones de verificación dinámica

Antes de cerrar los hallazgos de esta área:

1. probar cierre de sesión y revocación de un token Discord previamente emitido;
2. verificar que una sesión expirada o revocada no accede a rutas protegidas;
3. probar solicitudes cross-origin a operaciones de escritura y confirmar rechazo;
4. probar aislamiento entre dos cuentas Discord con perfiles, reportes y tickets;
5. enviar cuerpos mayores que el límite previsto una vez implementado y verificar 413;
6. verificar que perfiles privados y campos privados nunca devuelvan URLs;
7. comprobar que el contenido +18 no se carga antes de la acción de consentimiento si esa es la política elegida.

No se realizaron estas pruebas en esta auditoría.

## 9. Resultado

- OAuth/state/cookies: controles positivos observados.
- Revocación Discord: pendiente.
- CSRF en escrituras principales: controles positivos observados.
- IDOR en rutas examinadas: no observado estáticamente.
- Contenido +18: hallazgo pendiente.
- Límites de cuerpo y rate limit: pendientes.
- Código de aplicación modificado: no.
- Build, pruebas D1, navegador y despliegue: no realizados.
