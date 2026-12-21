# Deuda técnica

Hallazgos de severidad baja o informativa de la revisión final del 2026-12-21. Los de severidad media
(linter, rango de Node, commit y archivado del cambio) ya están resueltos.

**Prioridad:** Alta = conviene resolverla antes de usar la API con datos reales;
Media = mejora clara con poco esfuerzo; Baja = opcional.
Los puntos marcados con **(cambia la spec)** alteran lo que la API acepta o responde, así que
deben hacerse con un cambio nuevo de OpenSpec que actualice las specs.

| # | Área | Situación | Prioridad | Propuesta |
|---|------|-----------|-----------|-----------|
| DT-01 | Validación | Un texto obligatorio (`title`, `author`, `name`) que solo contiene caracteres invisibles o de control se acepta: `"\u200b"` (espacio de ancho cero) o `"\u0000"`. `trim()` sí elimina espacios normales, `\u00a0` y `\ufeff`. | Media | Rechazar los textos sin ningún carácter visible y los caracteres de control. **(cambia la spec)** |
| DT-02 | Validación | Sin longitud máxima en los textos: se guardó un título de 90.000 caracteres. El único límite es el de 100 KB por cuerpo de petición, y el número de registros en memoria no tiene tope. | Media | Limitar `title`, `author` y `name` (por ejemplo a 300 caracteres) y valorar un máximo de registros. **(cambia la spec)** |
| DT-03 | Validación | `order` acepta números extremos o con decimales que no se distinguen a simple vista: `5e-324` y `1e308` se aceptan, `9007199254740993` se guarda como `9007199254740992`, y `0.3` y `0.30000000000000004` cuentan como órdenes distintos. | Media | Poner un máximo (por ejemplo 10.000) y limitar a 2–3 decimales. **(cambia la spec)** |
| DT-04 | Validación | `year` acepta cualquier entero (`-5000`, `0`, `99999999`). Coincide con la spec, pero admite datos absurdos. | Baja | Acotarlo, por ejemplo de −3000 al año actual + 5. **(cambia la spec)** |
| DT-05 | Errores | Un cuerpo de más de 100 KB (413) o con un charset no soportado (415) responde con el código `BAD_REQUEST` y el mensaje genérico "Petición no válida". | Baja | Usar los códigos `PAYLOAD_TOO_LARGE` y `UNSUPPORTED_MEDIA_TYPE`, con mensajes claros, y documentarlos en el README. |
| DT-06 | Errores | Los cuerpos `null`, `123`, `"texto"` y `true` son JSON válido, pero responden `INVALID_JSON` con el mensaje "no es JSON válido", que confunde. | Baja | Mensaje "el cuerpo debe ser un objeto JSON" o responderlos como `VALIDATION_ERROR`. |
| DT-07 | Errores | Un id con codificación de URL inválida (`/books/%E0%A4%A`, `%`, `%ZZ`) responde 400 `BAD_REQUEST` con un mensaje genérico. | Baja | Código y mensaje específicos, por ejemplo `INVALID_URL` y "URL mal codificada". |
| DT-08 | Errores | Los mensajes 404 repiten el id recibido sin recortarlo (probado con 5.000 caracteres). No es explotable porque la respuesta es JSON, pero ensucia los mensajes y los logs. | Baja | Recortar el id en el mensaje, por ejemplo a 64 caracteres. |
| DT-09 | API | Un método no soportado en una ruta existente (`PUT /books`, `PATCH /sagas`) responde 404 "Ruta no encontrada" en lugar de 405. | Baja | Responder 405 con la cabecera `Allow`. **(cambia la spec)** |
| DT-10 | Robustez | `src/server.ts` no gestiona errores de arranque: con el puerto ocupado o `PORT=abc` el proceso cae con el stack completo, y no hay cierre ordenado. | Media | Validar `PORT`, escuchar el evento `error` del servidor con un mensaje claro y manejar `SIGINT`/`SIGTERM`. |
| DT-11 | Documentación | Los ejemplos `curl` del README usan comillas simples: funcionan en Git Bash, macOS y Linux, pero no en `cmd` ni en PowerShell. | Baja | Indicar que son para un shell POSIX o añadir la variante de PowerShell. |
| DT-12 | Calidad | No se mide la cobertura de los tests (no está instalado `@vitest/coverage-v8`). | Baja | Añadirlo con un script `test:coverage` y, si se quiere, un umbral mínimo. |
| DT-13 | Calidad | El linter es Biome porque `typescript-eslint` solo admite TypeScript < 6.1 y el proyecto usa TypeScript 7. Biome no aplica reglas que dependan de la información de tipos, por ejemplo las promesas sin `await`. | Baja | Volver a evaluarlo cuando `typescript-eslint` admita TypeScript 7. Mientras tanto, `tsc` en modo `strict` cubre parte de esos casos. |
| DT-14 | Validación | Con claves duplicadas en el JSON gana la última (`{"order":-1,"order":7}` se guarda como 7). Es el comportamiento estándar de `JSON.parse`. | Baja | Ninguna por ahora; anotado para que no sorprenda. |
| DT-15 | Seguridad | `/docs` y `/openapi.json` están siempre activos y sin autenticación, igual que el resto de la API. En un despliegue accesible desde fuera expondrían la estructura de la API y permitirían probarla a cualquiera. | Baja | Permitir desactivarlos con una variable de entorno (por ejemplo `API_DOCS=off`) si algún día se despliega. **(cambia la spec)** |
