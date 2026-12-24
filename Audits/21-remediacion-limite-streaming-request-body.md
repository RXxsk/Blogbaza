# Remediación de límites de cuerpos HTTP — lectura streaming

**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Hallazgo:** BB-SEC-023  
**Estado:** cambio aplicado; validación dinámica pendiente.

## Cambio realizado

Archivo: `cloudflare/worker.js`

Se reescribió `readBodyLimited(request, maxBytes)` para aplicar el máximo durante la lectura del stream:

- Comprueba el valor de `maxBytes` y rechaza límites inválidos.
- Usa `Content-Length` como rechazo temprano cuando el encabezado declara un tamaño superior al máximo.
- Lee `request.body` mediante `getReader()` y suma el tamaño real de cada chunk.
- Si se supera el máximo, cancela el reader y devuelve el marcador `{ __tooLarge: true }` que ya reconocen las rutas.
- Decodifica el texto al vuelo y analiza JSON solo después de completar una lectura dentro del límite.
- Libera el reader en `finally` y maneja errores de lectura/JSON sin dejar el stream bloqueado.

**Commit:** `5ebd485ca8f282b3831006474f3548b6670ba518`

## Alcance

Se confirmó que la función se utiliza con límites de 1 KB, 2 KB, 4 KB y 8 KB en rutas de tickets, mensajes, reportes, avisos y operaciones administrativas. Los llamadores conservan su manejo actual de HTTP 413.

## Riesgo residual

- Este cambio corrige la materialización previa al límite en los usos de `readBodyLimited()`; no corrige las rutas que todavía llaman a `readBody()` sin límite.
- No se modificó el contrato JSON de los endpoints.
- La función acumula texto solo después de comprobar el máximo de bytes por chunk, por lo que el tamaño retenido queda acotado por el límite configurado, más el coste interno normal del decoder/string.
- No se ha ejecutado una prueba real de streams fragmentados, cuerpos sin `Content-Length`, JSON inválido o cancelación del stream.

## Verificación pendiente

- Probar cuerpo de tamaño exacto al límite.
- Probar cuerpo un byte por encima del límite, con y sin `Content-Length`.
- Probar chunks fragmentados y caracteres UTF-8 partidos entre chunks.
- Probar JSON válido, inválido y cuerpo vacío.
- Probar que las rutas respondan 413 en exceso y mantengan sus respuestas previas para JSON válido.
- Ejecutar build y pruebas integradas del Worker.

No se desplegó a Cloudflare. BB-SEC-023 queda mitigado en código, pendiente de validación dinámica.
