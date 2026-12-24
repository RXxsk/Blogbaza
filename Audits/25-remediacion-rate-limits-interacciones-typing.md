# Remediación de límites de frecuencia para escrituras repetibles

**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Hallazgo:** BB-SEC-026  
**Estado:** mitigación aplicada en código; validación contra D1 desplegado pendiente.

## Cambios realizados

Archivo: `cloudflare/worker.js`

Se añadió el helper `consumeActionRateLimit()` con persistencia D1. El contador se actualiza mediante una sola sentencia `INSERT ... ON CONFLICT DO UPDATE ... RETURNING`, de forma atómica entre solicitudes concurrentes. La clave primaria mantiene una fila por actor y acción, evitando crear una fila por ventana.

Límites implementados:

| Operación | Clave de actor | Ventana | Límite |
|---|---|---:|---:|
| Alternar corazón de repositorio | Discord ID | 10 minutos | 30 |
| Intentar votar | Discord ID | 10 minutos | 10 |
| Indicador typing de usuario | Discord ID + ticket | 5 minutos | 180 |
| Indicador typing de Admin | usuario Admin + ticket | 5 minutos | 180 |

Al superar el límite, el Worker devuelve HTTP 429 con `Retry-After`. El contador se satura en límite + 1 durante la ventana para que solicitudes adicionales no sigan incrementando el valor.

Se mantienen las validaciones existentes de sesión Discord, origen, propiedad del ticket, estado abierto, unicidad de votos y validación del ID del repositorio.

**Commit:** `343ffde6dd2a992824550fa23a397ee8d9855e2e`.

## Verificación realizada

- Relectura del cambio guardado en GitHub.
- Comprobación estática de las cuatro integraciones, el UPSERT atómico y la cabecera `Retry-After`.
- Análisis sintáctico de `cloudflare/worker.js` mediante compilación de la fuente, sin ejecutar el Worker.
- Prueba local de la sentencia SQL con SQLite: contador 1, 2, 3, 4; saturación en 4 (límite + 1); y reinicio a 1 al cambiar de ventana.

La prueba local confirma la sintaxis y semántica básica de la sentencia en SQLite; no sustituye una prueba contra Cloudflare D1.

## Límites y pendientes

- El control es por actor autenticado, no por IP. Un atacante con varias cuentas aún podría distribuir solicitudes.
- La ruta pública GET de resumen de interacciones (BB-SEC-027) no recibe todavía un límite por IP ni caché.
- Las descargas públicas de imágenes (BB-SEC-007) y paginación de YouTube (BB-SEC-015) siguen requiriendo control de frecuencia y/o reglas de borde.
- No se midió tráfico real para confirmar que los límites no interfieren con el uso normal.
- No se ejecutaron pruebas concurrentes contra D1 ni pruebas E2E.
- No se desplegó a Cloudflare.

BB-SEC-026 queda mitigado en código para las acciones indicadas, pendiente de validación dinámica y revisión de límites por IP.
