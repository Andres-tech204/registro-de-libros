# reading-history Specification

## Purpose

Registra el historial de lecturas de cada libro (fechas, nota y reseña de cada lectura, incluidas las relecturas) sin perder nunca las anteriores, y define cómo ese historial determina el estado y la nota actual del libro.

## Requirements

### Requirement: Representación de una lectura
Cada lectura SHALL tener los campos `id` (string generado por el sistema), `startedAt`, `finishedAt`, `finished`, `rating` y `review`. Las fechas SHALL ser strings `YYYY-MM-DD` o `null` (sin fecha exacta). `finished` SHALL ser booleano. Los campos sin valor SHALL devolverse como `null`. Las lecturas de un libro SHALL devolverse en el array `readings` del libro.

#### Scenario: Lectura en curso recién creada
- **WHEN** se crea una lectura con `{"startedAt": "2026-12-22"}`
- **THEN** la lectura tiene un `id` nuevo, `startedAt: "2026-12-22"`, `finishedAt: null`, `finished: false`, `rating: null` y `review: null`

#### Scenario: Libro sin lecturas
- **WHEN** se consulta un libro recién creado
- **THEN** su campo `readings` es un array vacío

### Requirement: Registrar una lectura
El sistema SHALL añadir una lectura a un libro con `POST /books/{id}/readings` y responder 201 con el libro completo. Todos los campos del cuerpo SHALL ser opcionales. La lectura SHALL quedar terminada si se envía `finished: true` o un `finishedAt` con valor; en otro caso SHALL quedar en curso. Las lecturas existentes del libro no SHALL cambiar.

#### Scenario: Empezar a leer
- **WHEN** un libro no tiene lecturas y se envía `POST /books/{id}/readings` con `{"startedAt": "2026-12-22"}`
- **THEN** la respuesta es 201, el libro tiene una lectura en curso y su `status` es `leyendo`

#### Scenario: Registrar una lectura antigua sin fechas
- **WHEN** se envía `POST /books/{id}/readings` con `{"finished": true, "rating": 7}`
- **THEN** la respuesta es 201 y el libro tiene una lectura terminada con `startedAt: null`, `finishedAt: null` y `rating: 7`

#### Scenario: Registrar una lectura terminada con fecha
- **WHEN** se envía `POST /books/{id}/readings` con `{"startedAt": "2024-02-01", "finishedAt": "2024-03-10", "rating": 8, "review": "Muy buena"}`
- **THEN** la respuesta es 201 y la lectura está terminada con esos valores

#### Scenario: Libro inexistente
- **WHEN** se envía `POST /books/{id}/readings` con un id de libro que no existe
- **THEN** la respuesta es 404

### Requirement: Releer no borra las lecturas anteriores
Añadir una lectura a un libro que ya tiene lecturas terminadas SHALL conservar intactas todas las anteriores, con sus fechas, notas y reseñas.

#### Scenario: Empezar una relectura
- **WHEN** un libro tiene una lectura terminada con `rating: 7` y `review: "Lento al principio"`, y se envía `POST /books/{id}/readings` con `{"startedAt": "2026-12-22"}`
- **THEN** el libro tiene dos lecturas, la primera conserva `rating: 7` y su reseña, y la nueva está en curso

### Requirement: Solo una lectura en curso por libro
Un libro SHALL tener como máximo una lectura en curso. Crear una lectura en curso cuando ya hay otra SHALL responder 409 con código `READING_IN_PROGRESS` sin cambios. Registrar una lectura terminada SHALL estar permitido aunque haya otra en curso.

#### Scenario: Segunda lectura en curso
- **WHEN** un libro tiene una lectura en curso y se envía `POST /books/{id}/readings` con `{}`
- **THEN** la respuesta es 409 con `error.code` igual a `READING_IN_PROGRESS` y el libro no cambia

#### Scenario: Lectura terminada con otra en curso
- **WHEN** un libro tiene una lectura en curso y se envía `POST /books/{id}/readings` con `{"finished": true}`
- **THEN** la respuesta es 201 y el libro tiene una lectura en curso y una terminada

