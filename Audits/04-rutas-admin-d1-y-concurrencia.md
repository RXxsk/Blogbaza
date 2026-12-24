# Auditoría de rutas administrativas, D1 y operaciones compuestas

**Proyecto:** Blogbaza  
**Rama revisada:** `version2`  
**Commit del Worker revisado:** `65831bba88c9ac9620483a6809c831711ccb06b9`  
**Fecha:** 23 de diciembre de 2026  
**Tipo:** inspección estática; sin explotación, pruebas D1 ni pruebas de navegador.

## 1. Alcance de esta fase

Se revisaron el enrutador principal de `cloudflare/worker.js`, el acceso administrativo, las rutas de contenido y mantenimiento, las operaciones de perfiles, las consultas D1 y los flujos de sincronización de fuentes.

Esta fase no modificó código funcional. Las observaciones describen riesgos potenciales derivados del flujo estático; no son resultados de explotación.

## 2. Matriz de autorización administrativa

### Control central observado

Las rutas cuyo path comienza por `/api/admin/` ejecutan `requireAdmin(request, env)` antes de entrar en sus manejadores. La función:
- exige `AUTH_SECRET` y el binding D1;
- requiere un Bearer token válido;
- exige `role === "admin"`;
- rechaza explícitamente `provider === "discord"`;
- consulta la tabla de revocaciones antes de autorizar.

La inspección estática confirma que las rutas administrativas examinadas están dentro de ese bloque central. No se detectó una ruta `/api/admin/*` que se ejecute antes del control. Los métodos no contemplados no ejecutan la operación y terminan en respuesta de ruta no encontrada.

**Estado:** control presente en código; falta prueba de integración con tokens reales y D1.

### Rutas y observaciones

| Grupo | Operaciones observadas | Control |
|---|---|---|
| Tickets | listar, leer, escribir, cerrar, typing | bloque administrativo central |
| Avisos | listar, crear, eliminar | bloque administrativo central |
| Reportes | listar, cambiar estado, eliminar, purgar | bloque administrativo central |
| Mantenimiento | consultar tamaño D1, purgar caché | bloque administrativo central |
| Taxonomía | listar, crear, renombrar, eliminar | bloque administrativo central |
| Fuentes de noticias | listar, crear, activar, eliminar, sincronizar, backfill, reset | bloque administrativo central |
| Catálogo de emuladores | listar y cambiar visibilidad | bloque administrativo central |
| Contenido | crear, actualizar, eliminar, destacar | bloque administrativo central |
| Extracción de imágenes | solicitar extracción desde URL | bloque administrativo central |

La autorización no equivale a validación de entrada ni a límites de recursos. Esas capas se detallan abajo.

## 3. BB-SEC-016 — Cuerpos JSON sin límite en varias rutas autenticadas

**Prioridad:** Baja-media / disponibilidad y consumo de recursos  
**Ubicaciones:** `cloudflare/worker.js`, función `readBody` y rutas indicadas abajo.

Aunque existen rutas que usan `readBodyLimited`, otras consumen el cuerpo completo mediante `request.json()` antes de validar campos o recortar valores.

Ejemplos identificados:
- `PUT /api/auth/profile`: requiere sesión Discord y comprobación de origen.
- `POST /api/repos/interactions/heart` y `vote`: requieren sesión Discord.
- `POST /api/admin/taxonomy` y `PUT /api/admin/taxonomy/:id`.
- `POST /api/admin/news-sources`, `reset-vandal`, `extract-image`.
- Cambios de visibilidad de emuladores.
- `POST /api/admin/create`, `PUT /api/admin/update/:type/:id` y otras operaciones administrativas de contenido.
- `POST /api/setup`, protegida por la clave de configuración y condicionada a que no exista un administrador.

**Impacto posible:** solicitudes grandes pueden consumir memoria y CPU durante el parseo JSON. En las rutas de contenido, además, algunos objetos se serializan y persisten en D1 sin un límite total de bytes del payload. La exposición se reduce porque la mayoría de estas rutas requieren sesión Discord o administración; no debe describirse como un bypass de autenticación.

**Dirección de corrección:** reemplazar `readBody` por `readBodyLimited` con límites específicos por endpoint. Añadir límites de longitud y tamaño serializado al contenido persistido. Para `/api/setup`, aplicar un máximo pequeño acorde con username/password.

