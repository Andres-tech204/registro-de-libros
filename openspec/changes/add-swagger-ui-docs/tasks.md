# Tasks

## 1. Dependencias

- [x] 1.1 Instalar `swagger-ui-express` (runtime) y `@types/swagger-ui-express` y `@seriousme/openapi-schema-validator` (desarrollo); añadir `ajv` como dependencia de desarrollo solo si no queda disponible a través del validador; verificar que `npm audit` sigue en 0 vulnerabilidades y que `npm test` sigue pasando

## 2. Documento OpenAPI (`GET /openapi.json`)

- [x] 2.1 Crear `src/http/openapi.ts` con `buildOpenApiDocument()`: `openapi: "3.1.0"`, `info`, `servers: [{url: "/"}]`, componentes `Book`, `Saga` y `Error`, y esquemas de petición generados con `z.toJSONSchema(..., { io: 'input' })` (sin `$schema` y sin `sagaId`/`order` en la actualización de libro); verificar con tests unitarios que el documento pasa `@seriousme/openapi-schema-validator` y los escenarios "Esquema de creación de libro" y "Esquema de asignación a saga"
- [x] 2.2 Declarar en `openapi.ts` las 13 operaciones con parámetros, cuerpo, ejemplo, respuesta de éxito, errores 400/404/409 y los `error.code` posibles en cada descripción, incluidas las reglas que JSON Schema no expresa; verificar con tests de "Lista de operaciones", "Errores de asignación a saga", "Error al sacar de la saga" y que cada ejemplo pasa por su esquema Zod
- [x] 2.3 Montar `GET /openapi.json` en `createApp` antes de `notFoundHandler`; verificar con Supertest "Obtener el documento", "Servidor relativo", "Toda operación documentada existe" y "Ruta desconocida"

## 3. Swagger UI (`GET /docs`)

- [x] 3.1 Montar Swagger UI en `/docs` con `swagger-ui-express`, cargando `/openapi.json`; verificar con Supertest "Abrir la documentación" (siguiendo la redirección de `/docs` a `/docs/` si la hay) y "Sin recursos externos" (todas las URLs de `<script>` y `<link>` relativas y con respuesta 200)

## 4. Conformidad entre documento y API

- [x] 4.1 Escribir un test de recorrido que cree sagas y libros, asigne, saque, provoque 400, 404 y 409, y valide con Ajv (2020-12) cada respuesta contra el código y el esquema documentados para su operación; verificar que pasa, y que falla si se borra temporalmente un código de error documentado
- [x] 4.2 Escribir un test que envíe al servidor el ejemplo de cuerpo de cada operación sobre datos preparados; verificar que ninguna respuesta es 400 ("Los ejemplos son peticiones válidas")

## 5. Documentación y comprobación final

- [x] 5.1 Actualizar `README.md` (sección "Documentación interactiva" con `/docs` y `/openapi.json`, recomendada frente a curl) y añadir a `docs/deuda-tecnica.md` la posibilidad de desactivar `/docs` con una variable de entorno; verificar que los enlaces y rutas del README coinciden con las reales
- [ ] 5.2 Comprobación de integración: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` y `npm audit` sin errores; con `npm start`, abrir `/docs` en el navegador, desplegar `POST /sagas`, usar "Try it out" con el ejemplo y comprobar que devuelve 201, y repetir con `PUT /books/{id}/saga` hasta obtener un 409 documentado

## Workflow follow-up

- Archivar el cambio cuando la implementación esté revisada.
