# Auditoría 12 — métodos HTTP, CSRF, cookies y flujo OAuth

**Rama:** `version2`  
**Archivos revisados:** `cloudflare/worker.js`, Pages Functions de API/auth/repos interactions y consumidores frontend relacionados.  
**Fecha:** 23 de diciembre de 2026  
**Tipo:** inspección estática de autenticación, protección CSRF y exposición HTTP.

## 1. Resumen ejecutivo

No se identificó una vulnerabilidad CSRF confirmada ni un bypass de OAuth en el código revisado. Las escrituras de perfil requieren sesión Discord y una comprobación estricta del origen; el logout también comprueba el origen. El flujo OAuth usa un valor `state` aleatorio de 256 bits, lo almacena en cookie temporal y compara el valor de vuelta en el callback antes de intercambiar el código.

Se identificó una diferencia de endurecimiento en las interacciones de Repos: los endpoints `heart` y `vote` rechazan un encabezado `Origin` incorrecto, pero permiten continuar cuando el encabezado no está presente. Las cookies de sesión usan `SameSite=Lax` y los navegadores modernos envían normalmente `Origin` en POST, por lo que no se ha demostrado una explotación CSRF. Se recomienda exigir origen exacto o, si falta, validar `Sec-Fetch-Site: same-origin`.

## 2. OAuth de Discord

### Controles positivos

- `/api/auth/discord/start` genera 32 bytes aleatorios mediante `crypto.getRandomValues`.
- El estado se envía a Discord y se guarda en cookie temporal `bb_discord_oauth_state`.
- La cookie tiene `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/api/auth/discord` y expiración de 10 minutos.
- `/api/auth/discord/callback` exige que el parámetro `state` coincida con la cookie antes de intercambiar el código.
- El `redirect_uri` está fijado en el código y se usa tanto en autorización como en intercambio.
- El token de acceso se intercambia desde el Worker y la identidad se obtiene mediante `/api/users/@me` de Discord.
- Se valida que el ID de Discord tenga formato numérico esperado y que exista nombre de usuario.
- La cookie de sesión es `HttpOnly`, `Secure`, `SameSite=Lax`, host-only y con expiración de 30 días.
- Los proxies Pages preservan `Location` y `Set-Cookie` y fuerzan redirección manual para no perder la cookie en el salto OAuth.

### Límites

- No se observó PKCE. Para un cliente confidencial que realiza el intercambio en el Worker y conserva el secreto en servidor, esto no se clasifica por sí solo como vulnerabilidad.
- No se verificó la configuración de la aplicación OAuth en el panel de Discord ni que el redirect URI registrado coincida en producción; solo se inspeccionó el valor del código.
- No se realizaron pruebas reales del callback, repetición de estado, expiración de cookie ni intercambio de códigos.

## 3. Cookies y protección CSRF

### Escrituras de perfil

Las rutas de habilitar, editar y eliminar perfil, eliminar estado y cerrar sesión validan la sesión Discord y llaman a `isTrustedProfileWrite()`. La función acepta únicamente el origen fijo `https://v2betabaza.pages.dev`; si `Origin` no existe, exige `Sec-Fetch-Site: same-origin`.

**Resultado:** control de origen explícito presente en las mutaciones de perfil y logout revisadas.

### Interacciones de Repos

Los endpoints de interacciones `heart` y `vote`, reportes, acciones de notificación y mutaciones de typing/mensajes de tickets tenían controles de origen inconsistentes: algunos rechazaban un `Origin` ajeno, pero permitían continuar si faltaba, y otros no comprobaban origen. No se reprodujo una explotación CSRF.

**Remediación aplicada:** todos esos grupos ahora llaman a `isTrustedProfileWrite()`. Se acepta únicamente el origen oficial exacto o, cuando `Origin` no está presente, `Sec-Fetch-Site: same-origin`. La ausencia de ambos encabezados se rechaza con 403. La implementación está archivada en [37-remediacion-csrf-mutaciones-discord.md](./37-remediacion-csrf-mutaciones-discord.md).

