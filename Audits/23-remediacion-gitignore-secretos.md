# Remediación de higiene de secretos y configuración Git

**Rama:** `version2`  
**Fecha:** 23 de diciembre de 2026  
**Hallazgo:** BB-SEC-030  
**Estado:** regla preventiva aplicada; escaneo del historial y secretos externos pendiente.

## Cambio realizado

Archivo: `.gitignore`

Se ampliaron las exclusiones para evitar que credenciales y configuración local de Cloudflare entren accidentalmente en commits:

- `.env` y `.env.*`.
- Se mantienen permitidos explícitamente `.env.example` y `.dev.vars.example` como plantillas no secretas.
- `.dev.vars` y `.dev.vars.*`.
- Directorio local `.wrangler/`.
- Se conservan las exclusiones existentes de `node_modules/` y `dist/`.

**Commit:** `4b4c0aa6137479e6bc4a7ce3a0206727d2575a7a`.

## Inspección del árbol versionado

Se volvió a inspeccionar el árbol de `version2` después del cambio. No aparecen archivos versionados con nombres `.env`, `.env.*`, `.dev.vars`, `.dev.vars.*` ni claves/certificados privados con extensiones habituales. `wrangler.toml` sí está versionado y contiene configuración/identificadores de Cloudflare y Discord; no se ha clasificado como secreto a partir de la inspección de su contenido disponible.

## Alcance y límites

`.gitignore` evita la incorporación futura de archivos locales no versionados, pero no elimina archivos que ya estuvieran versionados ni revoca credenciales. La revisión del árbol actual no sustituye un escaneo de blobs/historial Git completo, de todos los commits, de secretos de GitHub ni de los secretos configurados en el dashboard de Cloudflare.

## Verificación pendiente

- Ejecutar un escáner especializado de secretos sobre el árbol y el historial completo.
- Revisar los secretos configurados en Cloudflare y GitHub Actions sin exponer sus valores.
- Si se descubre una credencial comprometida, revocarla/rotarla en su proveedor; borrar el archivo del repositorio no es suficiente.
- Probar patrones de ignore con `git check-ignore` en un checkout local.

No se desplegó a Cloudflare. BB-SEC-030 queda mitigado preventivamente en la configuración Git, pendiente de escaneo histórico y validación local.
