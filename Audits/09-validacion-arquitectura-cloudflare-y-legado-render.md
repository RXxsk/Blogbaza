# Auditoría 09 — Validación de arquitectura activa y descarte del runtime Render/Express

**Rama:** `version2`  
**Repositorio:** `RXxsk/Blogbaza`  
**Alcance:** confirmar la separación entre la arquitectura Cloudflare activa y los componentes heredados de la versión anterior.  
**Tipo:** revisión estática de código y configuración, complementada con la aclaración operativa del responsable del proyecto.

## 1. Contexto operativo confirmado

El responsable del proyecto confirma que Blogbaza ya no utiliza Render, ni mantiene un servicio Node/Express activo, y que la rama `version2` corresponde a la nueva arquitectura Cloudflare. Render y `server.js` pertenecen a la versión antigua que se está descartando y que permanece en `main` como legado histórico.

Esta confirmación cambia la condición de exposición de los hallazgos que dependían de un servicio Render/Node activo: no deben tratarse como vulnerabilidades de la arquitectura desplegada en `version2`.

## 2. Evidencia estática de la rama version2

| Componente | Evidencia | Resultado |
|---|---|---|
| Worker API | `wrangler.toml` define `main = "cloudflare/worker.js"` y el binding D1. | Entry point del backend Cloudflare. |
| Pages API | `functions/api/[[path]].js`, `functions/api/auth/[[path]].js` y `functions/api/repos/interactions/[[path]].js` reenvían solicitudes a `https://blogbaza-api.rxxsk8.workers.dev`. | Proxies de Pages hacia el Worker. |
| Perfil público | `functions/profile/[username].js` sirve el asset `/u` mediante `context.env.ASSETS.fetch()`. | Flujo de Pages Assets. |
| Build de Pages | `scripts/build-components.js` construye `dist/` desde `public/` usando módulos nativos de Node. | No inicia ni importa Express. |
| Frontend | `public/data-loader.js`, `public/js/admin.js`, `home.js` y `repos.js` usan el endpoint del Worker. | Referencias examinadas apuntan a Cloudflare. |
| Worker | `cloudflare/worker.js` no importa `server.js`, Express ni middleware de Node. | Runtime independiente de Express. |

En los archivos de configuración y frontend examinados no se encontraron referencias operativas a dominios `render.com`/ `onrender.com`, ni llamadas a un host Render. Tampoco se encontró un manifiesto de despliegue Render en la rama.

## 3. Componentes heredados todavía presentes en el repositorio

Aunque no forman parte de la arquitectura activa confirmada, la rama aún conserva:

- `server.js`.
- `package.json` con `main: server.js` y scripts locales `start` / `dev` que ejecutan ese archivo.
- Dependencias de Express y middleware heredados, entre ellas `body-parser`, `proxy-addr` y `qs` en el árbol de dependencias.

Estas referencias son residuos de la aplicación anterior y pueden confundir a quien instale dependencias o ejecute los scripts de npm. No constituyen por sí mismas evidencia de que el runtime se esté desplegando. El build de Pages inspeccionado ejecuta `scripts/build-components.js`, no `npm start`.

## 4. Recalificación de hallazgos anteriores

### BB-SEC-022 — body-parser y dependencias del runtime Express heredado

**Estado actualizado: no aplicable al runtime Cloudflare activo / riesgo heredado no expuesto según el contexto operativo confirmado.**

El aviso de seguridad asociado a la versión de `body-parser` sigue siendo relevante para el código Express heredado si alguien lo ejecuta, pero no debe reportarse como vulnerabilidad del Worker, Pages Functions ni D1. El runtime activo usa `cloudflare/worker.js`, no `server.js`.

### BB-SEC-013 — rutas heredadas de server.js

**Estado actualizado: no aplicable a la arquitectura activa.** Los controles más débiles del servidor Express antiguo no se consideran una superficie pública de `version2` mientras ese servidor no se ejecute.

### BB-SEC-010 — cabeceras/CSP

Sin cambios de estado. La ausencia de un archivo `_headers` en el repositorio no permite concluir que las cabeceras estén ausentes en producción; sigue pendiente verificar respuestas HTTP reales o la configuración del panel Cloudflare.

## 5. Recomendación de higiene del repositorio

En una tarea separada de limpieza de legado, se recomienda retirar de `version2` el archivo `server.js`, cambiar `main` y los scripts `start`/`dev` de `package.json` para que no apunten a un servidor obsoleto, y eliminar solo las dependencias que se demuestre que no usa ningún script o herramienta vigente. Antes de borrar dependencias, revisar el lockfile y ejecutar instalación reproducible y build en un entorno de trabajo. No se realizó esa limpieza en esta fase para mantener la auditoría separada de los cambios funcionales.

## 6. Límites de verificación

- No se consultó ni modificó ningún panel de Render o Cloudflare.
- La ausencia de Render activo se toma de la confirmación operativa del responsable del proyecto y es consistente con la configuración versionada.
- No se ejecutaron `npm audit`, `npm ci`, build, pruebas de navegador, pruebas D1 ni despliegue.
- No se modificó código funcional ni configuración de producción.

## Conclusión

La arquitectura activa de `version2` es Cloudflare Pages + Pages Functions + Worker API + D1. `server.js`, Express y sus dependencias pertenecen al runtime antiguo y no son parte del flujo de solicitudes revisado. BB-SEC-022 y BB-SEC-013 se reclasifican como riesgos heredados no aplicables al runtime Cloudflare activo. Queda como trabajo de higiene retirar los artefactos obsoletos de `version2` mediante un cambio separado y verificado.