## 4. BB-SEC-017 — Actualizaciones de contenido destacado no atómicas

**Prioridad:** Baja-media / integridad  
**Ubicación:** `cloudflare/worker.js`, ruta `PUT /api/admin/set-featured/...`.

La operación:
1. lee todas las filas del tipo de contenido;
2. determina el nuevo estado destacado a partir de una lectura;
3. recorre las filas y actualiza cada payload en sentencias separadas.

No se observa un lote transaccional que agrupe todas las actualizaciones ni una restricción D1 que garantice un único elemento destacado por tipo.

**Impacto posible:** solicitudes administrativas concurrentes o un fallo intermedio pueden dejar estados parcialmente actualizados o más de un elemento marcado como destacado. Se trata de riesgo de consistencia, no de escalada de privilegios.

**Dirección de corrección:** mover la operación a una transacción/batch consistente y definir una garantía de unicidad adecuada. Antes de cambiar el esquema, revisar compatibilidad con el formato actual de `payload_json` y el comportamiento de noticias/posts.

## 5. BB-SEC-018 — Renombrado de taxonomía y contenido relacionado en pasos separados

**Prioridad:** Baja-media / integridad  
**Ubicación:** `cloudflare/worker.js`, `PUT /api/admin/taxonomy/:id`.

Al renombrar una categoría manual de Repos:
1. se actualiza primero la fila de taxonomía;
2. después se leen todos los registros de contenido de tipo resource/repos/repo;
3. se actualizan individualmente los payloads que coinciden con el slug anterior.

Estas operaciones no están agrupadas en un único `DB.batch`. Si una actualización falla después del cambio de taxonomía, parte del contenido podría conservar el slug o nombre anterior.

**Impacto posible:** asociaciones inconsistentes entre la taxonomía y el contenido, o actualización parcial de registros. La operación requiere acceso administrativo.

**Dirección de corrección:** evaluar un lote/transacción para las escrituras y un plan de actualización compatible con el volumen de registros. Si D1 limita el tamaño del lote, usar bloques con estrategia de reanudación e idempotencia en vez de asumir atomicidad global.

## 6. Consultas D1 e inyección SQL

En las consultas dinámicas revisadas, los valores provenientes de parámetros, cuerpos o IDs se pasan mayoritariamente mediante `.bind(...)`. No se encontró evidencia estática de concatenación directa de datos de usuario en sentencias SQL ejecutables.

Excepción controlada: la migración de índices de reportes forma el argumento de `PRAGMA index_info` a partir del nombre devuelto por SQLite y escapa comillas simples antes de interpolarlo. No se identificó un vector de inyección desde entrada HTTP en ese punto.

**Resultado:** no se registra una vulnerabilidad SQL injection con la evidencia revisada. Debe preservarse el uso de parámetros vinculados.

## 7. Cargas externas, URL y SSRF

- La extracción de imágenes desde páginas está disponible solo dentro del bloque administrativo.
- La URL se valida como HTTP/HTTPS pública, sin credenciales, sin IP literal ni hosts locales obvios.
- Las redirecciones se procesan manualmente y cada destino vuelve a validarse; el número de redirecciones está limitado.
- La descarga de imágenes de perfil es pública, pero obtiene la URL almacenada en el perfil, vuelve a validarla, vuelve a validar cada redirección, limita bytes y exige un Content-Type de imagen.
- La validación por hostname no demuestra que la resolución DNS de un dominio público nunca pueda apuntar a una dirección privada. No se declara SSRF confirmada ni se afirma que exista acceso a redes internas.
- La extracción de imágenes y las descargas externas deberían mantener timeouts, límites de bytes y límites de frecuencia. En la descarga de perfil revisada no se observó un `AbortSignal.timeout` explícito para el fetch upstream.

**Estado:** no se confirma SSRF. Requiere pruebas controladas de DNS/redirecciones en un entorno aislado si se desea evaluar ese escenario.

## 8. Concurrencia y operaciones compuestas

### Controles positivos observados

- La apertura de tickets tiene restricción `UNIQUE(report_id)` en la tabla, que actúa como defensa final frente a aperturas simultáneas.
- Las sincronizaciones de fuentes usan `news_source_locks` con adquisición condicional y token de propietario.
- La creación y actualización del perfil agrupan escrituras relacionadas mediante `DB.batch`.
- Los votos usan clave primaria compuesta y `INSERT OR IGNORE`.
- Los corazones usan clave primaria compuesta y `ON CONFLICT`.

