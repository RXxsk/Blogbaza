# Remediación parcial BB-SEC-007 — timeout de descarga de imágenes de perfil

**Rama:** `version2`  
**Archivo principal:** `cloudflare/worker.js`  
**Fecha:** 24 de diciembre de 2026  
**Tipo:** límite temporal de solicitudes salientes.

## Hallazgo

La descarga de avatar/banner de perfil ya validaba URL HTTPS, bloqueaba destinos locales/reservados, seguía redirecciones manualmente con máximo de cuatro saltos, verificaba Content-Type y limitaba el cuerpo a 15 MiB mediante lectura streaming. Sin embargo, la solicitud HTTP a cada destino no establecía un timeout explícito.

## Cambio aplicado

- Cada solicitud saliente de imagen usa `AbortSignal.timeout(15000)`.
- Un timeout o error de conexión se traduce en HTTP 502 con mensaje controlado.
- Se conserva la validación de cada destino de redirección, el máximo de saltos, la comprobación de tipo y el límite de 15 MiB.

## Riesgo residual

Este cambio limita el tiempo de espera de cada salto, pero **no añade rate limit por IP/cuenta**. Un atacante todavía podría repetir solicitudes válidas y provocar consultas D1 y descargas externas. No se añadió un contador D1 por IP porque cada GET/POST adicional podría aumentar el consumo de cuota y el repositorio no tiene un binding de rate limiting de Cloudflare declarado en `wrangler.toml`. La mitigación adecuada para frecuencia es configurar una regla de rate limiting en Cloudflare y probarla en el dominio público.

## Verificaciones

- Inspección estática del flujo y de las validaciones existentes.
- Pendiente: comprobar sintaxis, probar timeout con upstream controlado, probar redirecciones y límite streaming de 15 MiB.
- No se ejecutaron pruebas HTTP, build, D1, E2E ni despliegue.

## Estado

BB-SEC-007 queda **mitigado parcialmente** por timeout de egress. El hallazgo de frecuencia permanece abierto hasta configurar y verificar rate limiting de borde.
