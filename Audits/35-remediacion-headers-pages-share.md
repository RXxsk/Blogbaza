# Remediación de encabezados en páginas dinámicas de compartir

**Hallazgo relacionado:** BB-SEC-010  
**Rama:** `version2`  
**Fecha:** 24 de diciembre de 2026

## Hallazgo

Las Pages Functions `functions/share/news.js` y `functions/share/repos/[slug].js` construyen HTML dinámico y respuestas de error directamente. A diferencia de los proxies que conservan los encabezados del Worker, estas respuestas no heredan automáticamente los encabezados del Worker API. No había garantía en el código de que sus respuestas incluyeran HSTS y el conjunto base de encabezados.

## Cambio aplicado

Se definió un conjunto común de encabezados en cada función y se aplicó a todas sus respuestas explícitas (éxito, identificador inválido y recurso no encontrado):

- `Strict-Transport-Security: max-age=31536000`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `X-Frame-Options: SAMEORIGIN`

No se añadió `includeSubDomains` ni `preload`. No se cambió el HTML, el contenido de Open Graph, la lógica de consulta ni la navegación.

## Verificación

- [x] Revisadas todas las respuestas explícitas de ambas funciones y añadidos los encabezados comunes.
- [ ] Comprobación de sintaxis con Node.
- [ ] Prueba HTTP real de respuestas 200, 400 y 404 en Pages.
- [ ] Confirmar encabezados recibidos desde el dominio público después del despliegue.

**Estado:** mitigación en código; no desplegado y no validado por HTTP real. CSP continúa pendiente por inventario incompleto de recursos inline y externos.
