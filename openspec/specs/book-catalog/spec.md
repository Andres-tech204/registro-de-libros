# book-catalog Specification

## Purpose

Permite registrar y mantener los libros personales (título, autor, año, estado de lectura y nota), aplicando las reglas entre estado y nota y la marca de libro independiente.

## Requirements

### Requirement: Representación de un libro
Toda respuesta que devuelva un libro SHALL incluir los campos `id` (string generado por el servidor), `title`, `author`, `year`, `status`, `rating`, `standalone`, `sagaId` y `order`. Los campos opcionales sin valor SHALL devolverse como `null`. `status` SHALL ser uno de `leido`, `leyendo`, `por_leer`.

#### Scenario: Libro con campos opcionales vacíos
- **WHEN** se consulta un libro creado solo con título y autor
- **THEN** la respuesta incluye `year: null`, `rating: null`, `sagaId: null`, `order: null`, `status: "por_leer"` y `standalone: false`

### Requirement: Crear un libro
El sistema SHALL crear un libro con `POST /books` y responder 201 con el libro creado. `title` y `author` SHALL ser obligatorios y strings no vacíos (tras recortar espacios). Si no se indica, `status` SHALL ser `por_leer` y `standalone` SHALL ser `false`.

#### Scenario: Creación válida
- **WHEN** se envía `POST /books` con `{"title": "Dune", "author": "Frank Herbert", "year": 1965}`
- **THEN** la respuesta es 201 con el libro, un `id` nuevo, `status: "por_leer"` y `standalone: false`

#### Scenario: Falta el título
- **WHEN** se envía `POST /books` sin `title` o con `title` vacío
- **THEN** la respuesta es 400 y no se crea ningún libro

#### Scenario: Falta el autor
- **WHEN** se envía `POST /books` sin `author` o con `author` vacío
- **THEN** la respuesta es 400 y no se crea ningún libro

### Requirement: Validación de campos del libro
El sistema SHALL responder 400 cuando un campo tenga un tipo o valor inválido: `year` debe ser entero, `status` uno de los valores permitidos, `rating` un entero entre 1 y 10 (ambos incluidos), `standalone` un booleano. Los campos no reconocidos en el cuerpo SHALL provocar 400. Una petición rechazada SHALL dejar el libro sin cambios.

#### Scenario: Estado desconocido
- **WHEN** se crea o actualiza un libro con `status: "abandonado"`
- **THEN** la respuesta es 400

#### Scenario: Nota fuera de rango
- **WHEN** se envía `rating: 11`, `rating: 0` o `rating: 7.5` a un libro con estado `leido`
- **THEN** la respuesta es 400 y la nota no cambia

#### Scenario: Año no entero
- **WHEN** se envía `year: "mil novecientos"` o `year: 1965.5`
- **THEN** la respuesta es 400

#### Scenario: Campo no reconocido
- **WHEN** se envía `POST /books` con un campo `nota` en lugar de `rating`
- **THEN** la respuesta es 400

### Requirement: Consultar libros
El sistema SHALL devolver todos los libros con `GET /books` (200, array, en orden de creación) y un libro concreto con `GET /books/{id}` (200). Si el libro no existe SHALL responder 404.

#### Scenario: Listar libros
- **WHEN** existen dos libros y se envía `GET /books`
- **THEN** la respuesta es 200 con un array de los dos libros

#### Scenario: Libro inexistente
- **WHEN** se envía `GET /books/{id}` con un id que no existe
- **THEN** la respuesta es 404

### Requirement: Actualizar un libro
El sistema SHALL actualizar parcialmente un libro con `PATCH /books/{id}` y responder 200 con el libro resultante. Solo SHALL modificar los campos enviados. `title` y `author` no SHALL poder quedar vacíos; los campos opcionales SHALL poder borrarse enviando `null`. `sagaId` y `order` no SHALL modificarse por esta vía: enviarlos SHALL responder 400. Un libro inexistente SHALL responder 404.

#### Scenario: Cambio parcial
- **WHEN** se envía `PATCH /books/{id}` con `{"year": 1966}`
- **THEN** la respuesta es 200, `year` vale 1966 y el resto de campos no cambian

