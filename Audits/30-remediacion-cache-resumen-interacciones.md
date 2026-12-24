# Remediación BB-SEC-027 — caché de resumen público de interacciones

**Rama:** `version2`  
**Archivo principal:** `cloudflare/worker.js`  
**Fecha:** 24 de diciembre de 2026  
**Tipo:** endurecimiento de disponibilidad y control de entrada.

## Hallazgo

El endpoint `GET /api/repos/interactions` aceptaba hasta 100 IDs, pero no limitaba el tamaño bruto del parámetro y no tenía una política de caché para las estadísticas agregadas anónimas. Cada petición que llegaba al Worker podía repetir inicialización/verificación de tablas y consultas D1. El frontend solicita lotes de hasta 80 repositorios y usa `cache: no-store` en el navegador, por lo que el control se aplica en la respuesta del edge y no depende de la caché del navegador.

## Cambios

- Se rechaza con HTTP 400 cualquier parámetro `ids` de más de 18.200 caracteres antes de dividirlo y procesarlo. El máximo cubre el límite de 100 IDs de 180 caracteres más separadores.
- Se mantiene el límite existente de 100 IDs únicos y la validación individual `validInteractionRepoId`.
- Las respuestas sin cookie de sesión Discord reciben `Cache-Control: public, max-age=0, s-maxage=10, stale-while-revalidate=30`, permitiendo reutilización breve en caché compartida de Cloudflare.
- Las peticiones que incluyen cookie de sesión no reciben esa política: `heart​ed` y `voted` dependen del usuario y permanecen `no-store`.
- No se añade una escritura D1 por petición para llevar contadores por IP, evitando que el propio limitador cree una nueva superficie de consumo de cuota.

## Consideraciones

La caché reduce consultas repetidas para solicitudes anónimas con la misma URL durante su ventana efectiva; no constituye un rate limit duro por IP y no protege contra una distribución de muchas URLs distintas. La efectividad de caché debe confirmarse en Cloudflare con `CF-Cache-Status` y tráfico real. Si se necesita límite duro, se recomienda una regla de rate limiting administrada en Cloudflare, no un contador D1 por GET.

## Verificaciones

- Inspección estática del flujo y del consumo del parámetro.
- Se debe ejecutar comprobación de sintaxis del Worker y prueba HTTP de respuestas anónimas/con sesión.
- Pendiente: confirmar caché efectiva en Cloudflare, medir hit ratio, probar límites con 100/101 IDs y verificar que una sesión nunca recibe datos compartidos.
- No se ejecutaron pruebas contra D1 real, build, E2E ni despliegue.

## Estado

BB-SEC-027 queda **mitigado parcialmente** mediante caché corta de agregados anónimos y límite del tamaño de entrada. No se declara cerrado: falta validar el comportamiento del edge y establecer rate limiting de borde si el tráfico/abuso lo requiere.
