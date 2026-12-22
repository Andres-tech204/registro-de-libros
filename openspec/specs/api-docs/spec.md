# api-docs Specification

## Purpose

Ofrece documentación interactiva de la API de libros y sagas, con una página Swagger UI y un documento OpenAPI, para explorar y probar todos los endpoints desde el navegador sin usar la terminal.

## Requirements

### Requirement: Documento OpenAPI publicado
El sistema SHALL servir en `GET /openapi.json` un documento OpenAPI 3.1 válido (200, `application/json`) que describa la API. El documento SHALL declarar un servidor con URL relativa `/`, de modo que las peticiones de prueba vayan al mismo servidor que lo sirve, sea cual sea su puerto.

#### Scenario: Obtener el documento
- **WHEN** se envía `GET /openapi.json`
- **THEN** la respuesta es 200 con tipo `application/json` y un cuerpo cuyo campo `openapi` empieza por `3.1`

#### Scenario: Documento válido
- **WHEN** se valida el documento devuelto con un validador de OpenAPI 3.1
- **THEN** la validación no reporta errores

#### Scenario: Servidor relativo
- **WHEN** se inspecciona `servers` en el documento
- **THEN** contiene una única entrada con `url: "/"`

### Requirement: Página Swagger UI
El sistema SHALL servir en `GET /docs` una página Swagger UI (HTML) que cargue `/openapi.json`. Todos los recursos que necesita la página (scripts, estilos) SHALL servirse desde el propio servidor, sin depender de recursos externos.

#### Scenario: Abrir la documentación
- **WHEN** se abre `/docs` en el navegador
- **THEN** la respuesta final es 200 con una página HTML de Swagger UI que muestra los endpoints de libros y sagas

#### Scenario: Sin recursos externos
- **WHEN** se inspecciona el HTML de `/docs` y los recursos que referencia
- **THEN** ninguna URL de script o estilo apunta a un dominio externo, y cada recurso referenciado responde 200 desde el propio servidor

### Requirement: Cobertura completa de operaciones
El documento SHALL describir exactamente las operaciones de la API: `POST`/`GET /books`, `GET`/`PATCH`/`DELETE /books/{id}`, `PUT`/`DELETE /books/{id}/saga`, `POST /books/{id}/readings`, `PATCH`/`DELETE /books/{id}/readings/{readingId}`, `POST`/`GET /sagas`, `GET`/`PATCH`/`DELETE /sagas/{id}` y `GET /sagas/{id}/books`. No SHALL incluir operaciones inexistentes, ni las rutas de la propia documentación.

#### Scenario: Lista de operaciones
- **WHEN** se enumeran los pares método y ruta del documento
- **THEN** son exactamente las 16 operaciones indicadas

#### Scenario: Toda operación documentada existe
- **WHEN** se envía cada operación documentada al servidor con ids inexistentes y cuerpo vacío
- **THEN** ninguna responde "Ruta no encontrada" (sí puede responder 400 o 404 de recurso)

### Requirement: Peticiones documentadas según la validación real
Para cada operación con cuerpo, el documento SHALL describir su esquema con los mismos campos obligatorios, tipos, valores permitidos y rangos que aplica la API, y SHALL indicar que no se admiten campos adicionales. Cada operación con cuerpo SHALL incluir al menos un ejemplo que la API acepte.

#### Scenario: Esquema de creación de libro
- **WHEN** se inspecciona el cuerpo de `POST /books` en el documento
- **THEN** `title` y `author` son obligatorios, no figuran `status`, `rating` ni `readings`, y no se admiten propiedades adicionales

#### Scenario: Esquema de lectura
- **WHEN** se inspeccionan los cuerpos de `POST /books/{id}/readings` y `PATCH /books/{id}/readings/{readingId}`
- **THEN** todos sus campos son opcionales, `startedAt` y `finishedAt` son fechas `YYYY-MM-DD` o `null`, `rating` es entero entre 1 y 10 o `null`, `review` es texto de hasta 10000 caracteres o `null`, y no se admiten propiedades adicionales

#### Scenario: Esquema de asignación a saga
- **WHEN** se inspecciona el cuerpo de `PUT /books/{id}/saga`
- **THEN** `sagaId` y `order` son obligatorios y `order` es un número mayor que 0

#### Scenario: Los ejemplos son peticiones válidas
- **WHEN** se envía al servidor el ejemplo de cuerpo documentado de cada operación, sobre datos existentes cuando hace falta
- **THEN** ninguna respuesta es 400

### Requirement: Respuestas documentadas
Cada operación SHALL documentar su respuesta de éxito (código y esquema de libro, saga, lista o sin contenido) y cada respuesta de error que puede devolver según las specs `book-catalog`, `saga-catalog`, `saga-membership` y `reading-history` (400, 404, 409), indicando en su descripción los valores de `error.code` posibles. Las respuestas de error SHALL usar un esquema común `{error: {code, message, details?}}`.

#### Scenario: Errores de asignación a saga
- **WHEN** se inspeccionan las respuestas de `PUT /books/{id}/saga`
- **THEN** incluyen 200, 400, 404 y 409, y la descripción del 409 menciona `STANDALONE_BOOK`, `ALREADY_IN_POSITION` y `ORDER_TAKEN`

#### Scenario: Error al sacar de la saga
- **WHEN** se inspeccionan las respuestas de `DELETE /books/{id}/saga`
- **THEN** incluyen 200, 404 y 409, y la descripción del 409 menciona `NOT_IN_SAGA`

#### Scenario: Errores al registrar una lectura
- **WHEN** se inspeccionan las respuestas de `POST /books/{id}/readings`
- **THEN** incluyen 201 con el esquema de libro, 400, 404 y 409, y la descripción del 409 menciona `READING_IN_PROGRESS`

#### Scenario: Libro con historial en el esquema
- **WHEN** se inspecciona el esquema de libro del documento
- **THEN** incluye `readings` como array de lecturas con `id`, `startedAt`, `finishedAt`, `finished`, `rating` y `review`

#### Scenario: Respuestas reales conformes al documento
- **WHEN** se ejecuta un recorrido que crea sagas y libros, los asigna, registra, termina, corrige y borra lecturas y provoca errores 400, 404 y 409
- **THEN** cada respuesta tiene un código documentado para su operación y su cuerpo cumple el esquema documentado para ese código

### Requirement: La documentación no altera la API
Añadir la documentación no SHALL cambiar el comportamiento de los endpoints existentes. Las rutas desconocidas SHALL seguir respondiendo 404 con el formato de error de la API.

#### Scenario: Ruta desconocida
- **WHEN** se envía `GET /no-existe`
- **THEN** la respuesta es 404 con `error.code` igual a `NOT_FOUND`

#### Scenario: Endpoints existentes sin cambios
- **WHEN** se ejecuta la suite de tests existente
- **THEN** todos los tests pasan sin modificarlos
