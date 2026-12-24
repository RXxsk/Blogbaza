# Auditoría 13 — trazabilidad de HTML, sanitizadores y renderizado público

**Rama:** `version2`  
**Archivos revisados:** `public/js/home.js`, `posts.js`, `news.js`, `news-preview.js`, `repos.js` y los flujos de contenido del Worker.  
**Fecha:** 23 de diciembre de 2026  
**Tipo:** inspección estática de fuentes de datos, sinks HTML y validación contextual.

## 1. Resumen ejecutivo

La trazabilidad confirma que los renderizadores de publicaciones, noticias y la página Repos aplican escapes o sanitización en los principales campos dinámicos revisados. Sin embargo, la vista previa de repositorios de Inicio en `public/js/home.js` sigue insertando varios campos del catálogo externo directamente en `innerHTML`, sin sanitización contextual. Esto amplía la evidencia del hallazgo ya registrado **BB-SEC-001**; no se crea un ID duplicado.

El riesgo depende de que la fuente externa del catálogo entregue valores manipulados. No se generó ni ejecutó una carga útil, por lo que se mantiene como XSS potencial condicionada a la fuente.

## 2. Trazabilidad por sección

### 2.1 Inicio — modal de repositorios

**Archivo:** `public/js/home.js`, función `showRepoModal`, aproximadamente líneas 700–790.

Se observó inserción directa de datos del elemento del catálogo dentro de una plantilla HTML asignada a `modalBody.innerHTML`. Entre los campos interpolados están:

- Título, autor y versión.
- URL de portada y logo.
- Descripción extendida.
- Metadatos de versión, desarrollador, compatibilidad, mantenedores, requisitos y características.
- URLs de descarga, notas de versión y sitio web.
- Etiquetas/nombres de las opciones de descarga.

La descripción extendida se convierte únicamente de saltos de línea a `<br>`; no se sanitiza. Las etiquetas de descarga, valores de metadatos y varias URLs también se interpolan sin escapar/validar de forma contextual. La función `escapeHTML` que existe en el archivo no se aplica a esos campos en el modal.

**Impacto posible:** una fuente externa comprometida o un elemento de catálogo manipulado podría inyectar HTML y, según el campo y contexto, atributos/eventos ejecutables en el origen de Blogbaza.

**Estado:** evidencia adicional de BB-SEC-001. Pendiente de corrección y prueba controlada.

### 2.2 Repos — modal de repositorios

**Archivo:** `public/js/repos.js`, función `openModal`.

Se observaron controles positivos:
- `safeRepoUrl()` restringe enlaces a HTTP/HTTPS y, en casos concretos, mailto.
- Título, autor, versión y metadatos se escapan antes de insertarse.
- Descripciones enriquecidas pasan por `sanitizeRepoHtml()`, que usa una allowlist de etiquetas y atributos y valida enlaces/imágenes.
- Los enlaces de descarga, sitio web y notas de versión pasan por `safeRepoUrl()`.
- Los botones de descarga escapan sus etiquetas.

**Resultado:** no se identificó un nuevo XSS en este flujo a partir de la inspección estática. El sanitizador debe conservarse y probarse con casos adversariales en navegador.

### 2.3 Publicaciones — tarjetas y modal

**Archivo:** `public/js/posts.js`.

- Las tarjetas escapan campos de texto y atributos HTML.
- El contenido enriquecido del modal pasa por `sanitizePostHtml()`.
- El sanitizador elimina elementos peligrosos, limita etiquetas/atributos y restringe URLs a HTTP/HTTPS (más mailto en enlaces).
- Se mantienen los manejadores inline que interpolan IDs de publicación en cadenas JavaScript. Esto corresponde al hallazgo BB-SEC-020; la fuente y la explotabilidad dependen de la posibilidad de controlar el ID persistido desde la ruta administrativa.

**Resultado:** el contenido HTML enriquecido tiene una defensa de allowlist en el modal. BB-SEC-020 sigue pendiente de migración a eventos DOM y validación de IDs.

### 2.4 Noticias — tarjetas y vista previa compartida

**Archivos:** `public/js/news.js` y `public/js/news-preview.js`.

Controles positivos:
- `getNewsImageUrl()` y `getNewsMedia()` parsean URLs y aceptan HTTP/HTTPS.
- Las URLs de vídeo se restringen a hosts de medios de X antes de mostrarse como vídeo.
- Título, autor, categoría, fecha y texto de artículo se limpian/escapan antes de insertarse.
- El artículo completo se convierte a párrafos con `escapeHTML()`; no se inserta HTML remoto sin filtrar.
- El enlace de origen se parsea y solo se conserva si el protocolo es HTTP/HTTPS.

**Resultado:** no se identificó un nuevo XSS en estos renderizadores con la evidencia estática revisada. La carga de imágenes/medios externos sigue implicando solicitudes del navegador a terceros, pero no se observó ejecución de scripts por el contexto de imagen/vídeo.

## 3. Estado de hallazgos relacionados

| Hallazgo | Resultado de esta fase |
|---|---|
| BB-SEC-001 — XSS potencial en modal de Inicio | Evidencia ampliada: descripción, metadatos, etiquetas y enlaces del catálogo se interpolan sin sanitización contextual |
| BB-SEC-003 / BB-SEC-014 — manejadores inline de vídeo | Se mantienen pendientes; esta fase no reproduce una carga útil |
| BB-SEC-019 — preview administrativa | No se cierra; requiere una revisión separada del ciclo de entrada/almacenamiento/renderizado |
| BB-SEC-020 — ID de publicación en manejador inline | Se mantiene pendiente; migrar a eventos DOM |
| Renderizadores de Repos, Posts y Noticias | Controles positivos observados; no se eleva un nuevo hallazgo |

## 4. Recomendaciones

1. Corregir BB-SEC-001 usando nodos DOM, `textContent`, `setAttribute` tras validación de URL y sanitización allowlist solo donde se requiera HTML enriquecido.
2. No tratar un escape HTML genérico como defensa para JavaScript inline, CSS o URL. Eliminar los manejadores inline con datos.
3. Mantener sanitizadores separados por contexto y probarlos con payloads de atributos, URLs, SVG, MathML, elementos anidados y entidades codificadas.
4. Añadir pruebas unitarias para `safeRepoUrl`, `sanitizeRepoHtml` y `sanitizePostHtml`.
5. Verificar con navegador que las cargas maliciosas se renderizan como texto o se eliminan, sin ejecución.

## 5. Estado de ejecución

- Inspección estática: realizada.
- Pruebas de payload en navegador: no realizadas.
- Pruebas automatizadas de sanitizadores: no ejecutadas.
- Build: no ejecutado.
- D1/runtime: no probado.
- Código funcional modificado: no.
- Despliegue: no realizado.
