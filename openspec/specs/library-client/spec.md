# library-client Specification
## Purpose

Define la capa de acceso a datos de la interfaz: un contrato único con todas las operaciones de libros y sagas, que distintas implementaciones (API por HTTP, almacenamiento local) cumplen de forma intercambiable.

## Requirements

### Requirement: Operaciones del cliente
El cliente SHALL ofrecer operaciones asíncronas equivalentes a la API: listar, obtener, crear, actualizar y borrar libros; listar, obtener, crear, actualizar y borrar sagas; listar los libros de una saga; asignar un libro a una saga con un orden y sacarlo de su saga; y registrar, modificar y borrar lecturas de un libro. Los libros (con sus lecturas) y sagas devueltos SHALL tener la misma forma que en la API.

#### Scenario: Crear y leer un libro
- **WHEN** se crea un libro con título "Dune" y autor "Frank Herbert" y después se listan los libros
- **THEN** la lista contiene un libro con ese título y autor, `status` igual a `por_leer`, `sagaId` y `order` a `null` y `readings` vacío

#### Scenario: Libros de una saga en orden
- **WHEN** se asignan a una saga libros con órdenes 2, 1 y 1.5 y se listan los libros de la saga
- **THEN** salen en el orden 1, 1.5, 2

#### Scenario: Borrar una saga conserva sus libros
- **WHEN** se borra una saga que tiene libros
- **THEN** los libros siguen existiendo con `sagaId` y `order` a `null`

#### Scenario: Leer y releer un libro
- **WHEN** se registra una lectura terminada con nota 7, se empieza otra lectura y se termina con nota 9
- **THEN** cada operación devuelve el libro actualizado, y al final tiene dos lecturas terminadas con notas 7 y 9, `status` igual a `leido` y `rating` igual a 9

#### Scenario: Borrar una lectura
- **WHEN** se borra la única lectura de un libro
- **THEN** la operación devuelve el libro con `readings` vacío y `status` igual a `por_leer`

### Requirement: Errores del cliente
Cuando una operación incumpla una regla, el cliente SHALL rechazar la promesa con un error que tenga `code`, `message` y, para errores de validación, `details`. Los valores de `code` SHALL ser los mismos que devuelve la API en la misma situación (`VALIDATION_ERROR`, `NOT_FOUND`, `STANDALONE_BOOK`, `BOOK_IN_SAGA`, `ALREADY_IN_POSITION`, `ORDER_TAKEN`, `NOT_IN_SAGA`, `READING_IN_PROGRESS`). Una operación rechazada no SHALL modificar los datos.

#### Scenario: Orden repetido
- **WHEN** se asigna un libro a una saga con un orden que ya tiene otro libro de esa saga
- **THEN** la operación se rechaza con `code` igual a `ORDER_TAKEN` y el libro no cambia

#### Scenario: Datos inválidos
- **WHEN** se crea un libro sin título
- **THEN** la operación se rechaza con `code` igual a `VALIDATION_ERROR` y `details` incluye el campo `title`

#### Scenario: Sacar de la saga un libro sin saga
- **WHEN** se saca de su saga un libro que no está en ninguna
- **THEN** la operación se rechaza con `code` igual a `NOT_IN_SAGA`

#### Scenario: Segunda lectura en curso
- **WHEN** se empieza una lectura en un libro que ya tiene una en curso
- **THEN** la operación se rechaza con `code` igual a `READING_IN_PROGRESS` y el libro no cambia

#### Scenario: Lectura inexistente
- **WHEN** se modifica o borra una lectura con un id que no pertenece al libro
- **THEN** la operación se rechaza con `code` igual a `NOT_FOUND`

#### Scenario: Error de conexión
- **WHEN** la implementación HTTP no puede contactar con el servidor
- **THEN** la operación se rechaza con `code` igual a `NETWORK_ERROR` y un mensaje comprensible

#### Scenario: Error de almacenamiento
- **WHEN** la implementación local no puede guardar en el dispositivo
- **THEN** la operación se rechaza con `code` igual a `STORAGE_ERROR`, un mensaje comprensible, y los datos quedan como estaban

### Requirement: Implementaciones intercambiables
SHALL existir una implementación HTTP, que usa la API del mismo origen; una implementación en memoria, que aplica las mismas validaciones y reglas de negocio sin servidor; y una implementación local, que aplica esas mismas reglas y guarda los datos en el dispositivo. Las tres SHALL superar la misma batería de tests de contrato, que cubre las operaciones y los errores de este contrato.

#### Scenario: Misma batería, dos implementaciones
- **WHEN** se ejecuta la batería de tests de contrato contra la implementación HTTP (con la API en marcha), contra la implementación en memoria y contra la implementación local
- **THEN** las tres la superan sin excepciones específicas para ninguna

#### Scenario: Implementación HTTP de mismo origen
- **WHEN** la implementación HTTP hace una petición
- **THEN** usa una URL relativa al origen de la página, sin host ni puerto fijos

### Requirement: La interfaz solo accede a los datos a través del cliente
El código de la interfaz SHALL obtener y modificar los datos exclusivamente mediante el contrato del cliente, recibido como dependencia. No SHALL hacer peticiones de red ni acceder al almacenamiento directamente, de modo que cambiar de implementación no requiera modificar la interfaz.

#### Scenario: Sin acceso directo a la red
- **WHEN** se inspecciona el código de la interfaz (excluidas las implementaciones del cliente)
- **THEN** no contiene llamadas a `fetch`, `XMLHttpRequest`, `localStorage` ni `indexedDB`

#### Scenario: Cambio de implementación sin tocar la interfaz
- **WHEN** la interfaz se inicia con la implementación en memoria en lugar de la HTTP
- **THEN** todas sus funciones operan igual, sin cambios en su código
