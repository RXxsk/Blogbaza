# Auditoría 10 — Límites efectivos de entrada y respuestas upstream

**Rama:** `version2`  
**Componente principal:** `cloudflare/worker.js`  
**Tipo:** revisión estática de límites de memoria y procesamiento en el Worker.  
**Alcance:** lectura de cuerpos HTTP entrantes y respuestas de proveedores externos. No se enviaron cargas de prueba ni se ejecutaron pruebas contra producción.

## Resumen

Se identificaron dos problemas relacionados, pero distintos, de límites de tamaño:

- **BB-SEC-023:** `readBodyLimited()` verifica el tamaño real después de ejecutar `request.text()`. Si el encabezado `Content-Length` no existe o no refleja el tamaño real, el cuerpo completo ya se ha almacenado en memoria antes de responder 413.
- **BB-SEC-024:** varios fetch externos consumen la respuesta completa mediante `text()`, `arrayBuffer()` o `json()` antes de comprobar el tamaño, o no establecen límite alguno. Incluye una ruta pública de YouTube y catálogos externos.

Estos hallazgos no implican ejecución de código ni acceso a datos; son riesgos de disponibilidad y consumo de memoria/CPU.

## BB-SEC-023 — El helper readBodyLimited no impone un límite durante la lectura

**Prioridad:** Media  
**Estado:** defecto estático confirmado; impacto de disponibilidad potencial.  
**Ubicación:** `cloudflare/worker.js`, función `readBodyLimited(request, maxBytes)`, aproximadamente líneas 648–655.

Código revisado:

```js
async function readBodyLimited(request, maxBytes) {
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > maxBytes) return { __tooLarge: true };
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > maxBytes) return { __tooLarge: true };
    return JSON.parse(raw);
  } catch { return null; }
}
```

**Observación:** el límite basado en `Content-Length` rechaza temprano únicamente cuando el encabezado declara un valor superior. Cuando el encabezado está ausente o no es fiable, `request.text()` lee el cuerpo completo y lo materializa antes de medir los bytes. Por tanto, el chequeo posterior devuelve 413 pero no evita la asignación de memoria que se pretendía limitar.

**Rutas afectadas por el helper:** login administrativo (8 KB), creación de reportes (4 KB), mensajes de tickets (4 KB) y acciones de escritura/typing que usan límites menores. El alcance exacto depende de cada llamada a `readBodyLimited()`.

**Impacto posible:** un cliente puede enviar un cuerpo grande sin un `Content-Length` útil y provocar consumo de memoria y CPU antes de que el Worker lo rechace. La exposición y el volumen efectivo dependen de las restricciones de Cloudflare en el borde; no se probó un agotamiento ni un bypass de límites de plataforma.

**Dirección de corrección:** leer `request.body` como stream, acumular bytes con un contador y cancelar inmediatamente al superar `maxBytes`; después decodificar y parsear JSON. Mantener el chequeo temprano de `Content-Length` como optimización, no como único control. Tratar cuerpo vacío, JSON inválido y stream interrumpido de forma explícita.

**Relación con BB-SEC-006/016:** complementa esos hallazgos. Esos informes detectaron rutas que usan `readBody()` sin límite; BB-SEC-023 muestra que las rutas que sí usan el helper limitado tampoco obtienen un límite de memoria estricto durante la lectura.

## BB-SEC-024 — Respuestas de proveedores externos se materializan antes de aplicar límites

**Prioridad:** Media  
**Estado:** defecto estático confirmado; riesgo de disponibilidad potencial condicionado por tamaño/respuesta del proveedor.  
**Ubicaciones principales en `cloudflare/worker.js`:**

- `extractPageImages()`: `response.text()` ocurre antes de comprobar si el HTML supera 4 MB (aprox. líneas 272–275).
- `fetchRssNewsFeed()`: `response.arrayBuffer()` materializa todo el RSS antes de comprobar 5 MB (aprox. líneas 1603–1606).
- `fetchXProfileTimeline()`: `response.text()` materializa la respuesta antes de comprobar 5 MB (aprox. líneas 1646–1650).
- `getYoutubeVideoPage()`: descarga HTML de YouTube con `pageResponse.text()` y parsea JSON de continuación con `response.json()` sin un límite de bytes visible (aprox. líneas 517–533).
- `getEmulatorCatalog()`: consume el JSON del catálogo remoto con `upstream.json()` sin un límite de bytes visible (aprox. líneas 417–427).
- La lectura de CSS de estilos externos también verifica `Content-Length` y el tamaño de texto después de `styleResponse.text()` (aprox. líneas 378–390).

**Observación:** las comprobaciones de tamaño que ocurren después de `text()` o `arrayBuffer()` no evitan la asignación de memoria completa. En las rutas que usan `json()` sin límite, no existe una comprobación de tamaño previa ni posterior equivalente.

**Superficie:** la paginación de YouTube es pública y ya está relacionada con BB-SEC-015 (abuso de consultas upstream). El catálogo de emuladores también se consulta desde rutas públicas. RSS/X y extracción de imágenes están ligados a flujos administrativos o programados, por lo que su exposición es más limitada.

**Impacto posible:** una respuesta externa inesperadamente grande, malformada o comprometida puede elevar el uso de memoria y CPU del Worker, especialmente si se procesan objetos JSON profundamente anidados o colecciones muy grandes. No se ha demostrado que los proveedores entreguen actualmente respuestas de ese tipo.

**Dirección de corrección:** crear un helper común para leer streams de respuesta con un máximo de bytes, cancelando el reader al superar el umbral. Aplicarlo antes de decodificar HTML/XML/JSON; añadir límites explícitos a YouTube y catálogo. Para JSON, leer primero un stream acotado y luego ejecutar `JSON.parse`. Añadir también límites de cantidad/profundidad a recorridos recursivos de estructuras externas como `walkYoutube()`.

## Controles positivos observados

- El login limita el tamaño lógico esperado y el número de intentos.
- La paginación de YouTube limita la longitud del token de continuación a 12.000 caracteres y configura caché upstream.
- La extracción de imágenes limita redirecciones y el tamaño declarado de la página; el problema señalado es que el tamaño real se comprueba después de leer.
- RSS y X aplican límites de longitud después de la descarga, por lo que ya existe una intención de limitar datos, aunque el control no es streaming.

## Prioridad sugerida

1. Corregir BB-SEC-023 con lectura streaming y cancelación inmediata: afecta a varias rutas que ya intentan usar límites.
2. Corregir BB-SEC-024 empezando por YouTube y catálogo público, y después los flujos administrativos RSS/X/extracción.
3. Mantener BB-SEC-015 separado: limita abuso de consultas/paginación, mientras BB-SEC-024 trata el tamaño de cada respuesta upstream.

## Límites de verificación

- No se enviaron solicitudes HTTP de gran tamaño.
- No se simularon respuestas externas grandes o malformadas.
- No se ejecutaron pruebas de navegador, D1, build, `npm audit` ni despliegue.
- No se modificó código funcional.

