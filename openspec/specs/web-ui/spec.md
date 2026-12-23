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
La sección "Libros" SHALL ofrecer un formulario "Añadir libro" con título, autor, año, independiente y una opción de lectura: "Por leer" (por defecto), "Empezar a leer" (con fecha de inicio, hoy por defecto) o "Ya lo leí" (con fecha de fin opcional, nota de 1 a 10 y reseña). Título y autor SHALL estar marcados como obligatorios. Al guardar con éxito, el libro SHALL aparecer en la lista con su lectura, si la hay, y el formulario SHALL vaciarse.

#### Scenario: Añadir un libro
- **WHEN** se rellenan título "Dune", autor "Frank Herbert" y año 1965, se elige "Ya lo leí" con nota 9 sin fecha, y se pulsa "Guardar"
- **THEN** el libro aparece en la lista como "Leído" con nota 9 y una lectura terminada sin fecha, y el formulario queda vacío

#### Scenario: Añadir un libro por leer
- **WHEN** se rellenan título y autor, se deja "Por leer" y se pulsa "Guardar"
- **THEN** el libro aparece en la lista como "Por leer", sin nota ni lecturas

#### Scenario: Empezar a leer al añadir
- **WHEN** se elige "Empezar a leer"
- **THEN** se muestra la fecha de inicio con el día de hoy, y al guardar el libro aparece como "Leyendo"

#### Scenario: Nota solo con estado Leído
- **WHEN** la opción elegida es "Por leer" o "Empezar a leer"
- **THEN** los campos de nota y reseña no se muestran ni se envían

#### Scenario: Faltan datos obligatorios
- **WHEN** se pulsa "Guardar" sin título
- **THEN** no se crea ningún libro y se indica junto al campo que el título es obligatorio

#### Scenario: Falla la lectura inicial
- **WHEN** el libro se crea pero falla el registro de su lectura inicial
- **THEN** el libro aparece en la lista sin esa lectura y se muestra el error, indicando que la lectura se puede registrar desde su historial

### Requirement: Editar un libro
Cada libro de la lista SHALL tener una acción "Editar" que abra un formulario con su título, autor, año e independiente. El formulario no SHALL tener estado ni nota, que se gestionan desde el historial de lecturas. Al guardar, SHALL actualizarse solo lo cambiado y la lista SHALL reflejarlo. SHALL poder cancelarse la edición sin cambios.

#### Scenario: Corregir el año
- **WHEN** se edita un libro, se cambia el año y se guarda
- **THEN** la lista muestra el año nuevo y el libro conserva su estado, su nota y sus lecturas

#### Scenario: Empezar a releer un libro
- **WHEN** se edita un libro "Leído" con nota 8
- **THEN** el formulario no ofrece estado ni nota; releer se hace con "Releer" en su historial, que conserva la nota 8 y la lectura anterior

#### Scenario: Cambiar de "Leído" por error
- **WHEN** se edita un libro "Leído" con nota 8 y se guarda cambiando solo el título
- **THEN** el libro sigue "Leído" con nota 8 y sus lecturas intactas: desde el formulario no se puede perder la nota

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

### Requirement: Resumen de lectura en la lista de libros
Cada libro de la lista SHALL mostrar su estado ("Por leer", "Leyendo" o "Leído"), su nota actual si la tiene y, cuando tenga más de una lectura terminada, cuántas veces se ha leído.

#### Scenario: Libro leído dos veces
- **WHEN** un libro tiene dos lecturas terminadas con notas 7 y 9
- **THEN** la lista lo muestra como "Leído", con nota 9 y la indicación de que se ha leído 2 veces

#### Scenario: Releyendo un libro
- **WHEN** un libro tiene una lectura terminada con nota 7 y una en curso
- **THEN** la lista lo muestra como "Leyendo" con nota 7

### Requirement: Orden de la lista de libros
La lista de libros de la página SHALL agruparse por estado: primero los "Leyendo", después los "Por leer" y al final los "Leído". Dentro de cada grupo SHALL mantenerse el orden de creación. El orden de `GET /books` en la API no SHALL cambiar.

#### Scenario: Libros en los tres estados
- **WHEN** se crean en este orden un libro leído, uno por leer y uno que se está leyendo
- **THEN** la lista muestra primero el que se está leyendo, después el por leer y al final el leído

#### Scenario: Empezar a leer mueve el libro
- **WHEN** un libro "Por leer" empieza una lectura
- **THEN** pasa al grupo de "Leyendo", al principio de la lista

### Requirement: Ver el historial de lecturas
Cada libro SHALL tener una acción "Lecturas" que muestre su historial en el orden de la API, con las fechas (o "sin fecha"), la nota y la reseña de cada lectura, y la lectura en curso marcada como tal. Un libro sin lecturas SHALL mostrar un mensaje que invite a registrar la primera.

#### Scenario: Historial con relectura
- **WHEN** se abren las lecturas de un libro leído en 2024 con nota 7 y releído en 2026 con nota 9
- **THEN** se muestran las dos lecturas, primero la de 2026, cada una con sus fechas, su nota y su reseña

