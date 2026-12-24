# Remediación BB-SEC-018 — atomicidad al renombrar taxonomía

**Rama:** `version2`  
**Archivo principal:** `cloudflare/worker.js`  
**Fecha:** 24 de diciembre de 2026  
**Tipo:** integridad y consistencia transaccional D1.

## Hallazgo

El endpoint `PUT /api/admin/taxonomy/:id` actualizaba primero la fila de `content_taxonomy` y después modificaba uno por uno los payloads de contenido asociados. Un fallo intermedio podía dejar el nombre/slug de taxonomía actualizado mientras parte de los contenidos conservaba la categoría anterior. Además, cada registro afectado generaba un round trip independiente a D1.

## Cambio aplicado

- Se conserva la lectura y normalización de los payloads existentes para identificar los IDs relacionados con el slug anterior.
- La actualización de la fila de taxonomía y la actualización de los contenidos se preparan como sentencias vinculadas.
- Ambas operaciones se ejecutan en una única llamada `env.DB.batch(statements)`, que D1 ejecuta dentro de una transacción; si falla una sentencia, se revierte el batch completo.
- La actualización de contenidos usa SQLite JSON1 `json_set` sobre el payload que existe en el momento de la escritura. Solo cambia `categoria`, `category` y `categorySlug`, preservando el resto de campos y evitando reserializar una copia posiblemente obsoleta.
- La sentencia de contenido comprueba además que la fila de taxonomía ya refleje el mismo ID, slug y nombre dentro de la transacción; si la fila desapareció o cambió por una operación concurrente, no aplica el cambio de payload.
- Se mantiene el soporte para tipos históricos `resource`, `repos` y `repo`.
- Los payloads JSON que no sean objetos o no puedan analizarse no se incorporan a la lista de actualización.

## Límites y consideraciones

- La búsqueda previa sigue leyendo los payloads de esos tipos para conservar exactamente la normalización de slug que ya utilizaba el sistema.
- La actualización final es una sola sentencia SQL con `json_each(?)` para pasar la lista de IDs sin superar el límite de parámetros SQL por registro.
- El rendimiento con un catálogo grande debe medirse en D1 real; el límite de ejecución de la consulta y los datos reales no se han probado.
- La atomicidad protege las escrituras agrupadas, pero no sustituye una prueba de concurrencia con dos renombrados simultáneos.

## Verificaciones

- Revisión estática de la ruta, preservación de aliases históricos y estructura de payload.
- Sintaxis del Worker comprobada después del cambio.
- Simulación local con SQLite/JSON1: renombrado correcto, preservación de campos ajenos a la categoría y exclusión de tipos no relacionados.
- Simulación local de fallo: un trigger abortó la actualización de contenido y el rollback restauró tanto la fila de taxonomía como el payload original.
- Pendiente: repetir las pruebas con Cloudflare D1 real, validar renombrado sin coincidencias, duplicidad de slug y dos solicitudes concurrentes.
- No se ejecutaron build, HTTP, E2E ni despliegue.

## Estado

BB-SEC-018 queda **mitigado en código, pendiente de validación dinámica**. No se declara cerrado hasta verificar rollback y concurrencia en Cloudflare D1.
