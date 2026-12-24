# Remediación de atomicidad en contenido destacado

**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Hallazgo:** BB-SEC-017  
**Estado:** cambio aplicado en código y lógica SQL probada localmente; validación D1 pendiente.

## Problema

La ruta `PUT /api/admin/set-featured/:type/:id` leía todas las filas y luego actualizaba una por una. Dos peticiones simultáneas o un fallo intermedio podían dejar más de un elemento destacado o una actualización parcial.

## Cambio realizado

Archivo: `cloudflare/worker.js`

Se sustituyó el bucle de lecturas/escrituras por una única sentencia SQL `UPDATE`:

- actualiza el elemento seleccionado y desmarca cualquier otro elemento destacado del mismo tipo;
- calcula el cambio de estado usando el valor actual dentro de la propia sentencia, evitando que dos toggles concurrentes basados en una lectura previa se conviertan ambos en “true”;
- conserva el resto de campos JSON mediante `json_set`;
- escribe booleanos JSON reales (`true`/`false`), no cadenas ni números;
- limita la operación al tipo de contenido y comprueba la existencia del ID en la misma sentencia;
- vuelve a leer el payload seleccionado para devolver el estado final.

**Commit:** `5503602513168d4c0e1b42b2e2d9604ff9471253`.

## Verificación realizada

- Relectura del código desde GitHub.
- Análisis sintáctico del Worker mediante compilación de la fuente.
- Prueba local de la sentencia equivalente con SQLite/JSON1: al seleccionar un elemento se marca y desmarca el anterior; seleccionar dos veces el mismo elemento lo vuelve a desmarcar; el estado se mantiene como booleano JSON.

La prueba local no equivale a ejecutar la sentencia contra Cloudflare D1 ni a una prueba concurrente distribuida.

## Pendiente

- Probar la ruta con D1 real, incluidos tipos `post` y `news`.
- Enviar peticiones concurrentes controladas y comprobar que nunca quedan dos destacados.
- Verificar compatibilidad con registros cuyo `payload_json` sea inválido; el código previo también fallaba al parsearlos, por lo que no se amplió ese alcance.
- No se desplegó a Cloudflare.