#### Scenario: Lectura sin fechas
- **WHEN** una lectura terminada no tiene fechas
- **THEN** se muestra como terminada "sin fecha"

### Requirement: Empezar a leer o releer
El historial SHALL ofrecer "Empezar a leer" si el libro no tiene lecturas, o "Releer" si todas están terminadas, con la fecha de inicio de hoy editable. Si hay una lectura en curso, esa acción no SHALL ofrecerse. SHALL ofrecer además "Registrar lectura anterior" para añadir una lectura ya terminada, con fecha opcional, nota y reseña.

#### Scenario: Releer un libro
- **WHEN** un libro leído con nota 7 y reseña "Lento al principio" se relee pulsando "Releer" y confirmando la fecha
- **THEN** el libro pasa a "Leyendo", conserva la nota 7 y el historial muestra la lectura anterior con su reseña intacta y la nueva en curso

#### Scenario: Con una lectura en curso
- **WHEN** un libro tiene una lectura en curso
- **THEN** el historial no ofrece "Empezar a leer" ni "Releer", pero sí "Terminar" en esa lectura

### Requirement: Terminar una lectura
La lectura en curso SHALL tener una acción "Terminar" que pida fecha de fin (hoy por defecto, se puede vaciar), nota opcional de 1 a 10 y reseña opcional. Al guardar, el libro SHALL pasar a "Leído" y su nota actual SHALL actualizarse si se dio nota.

#### Scenario: Terminar una relectura con nota más alta
- **WHEN** un libro con nota 7 termina su relectura con nota 9 y reseña "Mejor en la relectura"
- **THEN** el libro aparece como "Leído" con nota 9, y el historial muestra ambas lecturas con sus notas y reseñas

### Requirement: Corregir o borrar una lectura
Cada lectura del historial SHALL tener "Editar", que permita corregir sus fechas y, si está terminada, su nota y su reseña, y "Borrar", que pida confirmación indicando la lectura antes de borrarla. Corregir o borrar una lectura no SHALL cambiar las demás.

#### Scenario: Corregir una reseña
- **WHEN** se edita la reseña de la primera lectura y se guarda
- **THEN** solo cambia esa reseña; las demás lecturas siguen igual

#### Scenario: Borrar una relectura creada por error
- **WHEN** se pulsa "Borrar" en la lectura en curso y se confirma
- **THEN** la lectura desaparece del historial y el libro vuelve a "Leído" con su nota anterior

#### Scenario: Cancelar el borrado de una lectura
- **WHEN** se pulsa "Borrar" en una lectura y se cancela la confirmación
- **THEN** el historial sigue igual

### Requirement: Errores que nombran el campo
Cada error de validación SHALL mostrarse junto a su campo cuando el formulario lo tenga. Si no lo tiene, el aviso del formulario o de la lista SHALL nombrar el campo con su nombre en lenguaje normal (por ejemplo «Título», «Estado»), o con su nombre técnico si no tiene uno conocido. Si algún error es de un campo no reconocido, el aviso SHALL sugerir recargar la página.

#### Scenario: Libro con todo números
- **WHEN** se rellena el formulario de añadir libro con título «123», autor «456» y año 789, y se pulsa Guardar
- **THEN** junto a Título se indica que debe contener al menos una letra, junto a Autor que no puede contener cifras, y el libro no se crea

#### Scenario: Saga con todo números
- **WHEN** se crea una saga con nombre «123» y autor «456»
- **THEN** junto a Nombre y junto a Autor aparece su error, y la saga no se crea

#### Scenario: Campo no reconocido por página desactualizada
- **WHEN** el servidor rechaza un campo `status` que el formulario no tiene
- **THEN** el aviso del formulario dice que el campo «Estado» no se reconoce y sugiere recargar la página

### Requirement: Datos del dispositivo
La página SHALL leer y guardar los libros, sagas y lecturas en el dispositivo, no en el servidor. Los datos de la página y los de la API (`/books`, `/sagas`, `/docs`) SHALL ser independientes. Si los datos no se pueden leer al abrir, la página SHALL mostrar solo un aviso comprensible con un botón «Reintentar». Si una operación no se puede guardar, SHALL avisar junto a la acción sin perder lo escrito en el formulario.

#### Scenario: Datos separados de la API
- **WHEN** se crea un libro en la página y después se consulta `GET /books` en el mismo servidor
- **THEN** la API no lo devuelve, y la página lo sigue mostrando al recargar

#### Scenario: No se pueden leer los datos al abrir
- **WHEN** se abre la página y el dispositivo no permite leer los datos guardados
- **THEN** se muestra solo un aviso de que no se pudieron cargar los datos guardados con un botón «Reintentar», sin listas ni mensajes de lista vacía

#### Scenario: No se puede guardar
- **WHEN** se añade un libro y el dispositivo no permite guardar
- **THEN** el formulario avisa de que no se pudo guardar en el dispositivo, conserva lo escrito y el libro no aparece en la lista

#### Scenario: Datos de una versión más nueva de la app
- **WHEN** se abre la página con datos guardados por una versión más nueva de la app
- **THEN** se muestra solo un aviso de que hay que actualizar la app para ver los datos, sin listas
