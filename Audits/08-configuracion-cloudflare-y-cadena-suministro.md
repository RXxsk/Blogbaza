# Auditoría de configuración Cloudflare y cadena de suministro

**Proyecto:** Blogbaza  
**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Tipo:** revisión estática de configuración, dependencias y automatización.

## 1. Alcance

Se revisaron:

- `wrangler.toml`
- `package.json` y `package-lock.json` (lockfile v3; 105 paquetes instalados declarados)
- `.gitignore`
- `_redirects` y `public/_redirects`
- `scripts/build-components.js`
- `server.js`
- cabecera y referencias de importación de `cloudflare/worker.js`
- árbol completo de archivos para localizar workflows, archivos `_headers`, configuración de Dependabot y archivos de credenciales.

No se accedió al Dashboard privado de Cloudflare, no se ejecutó `npm audit` en un entorno instalado, no se hizo escaneo de secretos con un motor especializado y no se confirmó qué servicio está desplegado actualmente.

## 2. Hallazgo nuevo

### BB-SEC-022 — Dependencias Node heredadas con versiones afectadas por avisos de seguridad

**Prioridad:** Alta condicional (CVSS 7.5 para el componente afectado, no para la aplicación completa).  
**Estado:** Defecto de dependencias confirmado en el lockfile; exposición en producción pendiente de confirmar.

**Evidencia del repositorio:**

- `package.json` declara `express: ^4.22.2`.
- `package-lock.json` fija `express@4.22.2`, `body-parser@1.20.6`, `qs@6.15.3` y `proxy-addr@2.0.7`.
- `server.js` ejecuta `app.use(express.json())` sin opciones adicionales. Express usa `body-parser` para este middleware.
- `package.json` mantiene el script `start: node server.js`, por lo que existe un camino de ejecución Node explícito.
- La configuración principal de Cloudflare apunta a `cloudflare/worker.js`; el Worker revisado no importa paquetes Node mediante `require()` ni imports de módulos. Las Pages Functions revisadas actúan como proxies. Por ello, no se debe asumir que estos paquetes forman parte del runtime Worker principal.

**Vulnerabilidad de impacto alto:**

El aviso oficial GHSA-27r3-jxmh-p828 / CVE-2026-111181 afecta a `body-parser` en versiones anteriores a `1.20.9` en la rama 1.x. La versión bloqueada, `1.20.6`, está dentro del rango afectado. El aviso describe una denegación de servicio: una solicitud HTTP con cuerpo comprimido especialmente formado puede desencadenar una excepción no capturada y terminar el proceso que usa el parser con sus opciones predeterminadas. La corrección publicada para 1.x es `1.20.9`.

Fuentes del aviso del mantenedor y GitHub Advisory Database:

- https://github.com/advisories/GHSA-27r3-jxmh-p828
- https://github.com/expressjs/body-parser/releases/tag/1.20.9

**Condición de exposición:** el código de `server.js` utiliza el parser vulnerable, pero no se ha confirmado que `npm start`/Render u otro hosting Node esté activo y expuesto a Internet. Si solo se utiliza Cloudflare Pages + Worker, este vector de `body-parser` no debe atribuirse automáticamente al Worker.

**Otros paquetes que requieren actualización y análisis de alcanzabilidad:**

| Paquete bloqueado | Aviso / condición | Lectura para Blogbaza |
|---|---|---|
| `proxy-addr@2.0.7` | GHSA-jqcg-44mw-7w3h / CVE-2026-90711; versiones anteriores a 2.0.8. La explotación requiere configurar una subred de confianza IPv4-mapped IPv6 con prefijo incorrecto, lo que permite falsificar `X-Forwarded-For`. | No se encontró configuración `trust proxy` en `server.js`; no se declara explotable en la configuración actual revisada. Actualizar antes de habilitar esa configuración. |
| `qs@6.15.3` | GHSA-x5fp-wj9c-mxmx / CVE-2026-82562, y GHSA-6pq8-jhm2-2vcw / CVE-2026-110816. Los escenarios dependen de opciones específicas de parsing/serialización con formato comma y de datos controlados por atacante. | No se encontró en `server.js` configuración `comma: true` ni llamada explícita a `qs.stringify(..., { arrayFormat: 'comma' })`. Riesgo de dependencia pendiente, no explotación confirmada. |
| `express@4.22.2` | La versión está fijada en el lockfile. La revisión no atribuye una CVE específica a Express por sí solo en esta fase. | Actualizar Express y regenerar el lockfile junto con la revisión de sus dependencias transitivas, sin usar `--force` a ciegas. |

Fuentes para los paquetes transitivos:

- https://github.com/advisories/GHSA-jqcg-44mw-7w3h
- https://github.com/advisories/GHSA-x5fp-wj9c-mxmx
- https://github.com/advisories/GHSA-6pq8-jhm2-2vcw

**Corrección recomendada cuando se abra la fase de remediación:**

