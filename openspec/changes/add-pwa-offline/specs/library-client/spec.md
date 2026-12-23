## MODIFIED Requirements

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
