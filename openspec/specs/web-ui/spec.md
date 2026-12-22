# web-ui Specification
## Purpose

Ofrece una página web sencilla para gestionar libros y sagas sin terminal ni conocimientos técnicos: formularios con campos, selección con un clic y confirmaciones antes de borrar.

## Requirements

### Requirement: Página principal
El sistema SHALL servir en `GET /` una página HTML en español con dos secciones, "Libros" y "Sagas", que cargue todos sus recursos desde el propio servidor. La página SHALL poder usarse en pantallas de móvil sin desplazamiento horizontal. Las rutas de la API, `/docs` y `/openapi.json` no SHALL cambiar.

#### Scenario: Abrir la página
- **WHEN** se abre `/` en el navegador
- **THEN** la respuesta es 200 con una página HTML que muestra las secciones "Libros" y "Sagas", con las listas actuales

#### Scenario: Sin recursos externos
- **WHEN** se inspeccionan los scripts y estilos que referencia la página
- **THEN** todos son relativos al propio servidor y responden 200

#### Scenario: Listas vacías
- **WHEN** no hay libros ni sagas
- **THEN** cada sección muestra un mensaje que invita a crear el primero, en lugar de una lista vacía

### Requirement: Añadir un libro con un formulario
La sección "Libros" SHALL ofrecer un formulario "Añadir libro" con campos para título, autor, año, estado (Por leer, Leyendo, Leído), nota de 1 a 10 e independiente. Título y autor SHALL estar marcados como obligatorios. El campo de nota SHALL estar disponible solo cuando el estado es "Leído". Al guardar con éxito, el libro SHALL aparecer en la lista y el formulario SHALL vaciarse.

#### Scenario: Añadir un libro
- **WHEN** se rellenan título "Dune", autor "Frank Herbert", año 1965 y estado "Leído" con nota 9, y se pulsa "Guardar"
- **THEN** el libro aparece en la lista con su estado y su nota, y el formulario queda vacío

#### Scenario: Nota solo con estado Leído
- **WHEN** el estado elegido es "Por leer" o "Leyendo"
- **THEN** el campo de nota no se puede rellenar, y si tenía valor se vacía

#### Scenario: Faltan datos obligatorios
- **WHEN** se pulsa "Guardar" sin título
- **THEN** no se crea ningún libro y se indica junto al campo que el título es obligatorio

### Requirement: Editar un libro
Cada libro de la lista SHALL tener una acción "Editar" que abra el mismo formulario con sus datos actuales. Al guardar, SHALL actualizarse solo lo cambiado y la lista SHALL reflejarlo. SHALL poder cancelarse la edición sin cambios. Si el libro tiene nota y se elige un estado distinto de "Leído", SHALL avisarse junto a la nota de que se borrará al guardar; si se vuelve a "Leído" antes de guardar, SHALL recuperarse la nota.

#### Scenario: Empezar a releer un libro
- **WHEN** se edita un libro "Leído" con nota 8, se cambia el estado a "Leyendo" y se guarda
- **THEN** la lista muestra el libro como "Leyendo" y sin nota

#### Scenario: Cambiar de "Leído" por error
- **WHEN** se edita un libro "Leído" con nota 8, se cambia el estado a "Leyendo" y luego otra vez a "Leído", y se guarda
- **THEN** al elegir "Leyendo" se avisa de que al guardar se borrará la nota (8); al volver a "Leído" la nota 8 reaparece, y al guardar el libro conserva su nota

#### Scenario: Cancelar la edición
- **WHEN** se edita un libro, se cambia el título y se pulsa "Cancelar"
- **THEN** el libro conserva su título original

### Requirement: Crear, renombrar y ver sagas
La sección "Sagas" SHALL ofrecer un formulario para crear una saga con nombre y autor, y una acción "Editar" en cada saga para cambiarlos. Cada saga SHALL mostrar sus libros en orden de lectura, con su número de orden.

#### Scenario: Crear una saga
- **WHEN** se rellenan nombre "Dune" y autor "Frank Herbert" y se pulsa "Guardar"
- **THEN** la saga aparece en la lista, sin libros

#### Scenario: Libros de la saga en orden
- **WHEN** una saga tiene libros con órdenes 2, 1 y 1.5
- **THEN** se muestran en el orden 1, 1.5, 2, cada uno con su número

