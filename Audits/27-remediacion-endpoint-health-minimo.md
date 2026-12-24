# Minimización de información en el endpoint de salud

**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Hallazgo:** BB-SEC-009  
**Estado:** mitigado en código; verificación del endpoint desplegado pendiente.

## Cambio realizado

Archivo: `cloudflare/worker.js`

El endpoint público `GET /api/health` ya no consulta `sqlite_master` ni devuelve el listado de tablas D1. Ahora expone únicamente el estado general de conectividad, el nombre del servicio y una marca temporal.

También se evita afirmar `database: "connected"` si la consulta de comprobación no devuelve `connected === 1`; en ese caso se responde con estado degradado/no disponible.

**Commit:** `fe1b10e1a75e88b23d99eaa51c3e322e7aa9e032`.

## Verificación realizada

- Relectura del Worker actualizado.
- Comprobación estática de que la enumeración de `sqlite_master` fue retirada del endpoint.
- Análisis sintáctico del Worker mediante compilación de la fuente, sin ejecutar el handler.

## Pendiente

No se realizaron solicitudes HTTP al Worker desplegado ni pruebas con D1 real. Debe verificarse en el entorno de pruebas que los monitores existentes solo dependan de los campos conservados. No se desplegó a Cloudflare.
