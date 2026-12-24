# Remediación de sesión administrativa — cookie HttpOnly y protección CSRF

**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Hallazgos:** BB-SEC-028 y BB-SEC-029  
**Estado:** implementado en código; validación de navegador y D1 pendiente.

## Objetivo

Retirar el JWT administrativo del contexto JavaScript y de `localStorage`, manteniendo el panel sobre la arquitectura activa Cloudflare Pages + Pages Functions + Worker API + D1.

## Cambios realizados

### Worker API — `cloudflare/worker.js`

- La autenticación administrativa ahora obtiene el JWT exclusivamente de la cookie `__Host-bb_admin_session`; `requireAdmin()` ya no acepta el encabezado Bearer.
- La cookie se emite con `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, sin atributo `Domain`, y con duración de 12 horas, igual a la expiración del JWT.
- El endpoint `POST /api/login` valida el origen confiable y entrega el JWT mediante `Set-Cookie`; el JSON de respuesta ya no incluye el token.
- Se añadió `GET /api/admin/session` para validar/restaurar el panel sin exponer la credencial al frontend.
- Todas las rutas `/api/admin/*` que no son GET/HEAD validan el origen exacto del sitio o, si no existe `Origin`, `Sec-Fetch-Site: same-origin`.
- `POST /api/admin/logout` valida el origen, revoca en D1 la sesión si todavía es válida y siempre envía una cookie expirada para limpiar el navegador. Esto permite cerrar una cookie ya vencida sin dejar al usuario bloqueado en el panel.
- Se conserva la firma JWT, el rol admin, la expiración y la revocación mediante hash en D1.

### Panel — `public/js/admin.js`

- Todas las peticiones administrativas ahora usan rutas relativas `/api/...`, pasando por la Pages Function del mismo origen.
- Se eliminaron los encabezados Bearer y las lecturas/escrituras de `adminToken`.
- Al cargar el panel se consulta `GET /api/admin/session` y se muestra el dashboard solo si la sesión es válida.
- El login confía en la cookie emitida por el Worker y no procesa ni guarda un token en JavaScript.
- El logout espera la confirmación del servidor antes de cerrar visualmente el panel.
- Se elimina cualquier `adminToken` heredado de `localStorage` al cargar el script.

### Proxy de Pages

La función existente `functions/api/[[path]].js` reenvía la solicitud entrante al Worker y devuelve su respuesta. Se comprobó que el proxy conserva la solicitud original y no requiere un endpoint nuevo para transportar la cookie. La cookie se establece en la respuesta del mismo origen Pages, no en el dominio `workers.dev`.

## Compatibilidad e impacto

- Las sesiones antiguas que solo existían como Bearer/localStorage dejan de autorizar rutas administrativas. El administrador tendrá que iniciar sesión de nuevo una vez que los cambios estén desplegados.
- No se modificó el HTML ni el CSS del panel.
- El origen administrativo confiable configurado actualmente es `https://v2betabaza.pages.dev`, coherente con `BLOGBAZA_ORIGIN`. Si se cambia el dominio de Pages o se añade un dominio personalizado, habrá que actualizar y probar esa allowlist antes de usarlo.
- La cookie `__Host-` requiere HTTPS, `Path=/` y ausencia de `Domain`; los atributos implementados cumplen esos requisitos.

## Commits

- `dbeab2244e37ead44710c18f78c990950fc2c4d2` — cookie HttpOnly, sesión y guardia CSRF en Worker.
- `9053151e71737869273f92e71e64a219a3336f7f` — migración del panel a sesión same-origin.
- `6fe11aa5b222274340387e5951653dbd52d70b5b` — limpieza de JWT heredado en localStorage.

## Verificación realizada

- Relectura de los archivos actualizados desde GitHub en `version2`.
- Comprobación estática: el verificador JWT ya no lee `Authorization`; `requireAdmin()` lee la cookie; el login no incluye token en JSON; el panel no conserva referencias Bearer ni lee/escribe `adminToken`; existe la ruta de sesión; logout limpia la cookie; y las mutaciones administrativas validan el origen.
- Análisis sintáctico de `public/js/admin.js` y `cloudflare/worker.js` mediante compilación de sus fuentes en el motor JavaScript, sin ejecutar el código.

## Verificación pendiente y riesgo residual

No se han ejecutado build, pruebas automatizadas del proyecto, navegador/E2E, pruebas HTTP reales ni consultas contra D1. Antes de marcar BB-SEC-028/029 como cerrados, probar:

1. Login correcto: respuesta `Set-Cookie` con atributos requeridos y ausencia de JWT en JSON.
2. Login desde un origen distinto: rechazo 403.
3. Restauración de sesión válida, expirada y revocada.
4. Acceso a cada grupo de rutas administrativas con cookie válida y ausente.
5. POST/PUT/PATCH/DELETE con origen válido, origen externo y sin `Origin`.
6. Logout válido, expirado, revocado y con D1 no disponible.
7. Persistencia de cookie y forwarding de `Cookie`/ `Set-Cookie` a través de Pages Functions en el entorno desplegado.

No se desplegó a Cloudflare. BB-SEC-028 queda mitigado en código y BB-SEC-029 queda reforzado con revocación/limpieza de cookie; ambos siguen pendientes de validación dinámica.


## Ajuste adicional de concurrencia del frontend

Se añadió una versión de estado para impedir que una respuesta tardía de la comprobación inicial de sesión oculte el panel después de un login correcto o de un logout iniciado por el usuario.

- `19b401e98063057d95c39b87cfbf40b2eb38bc40` — protección frente a carreras entre restauración de sesión y login/logout.
