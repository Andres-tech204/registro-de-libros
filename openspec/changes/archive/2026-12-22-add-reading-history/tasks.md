# Tasks

## 1. Dominio: lecturas, estado y nota actual (spec `reading-history`, `book-catalog`)

- [x] 1.1 Añadir el tipo `Reading` y `readings` a `Book` en `src/domain/types.ts`, y crear la función pura `summarize(readings)` junto al comparador del historial (en curso primero, terminadas de la más reciente a la más antigua, sin fecha al final); verificar con tests unitarios los escenarios de "Estado del libro calculado a partir de sus lecturas", "Nota actual del libro" y "Orden del historial" (incluido "Misma fecha": la registrada más tarde primero)
- [x] 1.2 Quitar de `BookService` la gestión de `status`/`rating` (`assertRatingAllowed` y el borrado de nota al salir de `leido`) y crear los libros con `readings: []`; reescribir `test/book-service.test.ts` y verificar que pasa con "Representación de un libro" y "Crear un libro"
- [x] 1.3 Crear `src/domain/reading-service.ts` (`add`, `update`, `remove`): 404 de libro o lectura, nota y reseña solo en lecturas terminadas, `finishedAt >= startedAt`, una sola lectura en curso (409 `READING_IN_PROGRESS`), no reabrir, reordenar, recalcular y guardar solo si todo es válido; verificar con tests de servicio cada escenario de `reading-history` que no dependa de HTTP, y que una operación rechazada no cambia el libro

## 2. API HTTP (specs `reading-history`, `book-catalog`)

- [x] 2.1 En `src/http/schemas.ts`, quitar `status` y `rating` de los esquemas de libro y añadir `createReadingSchema` y `updateReadingSchema` (fechas reales `YYYY-MM-DD`, `rating` 1–10, `review` recortada, ≤10000 caracteres y en blanco → `null`, `finished: false` con `finishedAt` → 400, `finished` solo `true` en PATCH); verificar con `test/book-schemas.test.ts` ampliado, incluido `2026-02-30` rechazado
- [x] 2.2 Añadir en `books-router.ts` `POST /books/:id/readings` (201), `PATCH` y `DELETE /books/:id/readings/:readingId` (200 con el libro completo); verificar con tests de API todos los escenarios de `reading-history` y los modificados de `book-catalog` (enviar `status`/`rating`/`readings` → 400, PATCH no toca lecturas, borrar un libro borra sus lecturas)
- [x] 2.3 Reescribir en `test/books.api.test.ts` los tests de los requisitos eliminados ("La nota solo existe con estado leído", "Salir del estado leído borra la nota"), sustituyéndolos por sus equivalentes con lecturas; verificar que `npm test` pasa sin tests que dependan del modelo antiguo

## 3. Documentación OpenAPI (spec `api-docs`)

- [x] 3.1 Actualizar `src/http/openapi.ts`: esquemas `Reading`, `NewReading` y `ReadingChanges`; `readings` en `Book`; sin `status`/`rating` en las entradas de libro; las tres operaciones nuevas con ejemplos válidos y respuestas 201/200, 400, 404 y 409 `READING_IN_PROGRESS`; verificar que `test/openapi.test.ts` comprueba las 16 operaciones y los escenarios "Esquema de lectura", "Errores al registrar una lectura" y "Libro con historial en el esquema"
- [x] 3.2 Ampliar `test/openapi-examples.test.ts` y `test/openapi-conformance.test.ts` para cubrir los ejemplos de lecturas y un recorrido que registra, termina, corrige y borra lecturas; verificar que el documento sigue siendo OpenAPI 3.1 válido y que los tests pasan

## 4. Cliente de datos (spec `library-client`)

- [x] 4.1 Actualizar `src/client/library-client.ts`: tipos `Reading`, `NewReadingInput` y `ReadingChangesInput`; métodos `addReading`, `updateReading` y `deleteReading` que devuelven `Promise<Book>`; `READING_IN_PROGRESS` en `ClientErrorCode`; sin `status`/`rating` en las entradas de libro; añadir a `test/client/contract.ts` los escenarios "Leer y releer un libro", "Borrar una lectura", "Segunda lectura en curso" y "Lectura inexistente"; verificar que typecheck pasa
- [x] 4.2 Implementar los tres métodos en `MemoryLibraryClient` (esquemas y `ReadingService`) y en `HttpLibraryClient` (rutas relativas); verificar que ambas implementaciones superan la batería de contrato completa

## 5. Página (spec `web-ui`)

- [x] 5.1 Formulario de libro: quitar estado, nota y la lógica `keptRating`/`ratingNote`; añadir la opción "Por leer" / "Empezar a leer" (inicio hoy, fecha local) / "Ya lo leí" (fecha de fin opcional, nota, reseña) con `createBook` seguido de `addReading`, y aviso si falla la lectura inicial; verificar con tests happy-dom los escenarios de "Añadir un libro con un formulario" y "Editar un libro"
- [x] 5.2 Mostrar en la lista el estado, la nota actual y "leído N veces", y agrupar la lista por estado (Leyendo, Por leer, Leído; orden de creación dentro de cada grupo); verificar con tests "Resumen de lectura en la lista de libros" y "Orden de la lista de libros"
- [x] 5.3 Panel "Lecturas" por libro: historial en orden con fechas o "sin fecha", nota, reseña y lectura en curso marcada; acciones "Empezar a leer"/"Releer" (solo sin lectura en curso), "Registrar lectura anterior" y "Terminar" (fin hoy, se puede vaciar, nota y reseña); verificar con tests "Ver el historial de lecturas", "Empezar a leer o releer" y "Terminar una lectura"
- [x] 5.4 "Editar" y "Borrar" por lectura (con confirmación que identifica la lectura) y texto comprensible para `READING_IN_PROGRESS` en `errors.ts`; verificar con tests "Corregir o borrar una lectura" y que el test de cambio de cliente (`web/test/swap-client.test.ts`) sigue pasando con `MemoryLibraryClient`

## 6. Documentación del proyecto y comprobación final

- [x] 6.1 Actualizar `README.md` (campos del libro y de la lectura, reglas, nuevas rutas y código 409, ejemplos curl de empezar, terminar y releer, uso del historial en la página) y revisar `docs/deuda-tecnica.md` (marcar lo que deje de aplicar por el cambio de modelo y anotar la creación no atómica de libro y lectura inicial); verificar que los ejemplos curl del README funcionan tal como están escritos contra el servidor
- [x] 6.2 Ejecutar typecheck, lint, tests, build y `npm audit`, y comprobar en el navegador el flujo "leer, releer con otra nota, corregir una reseña y borrar una relectura"; verificar que todo pasa y que `openspec validate add-reading-history --strict` es válido

## Workflow follow-up

- Revisar el cambio y archivarlo cuando el autor lo apruebe.
- Planificar después el cambio de la PWA (DT-16 a DT-18) sobre este modelo.