#### Scenario: Vaciar el título
- **WHEN** se envía `PATCH /books/{id}` con `{"title": ""}` o `{"title": null}`
- **THEN** la respuesta es 400 y el libro no cambia

#### Scenario: Intento de cambiar la saga por PATCH
- **WHEN** se envía `PATCH /books/{id}` con `sagaId` u `order`
- **THEN** la respuesta es 400 y el libro no cambia

### Requirement: Borrar un libro
El sistema SHALL borrar un libro con `DELETE /books/{id}` y responder 204. Si el libro no existe SHALL responder 404. El orden que ocupaba en su saga SHALL quedar libre.

#### Scenario: Borrado de libro en saga
- **WHEN** se borra el libro con orden 2 de una saga
- **THEN** la respuesta es 204, el libro ya no aparece en `GET /books` ni en los libros de la saga, y el orden 2 puede asignarse a otro libro

### Requirement: La nota solo existe con estado leído
Un libro SHALL poder tener `rating` distinto de `null` únicamente si su `status` resultante es `leido`. Una petición que deje un libro con nota y estado distinto de `leido` SHALL responder 400. Marcar un libro como `leido` no SHALL exigir nota.

#### Scenario: Nota a un libro que se está leyendo
- **WHEN** un libro tiene `status: "leyendo"` y se envía `PATCH` con `{"rating": 8}`
- **THEN** la respuesta es 400 y el libro no cambia

#### Scenario: Crear un libro por leer con nota
- **WHEN** se envía `POST /books` con `status: "por_leer"` y `rating: 8`
- **THEN** la respuesta es 400

#### Scenario: Leído sin nota
- **WHEN** se envía `PATCH` con `{"status": "leido"}` a un libro sin nota
- **THEN** la respuesta es 200, `status` es `leido` y `rating` es `null`

#### Scenario: Estado y nota en la misma petición
- **WHEN** un libro tiene `status: "leyendo"` y se envía `PATCH` con `{"status": "leido", "rating": 9}`
- **THEN** la respuesta es 200 con `status: "leido"` y `rating: 9`

#### Scenario: Cambiar a otro estado enviando nota
- **WHEN** un libro tiene `status: "leido"` y se envía `PATCH` con `{"status": "leyendo", "rating": 7}`
- **THEN** la respuesta es 400 y el libro no cambia

### Requirement: Salir del estado leído borra la nota
Cuando un libro con estado `leido` pase a otro estado, el sistema SHALL poner su `rating` a `null` automáticamente. Al volver a `leido`, la nota anterior no SHALL restaurarse; SHALL poder asignarse una nueva.

#### Scenario: Empezar a releer
- **WHEN** un libro tiene `status: "leido"` y `rating: 8`, y se envía `PATCH` con `{"status": "leyendo"}`
- **THEN** la respuesta es 200 con `status: "leyendo"` y `rating: null`

#### Scenario: Volver a leído
- **WHEN** ese libro vuelve a `leido` con `PATCH {"status": "leido"}`
- **THEN** `rating` es `null`, y un `PATCH {"rating": 10}` posterior responde 200 con `rating: 10`

### Requirement: Marca de libro independiente
Un libro SHALL poder marcarse o desmarcarse como independiente mediante el campo `standalone`, al crearlo o con `PATCH`. Quitar la marca SHALL estar permitido siempre. Marcar como independiente un libro que pertenece a una saga SHALL responder 409 sin cambios.

#### Scenario: Quitar la marca
- **WHEN** un libro tiene `standalone: true` y se envía `PATCH` con `{"standalone": false}`
- **THEN** la respuesta es 200 con `standalone: false`

#### Scenario: Marcar independiente un libro en saga
- **WHEN** un libro pertenece a una saga y se envía `PATCH` con `{"standalone": true}`
- **THEN** la respuesta es 409 y el libro sigue en su saga con su orden

### Requirement: Formato de errores
Toda respuesta de error (400, 404, 409) SHALL tener cuerpo JSON `{"error": {"code": string, "message": string}}`. Para 400 SHALL poder incluir `details` con los campos inválidos.

#### Scenario: Error de validación
- **WHEN** se envía `POST /books` sin `title`
- **THEN** la respuesta es 400 con `error.code` igual a `VALIDATION_ERROR` y un mensaje que identifica el campo `title`