### Requirement: Añadir libros a una saga con un clic
Cada saga SHALL tener una acción "Añadir libros" que muestre los libros que no están en esa saga. Cada libro SHALL poder seleccionarse o deseleccionarse con un clic. Para cada libro seleccionado SHALL proponerse un orden editable, empezando por el siguiente orden libre de la saga (el entero siguiente al mayor orden actual, o 1 si está vacía) y continuando de uno en uno en el orden en que se seleccionaron. Al confirmar, los libros SHALL asignarse a la saga y mostrarse en ella.

#### Scenario: Seleccionar y añadir dos libros
- **WHEN** una saga tiene un libro con orden 1, se pulsa "Añadir libros", se hace clic en "Dune" y luego en "El mesías de Dune", y se confirma
- **THEN** se proponen los órdenes 2 y 3, y la saga muestra los tres libros en ese orden

#### Scenario: Cambiar el orden propuesto
- **WHEN** se selecciona un libro, se cambia su orden propuesto a 1.5 y se confirma
- **THEN** el libro aparece en la saga con orden 1.5

#### Scenario: Deseleccionar
- **WHEN** se hace clic en un libro seleccionado
- **THEN** deja de estar seleccionado y no se asigna al confirmar

#### Scenario: Libro independiente
- **WHEN** se muestran los libros disponibles y uno está marcado como independiente
- **THEN** aparece sin poder seleccionarse y con el aviso de que hay que quitarle la marca de independiente

#### Scenario: Libro que está en otra saga
- **WHEN** un libro disponible pertenece a otra saga
- **THEN** se indica el nombre de esa saga, y al añadirlo se mueve a la nueva

#### Scenario: Fallo en una de las asignaciones
- **WHEN** se confirman varios libros y la asignación de uno falla, por ejemplo por un orden repetido
- **THEN** los demás quedan asignados, se muestra el error del libro fallido y ese libro sigue seleccionado para corregir su orden

### Requirement: Sacar un libro de su saga o cambiar su orden
En la lista de libros de cada saga, cada libro SHALL tener una acción "Sacar de la saga" y una forma de cambiar su número de orden. Tras la acción, la saga SHALL mostrarse actualizada.

#### Scenario: Sacar un libro
- **WHEN** se pulsa "Sacar de la saga" en un libro de la saga
- **THEN** el libro deja de aparecer en la saga y sigue en la lista de libros, sin saga

#### Scenario: Cambiar el orden
- **WHEN** se cambia el orden de un libro de 3 a 0.5 y se guarda
- **THEN** el libro pasa a mostrarse el primero de la saga

### Requirement: Borrar eligiendo de la lista con confirmación
Cada libro y cada saga de las listas SHALL tener una acción "Borrar" que pida confirmación nombrando el elemento antes de borrarlo. Al confirmar una saga, el mensaje SHALL avisar de que sus libros se conservan sin saga. Si se cancela, nada SHALL cambiar.

#### Scenario: Borrar un libro
- **WHEN** se pulsa "Borrar" en "Dune" y se confirma
- **THEN** "Dune" desaparece de la lista de libros y de su saga

#### Scenario: Cancelar el borrado
- **WHEN** se pulsa "Borrar" en una saga y se cancela la confirmación
- **THEN** la saga y sus libros siguen igual

#### Scenario: Borrar una saga
- **WHEN** se pulsa "Borrar" en una saga con dos libros
- **THEN** la confirmación nombra la saga y avisa de que sus 2 libros se conservan, y al confirmar la saga desaparece y los libros siguen en la lista sin saga

### Requirement: Mensajes de error comprensibles
Cuando una operación falle, la página SHALL mostrar el mensaje del error en lenguaje normal, cerca de donde se hizo la acción, sin mostrar códigos técnicos ni identificadores. Los errores de validación SHALL mostrarse junto a los campos afectados. Los datos introducidos en el formulario no SHALL perderse.

#### Scenario: Orden repetido al cambiar el orden
- **WHEN** se cambia el orden de un libro a uno que ya tiene otro libro de la saga
- **THEN** se muestra que ya hay otro libro con ese orden, y el orden del libro no cambia

#### Scenario: Servidor no disponible
- **WHEN** una operación falla porque no hay conexión con el servidor
- **THEN** se muestra un aviso de que no se pudo conectar y que se vuelva a intentar

#### Scenario: Servidor no disponible al abrir la página
- **WHEN** se abre la página y no se pueden cargar los datos
- **THEN** se muestra solo el aviso de conexión con un botón "Reintentar", sin listas ni mensajes de lista vacía; al reintentar con éxito aparecen las listas
