# Auditoría 15 — rate limiting y abuso de recursos en endpoints públicos/autenticados

**Rama:** `version2`  
**Archivo principal:** `cloudflare/worker.js`  
**Fecha:** 23 de diciembre de 2026  
**Tipo:** inventario estático de límites por IP/cuenta, frecuencia de solicitudes y coste de operaciones D1/upstream.

## 1. Resumen ejecutivo

La revisión encontró controles útiles en login administrativo, reportes de repositorios y mensajes de tickets. Sin embargo, no se observan límites de frecuencia de aplicación en algunas operaciones repetibles que consumen D1:

- Las interacciones de corazón permiten alternar el estado repetidamente sin un límite por usuario/IP.
- El indicador de escritura de tickets permite repetir escrituras/actualizaciones sin un límite de frecuencia.
- La consulta pública de resumen de interacciones admite hasta 100 IDs por solicitud y ejecuta varias consultas D1, sin limitación visible por IP.

Se añaden **BB-SEC-026** y **BB-SEC-027** como riesgos potenciales de abuso/agotamiento de cuota. No se reprodujo degradación, ni se midió el consumo de D1. Los límites de Cloudflare externos al código no se pudieron revisar.

## 2. Controles de frecuencia positivos

### Login administrativo

- `consumeAdminLoginAttempt()` calcula una huella a partir de IP y usuario.
- Aplica una ventana de 15 minutos y rechaza a partir del sexto intento.
- Limpia intentos antiguos y elimina la huella tras login válido.

### Reportes de repositorios

- Se limita a dos reportes diarios por Discord ID.
- Se evita duplicar el mismo repositorio en el mismo día.
- La reserva de cupo se realiza en D1 antes de insertar el reporte y se libera si el alta falla.

### Mensajes de tickets

- Se limita a 10 mensajes por hora por ticket y usuario.
- Los cuerpos tienen máximo de 4 KB y el mensaje máximo es 2.000 caracteres.

Estos controles deben mantenerse. No sustituyen límites de frecuencia por IP para operaciones públicas.

## 3. BB-SEC-026 — escrituras repetibles sin rate limit en interacciones y typing

**Prioridad:** Media potencial  
**Estado:** defecto estático; no se ha medido el impacto.

### Ubicaciones

- POST `/api/repos/interactions/heart`.
- POST `/api/tickets/:id/typing`.
- Tablas D1: `repo_hearts` y `report_ticket_typing`.

### Evidencia

- La ruta `heart` requiere sesión Discord y valida el ID del repositorio, pero cada solicitud alterna el valor `active` mediante un `ON CONFLICT DO UPDATE`. No se observa una ventana de frecuencia por usuario/IP.
- La ruta `typing` exige sesión y propiedad del ticket, y limita el cuerpo a 1 KB; aun así, permite repetir UPSERT/DELETE del estado de escritura sin un límite de frecuencia.
- La autenticación evita que un visitante anónimo use estas rutas, pero no impide que una cuenta válida automatice solicitudes.

### Impacto posible

Un usuario autenticado podría generar un volumen elevado de escrituras D1, aumentando consumo de cuota y carga. En el caso de corazones, también podría producir cambios repetidos y ruido en el estado visible.

### Recomendación

- Aplicar rate limit por Discord ID y, como defensa complementaria, por IP.
- Añadir cooldown al cambio de corazón, con respuesta 429 y `Retry-After`.
- Coalescer/limitar actualizaciones de typing; no escribir repetidamente el mismo estado dentro de una ventana corta.
- Mantener el control de propiedad del ticket y las restricciones únicas actuales.

## 4. BB-SEC-027 — endpoint público de resumen de interacciones sin rate limit

**Prioridad:** Baja-media potencial  
**Estado:** defecto estático de disponibilidad; no se ha medido abuso.

### Ubicación

GET `/api/repos/interactions?ids=...`.

### Evidencia

- La ruta es pública y admite hasta 100 IDs de repositorio únicos por solicitud.
- Para cada lote ejecuta consultas de conteo de corazones, votos y, si hay sesión, dos consultas adicionales para el usuario.
- No se observa límite por IP, caché de aplicación ni control de frecuencia en el Worker.

### Impacto posible

Un cliente podría repetir solicitudes grandes y aumentar lecturas D1. La cantidad de IDs por petición está limitada, pero la frecuencia no está limitada en el código revisado.

