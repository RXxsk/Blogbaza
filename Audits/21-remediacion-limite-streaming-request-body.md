# Remediación de límites de cuerpos HTTP — lectura streaming

**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Hallazgos:** BB-SEC-023 y mitigación parcial de BB-SEC-024  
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

**Commits:**
- `5ebd485ca8f282b3831006474f3548b6670ba518` — lectura streaming de cuerpos entrantes.
- `54d28502a5fb72c4afdcd0cf766bc7c26525c2fc` — límites streaming para HTML/CSS/RSS, feeds y catálogos upstream.
- `b3af495ab581e6a2f310fa75433cecb458e286d6` — límites para JSON de X y paginación YouTube.
- `91abe6318750abbf05ce51a5754da48cbd19e666` — límite para la respuesta JSON multimedia restante de X.
- `bf00befa824994f3d0f3229790720abb7855e86a` — cancelación segura al detectar exceso, incluso si falla la operación de cancelación del stream.
- `99df955b03e59e0f7a9ba1db04a7d40ec0573c43` — límite streaming genérico de 1 MiB para las rutas restantes que usan `readBody()`.

## Respuestas upstream — mitigación parcial de BB-SEC-024

En el mismo archivo se añadieron `readResponseBytesLimited()`, `readResponseTextLimited()` y `readResponseJsonLimited()`. Estas funciones inspeccionan el tamaño declarado y leen los chunks del stream, cancelando al superar el máximo antes de acumular una respuesta completa.

Se aplicaron límites en:
- HTML de extracción de imágenes y página de canal YouTube.
- CSS externo utilizado por el extractor de imágenes.
- RSS/Atom en bytes.
- Respuestas HTML/JSON de proveedores de feeds X.
- Catálogos JSON externos de emuladores/taxonomía.
- JSON de publicaciones multimedia de X y paginación YouTube.

Los límites configurados varían entre 700 KiB, 2 MiB y 5 MiB según el flujo. Las respuestas de APIs propias de Cloudflare y los intercambios OAuth no se modificaron en esta tanda.

## Alcance

Se confirmó que la función se utiliza con límites de 1 KB, 2 KB, 4 KB y 8 KB en rutas de tickets, mensajes, reportes, avisos y operaciones administrativas. Los llamadores conservan su manejo actual de HTTP 413. La función genérica `readBody()` ahora delega en la lectura streaming con máximo de 1 MiB; ante exceso devuelve `null` para mantener la compatibilidad de los llamadores existentes.

## Riesgo residual

- Los flujos que usan `readBodyLimited()` conservan sus límites específicos. Las rutas restantes que usan `readBody()` ahora tienen un límite genérico de 1 MiB.
- No se modificó el contrato JSON de los endpoints.
- La función acumula texto solo después de comprobar el máximo de bytes por chunk, por lo que el tamaño retenido queda acotado por el límite configurado, más el coste interno normal del decoder/string.
- No se ha ejecutado una prueba real de streams fragmentados, cuerpos sin `Content-Length`, JSON inválido, cancelación del stream ni respuestas upstream que excedan cada límite.

## Verificación pendiente

- Probar cuerpo de tamaño exacto al límite.
- Probar cuerpo un byte por encima del límite, con y sin `Content-Length`.
- Probar chunks fragmentados y caracteres UTF-8 partidos entre chunks.
- Probar JSON válido, inválido y cuerpo vacío.
- Probar que las rutas respondan 413 en exceso y mantengan sus respuestas previas para JSON válido.
- Ejecutar build y pruebas integradas del Worker.

No se desplegó a Cloudflare. BB-SEC-023 queda mitigado en código, pendiente de validación dinámica. Los usos genéricos de `readBody()` también quedan acotados a 1 MiB como mitigación de BB-SEC-006/016, aunque no todos responden explícitamente HTTP 413. BB-SEC-024 recibe una mitigación parcial: los flujos upstream indicados ya tienen límites de lectura, pero debe continuarse la revisión de todos los proveedores y respuestas externas.