**Estado:** BB-SEC-032 mitigado en código; faltan pruebas HTTP y navegador con Origin correcto/ajeno/ausente y Fetch Metadata correcto/ausente.

### Atributos de cookies

La función central `authCookie()` agrega `HttpOnly`, `Secure` y `SameSite=Lax`. La cookie de sesión no define `Domain`, por lo que permanece host-only. La cookie OAuth restringe además su `Path`.

No se detectó una cookie de sesión accesible desde JavaScript ni una configuración de `SameSite=None` en las cookies revisadas.

## 4. Métodos HTTP y rutas

- Las rutas de lectura principales se implementan bajo `GET`.
- Las operaciones de creación/actualización/eliminación revisadas usan `POST`, `PUT`, `PATCH` o `DELETE` de forma explícita.
- Las rutas administrativas se procesan dentro del bloque `/api/admin/`, que ejecuta `requireAdmin()` antes de operar.
- Los métodos no contemplados no entran en los bloques de mutación y terminan en respuesta de ruta no encontrada.
- El manejo de `OPTIONS` es global y responde 204 con los encabezados CORS. No se observó que un preflight ejecute las operaciones de negocio.
- Los proxies Pages reenvían método, encabezados, cuerpo y query string al Worker; no convierten métodos de lectura en métodos de escritura ni agregan identidad administrativa.

## 5. CORS

El Worker declara `Access-Control-Allow-Origin: *`, métodos HTTP comunes y encabezados permitidos. No declara `Access-Control-Allow-Credentials: true`.

Esto no permite que un sitio arbitrario lea respuestas autenticadas mediante una solicitud CORS con credenciales de navegador. No obstante, CORS no sustituye una defensa CSRF: los endpoints que usan cookies deben seguir validando el origen de las mutaciones. La diferencia detectada en interacciones de Repos se documenta en la sección 3.

No se probaron encabezados de respuesta reales desde navegadores ni escenarios de subdominios cross-site.

## 6. Matriz resumida

| Flujo | Sesión/autorización | Protección de origen | Resultado estático |
|---|---|---|---|
| OAuth start/callback | Estado OAuth + secreto servidor | Cookie state y comparación de estado | Controles presentes |
| Perfil enable/update/delete | Sesión Discord | Origen exacto o Fetch Metadata | Control presente |
| Perfil status delete | Sesión Discord | Origen exacto o Fetch Metadata | Control presente |
| Discord logout | Sesión Discord no requerida para borrar cookie | Origen exacto o Fetch Metadata | Control presente |
| Repos heart/vote | Sesión Discord | Origen exacto o Fetch Metadata same-origin | Mitigado en código; pruebas pendientes |
| Reportes, notificaciones y tickets mutables | Sesión Discord + ownership donde aplica | Origen exacto o Fetch Metadata same-origin | Mitigado en código; pruebas pendientes |
| Admin API | Bearer JWT con rol admin y revocación | Token no se envía automáticamente como cookie | Control presente |
| Pages API proxies | Reenvío transparente | No añade autorización propia | Depende del Worker |

## 7. Recomendaciones

1. Ejecutar pruebas HTTP/browser de la validación unificada de origen en todas las mutaciones autenticadas por cookie.
2. Mantener `SameSite=Lax`, `HttpOnly` y `Secure`; no relajar atributos para resolver problemas de integración.
3. Confirmar en el Dashboard de Discord el redirect URI exacto y los secretos configurados, sin compartirlos en repositorio.
4. Añadir pruebas automatizadas de estado OAuth inválido/ausente, cookie expirada, Origin ajeno y ausencia simultánea de Origin/Sec-Fetch-Site.
5. Añadir pruebas HTTP de métodos inesperados y de preflight para rutas autenticadas.

## 8. Estado de ejecución

- Inspección estática: realizada.
- Pruebas CSRF desde navegador: no realizadas.
- Pruebas OAuth con Discord: no realizadas.
- Revisión de configuración privada de Discord/Cloudflare: no realizada.
- Pruebas D1, build y E2E: no realizadas.
- Código funcional modificado: sí; cinco grupos de rutas usan ahora `isTrustedProfileWrite()`.
- Despliegue: no realizado.
