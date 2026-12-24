# Auditoría 17 — higiene de secretos y archivos de configuración del repositorio

**Rama:** `version2`  
**Archivos revisados:** árbol completo de Git, `.gitignore`, `wrangler.toml`, `package.json` y rutas de configuración relacionadas.  
**Fecha:** 23 de diciembre de 2026  
**Tipo:** inspección estática de exposición accidental de secretos y configuración versionada.

## 1. Resumen ejecutivo

En el árbol de la rama revisada no se encontraron archivos con nombres típicos de secretos o credenciales (por ejemplo, `.env`, `.dev.vars`, claves privadas, certificados o service-account JSON). Tampoco se detectó una clave privada evidente en los archivos de configuración inspeccionados.

Se encontró una debilidad preventiva en `.gitignore`: solo excluye el archivo exacto `.env`, pero no patrones como `.env.local`, `.env.production`, `.dev.vars` o variantes. Cloudflare Wrangler utiliza habitualmente archivos locales `.dev.vars` para variables secretas durante desarrollo. Un archivo de ese tipo podría añadirse accidentalmente al repositorio.

Se añade **BB-SEC-030 — exclusión incompleta de archivos locales de secretos**, de prioridad baja y preventiva. No se ha encontrado un secreto comprometido en la rama inspeccionada.

## 2. BB-SEC-030 — exclusión incompleta de archivos locales de secretos

**Prioridad:** Baja / prevención de exposición accidental  
**Ubicación:** `.gitignore`.

### Evidencia

El archivo actual contiene:
- `node_modules/`
- `.env`
- `dist/`

No se observan reglas para:
- `.env.*`
- `.dev.vars` y variantes
- archivos locales de credenciales o certificados
- archivos de configuración personal de Wrangler.

### Impacto posible

Si una persona crea `.env.production`, `.env.local` o `.dev.vars` con secretos, Git no los ignoraría automáticamente. Podrían añadirse y publicarse por error en un commit. No hay evidencia de que esto haya ocurrido en la rama inspeccionada.

### Recomendación

Ampliar las exclusiones con patrones adecuados, por ejemplo:
- `.env.*` con excepciones explícitas solo para plantillas seguras como `.env.example`.
- `.dev.vars*`.
- Archivos locales de certificados y claves privadas.

Añadir plantillas sin valores reales y revisar el índice Git para detectar archivos que ya estén versionados. No borrar archivos ni reescribir historial sin revisar primero si algún entorno depende de ellos.

## 3. Configuración Wrangler

Se revisó `wrangler.toml`:
- El Worker principal es `cloudflare/worker.js`.
- Se declara el binding D1 `DB`.
- `workers_dev = true` mantiene disponible el endpoint público de desarrollo `workers.dev`.
- `CLOUDFLARE_ACCOUNT_ID`, `DISCORD_CLIENT_ID` y `D1_DATABASE_ID` aparecen en `[vars]`.

Los identificadores de cuenta, aplicación OAuth y base D1 no son credenciales de autenticación por sí solos. No se encontraron `AUTH_SECRET`, `DISCORD_CLIENT_SECRET`, `ADMIN_SETUP_KEY` ni tokens de Cloudflare en ese archivo.

**Límite:** no se revisaron secretos configurados en Cloudflare Dashboard. No se puede confirmar desde el repositorio si los secretos están correctamente configurados, rotados o restringidos.

## 4. Árbol Git inspeccionado

- Se inspeccionó el árbol recursivo completo de la rama: 151 entradas, sin truncamiento.
- No se encontraron archivos con nombres típicos de `.env`, `.dev.vars`, credenciales, claves privadas o certificados.
- Se encontraron `.gitignore`, `wrangler.toml`, `package.json`, `package-lock.json` y archivos `_redirects`.
- No se identificó un archivo de secretos versionado por nombre.

Esta búsqueda por nombre no sustituye un escaneo de entropía o un detector de credenciales dentro de todo el historial Git.

## 5. Recomendaciones adicionales

1. Ampliar `.gitignore` antes de que se incorporen archivos locales de secretos.
2. Ejecutar un escáner de secretos sobre el árbol actual y el historial completo, con herramienta aprobada.
3. Configurar protección de secretos y reglas de push protection en GitHub si el plan/organización lo permite.
4. Mantener los secretos únicamente en Cloudflare Worker Secrets o en el gestor seguro del entorno.
5. Revisar si `workers_dev = true` es necesario para el flujo operativo; si se deshabilita, verificar primero que ningún cliente o prueba dependa del hostname workers.dev. No cambiarlo sin revisar el uso real.

## 6. Estado de ejecución

- Inspección del árbol de Git: realizada.
- Inspección de configuración versionada: realizada.
- Escaneo especializado de secretos/entropía: no ejecutado.
- Inspección del historial Git completo: no ejecutada.
- Revisión de secretos del Dashboard Cloudflare: no disponible.
- Código funcional/configuración modificada: no.
- Despliegue: no realizado.
