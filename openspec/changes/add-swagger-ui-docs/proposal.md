# Proposal

## Why

Hoy la única forma de probar la API es con `curl` o `Invoke-RestMethod` desde la terminal, copiando ids a mano, y las comillas de los ejemplos cambian según el shell. Una documentación interactiva servida por la propia API permite explorar y probar todos los endpoints desde el navegador, y deja un contrato legible por máquinas (OpenAPI) que se mantiene junto al código.

## What Changes

- Nueva página **Swagger UI** en `GET /docs` que lista todos los endpoints de libros y sagas y permite ejecutarlos con "Try it out" contra el mismo servidor.
- Nuevo documento **OpenAPI 3.1** en `GET /openapi.json`, que es el que carga Swagger UI y que también pueden usar otras herramientas (Postman, generadores de clientes).
- El documento describe, por cada operación: parámetros, cuerpo de la petición con ejemplos válidos, respuesta de éxito y respuestas de error con sus códigos (`VALIDATION_ERROR`, `NOT_FOUND`, `STANDALONE_BOOK`, `BOOK_IN_SAGA`, `ALREADY_IN_POSITION`, `ORDER_TAKEN`, `NOT_IN_SAGA`, `INVALID_JSON`).
- Los esquemas de los cuerpos de petición se generan a partir de la misma validación que usa la API, para que la documentación no pueda quedar desalineada.
- Los recursos de Swagger UI se sirven desde el propio servidor: la página funciona sin conexión a internet.
- El README enlaza `/docs` como forma recomendada de probar la API.
- Sin cambios en el comportamiento de los endpoints existentes.

Supuestos:
- `/docs` y `/openapi.json` están siempre activos (no hay entorno de producción ni autenticación en el alcance del proyecto).
- Los textos de la documentación están en español, como el resto de la API.

Fuera de alcance: autenticación de la documentación, versionado de la API, generar clientes a partir del documento.

## Capabilities

### New Capabilities
- `api-docs`: documentación interactiva de la API (página Swagger UI y documento OpenAPI) y su correspondencia con los endpoints, validaciones y errores reales.

### Modified Capabilities
<!-- Ninguna: book-catalog, saga-catalog y saga-membership no cambian de comportamiento. -->

## Impact

- Código: nuevo módulo que construye el documento OpenAPI a partir de los esquemas de `src/http/schemas.ts`; `src/app.ts` monta `/docs` y `/openapi.json` antes del manejador de rutas desconocidas.
- Dependencias nuevas: `swagger-ui-express` (runtime, incluye `swagger-ui-dist`) y un validador de documentos OpenAPI 3.1 para los tests (desarrollo).
- API pública: dos rutas nuevas de solo lectura (`GET /docs`, `GET /openapi.json`). Las demás rutas no cambian.
- Documentación: `README.md`.
