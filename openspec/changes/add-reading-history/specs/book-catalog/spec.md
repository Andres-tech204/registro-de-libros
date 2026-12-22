# Spec Delta

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: La nota solo existe con estado leído
**Reason**: El estado y la nota del libro ya no se envían: se calculan a partir de sus lecturas. La regla equivalente pasa a las lecturas ("Nota y reseña solo en lecturas terminadas" en `reading-history`).
**Migration**: En lugar de `PATCH /books/{id}` con `{"status": "leido", "rating": 9}`, terminar una lectura con `PATCH /books/{id}/readings/{readingId}` y `{"finished": true, "rating": 9}`, o registrar una ya terminada con `POST /books/{id}/readings`.

### Requirement: Salir del estado leído borra la nota
**Reason**: Releer ya no borra nada: añade una lectura nueva y las anteriores conservan su nota y reseña ("Releer no borra las lecturas anteriores" y "Nota actual del libro" en `reading-history`).
**Migration**: En lugar de `PATCH /books/{id}` con `{"status": "leyendo"}`, empezar una lectura con `POST /books/{id}/readings`.
