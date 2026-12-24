# Auditoría 16 — ciclo de vida de credenciales administrativas

**Rama:** `version2`  
**Archivos revisados:** `cloudflare/worker.js`, `public/js/admin.js`  
**Fecha:** 23 de diciembre de 2026  
**Tipo:** inspección estática de emisión, almacenamiento, uso y revocación de tokens administrativos.

## 1. Resumen ejecutivo

El Worker emite tokens administrativos HMAC con expiración de 12 horas, verifica la firma y exige rol `admin`; además consulta una tabla de revocaciones D1 en cada solicitud administrativa. El login tiene rate limit y el hash de contraseña usa PBKDF2 con salt aleatorio.

Se detectaron dos debilidades en el ciclo de vida del token:

- **BB-SEC-028:** el frontend guarda el bearer token administrativo en `localStorage`, por lo que cualquier JavaScript que se ejecute en el origen puede leerlo. El riesgo se amplifica por los hallazgos XSS pendientes.
- **BB-SEC-029:** el logout frontend no comprueba el estado HTTP de la solicitud de revocación. Si el Worker responde 500/503 o D1 falla, el frontend elimina el token local y continúa como si el cierre hubiera terminado; el token puede seguir válido hasta su expiración de 12 horas.

Ambos son defectos estáticos. No se reprodujo robo de token ni fallo real de D1.

## 2. Controles positivos

- `createToken()` firma el JWT con HMAC-SHA256 y asigna expiración de 12 horas.
- `requireAdmin()` valida firma/expiración, exige `role === 'admin'`, rechaza proveedor Discord y comprueba revocación D1.
- El bearer token se limita a 4.096 caracteres antes de validarlo.
- El login aplica límite de cinco intentos por ventana de 15 minutos por huella IP/usuario.
- El hash de contraseña usa PBKDF2-HMAC-SHA256 con salt aleatorio de 16 bytes y 100.000 iteraciones.
- El logout registra el hash SHA-256 del token en `admin_token_revocations`; el token revocado se rechaza en futuras solicitudes.

## 3. BB-SEC-028 — bearer token administrativo almacenado en localStorage

**Prioridad:** Media potencial  
**Ubicaciones:** `public/js/admin.js`, aproximadamente líneas 6, 304–305 y llamadas API posteriores.

### Evidencia

- Al iniciar la página, el frontend lee `localStorage.getItem('adminToken')`.
- Tras login, guarda `data.token` en `localStorage`.
- El token se adjunta a las solicitudes administrativas como `Authorization: Bearer ...`.
- No existe una cookie HttpOnly para la sesión administrativa en el flujo revisado.

### Impacto posible

El token es accesible desde JavaScript del mismo origen. Un XSS en cualquier página con el mismo origen podría leerlo y reutilizarlo hasta su expiración o revocación. El token administrativo da acceso a operaciones sensibles y actualmente tiene una duración de 12 horas.

La protección depende de prevenir XSS y de la revocación. No se afirma que exista un XSS explotado en producción.

### Recomendación

Diseñar una migración a cookie de sesión administrativa `HttpOnly; Secure; SameSite` con expiración apropiada, protección CSRF uniforme y revocación server-side. Si se mantiene temporalmente el bearer token, reducir exposición y duración, endurecer CSP y priorizar la corrección de todos los sinks XSS. No mover el token a una cookie sin diseñar también la protección CSRF.

## 4. BB-SEC-029 — logout no confirma que el token haya sido revocado

**Prioridad:** Media  
**Ubicación:** `public/js/admin.js`, función `handleLogout()`, aproximadamente líneas 342–361.

### Evidencia

El frontend hace POST a `/api/admin/logout` y espera la respuesta, pero no comprueba `response.ok` ni el estado HTTP. Solo registra una advertencia si la promesa `fetch()` lanza una excepción de red. Después elimina `adminToken` de localStorage y muestra el login en todos los casos.

En el Worker, la revocación requiere D1: limpia filas expiradas e inserta el hash del token. Si D1 falla, el Worker devuelve un error; el frontend no diferencia ese caso de una revocación exitosa.

### Impacto posible

La persona puede creer que cerró la sesión, mientras que el token continúa válido en el servidor hasta su expiración de 12 horas. Un token previamente copiado o robado podría seguir usándose. El token desaparece del navegador legítimo, pero no queda revocado.

### Recomendación

- Comprobar `response.ok` y el JSON `success`.
- Si la revocación falla, mostrar un aviso claro de que el token no pudo invalidarse y que puede seguir vigente.
- Ofrecer reintento y mantener el estado de cierre claramente diferenciado.
- Considerar una ruta/estrategia de revocación resiliente y pruebas ante D1 no disponible.
- No afirmar revocación exitosa antes de recibir confirmación del Worker.

## 5. Observaciones adicionales

- `verifyToken()` no comprueba `iss` o `aud`; al usar una clave HMAC exclusiva del Worker y validación de rol, no se eleva como hallazgo independiente con la evidencia actual.
- El Worker no consulta el registro de `admin_users` en cada solicitud para comprobar que la cuenta siga activa. No se identificó una ruta de gestión de roles que permita explotar este comportamiento, por lo que queda como consideración de diseño.
- El almacenamiento en localStorage y la respuesta de logout deben tratarse junto con BB-SEC-001/002/019 y demás riesgos XSS, no de forma aislada.

## 6. Verificaciones no realizadas

- No se capturó ni reutilizó ningún token.
- No se simuló una respuesta fallida de D1.
- No se realizaron pruebas de navegador ni de sesión concurrente.
- No se revisaron secretos ni configuración privada del Dashboard.
- No se ejecutaron build, E2E ni despliegue.
- No se modificó código funcional.

## 7. Prioridad recomendada

1. Corregir BB-SEC-029 para que el usuario conozca el resultado real de la revocación.
2. Planificar BB-SEC-028 con una sesión administrativa HttpOnly y CSRF correctamente diseñada.
3. Resolver primero los XSS de alta prioridad, porque son una vía directa de extracción del token actual.
