# Auditoría de flujos de ingesta y publicación

**Proyecto:** Blogbaza  
**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Tipo:** inspección estática de datos externos, catálogo y renderizado público.

## 1. Alcance

Se trazó el flujo del catálogo de Emulation Revival desde la respuesta externa hasta su consumo en el sitio:

1. `cloudflare/worker.js`, función `getEmulatorCatalog()`: obtiene `https://emulationrevival.github.io/api/catalog.json` y copia campos del catálogo, incluidos `downloads[].url`, `downloadUrl`, `releaseNotesUrl` y `sourceCodeUrl/pageUrl`, sin validación de protocolo.
2. `cloudflare/worker.js`, GET `/api/emuladores`: publica los elementos normalizados a clientes sin una validación adicional de esas URLs.
3. `public/js/home.js`: consume `/api/emuladores` y construye el modal de repositorios.
4. `public/js/home.js`, `openModal()`: inserta los enlaces externos en `innerHTML`.

También se revisaron los flujos RSS/X, el editor administrativo y los renderizadores de posts/noticias para distinguir riesgos nuevos de los hallazgos ya archivados.

No se ejecutaron payloads, pruebas de navegador, pruebas integradas con D1 ni despliegues. No se modificó código funcional.

## 2. BB-SEC-021 — Enlaces del catálogo externo sin validación de protocolo en el modal de Inicio

**Prioridad:** Media potencial  
**Tipo:** defecto estático; ejecución depende de que la fuente externa entregue un esquema peligroso y de que una persona active el enlace.

**Ubicaciones:**
- `cloudflare/worker.js`, función `getEmulatorCatalog()`, aproximadamente líneas 410–430.
- `cloudflare/worker.js`, GET `/api/emuladores`, aproximadamente líneas 2110–2125.
- `public/js/home.js`, función `openModal()`, aproximadamente líneas 710–755.

### Evidencia del flujo

El Worker copia desde el catálogo externo, entre otros, estos campos:

- `downloads[].url`
- `downloadUrl`
- `releaseNotesUrl`
- `sourceCodeUrl` o `pageUrl`, usados como `webUrl`

La ruta pública `/api/emuladores` entrega esos campos a la interfaz. En el modal de Inicio, `home.js` comprueba principalmente que algunas cadenas no estén vacías ni sean `#` o `undefined`, pero no exige que el protocolo sea HTTP o HTTPS antes de interpolarlas en atributos `href`.

Los puntos concretos incluyen:
- enlaces de descarga múltiple construidos con `entry.url.trim()`;
- enlace de descarga individual construido con `downloadUrl`;
- enlace de notas de versión construido con `item.releaseNotesUrl`;
- enlace al sitio web construido con `rawWebUrlTrim`.

Un valor como `javascript:` no queda neutralizado por el escape HTML de atributos. En navegadores que permitan activar ese enlace, el código del esquema podría ejecutarse en el contexto del origen al hacer clic. La posibilidad depende de la fuente externa y de las políticas del navegador; no se ha reproducido.

### Impacto posible

Un elemento malicioso del catálogo podría convertir un enlace de descarga, notas o sitio web en un enlace activo con esquema peligroso. Como el catálogo se consulta desde una ruta pública y se muestra a visitantes, el impacto potencial es XSS activada por interacción. El escenario requiere manipulación o compromiso de la fuente externa; no se afirma que el catálogo actual contenga URLs maliciosas.

### Relación con otros hallazgos

Este punto complementa **BB-SEC-001**, que documenta la inserción de campos del catálogo externo como HTML en el mismo modal. BB-SEC-021 registra específicamente la falta de validación de esquema en destinos `href`, un contexto diferente del escape de texto/HTML. También se observó que `public/js/repos.js` tiene una función `safeRepoUrl()`, pero el modal de Inicio en `public/js/home.js` no aplica esa validación a estos enlaces.

### Corrección recomendada

1. Validar cada URL en el Worker y en el cliente con un parser de URL; permitir únicamente `https:` y, si existe una necesidad documentada, `http:`.
2. Rechazar URLs con credenciales embebidas y valores vacíos o relativos si el campo debe ser una URL absoluta.
3. Aplicar la validación a cada `downloads[].url`, `downloadUrl`, `releaseNotesUrl` y `webUrl`, no solo a un enlace principal.
4. En el frontend, construir enlaces con nodos DOM y asignar el `href` únicamente después de validar el protocolo. No confiar solo en `escapeHTML()`.
5. Reutilizar una única función de validación compartida para los modales de Inicio y Repos, manteniendo los destinos válidos actuales.

## 3. Revisiones realizadas sin elevar nuevos hallazgos

- **Ingesta RSS:** el parser convierte título/descripción a texto antes de guardarlos y limita el número de entradas importadas. Las URLs de medios aceptan HTTP/HTTPS. Se mantiene BB-SEC-008: el cuerpo RSS completo se lee antes de comprobar el máximo de 5 MB.
- **Fuentes X/RSS:** los campos de texto importados pasan por conversión a texto; el renderizador de noticias vuelve a escapar los valores al construir la vista. No se encontró en esta fase una nueva ruta demostrable de HTML activo independiente de los hallazgos existentes.
- **Posts públicos:** el cuerpo enriquecido pasa por `sanitizePostHtml()`; se mantienen BB-SEC-019 y BB-SEC-020 para la vista previa administrativa y los IDs en manejadores inline.
- **Vídeos:** se mantiene BB-SEC-003/014 por valores insertados en manejadores inline. La validación del ID dentro de `openVideoModal()` ocurre después de que el atributo ya se haya generado.
- **Importación de catálogo:** los campos de texto y atributos HTML del modal siguen cubiertos por BB-SEC-001; este informe añade la comprobación específica de esquemas URL.
- **Tamaño de peticiones:** los endpoints administrativos de creación/actualización siguen usando `readBody()` sin límite propio, dentro del alcance de BB-SEC-006/016. No se duplicó el hallazgo.

## 4. Estado de verificación

- Trazabilidad estática catálogo externo → Worker → endpoint público → modal Inicio: realizada.
- Revisión de RSS/X y renderizadores de publicaciones/noticias: realizada.
- Payloads de esquema peligroso: no ejecutados.
- Pruebas de navegador: no realizadas.
- Pruebas D1/integración: no realizadas.
- Build: no ejecutado.
- Despliegue: no realizado.
- Código funcional modificado: no.
