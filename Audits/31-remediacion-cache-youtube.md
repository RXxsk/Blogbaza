# Remediación BB-SEC-015 — caché de páginas públicas de YouTube

**Rama:** `version2`  
**Archivo principal:** `cloudflare/worker.js`  
**Fecha:** 24 de diciembre de 2026  
**Tipo:** mitigación parcial de consumo repetido de upstream.

## Hallazgo

`GET /api/youtube/videos` obtiene el catálogo público del canal y, para páginas posteriores, realiza una solicitud POST a YouTube usando el token de continuación. El token ya tenía un máximo de 12.000 caracteres y las respuestas upstream están limitadas por tamaño, pero no había caché explícita en la respuesta de la API Blogbaza.

## Cambio aplicado

- Las respuestas exitosas del endpoint ahora anuncian `Cache-Control: public, max-age=0, s-maxage=300, stale-while-revalidate=60`.
- La ruta no usa datos de sesión ni personaliza el resultado.
- La query `continuation` forma parte de la URL solicitada, por lo que las páginas distintas tienen claves de caché distintas en el comportamiento estándar de Cloudflare.
- Se conserva el límite existente de 12.000 caracteres del token.
- No se introduce escritura D1 ni un contador por IP para limitar las lecturas.

## Límites y riesgos residuales

La caché puede reducir llamadas repetidas para la misma página, pero no impone un límite duro por IP ni impide generar muchas continuaciones distintas. El comportamiento real depende de la política de caché de Cloudflare y debe confirmarse observando `CF-Cache-Status`. La carga inicial del canal ya solicita HTML con caché upstream de 900 segundos; la página de continuación usa POST y no debe asumirse que el cacheo upstream de esa llamada esté funcionando.

## Verificaciones

- Revisión estática de la ruta, del carácter público de los datos y del uso del token.
- Pendiente: comprobar sintaxis tras este cambio, observar `CF-Cache-Status` en dos solicitudes idénticas, validar que páginas con tokens diferentes no se mezclan y medir llamadas upstream.
- No se ejecutaron pruebas HTTP, build, E2E, D1 ni despliegue.

## Estado

BB-SEC-015 queda **mitigado parcialmente** para solicitudes repetidas de la misma URL. Sigue pendiente un control de frecuencia en el borde y una prueba real de caché/abuso.