### Requirement: Terminar una lectura
Una lectura en curso SHALL terminarse con `PATCH /books/{id}/readings/{readingId}` enviando `finished: true` o un `finishedAt` con valor, y SHALL poder recibir en la misma petición su nota y su reseña. La respuesta SHALL ser 200 con el libro completo.

#### Scenario: Terminar con nota y reseña
- **WHEN** un libro tiene una lectura en curso y se envía `PATCH` a esa lectura con `{"finishedAt": "2026-12-30", "rating": 9, "review": "Mejor en la relectura"}`
- **THEN** la respuesta es 200, la lectura está terminada con esos valores y el libro tiene `status: "leido"` y `rating: 9`

#### Scenario: Terminar sin nota
- **WHEN** se envía `PATCH` a una lectura en curso con `{"finished": true}`
- **THEN** la respuesta es 200 y la lectura está terminada con `rating: null`

### Requirement: Corregir una lectura
`PATCH /books/{id}/readings/{readingId}` SHALL modificar solo los campos enviados de esa lectura, terminada o en curso, y dejar igual las demás lecturas. Los campos SHALL poder vaciarse enviando `null`. Una lectura terminada no SHALL poder volver a estar en curso: enviar `finished: false` SHALL responder 400.

#### Scenario: Corregir la reseña
- **WHEN** una lectura terminada tiene `review: "Muy buna"` y se envía `PATCH` con `{"review": "Muy buena"}`
- **THEN** la respuesta es 200, la reseña es "Muy buena" y el resto de campos y lecturas no cambian

#### Scenario: Cambiar la nota de una lectura pasada
- **WHEN** un libro tiene dos lecturas terminadas con notas 7 y 9, y se cambia la nota de la primera a 6
- **THEN** la primera lectura tiene `rating: 6` y la segunda sigue con `rating: 9`

#### Scenario: Quitar la fecha de fin
- **WHEN** se envía `PATCH` a una lectura terminada con `{"finishedAt": null}`
- **THEN** la respuesta es 200 y la lectura sigue terminada, sin fecha de fin

#### Scenario: Reabrir una lectura terminada
- **WHEN** se envía `PATCH` a una lectura terminada con `{"finished": false}`
- **THEN** la respuesta es 400 y la lectura no cambia

#### Scenario: Lectura inexistente
- **WHEN** se envía `PATCH` o `DELETE` a `/books/{id}/readings/{readingId}` con un `readingId` que no pertenece a ese libro
- **THEN** la respuesta es 404

### Requirement: Borrar una lectura
El sistema SHALL borrar una lectura con `DELETE /books/{id}/readings/{readingId}` y responder 200 con el libro completo, con su estado y nota actual recalculados. Las demás lecturas no SHALL cambiar.

#### Scenario: Borrar una relectura creada por error
- **WHEN** un libro tiene una lectura terminada con nota 8 y una lectura en curso, y se borra la lectura en curso
- **THEN** la respuesta es 200, el libro tiene solo la lectura terminada, `status: "leido"` y `rating: 8`

### Requirement: Nota y reseña solo en lecturas terminadas
Una lectura SHALL poder tener `rating` o `review` distintos de `null` únicamente si está terminada. Una petición que deje una lectura en curso con nota o reseña SHALL responder 400 sin cambios.

#### Scenario: Nota a una lectura en curso
- **WHEN** se envía `PATCH` a una lectura en curso con `{"rating": 8}`
- **THEN** la respuesta es 400 y la lectura no cambia

#### Scenario: Crear una lectura en curso con reseña
- **WHEN** se envía `POST /books/{id}/readings` con `{"review": "Empieza bien"}`
- **THEN** la respuesta es 400 y no se crea ninguna lectura

### Requirement: Validación de los campos de una lectura
El sistema SHALL responder 400 sin cambios cuando: una fecha no sea una fecha real con formato `YYYY-MM-DD`; `finishedAt` sea anterior a `startedAt`; `rating` no sea un entero entre 1 y 10; `review` no sea texto o supere 10000 caracteres; se envíen `finished: false` y un `finishedAt` con valor; o haya campos no reconocidos. Una reseña vacía o solo con espacios SHALL guardarse como `null`.