### Riesgos que permanecen

- El borrado de reportes limpia primero los datos del ticket y después elimina el reporte en una sentencia separada.
- La purga de reportes ejecuta limpieza en bloques y posteriormente elimina los reportes; una interrupción puede dejar una operación parcial.
- La apertura de tickets y otras operaciones con varios efectos secundarios (por ejemplo, crear una notificación después de insertar el ticket) no siempre agrupan todos los efectos en un único lote.
- Los puntos BB-SEC-017 y BB-SEC-018 describen dos operaciones administrativas de contenido/taxonomía que tampoco son atómicas.

Estos casos no se han reproducido como fallos. Se clasifican como riesgos de integridad y requieren pruebas D1 con fallos simulados y solicitudes concurrentes.

## 9. Observaciones de seguridad adicionales

- `/api/health` continúa exponiendo nombres de tablas D1, ya documentado en BB-SEC-009.
- `/api/setup` comprueba si existe un administrador antes de insertar el inicial. La ruta exige la clave de configuración; no se confirmó bypass. Conviene retirar `ADMIN_SETUP_KEY` después del primer alta, como indica su respuesta.
- La ruta de mantenimiento de caché ejecuta una purga total, pero está dentro del bloque administrativo.
- La limpieza de notificaciones y avisos se ejecuta al entrar en rutas administrativas y también desde el evento programado. Tiene índice por expiración, aunque el volumen real y el coste de limpieza no se midieron.
- Los valores de SQL dinámicos examinados se mantienen parametrizados.

## 10. Estado de ejecución

- Inspección estática de rutas administrativas: realizada.
- Matriz de autorización: revisada en código.
- Consultas SQL y uso de `.bind()`: revisados en los fragmentos examinados.
- Pruebas de explotación: no realizadas.
- Pruebas de concurrencia: no realizadas.
- D1 real: no probado.
- Build: no ejecutado.
- Pruebas de navegador: no realizadas.
- Despliegue: no realizado.
- Código funcional modificado: no.


## Actualización de remediación — BB-SEC-017

La ruta de contenido destacado fue sustituida por una sola sentencia SQL con `json_set`, que marca/desmarca el elemento y limpia el destacado anterior de forma atómica. La implementación y prueba local SQL están documentadas en [28-remediacion-atomicidad-contenido-destacado.md](./28-remediacion-atomicidad-contenido-destacado.md). La validación concurrente contra D1 real permanece pendiente.


## Actualización de remediación — ciclo de vida de tickets/reportes

La apertura de ticket agrupa la creación del ticket y su primer mensaje en un batch; el conflicto por ticket ya existente devuelve 409. El borrado de reporte agrupa mensajes, notificaciones, typing, ticket y reporte en un batch. El alcance y los límites están documentados en [29-remediacion-atomicidad-tickets-reportes.md](./29-remediacion-atomicidad-tickets-reportes.md). La validación de rollback/concurrencia contra D1 real sigue pendiente; la notificación posterior a la apertura permanece como efecto separado.


## Actualización de remediación — BB-SEC-018

El renombrado de categorías manuales de Repos ahora prepara los IDs afectados y ejecuta la actualización de `content_taxonomy` junto con la actualización JSON de todos los payloads mediante una única llamada `env.DB.batch([...])`. D1 ejecuta el batch en una transacción y revierte el conjunto si una sentencia falla. La actualización de payload usa `json_set` sobre el valor actual para cambiar solo `categoria`, `category` y `categorySlug`, sin serializar de nuevo el objeto leído ni sobrescribir otros campos concurrentes. Se conserva el filtro de tipos históricos `resource/repos/repo` y la normalización anterior de coincidencia. El informe 33 documenta el cambio; las pruebas de rollback/concurrencia contra D1 real siguen pendientes.


### Evidencia adicional de prueba local

Se ejecutó una simulación con SQLite/JSON1 que confirma que `json_each(?)` + `json_set` actualiza únicamente los IDs/tipos seleccionados y conserva otros campos del payload. Se añadió un trigger de fallo forzado en la tabla de contenido; la transacción revirtió también la actualización previa de taxonomía. Esta prueba local valida la semántica SQL/JSON1, pero no sustituye una prueba de integración contra Cloudflare D1 ni una prueba de concurrencia distribuida.
