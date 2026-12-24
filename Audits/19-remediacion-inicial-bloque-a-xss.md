# Remediación inicial del bloque A — XSS y contextos inseguros

**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Alcance:** primera tanda de correcciones de BB-SEC-001, BB-SEC-002, BB-SEC-003/014, BB-SEC-019, BB-SEC-020 y BB-SEC-021.  
**Estado:** cambios aplicados en código; validación dinámica pendiente.

## 1. Cambios realizados

### BB-SEC-001 y BB-SEC-021 — modal de repositorios en Inicio
Archivo: `public/js/home.js`

- Se añadió `safeRepoHttpUrl()`, que admite únicamente destinos HTTP/HTTPS.
- Se añadió `sanitizeRepoDescription()`, basada en una lista permitida de etiquetas de formato editorial. Se eliminan atributos arbitrarios, eventos, elementos activos y enlaces con protocolos no permitidos.
- Se escaparon título, autor, versión, metadatos y etiquetas de descargas antes de insertarlos en el HTML.
- Se validan las URLs de descarga, sitio web, notas de versión, portada y logo.
- Se escapa el ID utilizado en los atributos `data-repo-id` del modal de interacciones.
- También se escapa el resumen de noticias de Inicio después de retirar etiquetas HTML, para que el texto resultante no vuelva a entrar sin codificación en un contexto HTML.
- Se mantiene el formato editorial básico y la estructura visual existente.

Commits:
- `dd817af9ee8dd20c1c3c9ff7de3f6484e18c2cee`
- `cf7cfa2edeba3d81c8479a7307beb8cc8878055a`
- `8fc15d460c45fd63753c2c39770869d509159618`

### BB-SEC-002 — acciones del catálogo en Admin
Archivo: `public/js/admin.js`

- Se eliminaron los manejadores inline que interpolaban el ID del emulador y los IDs de contenido.
- Las acciones de visibilidad, destacar, editar y eliminar ahora usan atributos `data-*` y un único manejador delegado `addEventListener`.
- Se restringen los tipos de contenido aceptados para las acciones de editar, destacar y eliminar.
- Se corrigió el marcado del atributo `data-next-visible` durante la revisión posterior.

Commits:
- `19da150f588d0050e9668debd126c15d43156c03`
- `06643d110812ff4234f0091d8e45477fb3c2def9`

### BB-SEC-003 / BB-SEC-014 — tarjetas de vídeos
Archivo: `public/js/videos.js`

- Se eliminó el `onclick` dinámico que insertaba la URL y el ID de vídeo dentro de una cadena JavaScript.
- Las tarjetas usan `data-video-url` y `data-video-id`, con eventos de clic y teclado registrados desde JavaScript.
- Se conserva la validación del ID de YouTube al abrir el reproductor.

Commit:
- `9f011a0fdc62e4e01479721df536044e5892d589`

### BB-SEC-019 — vista previa administrativa
Archivo: `public/js/admin.js`

- Se añadió `sanitizeAdminPreviewHtml()` para conservar formato editorial básico mediante una lista permitida.
- Se eliminan atributos arbitrarios y se validan los enlaces antes de renderizar el contenido del editor en la vista previa.

Commit:
- `7090a0c0f6da19d4735f256d1fa563dfcf49c0ee`

### BB-SEC-020 — tarjetas públicas de publicaciones
Archivo: `public/js/posts.js`

- Se sustituyeron los manejadores inline que interpolaban el ID del post por `data-post-id`.
- Las tarjetas compactas, de lista y detalladas usan eventos de clic y teclado registrados desde JavaScript.

Commit:
- `00f677f31deeb232105ce60ba98def308e214e15`

## 2. Estado de los hallazgos

| Hallazgo | Estado del cambio |
|---|---|
| BB-SEC-001 | Mitigación aplicada en el modal de Inicio; pendiente prueba en navegador |
| BB-SEC-002 | Manejadores inline dinámicos eliminados en la gestión Admin; pendiente prueba de flujo |
| BB-SEC-003 / BB-SEC-014 | Manejador inline de tarjetas de vídeo eliminado; pendiente prueba de reproducción |
| BB-SEC-019 | Sanitizador aplicado a la vista previa Admin; pendiente matriz de cargas |
| BB-SEC-020 | IDs de tarjetas públicas y acciones Admin migrados a atributos de datos/eventos; pendiente revisar otros sinks y probar |
| BB-SEC-021 | URLs del modal de repositorios validadas HTTP/HTTPS; pendiente probar protocolos maliciosos y navegación |

Este estado significa **corregido o mitigado en código**, no validado en producción. La revisión estática posterior debe confirmar que no quedan rutas alternativas que reproduzcan el mismo patrón.

## 3. Verificaciones realizadas

- Se volvieron a leer los archivos modificados desde GitHub y se comprobaron sus SHA actuales.
- Se comprobó por búsqueda textual la eliminación de los manejadores dinámicos identificados en vídeos, posts y acciones de gestión Admin.
- Se comprobó que los puntos principales del modal de repositorios llaman al sanitizador y al validador de URL.
- No se encontraron ejecuciones de GitHub Actions asociadas al último commit de esta tanda.

## 4. Verificaciones pendientes

- No se ejecutó build ni análisis sintáctico local de los scripts.
- No se ejecutaron pruebas unitarias del sanitizador.
- No se ejecutaron pruebas de navegador/E2E con cargas XSS en texto, atributos, URLs, SVG, HTML activo y enlaces.
- No se probó el reproductor con IDs de YouTube válidos e inválidos.
- No se verificó la vista previa frente a todos los formatos editoriales que usa la aplicación.
- No se desplegó a Cloudflare.

## 5. Próximos pasos

1. Revisar cualquier otro sink de HTML/JavaScript relacionado con BB-SEC-001 a BB-SEC-020.
2. Preparar pruebas automatizadas de sanitización y de eventos DOM.
3. Ejecutar build y pruebas de navegador en un entorno de validación.
4. Solo después de obtener evidencia, cambiar el estado de los hallazgos a «validado en pruebas».

**No se declara cerrado ningún hallazgo en producción.**