### Recomendación

- Añadir rate limit por IP o utilizar una caché corta para los resúmenes agregados.
- Mantener el máximo de IDs y validar longitud/formato.
- Revisar índices D1 y el plan de consulta para lotes de 100 IDs.
- No introducir un límite que rompa la carga normal de listados; medir primero el patrón real de frontend.

## 5. Riesgos previos confirmados en esta revisión de inventario

- **BB-SEC-007:** descarga pública de imágenes sin rate limit específico; se mantiene límite de 15 MB y redirecciones.
- **BB-SEC-015:** paginación pública de YouTube acepta tokens de hasta 12.000 caracteres y hace solicitudes upstream; no se observa rate limit de aplicación.
- **BB-SEC-006 / BB-SEC-023:** límites de cuerpos inconsistentes y helper limitado que materializa el cuerpo antes de comprobar el tamaño real.
- **BB-SEC-024:** algunas respuestas upstream se materializan antes de aplicar límite o no tienen límite efectivo.
- **BB-SEC-026 / BB-SEC-027:** nuevas rutas con escrituras/lecturas repetibles sin rate limit visible.

## 6. Límites de la evaluación

No se inspeccionaron reglas de rate limiting del Dashboard de Cloudflare, WAF, Workers Rate Limiting bindings, Analytics Engine ni políticas externas. Por tanto, la ausencia de un control en el código no demuestra que no exista un control de borde configurado fuera del repositorio.

## 7. Verificaciones no realizadas

- No se ejecutaron pruebas de carga ni solicitudes concurrentes.
- No se midió consumo de D1 ni límites de cuota.
- No se inspeccionó el Dashboard/WAF de Cloudflare.
- No se ejecutaron pruebas de navegador, build o E2E.
- No se modificó código funcional.
- No se desplegó.

## 8. Recomendación de priorización

Priorizar BB-SEC-026 por tratarse de escrituras D1 repetibles desde cuentas autenticadas. Después, medir el tráfico de BB-SEC-027 y decidir entre rate limit, caché corta o ambas. Revisar BB-SEC-007 y BB-SEC-015 en conjunto con controles de borde de Cloudflare.


## Actualización de remediación — BB-SEC-026

Las escrituras repetibles de corazones/votos y los indicadores typing de usuario/Admin recibieron límites persistentes por actor mediante UPSERT atómico D1. El informe de implementación y evidencia está en [25-remediacion-rate-limits-interacciones-typing.md](./25-remediacion-rate-limits-interacciones-typing.md). BB-SEC-027 (resumen público) permanece pendiente, así como límites por IP para descargas de imágenes y paginación YouTube. La validación dinámica contra D1 desplegado no se ha ejecutado.


## Actualización de remediación — BB-SEC-027

El endpoint público de resumen de interacciones ahora limita el parámetro bruto a 18.200 caracteres y permite caché compartida de 10 segundos únicamente cuando no hay cookie de sesión Discord. Las respuestas con sesión siguen siendo `no-store` porque incluyen los estados personales `hearted/voted`. La implementación se documenta en [30-remediacion-cache-resumen-interacciones.md](./30-remediacion-cache-resumen-interacciones.md). Es una mitigación parcial, no un rate limit duro por IP; la efectividad del edge cache y las pruebas HTTP/D1 siguen pendientes.


## Actualización de remediación — BB-SEC-015

La respuesta de `GET /api/youtube/videos` ahora anuncia caché compartida de 300 segundos para datos públicos; el parámetro de continuación sigue limitado a 12.000 caracteres. La mitigación reduce solicitudes repetidas a la misma URL, pero no es un rate limit duro por IP y requiere validar `CF-Cache-Status` en Cloudflare. Detalles en [31-remediacion-cache-youtube.md](./31-remediacion-cache-youtube.md).


## Actualización de remediación — BB-SEC-007

La descarga de imágenes de perfil ahora establece timeout de 15 segundos por solicitud saliente y devuelve 502 controlado ante timeout/error de conexión. Se conservan el máximo de cuatro redirecciones, validación de host y límite streaming de 15 MiB. Esto no resuelve la ausencia de rate limit por IP; sigue pendiente una regla de borde Cloudflare. Detalles en [32-remediacion-timeout-descarga-imagenes.md](./32-remediacion-timeout-descarga-imagenes.md).
