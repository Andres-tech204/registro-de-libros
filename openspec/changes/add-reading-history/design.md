# Design

## Context

Ver proposal.md para la motivación. Estado actual relevante:

- `Book` (`src/domain/types.ts`) guarda `status` y `rating` como campos editables. `BookService.update` borra la nota al salir de `leido`, y `assertRatingAllowed` impide nota sin `leido`.
- El almacén (`InMemoryStore`) guarda libros y sagas en `Map` síncronos. Los servicios del dominio son síncronos y portables al navegador.
- La validación de forma está en esquemas Zod (`src/http/schemas.ts`), que comparten la API y `MemoryLibraryClient`. Las reglas que dependen del estado resultante están en el dominio.
- `LibraryClient` es el único acceso de la página a los datos. Lo cumplen `HttpLibraryClient` y `MemoryLibraryClient`, ambos probados con la misma batería de contrato (`test/client/contract.ts`).
- La futura PWA cargará todo en memoria al arrancar y guardará tras cada cambio (DT-17).

## Goals / Non-Goals

**Goals:**
- Lecturas como parte del libro, con estado y nota actual derivados de forma única y probada.
- Mantener la portabilidad del dominio y el contrato único del cliente: la página no sabe si habla con la API o con memoria.
- Un modelo que la PWA pueda guardar tal cual.

**Non-Goals:**
- Fecha "de hoy" calculada en el servidor.
- Operaciones atómicas de varios pasos, como crear un libro con su lectura inicial en una sola petición.
- Estadísticas, búsqueda o detección de duplicados.

## Decisions

### 1. Lecturas embebidas en el libro
`Book` gana `readings: Reading[]`, y el almacén sigue guardando libros completos.
- Borrar un libro borra sus lecturas sin código extra.
- Listar libros ya trae el historial que la página necesita.
- La PWA persistirá un único tipo de objeto.

*Alternativa:* un `Map` de lecturas aparte en el almacén, con `bookId`. Añade borrado en cascada, consultas cruzadas y más trabajo en la PWA, sin ninguna ventaja para cientos de libros.

### 2. Estado y nota derivados en una función pura, guardados en el libro
`summarize(readings) → { status, rating }` vive en `src/domain`. Se aplica cada vez que cambian las lecturas, y el resultado se guarda en `book.status` y `book.rating`.
- La forma del libro en la API no cambia salvo por `readings`.
- Los listados no recalculan nada.
- Las reglas de la spec ("Estado del libro calculado…" y "Nota actual del libro") se prueban en un solo punto.

*Alternativa:* calcularlos al leer. Obliga a pasar cada libro por un paso extra en todas las rutas y en los dos clientes, con más riesgo de olvidarlo en alguna.

### 3. Historial guardado ya ordenado
Tras cada operación, las lecturas se reordenan de la más reciente a la más antigua:
1. la lectura en curso, siempre al principio;
2. terminadas con fecha, por `finishedAt ?? startedAt` descendente;
3. terminadas sin fechas, al final.

A igualdad va primero la registrada más tarde. Para eso, las lecturas nuevas se insertan al principio del array antes de ordenar, y `Array.prototype.sort`, que es estable, conserva ese orden. Por eso la nota actual es simplemente la primera lectura terminada con nota del array.

Las fechas `YYYY-MM-DD` se comparan como strings, que para ese formato equivale a compararlas como fechas.

### 4. Nuevo `ReadingService` en el dominio
Se crea `src/domain/reading-service.ts`, sobre el mismo `InMemoryStore`, con `add`, `update` y `remove`. Cada uno:
- carga el libro (404 `NOT_FOUND` si no existe, igual con la lectura);
- construye la lectura resultante y aplica las reglas cruzadas;
- reordena, recalcula el resumen y guarda.

Si algo falla, no se guarda nada.

Reglas cruzadas en el dominio, porque en un `PATCH` parcial dependen de la lectura ya combinada:
- nota y reseña solo si está terminada (400 `VALIDATION_ERROR` con `details`);
- `finishedAt >= startedAt` (400);
- una sola lectura en curso (409 `READING_IN_PROGRESS`).

*Alternativa:* métodos nuevos en `BookService`. Lo haría crecer con una responsabilidad distinta.

### 5. Validación de forma con Zod
Se añaden `createReadingSchema` y `updateReadingSchema` estrictos:
- Fechas con `z.iso.date()`. Si no rechaza días imposibles como `2026-02-30`, se añade un `refine` que compruebe que la fecha existe.
- `rating` con la misma definición actual (entero 1–10, admite `null`).
- `review`: texto recortado, de 10000 caracteres como máximo; si queda vacío, se transforma en `null`.
- En `POST`, `finished` es booleano, y un `refine` rechaza `finished: false` junto a un `finishedAt` con valor.
- En `PATCH`, `finished` es `z.literal(true)`: enviar `false` da 400 sin código nuevo.

