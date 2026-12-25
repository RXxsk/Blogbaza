# Auditoría 36 — Entrada pública del Worker y automatización de validaciones

**Proyecto:** Blogbaza  
**Rama:** `version2`  
**Fecha:** 24 de diciembre de 2026  
**Referencia:** `9a997e52083f0230b645d74e3a0125f7d79c9230`  
**Alcance:** configuración Cloudflare versionada, Pages Functions proxy, Worker y árbol de GitHub Actions.  
**Tipo:** auditoría estática de arquitectura y controles de entrega.

## 1. Resultado ejecutivo

Se confirma que la API Worker tiene habilitado el endpoint público `workers.dev` y que Pages Functions reenvía solicitudes a ese mismo origen. También se confirma que la rama no contiene archivos bajo `.github/workflows/`, por lo que no hay workflows de CI versionados en `version2`.

No se ha demostrado un bypass de autenticación ni una explotación remota. El riesgo principal es de superficie y de consistencia de controles: cualquier regla aplicada únicamente en Pages podría no cubrir el acceso directo al Worker. La configuración efectiva de WAF, rate limiting, custom domains y reglas de zona no está disponible en el repositorio y requiere comprobación en Cloudflare Dashboard.

## 2. Evidencia revisada

### 2.1 Worker con entrada pública directa

En `wrangler.toml`:
- `main = "cloudflare/worker.js"`
- `workers_dev = true`
- Binding D1 `DB` configurado.
- No se observa un custom domain ni un service binding para el proxy.

El Worker se publica en `https://blogbaza-api.rxxsk8.workers.dev`. Las Pages Functions `functions/api/[[path]].js`, `functions/api/auth/[[path]].js` y `functions/api/repos/interactions/[[path]].js` usan explícitamente ese mismo origen como upstream.

**Interpretación:** el proxy de Pages no es la única entrada de red a la API. Deshabilitar `workers_dev` ahora rompería el upstream codificado en las Pages Functions, salvo que antes se migre a un custom domain o a otra conectividad soportada.

### 2.2 Controles dentro del Worker

La API aplica autenticación de sesión Discord o administrativa en las rutas privadas revisadas. Las operaciones administrativas pasan por `requireAdmin()`; los recursos de usuario consultan la identidad de la sesión y filtran por propietario en las consultas revisadas.

Sin embargo, algunas rutas de escritura aceptan un `Origin` ausente sin exigir `Sec-Fetch-Site: same-origin`; esta observación ya está registrada en BB-SEC-012. CORS con `Access-Control-Allow-Origin: *` no es un control de autorización y no debe considerarse sustituto de validación de sesión, rol, CSRF o rate limiting.

No se ha probado que el endpoint directo permita acceder a cookies de Pages: las cookies host-only no se comparten automáticamente con el dominio `workers.dev`. Tampoco se ha verificado qué reglas WAF o rate limits están aplicadas en Cloudflare.

### 2.3 Ausencia de CI versionado

La inspección recursiva del árbol de `version2` no encontró archivos en `.github/workflows/`.

No hay evidencia en la rama de una pipeline automática que ejecute, al menos:
- análisis sintáctico de JavaScript de Worker y Pages Functions;
- build configurado para la arquitectura activa;
- pruebas unitarias/integración;
- análisis de dependencias y secretos.

Esto no prueba que no existan controles externos en GitHub o Cloudflare; solo que no hay workflows en el árbol revisado.

## 3. Hallazgo BB-SEC-031 — Entrada directa del Worker y controles de borde potencialmente divergentes

**Prioridad:** Media / configuración pendiente.  
**Estado:** Confirmado como superficie pública; bypass de controles externos no demostrado.

**Evidencia:** `workers_dev = true` en `wrangler.toml`; las Pages Functions reenvían a `blogbaza-api.rxxsk8.workers.dev`.

**Riesgo:** si se configuran reglas de seguridad, rate limiting, restricciones geográficas o controles de tráfico únicamente sobre el dominio Pages, las solicitudes directas al Worker podrían no recibir el mismo tratamiento. Las rutas públicas también quedan expuestas directamente, aunque su contenido sea intencionalmente público.

**No afirmado:** no se ha encontrado un bypass de autorización, ni se ha demostrado que los endpoints privados acepten una sesión de otra persona. La autorización dentro del Worker debe seguir siendo la barrera primaria.

**Recomendaciones:**
1. Inventariar en Dashboard las rutas, dominios, WAF y rate limits efectivos para Pages y Worker.
2. Aplicar los límites críticos en el propio Worker o en una capa de borde que cubra también el hostname `workers.dev`.
3. Evaluar un custom domain o service binding para el origen interno y retirar `workers_dev` solo después de migrar y probar todos los proxies, OAuth, cookies, cron y health checks.
4. Mantener autenticación/autorización en cada handler; nunca confiar en que la solicitud pasó por Pages.
5. Incorporar una prueba HTTP que compare las respuestas esperadas a través de Pages y del origen Worker para rutas públicas y privadas.

## 4. Hallazgo de proceso — Ausencia de CI en la rama

**Prioridad:** Media / calidad de entrega.  
**Estado:** Confirmado en el árbol inspeccionado; no es una vulnerabilidad de ejecución por sí sola.

Sin workflows versionados, los cambios de seguridad pueden llegar a la rama sin una comprobación reproducible de sintaxis, build o pruebas. Esto aumenta el riesgo de regresiones, especialmente en Pages Functions y Worker.

**Recomendación:** incorporar un workflow de CI no desplegable que valide sintaxis de todos los JS activos, ejecute el build que realmente use Cloudflare Pages y corra pruebas automatizadas. No debe ejecutar despliegues ni requerir secretos de producción. Antes de definir el comando de build hay que confirmar el Build command y el Root directory reales del proyecto Pages en Cloudflare; el `package.json` raíz conserva scripts Node heredados y no debe asumirse como pipeline de Pages.

## 5. Acciones no ejecutadas

- No se modificó `wrangler.toml` ni código de runtime.
- No se deshabilitó `workers_dev`.
- No se creó un workflow CI sin confirmar antes el build real de Pages.
- No se consultó Cloudflare Dashboard ni reglas WAF/rate limit externas.
- No se ejecutaron pruebas HTTP en el entorno publicado.
- No se desplegó.

## 6. Criterios para cerrar BB-SEC-031

- Evidencia de Dashboard de las reglas que cubren el Worker y Pages.
- Pruebas comparativas del acceso a rutas públicas y privadas desde ambos orígenes.
- Rate limits efectivos comprobados en rutas de coste elevado.
- Si se migra el origen, prueba de proxy OAuth, cookies, API, cron y health antes de desactivar `workers.dev`.
