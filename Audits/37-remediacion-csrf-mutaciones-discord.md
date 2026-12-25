# Auditoría 37 — Endurecimiento CSRF en mutaciones con sesión Discord

**Proyecto:** Blogbaza  
**Rama:** `version2`  
**Fecha:** 25 de diciembre de 2026  
**Archivo principal:** `cloudflare/worker.js`  
**Tipo:** revisión estática y remediación preventiva de validación de origen.

## 1. Resumen

La auditoría de rutas encontró que varias mutaciones autenticadas con cookie Discord solo rechazaban un encabezado `Origin` incorrecto cuando este estaba presente. Si faltaba, no exigían `Sec-Fetch-Site: same-origin`. Esto era inconsistente con `isTrustedProfileWrite()`, que ya aplicaba esa política estricta a las mutaciones de perfil.

Se unificó el control en cinco grupos de rutas mediante `isTrustedProfileWrite(request)`. No se afirma que hubiera una explotación CSRF reproducida: el cambio cierra una brecha de endurecimiento y hace consistente la política de origen.

## 2. Rutas modificadas

| Método y ruta | Sesión | Control anterior | Control actual |
|---|---|---|---|
| POST `/api/repos/reports` | Discord | Rechazaba Origin ajeno; aceptaba ausencia | Origin exacto o Fetch Metadata same-origin |
| POST `/api/notifications/:id/(ack|read)` | Discord | Sin comprobación de origen | Origin exacto o Fetch Metadata same-origin |
| POST `/api/tickets/:id/typing` | Discord + propiedad del ticket | Rechazaba Origin ajeno; aceptaba ausencia | Origin exacto o Fetch Metadata same-origin |
| POST `/api/tickets/:id/messages` | Discord + propiedad del ticket | Rechazaba Origin ajeno; aceptaba ausencia | Origin exacto o Fetch Metadata same-origin |
| POST `/api/repos/interactions/heart` y `vote` | Discord | Rechazaba Origin ajeno; aceptaba ausencia | Origin exacto o Fetch Metadata same-origin |

La función central permite la solicitud cuando `Origin` coincide exactamente con `https://v2betabaza.pages.dev`. Si `Origin` no existe, exige `Sec-Fetch-Site: same-origin`; si faltan ambos o el origen no coincide, devuelve 403 antes de ejecutar la mutación.

Las rutas de habilitación, edición y eliminación de perfil, borrado de estado y logout Discord ya utilizaban esta función y no necesitaron cambios. Las rutas administrativas conservan su control separado mediante `isTrustedAdminWrite()` y `requireAdmin()`.

## 3. Evaluación de impacto

- El cambio no modifica cookies ni relaja `SameSite=Lax`, `HttpOnly` o `Secure`.
- No cambia la autorización ni el filtrado por propietario de tickets/reportes/notificaciones.
- No cambia límites de frecuencia, validación de cuerpos ni consultas D1.
- No se modifica el manejo global de `OPTIONS`.
- La ausencia de `Origin` ya no basta para que una mutación autenticada continúe: debe existir Fetch Metadata same-origin.

## 4. Verificación

- Revisión estática de las cinco rutas y de la función central: realizada.
- Confirmación estática de los cinco puntos de entrada modificados: realizada.
- Análisis sintáctico del Worker completo mediante el motor JavaScript: correcto.
- Pruebas HTTP con Origin correcto, Origin ajeno, Origin ausente + Fetch Metadata same-origin y ausencia de ambos: pendientes.
- Pruebas reales desde navegador y D1: pendientes.
- Build y E2E: pendientes.
- Despliegue: no realizado.

## 5. Estado

**BB-SEC-032: mitigado en código; validación dinámica pendiente.**

El cambio está en la rama de trabajo `version2`. No se ha desplegado y no debe considerarse cerrado hasta probar los cuatro escenarios de encabezados y confirmar que el frontend legítimo sigue funcionando.