Se quitan `status` y `rating` de `createBookSchema` y `updateBookSchema`. Al ser `strictObject`, enviarlos pasa a ser 400 por campo no reconocido, como pide la spec.

### 6. Las operaciones de lecturas responden con el libro completo
Las tres operaciones de lecturas devuelven el libro completo:
- `POST /books/{id}/readings` responde 201;
- `PATCH /books/{id}/readings/{readingId}` responde 200;
- `DELETE /books/{id}/readings/{readingId}` también responde 200, no 204.

Así la página repinta con el estado y la nota ya recalculados sin una segunda petición. Es el mismo criterio que `DELETE /books/{id}/saga`.

*Alternativa:* devolver solo la lectura. La página tendría que recalcular el estado o volver a pedir el libro.

### 7. La API no pone la fecha de hoy
Si no se envían fechas, quedan en `null` ("sin fecha exacta"). La página rellena "hoy" con la fecha **local** del navegador, mediante un helper en `web/src/ui/format.ts`. Así se evita que un servidor en otra zona horaria, o `toISOString()` en UTC, guarde el día equivocado cerca de medianoche.

### 8. Contrato del cliente
`LibraryClient` gana tres métodos, cada uno devuelve `Promise<Book>`:
- `addReading(bookId, input)`
- `updateReading(bookId, readingId, changes)`
- `deleteReading(bookId, readingId)`

Además:
- se añaden los tipos `Reading`, `NewReadingInput` y `ReadingChangesInput`;
- `ClientErrorCode` incluye `READING_IN_PROGRESS`;
- `NewBookInput` y `BookChangesInput` pierden `status` y `rating`.

`MemoryLibraryClient` valida con los nuevos esquemas y delega en `ReadingService`. La batería de contrato añade los casos de lecturas, que pasan las dos implementaciones.

### 9. Página
- El formulario de libro pierde estado y nota, junto con la lógica `keptRating`/`ratingNote` del aviso de borrado de nota, que deja de tener sentido. Gana la opción "Por leer" / "Empezar a leer" / "Ya lo leí".
- Crear un libro con lectura son dos llamadas: `createBook` y después `addReading`. Si la segunda falla, el libro queda creado y se avisa (escenario "Falla la lectura inicial").
- Cada libro tiene un panel "Lecturas" que se puede abrir y cerrar. Muestra el historial, las acciones "Empezar a leer", "Releer", "Registrar lectura anterior" y "Terminar", y "Editar" y "Borrar" en cada lectura. Usa un formulario de lectura reutilizable en `forms.ts`.
- La lista muestra estado, nota actual y "leído N veces".
- La lista se agrupa por estado (Leyendo, Por leer, Leído) con una ordenación estable en la propia página. `GET /books` sigue en orden de creación: así la API y su spec no cambian, y la agrupación es solo una decisión de presentación.
- `errors.ts` añade un texto comprensible para `READING_IN_PROGRESS`.

*Alternativa:* aceptar `initialReading` en `POST /books`. Lo haría atómico, pero ensancha la API con una segunda forma de crear lecturas.

### 10. OpenAPI
`src/http/openapi.ts`:
- añade los esquemas `Reading`, `NewReading` y `ReadingChanges`;
- añade `readings` al esquema `Book`, y quita `status` y `rating` de las entradas de libro;
- documenta las tres operaciones con ejemplos válidos y sus errores (400, 404, y 409 `READING_IN_PROGRESS`).

Los tests de conformidad y de ejemplos existentes se amplían a las 16 operaciones.

## Risks / Trade-offs

- [Cambio incompatible: los clientes que envían `status` o `rating` reciben 400] → Solo la usan este proyecto y su página. README y Swagger se actualizan, y los tests de libros se reescriben.
- [Crear un libro con lectura no es atómico desde la página] → El fallo deja un libro válido "Por leer", se avisa al usuario y se puede registrar la lectura desde el historial. Es la misma decisión aceptada en DT-20.
- [Reseñas largas aumentan el tamaño de `GET /books`] → Límite de 10000 caracteres. Para cientos de libros es irrelevante; si algún día no lo fuera, se añadiría un listado resumido.
- [Las lecturas sin fecha van al principio aunque se hayan leído hace poco] → Es la convención explícita de la spec. La página muestra "sin fecha", y se pueden añadir fechas editando la lectura.
- [Los tests de la página que dependen de `keptRating` y del campo de nota del libro dejan de valer] → Se sustituyen por los escenarios nuevos de `web-ui` dentro de las mismas tareas.

## Migration Plan

No hay datos que migrar: el almacén es en memoria y se vacía al reiniciar. Para deshacer el cambio basta con revertir el commit. La PWA (DT-16 a DT-18) se planificará después sobre este modelo.
