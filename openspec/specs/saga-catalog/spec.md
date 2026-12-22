# saga-catalog Specification

## Purpose

Permite registrar y mantener las sagas de libros (nombre y autor), consultar sus libros en orden de lectura y borrar una saga sin perder los libros que contenía.

## Requirements

### Requirement: Representación de una saga
Toda respuesta que devuelva una saga SHALL incluir `id` (string generado por el servidor), `name` y `author`.

#### Scenario: Consultar una saga
- **WHEN** se envía `GET /sagas/{id}` de una saga existente
- **THEN** la respuesta es 200 con `id`, `name` y `author`

### Requirement: Crear una saga
El sistema SHALL crear una saga con `POST /sagas` y responder 201 con la saga creada. `name` y `author` SHALL ser obligatorios y strings no vacíos (tras recortar espacios). Los campos no reconocidos SHALL provocar 400.

#### Scenario: Creación válida
- **WHEN** se envía `POST /sagas` con `{"name": "Dune", "author": "Frank Herbert"}`
- **THEN** la respuesta es 201 con la saga y un `id` nuevo

#### Scenario: Datos incompletos
- **WHEN** se envía `POST /sagas` sin `name` o sin `author`
- **THEN** la respuesta es 400 y no se crea la saga

### Requirement: Consultar sagas
El sistema SHALL devolver todas las sagas con `GET /sagas` (200, array, en orden de creación) y una saga con `GET /sagas/{id}`. Si la saga no existe SHALL responder 404.

#### Scenario: Saga inexistente
- **WHEN** se envía `GET /sagas/{id}` con un id que no existe
- **THEN** la respuesta es 404

### Requirement: Actualizar una saga
El sistema SHALL actualizar parcialmente una saga con `PATCH /sagas/{id}` y responder 200 con la saga resultante. `name` y `author` no SHALL poder quedar vacíos. Una saga inexistente SHALL responder 404. Los libros de la saga no SHALL verse afectados.

#### Scenario: Renombrar una saga
- **WHEN** se envía `PATCH /sagas/{id}` con `{"name": "Crónicas de Dune"}`
- **THEN** la respuesta es 200 con el nuevo nombre y sus libros conservan `sagaId` y `order`

#### Scenario: Nombre vacío
- **WHEN** se envía `PATCH /sagas/{id}` con `{"name": ""}`
- **THEN** la respuesta es 400 y la saga no cambia

### Requirement: Borrar una saga conserva sus libros
El sistema SHALL borrar una saga con `DELETE /sagas/{id}` y responder 204. Los libros que pertenecían a ella no SHALL borrarse: SHALL quedar con `sagaId: null` y `order: null`. Una saga inexistente SHALL responder 404.

#### Scenario: Borrar saga con libros
- **WHEN** una saga tiene dos libros y se envía `DELETE /sagas/{id}`
- **THEN** la respuesta es 204, la saga ya no existe y ambos libros siguen existiendo con `sagaId: null` y `order: null`

### Requirement: Listar libros de una saga en orden
El sistema SHALL devolver los libros de una saga con `GET /sagas/{id}/books` (200, array) ordenados por `order` ascendente, comparando los valores numéricamente. Una saga sin libros SHALL devolver un array vacío. Una saga inexistente SHALL responder 404.

#### Scenario: Orden con decimales
- **WHEN** una saga tiene libros con órdenes 2, 1 y 1.5 (asignados en ese orden)
- **THEN** `GET /sagas/{id}/books` devuelve los libros en el orden 1, 1.5, 2

#### Scenario: Saga sin libros
- **WHEN** se consulta `GET /sagas/{id}/books` de una saga sin libros
- **THEN** la respuesta es 200 con `[]`

#### Scenario: Saga inexistente
- **WHEN** se consulta `GET /sagas/{id}/books` con un id que no existe
- **THEN** la respuesta es 404

### Requirement: Nombre y autor de saga con letras
Al crear (`POST /sagas`) o actualizar (`PATCH /sagas/{id}`) una saga, `name` SHALL contener al menos una letra; puede contener además cifras y signos. `author` SHALL contener al menos una letra y ninguna cifra. Un valor que no cumpla SHALL provocar 400 con un detalle en ese campo, y la saga SHALL quedar sin cambios.

#### Scenario: Saga solo con números
- **WHEN** se envía `POST /sagas` con `name: "123"` y `author: "456"`
- **THEN** la respuesta es 400 con un detalle en `name` y otro en `author`

#### Scenario: Nombre con cifras y letras
- **WHEN** se envía `POST /sagas` con `name: "Fundación 2"` y `author: "Isaac Asimov"`
- **THEN** la respuesta es 201
