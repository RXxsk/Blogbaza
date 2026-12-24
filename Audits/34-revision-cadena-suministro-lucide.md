# Revisión complementaria de cadena de suministro y recursos de terceros

**Hallazgo relacionado:** BB-SEC-011  
**Rama revisada:** `version2`  
**Fecha:** 24 de diciembre de 2026  
**Alcance:** inventario de dependencias declaradas, lockfile y referencias HTML a bibliotecas de terceros.  
**Tipo de revisión:** estática; no se ejecutó instalación, build, escaneo de vulnerabilidades ni navegador.

## 1. Resultado principal

Se confirma que la rama **sí contiene `package-lock.json`** (lockfile versión 3). La revisión anterior que indicaba que faltaban `package.json` y `package-lock.json` era incorrecta y queda rectificada.

El lockfile registra como dependencias raíz `@octokit/rest`, `cors`, `dotenv`, `express` y `jsonwebtoken`. Ninguna entrada del lockfile contiene `lucide`.

A pesar de ello, varias páginas HTML cargan Lucide directamente desde:

```html
<script src="https://unpkg.com/lucide@latest"></script>
```

La referencia se observó, al menos, en Inicio, Admin, Noticias, Notificaciones, Posts, Perfil, Repositorios, Perfil público y Vídeos (según los archivos inspeccionados en esta revisión). Las páginas usan atributos `data-lucide`, por lo que la disponibilidad y compatibilidad de la biblioteca afecta a la interfaz.

## 2. Riesgo

La etiqueta `@latest` no fija una versión reproducible. El contenido servido puede cambiar sin un commit del repositorio, y no se observa `integrity` ni `crossorigin` en esas etiquetas. Esto amplía la dependencia de la disponibilidad y seguridad de un tercero y dificulta auditar qué artefacto exacto ejecuta el navegador.

El lockfile no mitiga este riesgo porque Lucide no está declarado como dependencia local. Tampoco se debe concluir que las dependencias Node listadas sean dependencias del Worker: `wrangler.toml` apunta a `cloudflare/worker.js`, y la configuración del Worker no las importa directamente. Los scripts `start/dev` y el campo `main` de `package.json` siguen apuntando al servidor Node heredado; el script `build` invoca `scripts/build-components.js`.

## 3. Recomendación segura

1. Elegir una versión concreta de Lucide y verificar el artefacto exacto que se pretende servir.
2. Preferir alojar una copia revisada dentro de `public/` para que el código ejecutado quede versionado con el repositorio; comprobar que las APIs usadas por todas las páginas siguen funcionando.
3. Si se mantiene un CDN, fijar una versión inmutable y generar/verificar SRI contra los bytes exactos de ese archivo. No inventar ni reutilizar hashes de otra versión, variante o URL.
4. Probar iconos, carga de componentes y páginas principales en escritorio/móvil antes de desplegar.
5. Añadir una comprobación automatizada que rechace referencias `@latest` y recursos externos sin política de integridad aprobada.

No se cambió ninguna etiqueta HTML ni se añadió una versión/hash especulativo en esta revisión.

## 4. Dependencias Node y alcance Cloudflare

El lockfile confirma que existen dependencias Node heredadas, pero su presencia por sí sola no demuestra que estén instaladas en producción ni que formen parte del Worker. La arquitectura activa descrita por `wrangler.toml` usa `cloudflare/worker.js` y D1. Antes de retirar scripts/dependencias heredados, debe comprobarse el pipeline real de Pages y cualquier automatización que ejecute `npm install` o `npm run build`.

## 5. Verificaciones y límites

- [x] Confirmada existencia de `package.json` y `package-lock.json` en `version2`.
- [x] Confirmado `lockfileVersion: 3`.
- [x] Comparadas las dependencias raíz del lockfile con las referencias Lucide: Lucide no está en el lockfile.
- [x] Inspeccionadas las etiquetas Lucide de páginas HTML principales; `@latest` continúa presente.
- [ ] `npm ci` / instalación limpia.
- [ ] `npm audit` o escaneo SCA equivalente.
- [ ] Verificación de versión/bytes/hash del artefacto Lucide.
- [ ] Pruebas visuales y funcionales de iconos.
- [ ] Verificación de pipeline y configuración real de Pages.
- [ ] Despliegue y validación HTTP.

**Conclusión:** BB-SEC-011 sigue abierto. La evidencia estática confirma carga de Lucide no fijada desde CDN y ausencia de Lucide en el lockfile. No se afirma explotación ni se declara corregido. No se desplegó.
