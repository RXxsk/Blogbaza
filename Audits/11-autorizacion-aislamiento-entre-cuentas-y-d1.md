# Auditoría 11 — autorización, aislamiento entre cuentas y acceso a D1

**Rama:** `version2`  
**Archivo revisado:** `cloudflare/worker.js`  
**Fecha:** 23 de diciembre de 2026  
**Tipo:** inspección estática de autorización y consultas de datos.

## 1. Alcance

Se revisaron los flujos de sesión Discord, lectura y escritura de perfiles, reportes de repositorios, notificaciones, tickets de soporte, interacciones de repositorios y rutas administrativas relacionadas con esos recursos.

El objetivo fue detectar IDOR, escalada horizontal de privilegios, uso de identificadores aportados por el cliente sin comprobar propiedad y consultas D1 que pudieran devolver o modificar datos de otra cuenta.

## 2. Resultado ejecutivo

**No se identificó un nuevo IDOR confirmado ni una omisión estática de autorización en los flujos revisados.**

Los controles principales vinculan las operaciones de usuario al identificador `session.sub` de la sesión Discord verificada. Las rutas administrativas se encuentran dentro del prefijo `/api/admin/` y pasan por `requireAdmin(request, env)`, que exige rol administrativo, rechaza sesiones Discord y comprueba revocación del token.

Esta conclusión es estática. No se realizaron solicitudes HTTP con dos cuentas, manipulación de IDs en un entorno real, pruebas de D1 ni pruebas de navegador.

## 3. Controles verificados

### 3.1 Perfiles propios

- `GET /api/auth/profile` consulta el perfil mediante `discord_id = session.sub`.
- `PUT /api/auth/profile` no utiliza un Discord ID suministrado por el cliente para seleccionar la fila que modifica. Las consultas de duplicidad y las actualizaciones se vinculan al ID de la sesión.
- `DELETE /api/auth/profile` elimina las personalizaciones y el perfil mediante el ID de la sesión.
- Las operaciones de escritura verifican el origen mediante `isTrustedProfileWrite()`.
- El cambio de nombre de perfil comprueba duplicidad y actualiza la fila del propietario autenticado.

**Resultado:** no se observó una vía directa para modificar el perfil de otra cuenta cambiando un ID en el cuerpo o la URL.

### 3.2 Reportes de usuario

- `GET /api/reports/:id` filtra por el ID del reporte y `discord_id = viewer.sub`.
- El alta de reportes toma el propietario de `viewer.sub`; no confía en un propietario enviado en el cuerpo.
- Los límites diarios también se asocian al Discord ID de la sesión.

**Resultado:** la lectura de reportes está acotada al propietario autenticado.

### 3.3 Notificaciones

- `GET /api/notifications` consulta notificaciones y tickets con `discord_id = viewer.sub`.
- Las acciones de lectura y confirmación/eliminación filtran simultáneamente por ID de notificación y Discord ID.
- La actualización de lectura automática al consultar un ticket también filtra por propietario y ticket.

**Resultado:** conocer o adivinar el ID de una notificación no basta, según las consultas revisadas, para leerla, marcarla o eliminarla desde otra cuenta.

### 3.4 Tickets de soporte

- La lectura del ticket de usuario usa `WHERE id=? AND discord_id=?`.
- La escritura de mensajes y el estado de escritura comprueban primero que el ticket pertenece al usuario de la sesión.
- Los mensajes se consultan por el ID del ticket después de validar la propiedad del ticket.
- Las operaciones administrativas de lectura, escritura, cierre y apertura están dentro del bloque protegido por `requireAdmin()`.

**Resultado:** los endpoints de usuario aplican comprobación de propiedad antes de operar sobre mensajes o estado del ticket. Los endpoints administrativos requieren sesión de administrador.

### 3.5 Interacciones de repositorios

- Las acciones de corazón y voto requieren sesión Discord.
- El Discord ID persistido procede de `viewer.sub`, no del cuerpo del cliente.
- Las claves de interacción se componen de repositorio y usuario, y las consultas de resumen reciben el usuario autenticado cuando existe sesión.

**Resultado:** no se observó suplantación directa del usuario que registra una interacción mediante un campo manipulable del cuerpo.

### 3.6 Rutas administrativas

- Las rutas bajo `/api/admin/` llaman al control central `requireAdmin()`.
- `requireAdmin()` exige `role === "admin"`, rechaza sesiones con proveedor Discord y consulta la tabla de revocación.
- Las rutas administrativas de tickets, reportes, avisos y mantenimiento revisadas están dentro de ese bloque.

**Resultado:** no se encontró una ruta administrativa revisada que quedara fuera del control central.

## 4. Observaciones y límites

### 4.1 Los controles de origen no son uniformes en todos los endpoints

Algunas rutas de escritura verifican explícitamente `Origin` y otras dependen de la cookie `SameSite=Lax` y de la autenticación. No se ha demostrado un bypass CSRF en el código inspeccionado. Se recomienda mantener una política uniforme de protección CSRF para todas las operaciones mutables autenticadas, documentando las excepciones justificadas.

### 4.2 Acceso público a perfiles

Las rutas públicas `/api/profiles/:username`, `/banner` e `/image-download` reciben un nombre de perfil como selector de recurso. Esto es parte del diseño público y no constituye por sí mismo un IDOR. La respuesta de datos sigue comprobando la visibilidad del perfil/campo. El comportamiento del contenido +18 continúa registrado en BB-SEC-004: el consentimiento booleano no es verificación de edad ni autorización fuerte.

### 4.3 Identificadores no equivalen a autorización

Los IDs UUID de reportes, tickets y notificaciones reducen la facilidad de enumeración, pero el control relevante es el filtro por propietario. En los flujos revisados, ese filtro está presente en las consultas de usuario.

### 4.4 Validación dinámica pendiente

Para elevar la confianza se recomienda una prueba controlada con dos cuentas Discord:
1. Crear un reporte, notificación y ticket con la cuenta A.
2. Autenticarse como cuenta B e intentar leer y modificar cada recurso usando los IDs de A.
3. Verificar respuestas 404/403 y ausencia de cambios en D1.
4. Repetir para lectura, escritura, typing, ack/read y operaciones administrativas con token Discord.

No se ejecutó esta matriz durante la presente fase.

## 5. Estado de hallazgos

- **Nuevos hallazgos IDOR:** ninguno identificado estáticamente.
- **Escalada horizontal de privilegios:** no identificada en los flujos revisados.
- **Controles positivos:** propiedad basada en `session.sub` en perfiles, reportes, notificaciones y tickets; control central de administrador.
- **Riesgos previos que siguen vigentes:** BB-SEC-004, BB-SEC-005, BB-SEC-006, BB-SEC-012, BB-SEC-016, BB-SEC-023 y BB-SEC-024, además de los hallazgos de renderizado y configuración ya registrados.

## 6. Verificaciones no realizadas

- No se hicieron pruebas HTTP con cuentas distintas.
- No se ejecutaron pruebas de explotación ni pruebas automatizadas.
- No se conectó a Cloudflare D1 ni se inspeccionaron datos reales.
- No se ejecutó build ni pruebas E2E.
- No se modificó código funcional.
- No se desplegó ningún cambio.

## 7. Recomendación

Conservar los filtros de propiedad basados en el ID de la sesión como requisito obligatorio para toda operación de usuario. En la siguiente fase conviene completar la matriz de métodos HTTP y protección CSRF, y después ejecutar pruebas de autorización con dos cuentas en un entorno controlado antes de cerrar definitivamente esta área.
