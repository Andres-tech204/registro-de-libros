# book-catalog Specification

## Purpose

Permite registrar y mantener los libros personales (título, autor, año, estado de lectura y nota), aplicando las reglas entre estado y nota y la marca de libro independiente.

## Requirements

### Requirement: Representación de un libro
Toda respuesta que devuelva un libro SHALL incluir los campos `id` (string generado por el servidor), `title`, `author`, `year`, `status`, `rating`, `standalone`, `sagaId`, `order` y `readings`. Los campos opcionales sin valor SHALL devolverse como `null`. `status` SHALL ser uno de `leido`, `leyendo`, `por_leer`. `status` y `rating` SHALL calcularse a partir de `readings` según la spec `reading-history`.

#### Scenario: Libro con campos opcionales vacíos
- **WHEN** se consulta un libro creado solo con título y autor
- **THEN** la respuesta incluye `year: null`, `rating: null`, `sagaId: null`, `order: null`, `status: "por_leer"`, `standalone: false` y `readings: []`

### Requirement: Crear un libro
El sistema SHALL crear un libro con `POST /books` y responder 201 con el libro creado. `title` y `author` SHALL ser obligatorios y strings no vacíos (tras recortar espacios). Si no se indica, `standalone` SHALL ser `false`. Todo libro nuevo SHALL nacer sin lecturas, con `status: "por_leer"` y `rating: null`.

#### Scenario: Creación válida
- **WHEN** se envía `POST /books` con `{"title": "Dune", "author": "Frank Herbert", "year": 1965}`
- **THEN** la respuesta es 201 con el libro, un `id` nuevo, `status: "por_leer"`, `standalone: false` y `readings: []`

#### Scenario: Falta el título
- **WHEN** se envía `POST /books` sin `title` o con `title` vacío
- **THEN** la respuesta es 400 y no se crea ningún libro

#### Scenario: Falta el autor
- **WHEN** se envía `POST /books` sin `author` o con `author` vacío
- **THEN** la respuesta es 400 y no se crea ningún libro

### Requirement: Validación de campos del libro
El sistema SHALL responder 400 cuando un campo tenga un tipo o valor inválido: `year` debe ser entero y `standalone` un booleano. `status`, `rating` y `readings` no SHALL aceptarse en el cuerpo de `POST /books` ni de `PATCH /books/{id}`, porque se calculan o gestionan con las operaciones de lecturas. Los campos no reconocidos en el cuerpo SHALL provocar 400. Una petición rechazada SHALL dejar el libro sin cambios.

#### Scenario: Enviar estado o nota al libro
- **WHEN** se crea o actualiza un libro enviando `status`, `rating` o `readings`
- **THEN** la respuesta es 400 y el libro no se crea o no cambia

#### Scenario: Estado desconocido
- **WHEN** se crea o actualiza un libro con `status: "abandonado"`
- **THEN** la respuesta es 400, porque `status` no se acepta en el cuerpo

#### Scenario: Nota fuera de rango
- **WHEN** se envía `rating: 11`, `rating: 0` o `rating: 7.5` en `POST /books` o `PATCH /books/{id}`
- **THEN** la respuesta es 400 y el libro no cambia, porque `rating` no se acepta en el cuerpo (la nota se valida en cada lectura)

#### Scenario: Año no entero
- **WHEN** se envía `year: "mil novecientos"` o `year: 1965.5`
- **THEN** la respuesta es 400

#### Scenario: Campo no reconocido
- **WHEN** se envía `POST /books` con un campo `nota`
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
El sistema SHALL actualizar parcialmente un libro con `PATCH /books/{id}` y responder 200 con el libro resultante. Solo SHALL modificar los campos enviados y nunca SHALL alterar sus lecturas. `title` y `author` no SHALL poder quedar vacíos; los campos opcionales SHALL poder borrarse enviando `null`. `sagaId` y `order` no SHALL modificarse por esta vía: enviarlos SHALL responder 400. Un libro inexistente SHALL responder 404.

#### Scenario: Cambio parcial
- **WHEN** se envía `PATCH /books/{id}` con `{"year": 1966}`
- **THEN** la respuesta es 200, `year` vale 1966 y el resto de campos, incluidas las lecturas, no cambian

#### Scenario: Vaciar el título
- **WHEN** se envía `PATCH /books/{id}` con `{"title": ""}` o `{"title": null}`
- **THEN** la respuesta es 400 y el libro no cambia

#### Scenario: Intento de cambiar la saga por PATCH
- **WHEN** se envía `PATCH /books/{id}` con `sagaId` u `order`
- **THEN** la respuesta es 400 y el libro no cambia

### Requirement: Borrar un libro
El sistema SHALL borrar un libro con `DELETE /books/{id}` y responder 204. Si el libro no existe SHALL responder 404. El orden que ocupaba en su saga SHALL quedar libre. Sus lecturas SHALL borrarse con él.

#### Scenario: Borrado de libro en saga
- **WHEN** se borra el libro con orden 2 de una saga
- **THEN** la respuesta es 204, el libro ya no aparece en `GET /books` ni en los libros de la saga, y el orden 2 puede asignarse a otro libro

#### Scenario: Borrado de un libro con lecturas
- **WHEN** se borra un libro que tiene lecturas
- **THEN** la respuesta es 204 y cualquier operación sobre sus lecturas responde 404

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

### Requirement: Título y autor con letras
Al crear (`POST /books`) o actualizar (`PATCH /books/{id}`) un libro, `title` SHALL contener al menos una letra; puede contener además cifras y signos. `author` SHALL contener al menos una letra y ninguna cifra; puede contener signos como puntos, comas, apóstrofos o guiones. Se considera letra cualquier letra Unicode (acentos y ñ incluidos). Un valor que no cumpla SHALL provocar 400 con un detalle en ese campo, y el libro SHALL quedar sin cambios.

#### Scenario: Título solo con números
- **WHEN** se envía `POST /books` con `title: "123"`
- **THEN** la respuesta es 400 con un detalle en `title` que indica que debe contener al menos una letra

#### Scenario: Título con letras y cifras
- **WHEN** se envía `POST /books` con `title: "Fahrenheit 451"` y `author: "Ray Bradbury"`
- **THEN** la respuesta es 201

#### Scenario: Autor con cifras
- **WHEN** se envía `PATCH /books/{id}` con `author: "Autor 2"`
- **THEN** la respuesta es 400 con un detalle en `author` y el libro no cambia

#### Scenario: Autor con signos
- **WHEN** se envía `POST /books` con `author: "J. R. R. Tolkien"` o `author: "Flannery O'Connor"`
- **THEN** la respuesta es 201

### Requirement: Campo no reconocido nombrado
Cuando el cuerpo de una petición contenga un campo no reconocido, el detalle de error SHALL tener ese campo en `field` y un mensaje que lo nombre.

#### Scenario: Estado enviado al crear
- **WHEN** se envía `POST /books` con un campo `status`
- **THEN** la respuesta es 400 con un detalle `field: "status"` cuyo mensaje contiene «status»
