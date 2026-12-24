# Auditoría 14 — validación de URLs, SSRF y solicitudes salientes

**Rama:** `version2`  
**Archivo principal:** `cloudflare/worker.js`  
**Fecha:** 23 de diciembre de 2026  
**Tipo:** inspección estática de URLs controladas por usuario/administración y destinos de `fetch()`.

## 1. Resumen ejecutivo

Se revisaron las URLs de imágenes de perfil, descargas de imágenes, extracción de imágenes de páginas, fuentes RSS y proveedores externos de noticias/YouTube.

Se encontró una brecha de defensa en profundidad en las validaciones de URLs públicas: las funciones rechazan varios formatos de IP literal y nombres locales comunes, pero no resuelven el hostname ni comprueban que las direcciones IP resultantes sean públicas. Un hostname controlado por el usuario que resuelva a una dirección privada podría superar la validación sintáctica. El impacto real depende de las restricciones de salida de red de Cloudflare Workers, que no se probaron.

Se añade **BB-SEC-025 — posible SSRF mediante hostname que resuelve a IP privada**, con prioridad media potencial y sin explotación confirmada.

También se observó que la descarga pública de imágenes no define un timeout explícito en su `fetch()`; conserva límite de redirecciones y de 15 MB en el cuerpo. Se documenta como endurecimiento de disponibilidad, relacionado con BB-SEC-007 y BB-SEC-024.

## 2. BB-SEC-025 — validación SSRF sin comprobación de resolución DNS

**Prioridad:** Media potencial  
**Estado:** pendiente de validación dinámica; no se confirma acceso a red interna.

### Ubicaciones

- `validateProfileImageUrl()`, aproximadamente líneas 883–897.
- POST `/api/profiles/:username/image-download`, aproximadamente líneas 1131–1192.
- `validatePublicPageUrl()`, aproximadamente líneas 66–77, utilizada por extracción de imágenes.
- `validateRssFeedUrl()`, aproximadamente líneas 1562–1569, utilizada por las fuentes RSS.

### Evidencia

Las validaciones comprueban HTTPS/HTTP, credenciales embebidas, puerto y varias formas de host local/IP literal. Sin embargo, la decisión se basa en el texto del hostname. No hay una resolución DNS visible ni una comprobación de que todas las direcciones IPv4/IPv6 resultantes pertenezcan a rangos públicos.

En el caso de imágenes de perfil, una cuenta autenticada puede guardar una URL HTTPS de su propia imagen. La ruta pública de descarga recupera esa URL desde D1 y ejecuta `fetch(targetUrl)`. Las redirecciones se limitan y se vuelven a validar, pero cada destino sigue pasando por la misma validación sintáctica.

Las funciones de extracción de páginas y RSS también aceptan dominios que pasan los controles sintácticos y hacen solicitudes salientes. Esas rutas administrativas requieren permisos de administrador, mientras que el flujo de imagen de perfil es accesible públicamente una vez que el perfil contiene la URL.

### Impacto posible

Si la infraestructura de salida permitiera resolver y conectar a direcciones privadas, un hostname externo controlado por un atacante podría apuntar a una dirección privada o cambiar su resolución. Esto podría convertir el Worker en un proxy hacia servicios internos. No se afirma que Cloudflare permita esas conexiones: el comportamiento depende de las protecciones de red del runtime.

### Recomendación

- Verificar la política vigente de Cloudflare Workers para conexiones a IP privadas y documentarla.
- Aplicar una comprobación de IP pública a todas las direcciones resueltas, incluyendo IPv4, IPv6, IPv4-mapped IPv6 y rangos reservados.
- Evitar validaciones basadas solo en expresiones regulares de hostname.
- Prevenir rebinding DNS: vincular la resolución validada al destino de conexión cuando la plataforma lo permita, o usar un proxy/servicio de descarga con controles de salida.
- Mantener validación de cada redirección y limitar protocolos a HTTPS.
- Añadir pruebas con IPs literales, representaciones IPv4 no canónicas, dominios que resuelven a loopback/RFC1918/link-local y redirecciones a destinos bloqueados.

## 3. Descarga pública de imágenes — timeout de solicitud

**Ubicación:** POST `/api/profiles/:username/image-download`.

El flujo limita a cuatro redirecciones y lee el cuerpo por streaming con un máximo de 15 MB, cancelando el stream cuando excede el límite. Estos son controles positivos. Sin embargo, el `fetch()` no especifica un `AbortSignal.timeout()`, a diferencia de otras solicitudes salientes revisadas.

**Impacto posible:** un servidor remoto lento o que no complete la respuesta podría mantener solicitudes abiertas hasta que el runtime termine la ejecución. No se midió el impacto ni se confirmó un agotamiento de recursos.

**Recomendación:** definir un timeout explícito, conservar el límite de bytes y cancelar el reader ante errores/timeout. Añadir límites de frecuencia por IP/recurso (BB-SEC-007).

## 4. Controles positivos observados

- La descarga de imágenes valida el URL guardado antes de solicitarlo.
- Se limita el número de redirecciones y se vuelve a validar cada destino.
- Se exige un Content-Type de imagen y se limita el cuerpo recibido a 15 MB con lectura streaming.
- La extracción de páginas usa redirección manual, máximo de redirecciones y timeout de 15 segundos.
- Las hojas CSS extraídas se restringen al mismo hostname de la página y se limitan en tamaño.
- Las URLs RSS exigen HTTPS y cada redirección vuelve a pasar por la validación.
- Los URLs de imágenes RSS se parsean y restringen a HTTP/HTTPS antes de guardarse como medios.
- Los endpoints administrativos de extracción/RSS están dentro de la protección `requireAdmin()`.

## 5. Otras fuentes externas

- Catálogo Emulation Revival: URL upstream fija, pero el JSON se parsea sin límite streaming efectivo (BB-SEC-024).
- YouTube: URLs upstream fijas, pero la página inicial y la respuesta JSON de continuación no tienen límite de bytes efectivo (BB-SEC-024).
- X/RSS: endpoints de proveedores fijados; los handles se codifican en la ruta. El tamaño se comprueba después de materializar parte de las respuestas (BB-SEC-024).
- Extracción de imágenes: el destino de la página lo aporta el administrador y se valida sintácticamente antes de hacer fetch.

No se observó una entrada de URL completamente arbitraria en una ruta pública no autenticada distinta del flujo de imagen de perfil. La capacidad de explotar SSRF depende de la política de red del runtime y no se verificó.

## 6. Verificaciones no realizadas

- No se hicieron solicitudes a IPs privadas, loopback o link-local.
- No se probaron DNS rebinding ni redirecciones hacia direcciones reservadas.
- No se verificaron restricciones de egress del Worker en Cloudflare.
- No se realizaron pruebas de timeout, carga o rate limit.
- No se conectó a D1 ni se ejecutó build/E2E.
- No se modificó código funcional ni se desplegó.

## 7. Seguimiento

Añadir BB-SEC-025 al registro consolidado como riesgo potencial, sin marcarlo como explotable confirmado. Priorizar una verificación de la política de egress de Cloudflare antes de diseñar una mitigación que pueda resultar incompatible con el runtime.


## Actualización de remediación — BB-SEC-025

Se centralizó el bloqueo de hosts locales, IP literales y sufijos reservados para extracción de imágenes, RSS y descarga de imágenes de perfiles. El cambio y sus límites están documentados en [26-remediacion-validacion-hostnames-egress.md](./26-remediacion-validacion-hostnames-egress.md). La resolución DNS a IP pública y la política egress efectiva de Cloudflare siguen sin validarse; DNS rebinding no queda descartado.
