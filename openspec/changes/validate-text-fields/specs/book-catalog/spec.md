## ADDED Requirements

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
