# Design

## Context

La API (Express 5 + Zod 4, TypeScript 7) valida los cuerpos con los esquemas de `src/http/schemas.ts`, ejecuta las reglas en `src/domain/` y monta los routers en `createApp()` (`src/app.ts`), seguido de `notFoundHandler` y `errorHandler`. No existe ninguna descripción formal de la API: solo el README y las specs. Motivación en `proposal.md`; requisitos en `specs/api-docs/spec.md`.

## Goals / Non-Goals

**Goals:**
- Que el documento OpenAPI no pueda divergir de la validación real: los esquemas de petición salen de los esquemas Zod.
- Que un test falle si se añade, quita o renombra un endpoint sin actualizar el documento, o si una respuesta real no encaja con lo documentado.
- Página utilizable sin internet.

**Non-Goals:**
- Generar automáticamente las rutas o respuestas a partir del código (por ejemplo con decoradores o `zod-openapi`).
- Documentar las reglas de negocio con JSON Schema (por ejemplo "nota solo con `leido`"): se explican en texto en cada operación.

## Decisions

### Swagger UI con `swagger-ui-express`
- `swagger-ui-express` sirve la página y los recursos de `swagger-ui-dist` desde `node_modules`, sin CDN, y acepta Express 5 (`peerDependencies: express >=4 || >=5.0.0-beta`).
- Se monta como `app.use('/docs', swaggerUi.serve, swaggerUi.setup(null, { swaggerOptions: { url: '/openapi.json' } }))`: la página carga el documento desde `/openapi.json`, que es la misma fuente para Swagger UI y para herramientas externas.
- Alternativa: servir `swagger-ui-dist` a mano con `express.static` y un HTML propio. Descartado: más código para el mismo resultado.
- Alternativa: Redoc o Scalar. Descartados: Redoc no permite ejecutar peticiones, y Scalar añade una dependencia menos conocida; el usuario pidió Swagger UI.

### Documento OpenAPI 3.1 construido en código
- Nuevo `src/http/openapi.ts` exporta `buildOpenApiDocument()`, que devuelve un objeto OpenAPI 3.1 **construido una sola vez** al crear la app.
- **Esquemas de petición**: `z.toJSONSchema(schema, { io: 'input' })` sobre `createBookSchema`, `updateBookSchema`, `assignSagaSchema`, `createSagaSchema` y `updateSagaSchema`. OpenAPI 3.1 usa JSON Schema 2020-12, el formato por defecto de Zod 4, así que no hace falta traducir. Se eliminan la clave `$schema` de cada esquema y las propiedades `sagaId`/`order` de `updateBookSchema` (en Zod son `never` solo para dar un mensaje claro; en la documentación basta con no listarlas, porque `additionalProperties: false` ya las prohíbe).
- **Reglas que JSON Schema no expresa** (`sagaId` y `order` juntos al crear, nota solo con `leido`, borrado de la nota al salir de `leido`, prioridad de errores) se describen en el campo `description` de la operación.
- **Esquemas de respuesta** escritos a mano en `components.schemas`: `Book`, `Saga` y `Error` (`{error: {code, message, details?}}`). Son tres y estables, y los tests de conformidad del documento (más abajo) detectan si divergen de las respuestas reales.
- **Rutas y respuestas** declaradas en una tabla dentro de `openapi.ts`, una entrada por operación con sus códigos de respuesta y los `error.code` posibles en cada descripción.
- `servers: [{ url: '/' }]`, para que "Try it out" funcione con cualquier `PORT`.
- Alternativa: escribir el documento entero a mano en YAML. Descartado: los esquemas de petición se desalinearían con la validación.
- Alternativa: `@asteasolutions/zod-to-openapi` o `zod-openapi`. Descartado: añade una dependencia y obliga a anotar los esquemas, cuando Zod 4 ya convierte de forma nativa.

### Montaje en `createApp`
- `GET /openapi.json` (que responde `res.json(document)`) y `/docs` se montan **antes** de `notFoundHandler`, así que las rutas desconocidas siguen dando 404 JSON.
- `express.json()` no afecta a estas rutas (son `GET`).

### Tests
- **Validez**: el documento se valida con `@seriousme/openapi-schema-validator` (admite 3.0 y 3.1; dependencia de desarrollo).
- **Cobertura**: se compara la lista de `método + ruta` del documento con una lista fija de las 13 operaciones, y se comprueba con Supertest que ninguna responde "Ruta no encontrada".
- **Ejemplos**: cada ejemplo de cuerpo pasa por su esquema Zod y, además, se envía al servidor real sobre datos preparados para comprobar que no da 400.
- **Conformidad de respuestas**: un recorrido (crear, asignar, provocar 400, 404 y 409) comprueba que cada código de respuesta está documentado para su operación y que el cuerpo cumple el esquema documentado, validado con Ajv en modo 2020-12. Ajv llega como dependencia del validador de OpenAPI; si no, se añade explícitamente como dependencia de desarrollo.
- **Swagger UI**: `GET /docs/` devuelve HTML que contiene `swagger-ui`; se extraen las URLs de `<script>` y `<link>`, se comprueba que todas son relativas y que cada una responde 200.

## Risks / Trade-offs

- [`swagger-ui-dist` es pesado, unos 10 MB en `node_modules`] → Aceptable para una herramienta de desarrollo. Solo se sirve bajo `/docs`.
- [La tabla de rutas de `openapi.ts` duplica la de los routers] → El test de cobertura falla en cuanto difieren.
- [Los esquemas de respuesta escritos a mano pueden quedarse atrás] → Lo detecta el test de conformidad de respuestas.
- [`z.toJSONSchema` puede cambiar su salida entre versiones de Zod] → El test de validez del documento y los de los esquemas lo detectarían al actualizar.
- [`/docs` expone la estructura de la API a cualquiera que acceda al servidor] → No hay autenticación en el alcance del proyecto. Si algún día se despliega, convendría poder desactivarlo con una variable de entorno (anotado en la deuda técnica).
- [Swagger UI puede enviar peticiones con cuerpos que la API rechaza, por ejemplo campos vacíos] → Es el comportamiento esperado: la API responde 400 y la página lo muestra.

## Migration Plan

Despliegue sin pasos especiales: tras actualizar, `npm install` y arrancar como siempre. Para deshacerlo, basta con revertir el commit; ningún dato ni endpoint existente depende de la documentación.
