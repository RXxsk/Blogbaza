# Remediación inicial de encabezados HTTP de seguridad

**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Hallazgo:** BB-SEC-010  
**Estado:** encabezados base aplicados; CSP y validación en despliegue pendientes.

## Cambios realizados

### Assets estáticos de Cloudflare Pages

Se creó `public/_headers` con reglas globales para:

- `X-Content-Type-Options: nosniff`.
- `Referrer-Policy: strict-origin-when-cross-origin`.
- `X-Frame-Options: SAMEORIGIN`.

### Respuestas del Worker

En `cloudflare/worker.js` se añadieron los mismos encabezados a `corsHeaders`, que se reutiliza en respuestas JSON y preflight OPTIONS. También se añadieron a las respuestas de redirección OAuth de Discord, que se construyen por separado.

**Commits:**
- `d13750b3aa51bc809465f6bc2ed868fdacda74fe` — encabezados base en Worker.
- `d8a606bd1146126f85dbc6d2b3a37e0cb52c1005` — encabezados base para assets Pages.

## Decisiones de compatibilidad

No se añadió todavía una Content Security Policy (CSP) de bloqueo. El sitio usa recursos externos y código inline en distintas páginas; introducir una política sin inventariar scripts, estilos, imágenes, fuentes, iframes, conexiones y flujos OAuth podría romper funcionalidades. HSTS se incorporó posteriormente con alcance limitado al host que entrega la respuesta; se mantiene pendiente comprobar la cabecera efectiva en Cloudflare y TLS de los hosts publicados.

## Verificación pendiente

- Confirmar mediante respuestas HTTP del dominio desplegado que Pages aplica `public/_headers` a documentos, CSS, JS e imágenes.
- Confirmar que el Worker entrega los encabezados en JSON, OPTIONS y redirecciones OAuth.
- Comprobar que no exista una regla externa que los sobrescriba.
- Inventariar dependencias y recursos de cada página antes de diseñar CSP; probar primero en modo Report-Only.
- Revisar HSTS, TLS y reglas de seguridad configuradas en Cloudflare Dashboard.

No se desplegó a Cloudflare y no se realizaron solicitudes HTTP al entorno publicado. BB-SEC-010 recibe una mitigación inicial en código; la CSP y la comprobación de encabezados efectivos permanecen pendientes.


## Inventario inicial para CSP

Como preparación, se revisaron las páginas HTML principales, componentes compartidos y un subconjunto de módulos JavaScript. Se detectaron bloques `<script>` inline en cinco páginas (10 bloques en total: Inicio 4, Acerca de 1, Noticias 2, Posts 1 y Repos 2). También se observaron referencias a estos hosts externos en el subconjunto de JavaScript inspeccionado: `cdn.discordapp.com`, `translate.google.com`, `blogbaza-api.rxxsk8.workers.dev`, `img.youtube.com`, `www.youtube.com`, `encrypted-tbn0.gstatic.com`, `yt3.googleusercontent.com`, `pbcdn1.podbean.com`, `cdn.simpleicons.org` e `images.unsplash.com`. En componentes compartidos se detectó el widget de Discord.

Este inventario es preliminar y no asigna automáticamente cada host a una directiva CSP: las URLs pueden ser imágenes, conexiones, medios o contenido embebido. Antes de publicar una política se debe completar la búsqueda en todos los scripts/estilos y observar solicitudes reales del sitio, preferiblemente con CSP Report-Only.


## Actualización — HSTS de alcance limitado

Se añadió `Strict-Transport-Security: max-age=31536000` a:

- Respuestas estáticas de Pages mediante `public/_headers`.
- Respuestas JSON y preflight del Worker mediante `corsHeaders`.
- Redirecciones de retorno OAuth mediante `authRedirect`.
- Redirección inicial hacia Discord OAuth.
- Respuesta de fallback HTTP 502 de Pages Functions cuando el proxy no logra conectar con el Worker.

La política deliberadamente **no** incluye `includeSubDomains` ni `preload`: el repositorio no contiene evidencia suficiente para afirmar que todos los subdominios y servicios relacionados soportan HTTPS permanente. HSTS solo surte efecto cuando el navegador recibe la cabecera sobre HTTPS; no sustituye la verificación de TLS ni garantiza que Cloudflare no sobrescriba encabezados.

La CSP continúa pendiente. La inspección encontró scripts inline, estilos inline, Lucide desde `unpkg.com`, Google Fonts, QRCodeJS desde cdnjs y un iframe de YouTube. Una CSP de bloqueo sin nonce/hash y sin inventario completo podría romper funciones; no se añadió una política incompleta. La prueba de encabezados HTTP efectivos en Pages/Worker y el análisis de compatibilidad siguen pendientes. No se desplegó.


## Ampliación — Pages Functions de compartir (24 de diciembre de 2026)

Las funciones `functions/share/news.js` y `functions/share/repos/[slug].js` ahora aplican HSTS, `X-Content-Type-Options`, `Referrer-Policy` y `X-Frame-Options` a sus respuestas explícitas de éxito y error. El cambio queda documentado en `Audits/35-remediacion-headers-pages-share.md`. La comprobación HTTP real tras despliegue sigue pendiente; CSP permanece sin activar hasta completar el inventario de recursos.
