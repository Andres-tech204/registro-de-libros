# Tasks

## 1. Andamiaje del proyecto

- [ ] 1.1 Crear `package.json` (ESM, Node ≥ 22) con scripts `dev` (tsx watch), `build` (tsc), `start`, `test` (vitest run) y `typecheck`; añadir `.gitignore` (`node_modules`, `dist`); verificar que `npm install` termina sin errores
- [ ] 1.2 Instalar dependencias `express@5`, `zod` y de desarrollo `typescript`, `tsx`, `vitest`, `supertest`, `@types/express`, `@types/supertest`, `@types/node`; verificar que aparecen en `package.json`
- [ ] 1.3 Crear `tsconfig.json` en modo `strict` con salida en `dist/` y la estructura `src/{http,domain,store}`; verificar que `npm run typecheck` pasa
- [ ] 1.4 Crear `src/app.ts` con `createApp(store)` (JSON body parser, 404 para rutas desconocidas) y `src/server.ts` que escucha en `PORT` (3000 por defecto); verificar con un test de Supertest que una ruta desconocida responde 404

## 2. Errores y almacenamiento

- [ ] 2.1 Definir en `src/domain/errors.ts` `ValidationError`, `NotFoundError` y `ConflictError` con `code`, y el middleware de errores que produce `{error: {code, message, details?}}`, traduce `ZodError` a 400 `VALIDATION_ERROR`, JSON mal formado a 400 y lo desconocido a 500; verificar con tests de integración de cada caso
- [ ] 2.2 Definir tipos `Book`, `Saga`, `Status` en `src/domain/types.ts` e implementar `InMemoryStore` (Maps de libros y sagas, inserción ordenada, get/list/save/delete); verificar con tests unitarios del almacén

## 3. Catálogo de libros (spec `book-catalog`)

- [ ] 3.1 Escribir esquemas Zod `.strict()` de creación y actualización de libro (título/autor no vacíos, `year` entero, `status` enum, `rating` entero 1–10, `standalone` booleano, `sagaId`/`order` prohibidos en PATCH y obligatorios juntos en POST); verificar con tests unitarios de los escenarios de "Validación de campos del libro"
- [ ] 3.2 Implementar el servicio de libros: crear con valores por defecto, obtener, listar, actualizar calculando el estado resultante (borrado automático de la nota al salir de `leido`, 400 si queda nota sin `leido`, 409 si `standalone: true` con saga) y borrar; verificar con tests unitarios de "La nota solo existe con estado leído", "Salir del estado leído borra la nota" y "Marca de libro independiente"
- [ ] 3.3 Crear el router `/books` (`POST`, `GET`, `GET /:id`, `PATCH /:id`, `DELETE /:id`) y montarlo en `createApp`; verificar con tests Supertest todos los escenarios de `specs/book-catalog/spec.md` (códigos 201/200/204/400/404/409 y que una petición rechazada no modifica el libro)

## 4. Catálogo de sagas (spec `saga-catalog`)

- [ ] 4.1 Escribir esquemas Zod `.strict()` de creación y actualización de saga e implementar el servicio de sagas (crear, obtener, listar, actualizar, borrar dejando sus libros con `sagaId` y `order` a `null`, listar libros ordenados por `order` ascendente); verificar con tests unitarios de borrado y orden con decimales
- [ ] 4.2 Crear el router `/sagas` (`POST`, `GET`, `GET /:id`, `PATCH /:id`, `DELETE /:id`, `GET /:id/books`) y montarlo; verificar con tests Supertest todos los escenarios de `specs/saga-catalog/spec.md` (los libros con órdenes asignados en el orden 2, 1, 1.5 se preparan directamente en el almacén hasta que exista la tarea 5)

## 5. Pertenencia a saga (spec `saga-membership`)

- [ ] 5.1 Implementar en el servicio la función de asignación con la prioridad de errores de la spec (400 → 404 libro → 404 saga → 409 `STANDALONE_BOOK` → 409 `ALREADY_IN_POSITION` si es la misma saga y el mismo orden → 409 `ORDER_TAKEN` si el orden lo ocupa otro libro), que cubre asignar, cambiar de saga y cambiar el orden, y la función de sacar de saga (404 si el libro no existe, 409 `NOT_IN_SAGA` si no está en saga); verificar con tests unitarios de cada regla, incluido que ambos 409 dejan el libro sin cambios
- [ ] 5.2 Añadir `PUT /books/:id/saga` y `DELETE /books/:id/saga` con su esquema Zod `{sagaId, order}`; verificar con tests Supertest los escenarios de asignar, cambiar, misma posición (409 `ALREADY_IN_POSITION`), sacar, sacar un libro sin saga y sacar dos veces (409 `NOT_IN_SAGA`), orden obligatorio/positivo/decimal, orden único, saga inexistente, libro independiente y prioridad de errores, comprobando con `GET /books/:id` que los 409 no modifican el libro
- [ ] 5.3 Conectar `POST /books` con `sagaId`/`order` a la misma función de comprobación sin crear el libro si falla; verificar con tests Supertest los escenarios de "Asignar saga al crear un libro" y "Crear independiente dentro de una saga"
- [ ] 5.4 Sustituir en los tests de la tarea 4.2 la preparación directa en el almacén por llamadas a `PUT /books/:id/saga`, y añadir el test de que borrar un libro libera su orden; verificar que `npm test` pasa

## 6. Documentación y comprobación final

- [ ] 6.1 Escribir `README.md` con instalación, scripts, endpoints, valores de `status`, rango de `rating`, reglas de saga y tabla de errores, con ejemplos `curl`; verificar ejecutando los ejemplos contra `npm run dev`
- [ ] 6.2 Comprobación de integración: `npm run typecheck`, `npm test` y `npm run build && npm start` arrancan sin errores, y un recorrido manual (crear saga, crear libros, asignar con orden 2, 1, 1.5, listar la saga, borrar la saga) devuelve lo esperado por las specs

## Workflow follow-up

- Archivar el cambio cuando la implementación esté revisada.
