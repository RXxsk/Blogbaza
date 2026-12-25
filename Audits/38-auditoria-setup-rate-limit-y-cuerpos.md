# Auditoría 38 — Configuración inicial, rate limiting y límites de entrada

**Proyecto:** Blogbaza  
**Rama:** `version2`  
**Fecha:** 25 de diciembre de 2026  
**Referencia:** revisión estática de `cloudflare/worker.js` en la rama activa.  
**Alcance:** endpoint de configuración inicial, login administrativo, autorización de rutas admin y consumo de cuerpos JSON.

## 1. Resultado ejecutivo

La revisión confirma controles positivos importantes: las rutas bajo `/api/admin/` pasan por `requireAdmin()`, que valida firma, rol, proveedor y revocación; las mutaciones administrativas también comprueban Origin o Fetch Metadata. El login administrativo aplica un límite de intentos persistido en D1.

Se detectó una diferencia de cobertura en `POST /api/setup`: el endpoint de configuración inicial no usa el limitador del login ni valida Origin/Fetch Metadata. La operación requiere el secreto `ADMIN_SETUP_KEY`, que debe tener al menos 32 caracteres y compararse exactamente con el secreto del Worker. Además, el endpoint deja de crear administradores cuando ya existe uno. Por tanto, **no se afirma un bypass de autenticación ni una toma de control confirmada**; el riesgo depende de la entropía y custodia del secreto de setup y de que la configuración inicial siga habilitada.

La revisión también confirma que `readBody()` delega en un lector streaming con límite de 1 MiB y que los endpoints con límites menores usan el mismo lector. Algunas rutas convierten el indicador de exceso en un error genérico 400 en vez de 413, pero el límite de bytes se aplica igualmente.

## 2. Evidencia

### 2.1 Configuración inicial

En `cloudflare/worker.js`, `POST /api/setup`:
- comprueba que existan `ADMIN_SETUP_KEY` y `AUTH_SECRET`;
- consulta el número de administradores y devuelve 409 si ya existe alguno;
- compara el encabezado `X-Setup-Key` con el secreto configurado y exige longitud mínima de 32 caracteres;
- consume el cuerpo con `readBody()`, cuyo límite es 1 MiB;
- valida el usuario inicial fijo `rx_user` y longitud de contraseña;
- calcula el hash y crea el primer administrador.

No se encontró una llamada a `consumeAdminLoginAttempt()` ni una comprobación de `isTrustedAdminWrite()` en esta ruta. El endpoint se encuentra fuera del prefijo administrativo protegido por `requireAdmin()`, por diseño, porque debe crear el primer administrador.

### 2.2 Login y rutas administrativas

- `POST /api/login` llama a `isTrustedAdminWrite()`, limita el JSON a 8 KiB y ejecuta `consumeAdminLoginAttempt()`.
- `/api/admin/logout` valida origen antes de revocar la sesión y limpiar la cookie.
- Las rutas bajo `/api/admin/` rechazan métodos de escritura con origen no confiable y después requieren `requireAdmin()`.
- `requireAdmin()` exige token válido, rol `admin`, proveedor distinto de Discord y ausencia de revocación en D1.

### 2.3 Lectura de cuerpos JSON

`readBodyLimited()`:
- rechaza anticipadamente un `Content-Length` numérico superior al máximo;
- consume `request.body` mediante `getReader()`;
- suma los bytes realmente recibidos y cancela el stream al superar el límite;
- solo ejecuta `JSON.parse` después de completar una lectura dentro del máximo.

`readBody()` aplica un máximo general de 1 MiB. Hay límites más pequeños para login, reportes, typing, mensajes y operaciones administrativas concretas. No se observó el patrón antiguo de leer el cuerpo completo antes de comprobar el tamaño.

## 3. Hallazgo BB-SEC-033 — Cobertura de rate limiting incompleta en el endpoint de setup

**Prioridad:** Baja / endurecimiento preventivo.  
**Estado:** Confirmado estáticamente; abuso no reproducido.

**Condición:** el secreto `ADMIN_SETUP_KEY` está configurado con baja entropía, se filtra o permanece expuesto durante una ventana en la que no existe administrador. El código exige 32 caracteres como longitud mínima, pero no puede garantizar la entropía real del valor configurado.

**Riesgo:** no hay limitador de intentos específico en `POST /api/setup`. Un atacante que alcance el endpoint puede enviar intentos de clave repetidos. La comprobación de existencia de administrador impide que el endpoint siga creando administradores después del setup, pero no sustituye la protección contra intentos durante la ventana inicial.

**No afirmado:** no se ha probado fuerza bruta viable, filtración del secreto, bypass de `ADMIN_SETUP_KEY` ni creación no autorizada de administradores.

**Recomendaciones:**
1. Asegurar que `ADMIN_SETUP_KEY` sea aleatorio criptográficamente, de alta entropía y de un solo uso operativo.
2. Retirar el secreto del Worker inmediatamente después de completar el setup inicial.
3. Añadir un limitador de intentos para setup, preferentemente por IP y con protección adicional por ventana global; no depender solo de un secreto de baja entropía.
4. Considerar validar Origin/Fetch Metadata como defensa adicional, sin tratarlo como sustituto de la clave.
5. Evitar cambios que permitan reabrir setup cuando ya exista un administrador.

## 4. Observación de consistencia — Respuestas a cuerpos demasiado grandes

El helper `readBody()` transforma `{__tooLarge:true}` en `null`. En sus consumidores, el exceso suele terminar como error de validación 400, mientras que las rutas que llaman directamente a `readBodyLimited()` responden 413. El límite streaming sí se aplica en ambos casos; la diferencia afecta la semántica HTTP y la observabilidad, no elimina el límite de memoria.

**Recomendación:** valorar un contrato uniforme que preserve el indicador de exceso y responda 413 en todas las rutas, sin duplicar la lógica de lectura.

## 5. Acciones realizadas y pendientes

- Revisión estática de `readBody()`, `readBodyLimited()`, `POST /api/setup`, `POST /api/login`, `requireAdmin()` y guardas del prefijo `/api/admin/`.
- No se modificó código funcional.
- No se probaron claves contra un Worker desplegado ni se ejecutaron intentos de setup.
- No se inspeccionaron secretos ni reglas WAF del Dashboard.
- No se ejecutaron pruebas HTTP, D1 real, build, navegador ni despliegue.

## 6. Criterios de cierre

- Confirmar en Cloudflare que el secreto de setup tiene alta entropía y fue retirado después del alta inicial.
- Incorporar y probar rate limiting para setup si la ruta debe permanecer disponible.
- Probar que, con un administrador existente, el endpoint no crea ni modifica cuentas aunque reciba solicitudes repetidas.
- Unificar las respuestas 413 para cuerpos que excedan los límites configurados.
