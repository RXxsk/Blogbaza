# Endurecimiento de validación de destinos HTTP salientes

**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Hallazgo:** BB-SEC-025  
**Estado:** defensa adicional aplicada en código; resolución DNS/egress sigue pendiente.

## Cambios realizados

Archivo: `cloudflare/worker.js`

Se centralizó la comprobación de hostnames en `isBlockedPublicHostname()` y se reutilizó desde los validadores de:

- extracción de imágenes desde páginas públicas (`validatePublicPageUrl`);
- fuentes RSS/Atom (`validateRssFeedUrl`);
- imágenes de perfiles descargadas por el Worker (`validateProfileImageUrl`).

La política compartida rechaza:
- hosts vacíos o de un solo segmento;
- localhost y subdominios;
- IP literales IPv4 e IPv6;
- nombres con sufijos locales/reservados: `.local`, `.internal`, `.test`, `.invalid`, `.example`, `.home.arpa`, `.lan`, `.corp`, `.intranet` y `.onion`.

Los validadores RSS e imagen de perfil aceptan únicamente HTTPS y el puerto estándar 443 si se especifica. El validador de páginas públicas conserva HTTP/HTTPS y rechaza puertos explícitos, como antes. Las redirecciones de páginas, RSS e imágenes siguen pasando por los validadores antes de seguirse.

**Commit:** `3f2a1e13e2540b8d9cba9366ee2b22ef686c77a9`.

## Verificación realizada

- Relectura del Worker actualizado desde GitHub.
- Comprobación estática de que los tres validadores usan la política común.
- Análisis sintáctico del Worker mediante compilación de la fuente, sin ejecutar solicitudes salientes.
- No se ejecutaron pruebas de red ni se consultaron destinos internos.

## Riesgo residual importante

Este cambio endurece la validación sintáctica de hostname, pero **no demuestra que el hostname resuelva a una IP pública**. No se ha implementado una resolución DNS confiable con validación de todas las respuestas A/AAAA ni se ha confirmado la política egress efectiva de Cloudflare Workers. Por ello, un dominio público que cambie su resolución (DNS rebinding) sigue siendo un riesgo por verificar. No se marca BB-SEC-025 como cerrado.

La verificación adecuada requiere pruebas controladas con dominios de laboratorio que resuelvan a rangos reservados y revisar el comportamiento real del runtime/egress. No se deben probar servicios privados reales.

No se desplegó a Cloudflare.