#### Scenario: Fecha inválida
- **WHEN** se envía `startedAt: "2026-02-30"` o `startedAt: "22/12/2026"`
- **THEN** la respuesta es 400

#### Scenario: Fin antes del inicio
- **WHEN** se envía una lectura con `startedAt: "2026-03-10"` y `finishedAt: "2026-02-01"`
- **THEN** la respuesta es 400

#### Scenario: Nota fuera de rango
- **WHEN** se envía `rating: 0`, `rating: 11` o `rating: 7.5` a una lectura terminada
- **THEN** la respuesta es 400 y la nota no cambia

#### Scenario: Reseña en blanco
- **WHEN** se envía `review: "   "` a una lectura terminada
- **THEN** la respuesta es 200 y la lectura tiene `review: null`

#### Scenario: Campo no reconocido
- **WHEN** se envía `POST /books/{id}/readings` con un campo `nota`
- **THEN** la respuesta es 400

### Requirement: Orden del historial
Las lecturas de `readings` SHALL ordenarse de la más reciente a la más antigua. La lectura en curso SHALL ir siempre al principio. Después SHALL ir las terminadas con fecha, de la más reciente a la más antigua según su fecha de fin o, si no tiene, su fecha de inicio. Las terminadas sin ninguna fecha SHALL ir al final. A igualdad, SHALL ir primero la registrada más tarde.

#### Scenario: Lectura antigua registrada después
- **WHEN** un libro tiene una lectura terminada el "2026-11-20" y después se registra otra terminada el "2024-03-10"
- **THEN** `readings` muestra primero la de 2026 y después la de 2024

#### Scenario: Lectura sin fechas y lectura en curso
- **WHEN** un libro tiene una lectura terminada sin fechas, una terminada el "2025-01-05" y una lectura en curso
- **THEN** el orden es: la lectura en curso, la de 2025 y la terminada sin fechas

#### Scenario: Misma fecha
- **WHEN** un libro tiene dos lecturas terminadas el "2025-01-05", registradas una después de otra
- **THEN** la registrada más tarde va primero

### Requirement: Estado del libro calculado a partir de sus lecturas
El `status` de un libro SHALL calcularse a partir de sus lecturas: `por_leer` si no tiene ninguna, `leyendo` si tiene una en curso y `leido` si todas están terminadas. SHALL recalcularse tras cada operación sobre sus lecturas.

#### Scenario: Del alta a leído
- **WHEN** se crea un libro, se empieza una lectura y después se termina
- **THEN** su `status` es sucesivamente `por_leer`, `leyendo` y `leido`

#### Scenario: Releer un libro leído
- **WHEN** un libro con `status: "leido"` empieza una nueva lectura
- **THEN** su `status` pasa a `leyendo`

#### Scenario: Borrar la única lectura
- **WHEN** se borra la única lectura de un libro
- **THEN** su `status` vuelve a `por_leer` y su `rating` es `null`

### Requirement: Nota actual del libro
El `rating` de un libro SHALL ser la nota de la lectura terminada más reciente que tenga nota, es decir, la primera con nota en el orden del historial; `null` si ninguna la tiene. Empezar una relectura no SHALL cambiarla hasta que se termine con otra nota.

#### Scenario: La nota sube en la relectura
- **WHEN** un libro tiene una lectura terminada con nota 7 y se termina una relectura con nota 9
- **THEN** el libro tiene `rating: 9` y la primera lectura conserva su nota 7

#### Scenario: Releyendo conserva la nota anterior
- **WHEN** un libro tiene una lectura terminada con nota 7 y empieza una relectura
- **THEN** el libro tiene `status: "leyendo"` y `rating: 7`

#### Scenario: Relectura terminada sin nota
- **WHEN** un libro tiene una lectura terminada con nota 7 y se termina una relectura sin nota
- **THEN** el libro sigue teniendo `rating: 7`
