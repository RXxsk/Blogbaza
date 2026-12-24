# Remediación de operaciones compuestas de tickets y reportes

**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Hallazgos:** BB-SEC-012 (parte de ciclo de vida de tickets/reportes)  
**Estado:** cambios aplicados en código; pruebas de concurrencia y D1 pendientes.

## Cambios realizados

Archivo: `cloudflare/worker.js`

### Apertura de ticket desde un reporte

- La inserción de `report_tickets` y el primer mensaje administrativo ahora se ejecutan en un solo `env.DB.batch([...])`.
- Si dos solicitudes intentan abrir un ticket simultáneamente, la restricción única existente por `report_id` sigue siendo la defensa final.
- Si el batch falla y ya existe un ticket para el reporte, la ruta devuelve HTTP 409 con el ID/estado del ticket existente, en lugar de propagar el conflicto como error interno.
- La notificación al usuario se mantiene después de confirmar el batch. Si la notificación falla, el ticket y su mensaje inicial permanecen guardados; no se afirma atomicidad con el sistema de notificaciones.

### Eliminación de reporte y ticket asociado

- La limpieza de mensajes, notificaciones, typing, ticket y reporte se agrupa ahora en un único `env.DB.batch([...])`.
- La respuesta de eliminación se determina por el resultado de la última sentencia (borrado del reporte).
- Se elimina la ventana anterior en la que el ticket podía borrarse y la eliminación del reporte fallar por separado.

**Commit:** `895e197ae9e049925114392481373e2e3e8a5cd8`.

## Verificación realizada

- Relectura del Worker actualizado.
- Comprobación estática de que creación de ticket+mensaje y eliminación de relaciones+reporte usan batch.
- Análisis sintáctico del Worker mediante compilación de la fuente.

## Pendiente

- Probar con D1 real que `batch` revierte todas las sentencias si una de ellas falla.
- Probar dos aperturas simultáneas para un mismo reporte y verificar que solo se crea un ticket.
- Simular error de notificación posterior a la apertura y confirmar el comportamiento esperado.
- Probar borrado de reportes con y sin ticket y revisar que se limpien las filas dependientes.
- Otras operaciones compuestas (purgas grandes, renombrado de taxonomía y sincronización) siguen requiriendo revisión independiente.

No se desplegó a Cloudflare.
