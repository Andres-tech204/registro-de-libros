## ADDED Requirements

### Requirement: Nombre y autor de saga con letras
Al crear (`POST /sagas`) o actualizar (`PATCH /sagas/{id}`) una saga, `name` SHALL contener al menos una letra; puede contener además cifras y signos. `author` SHALL contener al menos una letra y ninguna cifra. Un valor que no cumpla SHALL provocar 400 con un detalle en ese campo, y la saga SHALL quedar sin cambios.

#### Scenario: Saga solo con números
- **WHEN** se envía `POST /sagas` con `name: "123"` y `author: "456"`
- **THEN** la respuesta es 400 con un detalle en `name` y otro en `author`

#### Scenario: Nombre con cifras y letras
- **WHEN** se envía `POST /sagas` con `name: "Fundación 2"` y `author: "Isaac Asimov"`
- **THEN** la respuesta es 201
