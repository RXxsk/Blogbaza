# Auditoría de renderizado HTML y contexto JavaScript en publicaciones

**Proyecto:** Blogbaza  
**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Tipo:** inspección estática de frontend y flujo de contenido.

## 1. Alcance

Se revisó cómo el editor administrativo crea y previsualiza HTML, cómo el contenido se persiste y cómo las vistas públicas de posts y noticias renderizan campos dinámicos.

Archivos principales:
- `public/js/admin.js`
- `public/js/posts.js`
- `public/js/news-preview.js`
- `public/js/news.js`
- `public/js/repos.js`
- `cloudflare/worker.js`

No se ejecutaron payloads, no se intentó comprometer cuentas y no se alteró código funcional.

## 2. BB-SEC-019 — Vista previa administrativa inserta HTML sin sanitizar

**Prioridad:** Media potencial (alcance inicial: sesión administrativa)  
**Ubicación:** `public/js/admin.js`, función `updateAdminPublicationPreview()`, alrededor de línea 81.

La vista previa asigna el contenido del editor directamente a `adminPreviewContent.innerHTML`:

```js
get('adminPreviewContent').innerHTML =
  raw && raw.trim() ? raw : 'El contenido de tu publicación aparecerá aquí.';
```

El editor admite HTML y el contenido puede proceder de una publicación ya guardada al iniciar una edición. No se aplica aquí una allowlist de elementos/atributos ni validación de URL equivalente a la sanitización usada por el renderizador público.

**Impacto posible:** markup con atributos de evento (por ejemplo, manejadores `onerror`), enlaces con esquemas peligrosos u otros elementos activos podría ejecutarse o activarse al interactuar con la vista previa en el contexto del panel administrativo. Los elementos `script` creados mediante `innerHTML` normalmente no se ejecutan por sí solos; el riesgo relevante son los atributos/eventos y otros mecanismos activos admitidos por el navegador.

**Límites de la evidencia:** no se ha demostrado que un usuario público pueda escribir directamente contenido arbitrario en publicaciones. La ruta de publicación y edición está protegida por autenticación administrativa. El hallazgo describe una superficie de ejecución en la sesión administrativa si contenido no confiable o previamente manipulado llega al editor.

**Corrección recomendada:**
1. Aplicar el mismo sanitizador allowlist de posts/repos al contenido de vista previa, o crear una función compartida y probada para ambos renderizadores.
2. Asegurar que la vista previa y la vista pública acepten exactamente el mismo subconjunto de HTML.
3. No introducir sanitización solo visual en el editor sin revisar el almacenamiento y la salida pública.
4. Probar con atributos de evento, URL `javascript:`, SVG, iframe, formularios y etiquetas anidadas en un entorno de pruebas.

## 3. BB-SEC-020 — IDs de posts interpolados en manejadores JavaScript inline

**Prioridad:** Media potencial  
**Ubicación:** `public/js/posts.js`, renderizado de tarjetas compactas, lista y detalladas, aproximadamente líneas 183–254.

Los tres diseños construyen manejadores inline similares a:

```js
onclick="openPostPreviewModal('${id}')"
```

El valor `id` se obtiene de `post._id || post.id` y se inserta dentro de una cadena JavaScript delimitada por comillas simples. No se codifica para el contexto JavaScript ni se valida con un formato de ID permitido antes de insertarlo. Además, la trazabilidad de la API confirma que el endpoint administrativo POST `/api/admin/create` acepta `payload.id` cuando viene en el cuerpo, lo persiste como ID de registro y lo conserva en el JSON público; no hay validación de formato ni de caracteres en ese punto. El formulario normal no envía ese campo y deja que el servidor genere el ID, pero la API no impone esa restricción.

El escape HTML de otros campos de la tarjeta no protege esta interpolación, porque el valor se encuentra dentro de una cadena JavaScript embebida en un atributo HTML.

