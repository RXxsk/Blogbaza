# Auditorías de seguridad de Blogbaza

Esta carpeta conserva el registro de auditorías, hallazgos y su estado de seguimiento. Los informes se realizan sobre la rama `version2`, salvo que un documento indique otra referencia.

## Estado general

- **Última revisión documentada:** 23 de diciembre de 2026.
- **Último commit de documentación:** se actualiza al cierre de cada fase en el historial de la rama `version2`.
- **Método:** inspección estática del código fuente y revisión de flujos. No se han ejecutado pruebas de explotación ni pruebas integradas contra Cloudflare D1.
- **Cambios de producto:** esta auditoría no modifica código de la aplicación. Solo incorpora documentación de auditoría.
- **Despliegue:** no realizado.

## Informes

1. [Auditoría general y registro consolidado de hallazgos](./01-auditoria-general-y-hallazgos.md)
2. [Auditoría de autenticación, sesiones y perfiles](./02-autenticacion-sesiones-y-perfiles.md)
3. [Renderizado, contenido externo y endpoints públicos](./03-renderizado-y-endpoints-publicos.md)
4. [Rutas administrativas, D1 y concurrencia](./04-rutas-admin-d1-y-concurrencia.md)
5. [Renderizado HTML y contextos inseguros](./05-renderizado-html-y-contextos-inseguros.md)\n6. [Flujos de ingesta y publicación](./06-flujos-ingesta-y-publicacion.md)\n7. [Rutas API, autorización y Pages](./07-rutas-api-autorizacion-y-pages.md)

## Convenciones de severidad

- **Crítica:** compromiso amplio o pérdida grave de control, con una vía de explotación sólida y demostrada.
- **Alta:** impacto importante y una vía plausible respaldada por el código; puede depender de que una fuente externa sea manipulada.
- **Media:** impacto acotado, abuso de recursos, privacidad o controles incompletos.
- **Baja:** exposición limitada o mejora de defensa en profundidad.

La severidad no equivale a confirmación de explotación. Cada informe diferencia:
- **Defecto estático:** el patrón problemático está presente en el código revisado.
- **Explotabilidad potencial:** el impacto depende de datos o condiciones que no se han reproducido.
- **Configuración pendiente:** el resultado depende de ajustes externos a este repositorio, como Cloudflare Dashboard.

## Flujo de corrección

Cada hallazgo debe:
1. conservar su identificador;
2. analizar dependencias y comportamiento actual;
3. corregirse con el cambio mínimo posible;
4. revisarse para evitar regresiones en otras secciones;
5. verificarse con pruebas adecuadas;
6. marcarse como corregido solo después de comprobarlo.

No se debe marcar un hallazgo como corregido únicamente porque se haya editado el código. Las pruebas y el despliegue se registrarán por separado.


## Informe adicional

8. [Configuración Cloudflare y cadena de suministro](./08-configuracion-cloudflare-y-cadena-suministro.md)

Esta fase registra BB-SEC-022, un riesgo de dependencia Node heredada cuya exposición depende de que `server.js` siga desplegado. También documenta la ausencia de workflows CI en el repositorio y las verificaciones de Cloudflare pendientes. No se modificó código funcional ni se desplegó.
