# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
