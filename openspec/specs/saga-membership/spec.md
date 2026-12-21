# saga-membership Specification

## Purpose

Define cómo un libro entra, cambia y sale de una saga, y las reglas del orden de lectura dentro de la saga (obligatorio, positivo, decimal y único).

## Requirements

### Requirement: Un libro pertenece como máximo a una saga
Un libro SHALL tener a lo sumo una saga (`sagaId`). `sagaId` y `order` SHALL estar ambos presentes o ambos ser `null`.

#### Scenario: Libro sin saga
- **WHEN** se consulta un libro que no pertenece a ninguna saga
- **THEN** tanto `sagaId` como `order` son `null`

### Requirement: Asignar o cambiar la saga de un libro
El sistema SHALL asignar un libro a una saga con `PUT /books/{id}/saga` y cuerpo `{"sagaId": string, "order": number}`, respondiendo 200 con el libro actualizado. Si el libro ya estaba en otra saga, SHALL moverse a la nueva, liberando su orden anterior. Si es la misma saga con un orden distinto, SHALL actualizarse solo el orden.

#### Scenario: Asignar un libro sin saga
- **WHEN** se envía `PUT /books/{id}/saga` con `{"sagaId": "<saga A>", "order": 1}`
- **THEN** la respuesta es 200 con `sagaId` igual a la saga A y `order: 1`

#### Scenario: Cambiar de saga
- **WHEN** un libro está en la saga A con orden 3 y se envía `PUT /books/{id}/saga` con la saga B y `order: 1`
- **THEN** el libro queda en la saga B con orden 1, ya no aparece en los libros de la saga A y el orden 3 de la saga A queda libre

#### Scenario: Cambiar el orden dentro de la misma saga
- **WHEN** un libro está en la saga A con orden 2 y se envía `PUT /books/{id}/saga` con la saga A y `order: 2.5`
- **THEN** la respuesta es 200 y el libro tiene orden 2.5 en la saga A

### Requirement: Asignar la misma posición que ya tiene es un conflicto
Si se envía `PUT /books/{id}/saga` con la misma saga y el mismo `order` (comparación numérica) que el libro ya tiene, el sistema SHALL responder 409 con `error.code` igual a `ALREADY_IN_POSITION` y un mensaje que indique que el libro ya está en esa posición. El libro no SHALL cambiar.

#### Scenario: Reasignar la misma saga y el mismo orden
- **WHEN** un libro está en la saga A con orden 2 y se envía `PUT /books/{id}/saga` con la saga A y `order: 2`
- **THEN** la respuesta es 409 con `error.code` igual a `ALREADY_IN_POSITION`, y el libro sigue en la saga A con orden 2

#### Scenario: Reasignar la misma posición con decimales
- **WHEN** un libro está en la saga A con orden 1.5 y se envía `PUT /books/{id}/saga` con la saga A y `order: 1.5`
- **THEN** la respuesta es 409 con `error.code` igual a `ALREADY_IN_POSITION` y el libro no cambia

#### Scenario: Mismo orden en otra saga no es la misma posición
- **WHEN** un libro está en la saga A con orden 1 y se envía `PUT /books/{id}/saga` con la saga B (sin libro con orden 1) y `order: 1`
- **THEN** la respuesta es 200 y el libro queda en la saga B con orden 1

### Requirement: Sacar un libro de su saga
El sistema SHALL sacar un libro de su saga con `DELETE /books/{id}/saga`, respondiendo 200 con el libro, que SHALL quedar con `sagaId: null` y `order: null`. Un libro inexistente SHALL responder 404.

#### Scenario: Sacar de la saga
- **WHEN** un libro está en una saga con orden 2 y se envía `DELETE /books/{id}/saga`
- **THEN** la respuesta es 200 con `sagaId: null` y `order: null`, y el orden 2 queda libre en esa saga

#### Scenario: Sacar un libro inexistente
- **WHEN** se envía `DELETE /books/{id}/saga` con un id de libro que no existe
- **THEN** la respuesta es 404

### Requirement: Sacar de su saga un libro sin saga es un conflicto
Si se envía `DELETE /books/{id}/saga` a un libro existente que no pertenece a ninguna saga, el sistema SHALL responder 409 con `error.code` igual a `NOT_IN_SAGA` y un mensaje que indique que el libro no está en una saga. El libro no SHALL cambiar.

#### Scenario: Sacar un libro que no está en saga
- **WHEN** un libro tiene `sagaId: null` y se envía `DELETE /books/{id}/saga`
- **THEN** la respuesta es 409 con `error.code` igual a `NOT_IN_SAGA`, y el libro sigue con `sagaId: null` y `order: null` y el resto de campos sin cambios

#### Scenario: Sacar dos veces el mismo libro
- **WHEN** un libro está en una saga, se envía `DELETE /books/{id}/saga` y luego se repite la misma petición
- **THEN** la primera respuesta es 200 y la segunda es 409 con `error.code` igual a `NOT_IN_SAGA`

