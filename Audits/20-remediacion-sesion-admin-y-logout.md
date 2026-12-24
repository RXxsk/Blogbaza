# Remediación de sesión administrativa — logout seguro

**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Hallazgo:** BB-SEC-029  
**Estado:** cambio aplicado; validación dinámica pendiente.

## Cambio realizado

Archivo: `public/js/admin.js`

La función `handleLogout()` ahora:

1. Espera la respuesta de `POST /api/admin/logout`.
2. Comprueba `response.ok`.
3. Comprueba que el cuerpo JSON incluya `success: true`.
4. Si el servidor responde con error, JSON inválido o falla la red, conserva el token local y mantiene el panel abierto; muestra un mensaje explícito para no aparentar una revocación que no ocurrió.
5. Solo elimina `adminToken` y cambia a la pantalla de login después de confirmar la revocación server-side.

**Commit:** `969840ec229049e186912432eadd7697daa1d418`

## Riesgo residual

- El token continúa almacenado en `localStorage` (BB-SEC-028). Este cambio no resuelve la exposición a JavaScript/XSS.
- Si D1 no está disponible, el logout falla de forma visible y no borra la credencial. El usuario debe reintentar cuando el backend esté disponible.
- No se cambió el contrato del endpoint ni el mecanismo de autenticación.

## Verificación pendiente

No se han ejecutado pruebas de navegador ni pruebas integradas con D1. Deben probarse, como mínimo:
- Respuesta 200 con `success: true`.
- Respuesta 401/403.
- Respuesta 500.
- JSON inválido o vacío.
- Error de red / timeout.
- Confirmar que el token se elimina únicamente en el caso exitoso.

No se desplegó a Cloudflare. BB-SEC-029 queda mitigado en código, pendiente de validación dinámica.


## Actualización posterior — informe 22

La implementación descrita en este informe fue sustituida por la migración completa a cookie `HttpOnly` documentada en [22-remediacion-sesion-admin-cookie-httponly-csrf.md](./22-remediacion-sesion-admin-cookie-httponly-csrf.md). El panel ya no conserva el JWT en `localStorage`; el logout revoca la sesión válida en D1 y limpia la cookie. La validación dinámica continúa pendiente.
