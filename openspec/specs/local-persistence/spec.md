# local-persistence Specification

## Purpose

Guarda los libros, sagas y lecturas de la página en el propio dispositivo (IndexedDB), de forma que sobrevivan a recargas y cierres, con un formato versionado, errores claros si no se puede guardar y sin pisarse entre pestañas.

## Requirements

### Requirement: Los datos sobreviven en el dispositivo
Los libros (con sus lecturas) y las sagas creados en la app SHALL guardarse en el almacenamiento del navegador del dispositivo y SHALL seguir disponibles al recargar la página, cerrar la app o reiniciar el dispositivo. Una operación que se resuelve con éxito SHALL haber quedado guardada antes de resolverse.

#### Scenario: Recargar la página
- **WHEN** se crea el libro "Dune", se registra una lectura terminada con nota 8 y se recarga la página
- **THEN** "Dune" sigue en la lista con su lectura y su nota 8

#### Scenario: Primera vez
- **WHEN** se abre la app en un dispositivo sin datos guardados
- **THEN** las listas de libros y sagas están vacías y no se muestra ningún error

### Requirement: Versión del formato de los datos
Los datos guardados SHALL incluir un número de versión de formato. Al abrir la app con datos de una versión anterior, SHALL migrarlos a la versión actual sin perder información. Si los datos son de una versión posterior a la que entiende la app, SHALL negarse a usarlos y no SHALL sobrescribirlos.

#### Scenario: Datos de la versión actual
- **WHEN** se abre la app con datos guardados en la versión actual
- **THEN** se cargan tal cual

#### Scenario: Datos de una versión más nueva
- **WHEN** se abre una versión antigua de la app con datos guardados por una versión más nueva
- **THEN** la página avisa de que debe actualizarse la app, no muestra ni modifica los datos, y estos siguen intactos en el dispositivo

### Requirement: Fallo al guardar
Si no se pueden leer o guardar los datos en el dispositivo (por ejemplo, sin espacio o con el almacenamiento bloqueado), la operación SHALL rechazarse con el código `STORAGE_ERROR` y un mensaje comprensible, y los datos SHALL quedar como estaban antes de la operación.

#### Scenario: Sin espacio al crear un libro
- **WHEN** se crea un libro y el dispositivo no permite guardar
- **THEN** la operación se rechaza con `STORAGE_ERROR` y el libro no aparece al volver a listar

### Requirement: Varias pestañas o ventanas
Con la app abierta a la vez en varias pestañas o ventanas del mismo navegador, cada operación SHALL partir de los datos guardados más recientes, de modo que ninguna pestaña borre los cambios hechos en otra.

#### Scenario: Dos pestañas añaden libros
- **WHEN** en una pestaña se crea "Dune" y después, en otra que se abrió antes, se crea "Emma" sin recargar
- **THEN** los datos guardados contienen los dos libros

### Requirement: Almacenamiento persistente
La app SHALL pedir al navegador que conserve sus datos aunque falte espacio (almacenamiento persistente). Si el navegador no lo concede o no lo admite, la app SHALL funcionar igual.

#### Scenario: El navegador no concede la persistencia
- **WHEN** el navegador rechaza la petición de almacenamiento persistente
- **THEN** la app funciona con normalidad y no muestra ningún error