**Impacto posible:** si un identificador controlado por un atacante o procedente de un registro manipulado contiene caracteres que rompan el contexto de cadena/atributo, podría alterar el manejador inline. El impacto potencial incluye ejecución de código en el origen de Blogbaza al renderizar la tarjeta.

**Límites de la evidencia:** el endpoint de creación es administrativo y está protegido por `requireAdmin`; no se ha demostrado que una persona no autorizada pueda crear registros. Sin embargo, el código sí acepta IDs arbitrarios desde una solicitud administrativa autenticada. El patrón de inyección en el manejador inline está confirmado y el origen de explotación queda condicionado a una cuenta administrativa comprometida, un administrador malicioso o un flujo futuro que permita datos no confiables. No se ha reproducido ejecución en navegador.

**Corrección recomendada:**
1. Eliminar los manejadores inline y usar `data-post-id` con `addEventListener`.
2. Leer el ID desde `dataset` y pasarlo como dato, nunca como código fuente.
3. Validar el formato de ID en el servidor y en el cliente según los formatos históricos realmente admitidos.
4. Revisar también los manejadores inline del panel administrativo que interpolan `item.id`, especialmente las acciones de editar, eliminar y destacar.

## 4. Controles positivos observados

### Posts públicos

`public/js/posts.js` dispone de `sanitizePostHtml()`, que:
- parsea el contenido mediante DOMParser;
- usa allowlist de etiquetas;
- elimina etiquetas activas/peligrosas;
- elimina atributos no permitidos;
- valida `href` y `src` para HTTP/HTTPS y `mailto:` en enlaces;
- agrega `noopener noreferrer` para enlaces `target="_blank"`.

La vista modal usa ese sanitizador para el cuerpo principal. Esto reduce el riesgo en el cuerpo público, aunque no corrige el contexto inline del ID en las tarjetas.

### Noticias

`public/js/news-preview.js` normaliza medios a HTTP/HTTPS. Los vídeos se limitan a hosts de medios de X y las URLs de artículos se validan antes de crear enlaces. La descripción completa se convierte en texto y se escapa antes de crear párrafos, en vez de insertarse como HTML de origen.

### Repositorios

`public/js/repos.js` cuenta con `sanitizeRepoHtml()` y `safeRepoUrl()` para el contenido extendido y enlaces de repositorios. No se encontró en esta fase un bypass evidente de esas funciones en los fragmentos revisados.

## 5. Otras observaciones

- La vista previa administrativa también inserta enlaces de botones con URL filtradas por `validAdminLink()`; esa función permite solo HTTP/HTTPS.
- Los campos de texto de reportes y tickets revisados se escapan antes de insertarse en HTML.
- La lista administrativa de publicaciones contiene otros manejadores inline con IDs interpolados (`setFeatured`, `startEditingItem`, `deleteItem`). Se recomienda migrarlos junto con BB-SEC-020 para evitar corregir solo el renderizador público.
- La presencia de `innerHTML` por sí sola no constituye vulnerabilidad: los estados estáticos y el contenido escapado/sanitizado son usos distintos. Los puntos registrados se basan en entradas dinámicas y en el contexto concreto donde se insertan.

## 6. Estado de verificación

- Revisión estática de editor/vista previa: realizada.
- Revisión de sanitizador público de posts: realizada.
- Revisión de renderizador de noticias/repositorios: realizada.
- Payloads de prueba en navegador: no ejecutados.
- Pruebas de integración/API: no ejecutadas.
- Build: no ejecutado.
- Despliegue: no realizado.
- Código funcional modificado: no.

## 7. Siguiente paso recomendado

Antes de corregir, trazar los formatos de ID que existen en todos los tipos de contenido y confirmar si alguna fuente pública, importación o catálogo externo puede aportar IDs no generados por el servidor. Después, corregir el contexto inline con listeners y compartir una única política de sanitización para vista previa y salida pública.