### Requirement: Asignar saga al crear un libro
`POST /books` SHALL aceptar opcionalmente `sagaId` y `order`, aplicando las mismas reglas que la asignación. Enviar solo uno de los dos SHALL responder 400. Si alguna regla falla, el libro no SHALL crearse.

#### Scenario: Crear un libro ya dentro de una saga
- **WHEN** se envía `POST /books` con título, autor, `sagaId` de una saga existente y `order: 1`
- **THEN** la respuesta es 201 con el libro en esa saga y orden 1

#### Scenario: Saga sin orden al crear
- **WHEN** se envía `POST /books` con `sagaId` pero sin `order`
- **THEN** la respuesta es 400 y no se crea el libro

#### Scenario: Orden sin saga al crear
- **WHEN** se envía `POST /books` con `order: 1` pero sin `sagaId`
- **THEN** la respuesta es 400 y no se crea el libro

### Requirement: El orden es obligatorio y positivo
Al asignar un libro a una saga, `order` SHALL ser obligatorio y SHALL ser un número finito mayor que 0; se admiten decimales. En caso contrario SHALL responder 400 sin cambios.

#### Scenario: Asignar sin orden
- **WHEN** se envía `PUT /books/{id}/saga` con `{"sagaId": "<saga A>"}`
- **THEN** la respuesta es 400 y el libro no cambia

#### Scenario: Orden cero o negativo
- **WHEN** se envía `PUT /books/{id}/saga` con `order: 0` o `order: -1`
- **THEN** la respuesta es 400

#### Scenario: Orden no numérico
- **WHEN** se envía `PUT /books/{id}/saga` con `order: "1"`
- **THEN** la respuesta es 400

#### Scenario: Orden decimal
- **WHEN** se envía `PUT /books/{id}/saga` con `order: 1.5`
- **THEN** la respuesta es 200 con `order: 1.5`

### Requirement: El orden es único dentro de la saga
Dos libros de la misma saga no SHALL tener el mismo `order` (comparación numérica). Asignar un orden ya ocupado por otro libro de esa saga SHALL responder 409 sin cambios. El mismo orden en sagas distintas SHALL estar permitido.

#### Scenario: Orden repetido
- **WHEN** la saga A tiene un libro con orden 1 y se asigna otro libro a la saga A con `order: 1`
- **THEN** la respuesta es 409 y el segundo libro no cambia

#### Scenario: Mismo orden en otra saga
- **WHEN** la saga A tiene un libro con orden 1 y se asigna un libro a la saga B con `order: 1`
- **THEN** la respuesta es 200

### Requirement: La saga debe existir
Asignar un libro (con `PUT /books/{id}/saga` o al crearlo) a una saga que no existe SHALL responder 404 sin cambios. Asignar a una saga un libro que no existe SHALL responder 404.

#### Scenario: Saga inexistente
- **WHEN** se envía `PUT /books/{id}/saga` con un `sagaId` que no existe y `order: 1`
- **THEN** la respuesta es 404 y el libro no cambia

#### Scenario: Libro inexistente
- **WHEN** se envía `PUT /books/{id}/saga` con un id de libro que no existe
- **THEN** la respuesta es 404

### Requirement: Un libro independiente no puede entrar en una saga
Asignar a una saga un libro con `standalone: true` (con `PUT /books/{id}/saga` o al crearlo con `standalone: true` y `sagaId`) SHALL responder 409 sin cambios. Tras quitar la marca, la asignación SHALL estar permitida.

#### Scenario: Asignar un libro independiente
- **WHEN** un libro tiene `standalone: true` y se envía `PUT /books/{id}/saga` con una saga existente y `order: 1`
- **THEN** la respuesta es 409 y el libro sigue sin saga

#### Scenario: Asignar tras quitar la marca
- **WHEN** a ese libro se le envía `PATCH {"standalone": false}` y luego el mismo `PUT /books/{id}/saga`
- **THEN** la respuesta es 200 y el libro queda en la saga

#### Scenario: Crear independiente dentro de una saga
- **WHEN** se envía `POST /books` con `standalone: true`, `sagaId` existente y `order: 1`
- **THEN** la respuesta es 409 y no se crea el libro

### Requirement: Prioridad de errores en la asignación
Cuando una petición de asignación incumpla varias reglas, el sistema SHALL responder con el primer error según esta prioridad: 400 (datos inválidos), 404 (libro o saga inexistente), 409 (libro independiente), 409 (misma posición que ya tiene), 409 (orden ocupado por otro libro).

#### Scenario: Saga inexistente y orden inválido
- **WHEN** se envía `PUT /books/{id}/saga` con un `sagaId` inexistente y `order: -1`
- **THEN** la respuesta es 400

#### Scenario: Misma posición con datos inválidos
- **WHEN** un libro está en la saga A con orden 2 y se envía `PUT /books/{id}/saga` con la saga A, `order: 2` y un campo no reconocido
- **THEN** la respuesta es 400, no 409