1. Confirmar primero si `server.js` sigue desplegado; si no, planificar la retirada de ese runtime heredado únicamente después de comprobar que ningún entorno depende de él.
2. Si sigue activo, actualizar al menos `body-parser` a `1.20.9` o superior compatible, junto con las versiones transitivas corregidas de `qs` y `proxy-addr`.
3. Revisar compatibilidad de Express y actualizar de forma controlada, con lockfile reproducible.
4. Ejecutar `npm audit`, pruebas de rutas y pruebas de carga/cuerpos comprimidos en un entorno de staging. No ejecutar pruebas de denegación de servicio contra producción.
5. Mantener el parser con límites de tamaño explícitos y valorar rechazar cuerpos comprimidos si el producto no los necesita.

## 3. Configuración Cloudflare

### 3.1 Wrangler

El archivo `wrangler.toml` configura:

- Worker `blogbaza-api`, entrypoint `cloudflare/worker.js`.
- `compatibility_date = "2026-12-09"`.
- `workers_dev = true`.
- Binding D1 `DB`.
- Variables no secretas de identificación de cuenta, base de datos y cliente Discord.
- Cron cada 30 minutos.

No se encontraron secretos de autenticación en el bloque `[vars]`. Los identificadores de cuenta, base de datos y cliente OAuth son identificadores de configuración, no credenciales secretas por sí mismos. No se debe mover un secreto real a `[vars]`; debe configurarse con el mecanismo de secretos de Cloudflare.

`workers_dev = true` habilita el hostname público `workers.dev`; no es una vulnerabilidad por sí solo y puede ser intencional para el endpoint API actual. Queda pendiente verificar en Dashboard si existe algún dominio/ruta adicional y si el hostname alternativo debe permanecer habilitado.

### 3.2 Cabeceras y reglas de Pages

No existe un archivo `_headers` en el árbol revisado. Esto refuerza el seguimiento de BB-SEC-010, pero no prueba que falten cabeceras en producción: Cloudflare puede inyectarlas desde reglas del Dashboard. Los archivos `_redirects` solo contienen un comentario sobre las rutas de perfil; no se identificó una regla de redirección activa.

### 3.3 Automatización y CI

No se encontró el directorio `.github/workflows/` ni workflows de GitHub Actions en la rama revisada. Tampoco se encontró configuración de Dependabot o Renovate.

**Impacto:** no hay evidencia en el repositorio de un pipeline automatizado que ejecute build/tests, escaneo de dependencias o revisión de cambios antes de integrar. Es una brecha de proceso y detección temprana, no una vulnerabilidad explotable por sí sola.

**Recomendación:** añadir posteriormente un workflow mínimo que use `npm ci`, ejecute build y tests, y reporte `npm audit`; restringir permisos del token a solo lectura salvo jobs que requieran escritura, y fijar las acciones externas a versiones/SHAs revisados.

## 4. Gestión de dependencias y build

- Existe `package-lock.json` con lockfile v3 e integridades de paquetes; esto es un control positivo de reproducibilidad.
- Las cinco dependencias principales están declaradas bajo `dependencies`; no hay `devDependencies`.
- No se declaran scripts `test`, `lint` o `audit`; solo `start`, `dev` y `build`.
- No se encontró `engines`, `.nvmrc` o archivo equivalente que fije la versión de Node para el runtime heredado.
- El script `scripts/build-components.js` copia `public` a `dist` y compone HTML local desde plantillas y configuración. En la inspección no se observó ejecución de comandos externos ni descarga remota en ese script.
- `.gitignore` excluye `.env`, `node_modules/` y `dist/`. No se encontraron archivos con nombres típicos de credenciales, claves privadas o certificados en el árbol. Esto no sustituye un escaneo histórico de secretos del repositorio.

## 5. Controles positivos observados

- `wrangler.toml` separa variables de identificación de los secretos que deben mantenerse fuera del repositorio.
- El Worker principal no importa el stack Express heredado.
- El lockfile fija versiones e integridades de dependencias.
- El script de build usa archivos locales del repositorio y produce `dist/`.
- `.env`, `node_modules/` y `dist/` están ignorados por Git.

## 6. Plan de seguimiento

1. Confirmar el inventario real de despliegues y determinar si `server.js` está activo.
2. Corregir BB-SEC-022 si el runtime Node se utiliza; si no se utiliza, retirar el runtime solo con evidencia de que no hay dependencias operativas.
3. Verificar las cabeceras HTTP reales de Pages y Worker y cerrar BB-SEC-010 con evidencia.
4. Revisar en Cloudflare Dashboard los dominios, rutas, secretos, reglas y exposición de `workers.dev`.
5. Incorporar CI, escaneo de dependencias y pruebas automatizadas en una fase independiente.

## 7. Estado de verificación

- Revisión estática de configuración y archivos de dependencias: realizada.
- Comparación de versiones bloqueadas con avisos públicos actuales: realizada para los avisos citados.
- Confirmación de exposición de `server.js` en producción: pendiente.
- Ejecución de `npm audit`: no realizada.
- Instalación limpia con `npm ci`: no realizada.
- Build: no ejecutado.
- Pruebas HTTP, Node runtime y navegador: no realizadas.
- Acceso al Dashboard Cloudflare: no realizado.
- Escaneo especializado de secretos e historial Git: no realizado.
- Código funcional modificado: no.
- Despliegue: no realizado.
