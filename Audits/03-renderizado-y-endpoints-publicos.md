# Auditoría de renderizado, contenido externo y endpoints públicos

**Proyecto:** Blogbaza  
**Rama revisada:** `version2`  
**Commit de referencia:** `57afc9368530a656df82ed3c5c6458cb8b21627e`  
**Fecha:** 23 de diciembre de 2026  
**Tipo:** inspección estática; sin explotación ni pruebas de navegador.

## 1. BB-SEC-014 — Contexto JavaScript inseguro en tarjetas de vídeos

**Prioridad:** Media potencial  
**Ubicación:** `public/js/videos.js`, aproximadamente líneas 168–189.

La tarjeta se genera mediante `innerHTML` y concatena datos en el atributo:

```js
onclick="openVideoModal('${escapeHTML(youtubeUrl)}', '${escapeHTML(videoId)}')"
```

La función `escapeHTML` escapa ampersand, menor/mayor y comillas dobles, pero no apóstrofos. Por tanto, no es un escape válido para valores que se insertan dentro de cadenas JavaScript delimitadas por comillas simples.

Los valores `youtubeUrl` y `videoId` pueden proceder de contenido guardado o del feed público de YouTube. En el Worker, `normalizeYoutubeVideos` toma `renderer.videoId` y `lockup.contentId` sin validar que cumplan el formato de 11 caracteres antes de devolverlos. La validación en `openVideoModal` ocurre después de que el HTML y el manejador ya se hayan construido.

**Impacto posible:** ejecución de JavaScript si una fuente de datos consigue introducir un valor especialmente manipulado. No se ha reproducido una carga útil y no se afirma que YouTube entregue IDs maliciosos normalmente.

**Corrección recomendada:** retirar el atributo inline; renderizar tarjetas con atributos `data-video-id` y registrar eventos con `addEventListener`; validar IDs mediante `^[A-Za-z0-9_-]{11}$` antes de insertarlos en el DOM. No depender del escape HTML para contexto JavaScript.

## 2. BB-SEC-015 — Endpoint público de paginación de YouTube susceptible a abuso de solicitudes upstream

**Prioridad:** Media potencial / disponibilidad  
**Ubicación:** `cloudflare/worker.js`, GET `/api/youtube/videos`, aproximadamente líneas 2106–2111; función `getYoutubeVideoPage`, aproximadamente líneas 516–535.

El endpoint es público y acepta un parámetro `continuation` de hasta 12.000 caracteres. Ese valor se envía como parte del cuerpo de una solicitud POST a YouTube. No se identificó un rate limit específico por IP o por token de continuación en el código revisado.

La llamada a YouTube usa caché de Cloudflare con TTL de 900 segundos, lo que ayuda a solicitudes idénticas. Sin embargo, un cliente puede variar el token de continuación y generar claves de caché distintas, provocando solicitudes upstream repetidas.

**Impacto posible:** consumo de subrequests, CPU y recursos de red del Worker; presión sobre la cuota o disponibilidad del servicio externo. No se ha demostrado que el límite global de plataforma pueda superarse ni que exista un bypass de límites de Cloudflare.

**Corrección recomendada:** validar estructura y longitud real del token de continuación, aplicar rate limit controlado por IP o un mecanismo equivalente de caché compartida, y evitar que tokens arbitrarios generen trabajo upstream ilimitado. Mantener el comportamiento normal de paginación para visitantes legítimos.

## 3. Aclaración de BB-SEC-006 — Límites de cuerpo

La revisión de las llamadas a `readBody(request)` confirma que los cuerpos sin límite aparecen en:

- POST `/api/profiles/:username/image-download`: público, aunque solo acepta un campo `kind` y opcionalmente `consent`.
- POST `/api/profiles/:username/banner`: público, cuerpo funcional muy pequeño con `consent`.
- PUT `/api/auth/profile`: requiere sesión Discord y comprobación de origen.
- POST de interacciones `/api/repos/interactions/heart` y `vote`: requiere sesión Discord.
- Varias rutas administrativas de configuración, contenido, fuentes RSS, extracción de imágenes y catálogo: requieren `requireAdmin`.

Esto refuerza que el mayor riesgo de disponibilidad en este grupo corresponde a las rutas públicas y autenticadas ordinarias, mientras que las rutas administrativas requieren una sesión de administrador válida. La recomendación sigue siendo aplicar `readBodyLimited` con límites específicos por endpoint, no un límite genérico demasiado pequeño.

## 4. Revisiones que no elevan nuevos hallazgos

- Los filtros de categorías y etiquetas de `public/js/news.js` escapan los valores al construir atributos y texto; no se observó un bypass claro en esos fragmentos.
- La imagen de noticias pasa por `getNewsImageUrl` en `public/js/news-preview.js`, que normaliza URL y restringe el protocolo a HTTP/HTTPS. Se mantiene como mejora de defensa en profundidad, no como XSS confirmada.
- La normalización de vídeos no valida todavía el ID antes de devolverlo. Este punto se incorpora a BB-SEC-014 por el uso posterior en el manejador inline.

## 5. Estado

- Inspección estática: realizada.
- Explotación controlada: no realizada.
- Pruebas de navegador: no realizadas.
- Pruebas de carga/rate limit: no realizadas.
- D1 real: no probado.
- Código de aplicación modificado: no.
- Despliegue: no.
