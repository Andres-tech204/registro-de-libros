# data-backup Specification

## Purpose

Permite sacar una copia de todos los libros, sagas y lecturas guardados en el dispositivo a un fichero, y restaurarla en el mismo u otro dispositivo, reemplazando los datos solo tras comprobar el fichero, pedir confirmación y descargar un respaldo de lo que había.

## Requirements

### Requirement: Apartado de copia de seguridad
La página SHALL mostrar al final un apartado «Copia de seguridad» con los botones «Exportar copia» e «Importar copia» y una frase que explique que la copia guarda todos los datos del dispositivo y que importar reemplaza los actuales. El apartado SHALL verse sin desplazamiento horizontal en pantallas de móvil.

#### Scenario: Ver el apartado
- **WHEN** se abre la página con los datos cargados
- **THEN** al final aparece «Copia de seguridad» con «Exportar copia» e «Importar copia»

#### Scenario: Sin datos legibles
- **WHEN** la página solo muestra el aviso de que no se pudieron cargar los datos o de que son de una versión más nueva
- **THEN** no se muestra el apartado «Copia de seguridad»

### Requirement: Exportar los datos a un fichero
«Exportar copia» SHALL descargar un fichero JSON llamado `mis-libros-AAAA-MM-DD.json`, con la fecha local del día, que contenga todos los libros (con sus lecturas) y todas las sagas del dispositivo. Exportar no SHALL modificar los datos. Si los datos no se pueden leer, SHALL avisar junto al apartado sin descargar nada.

#### Scenario: Exportar
- **WHEN** hay 3 libros y 1 saga y se pulsa «Exportar copia» el 2026-12-23
- **THEN** se descarga `mis-libros-2026-12-23.json` con esos 3 libros, sus lecturas y la saga, y la lista no cambia

#### Scenario: Exportar sin datos
- **WHEN** no hay libros ni sagas y se pulsa «Exportar copia»
- **THEN** se descarga un fichero válido con las listas vacías

#### Scenario: Fallo al leer al exportar
- **WHEN** se pulsa «Exportar copia» y el dispositivo no permite leer los datos
- **THEN** el apartado avisa de que no se pudo hacer la copia y no se descarga ningún fichero

### Requirement: Formato del fichero de copia
El fichero SHALL ser un objeto JSON legible con `app` igual a `"mis-libros"`, `formatVersion` con la versión del formato de los datos, `exportedAt` con la fecha y hora de la copia, y las listas `books` y `sagas` en orden de creación, con todos sus campos e identificadores. Exportar y después importar el mismo fichero SHALL dejar exactamente los mismos datos.

#### Scenario: Contenido del fichero
- **WHEN** se abre un fichero exportado
- **THEN** contiene `app: "mis-libros"`, `formatVersion`, `exportedAt`, `books` y `sagas`

#### Scenario: Ida y vuelta
- **WHEN** se exporta, se borran o cambian datos, y se importa ese fichero
- **THEN** los libros, lecturas, sagas, identificadores y el orden de las listas son exactamente los del momento de exportar

### Requirement: Comprobar el fichero antes de importar
Tras elegir un fichero, la página SHALL comprobarlo entero sin modificar nada. SHALL rechazarlo si no es JSON, si no es una copia de esta app, si su versión es más nueva que la de la app o si algún dato incumple las reglas de los libros, sagas y lecturas. Las copias de versiones antiguas SHALL convertirse a la actual. Al rechazar, SHALL explicar el motivo y, si es un dato, dónde está.

#### Scenario: Fichero que no es JSON
- **WHEN** se elige una imagen o un texto cualquiera
- **THEN** se avisa de que el fichero no es una copia de Mis libros, no se pide confirmación y los datos no cambian

#### Scenario: JSON de otra app
- **WHEN** se elige un JSON válido sin `app: "mis-libros"`
- **THEN** se avisa de que no es una copia de Mis libros y los datos no cambian

#### Scenario: Copia de una versión más nueva
- **WHEN** se elige una copia con `formatVersion` mayor que la de la app
- **THEN** se avisa de que la copia es de una versión más nueva y hay que actualizar la app, y los datos no cambian

#### Scenario: Dato que incumple las reglas
- **WHEN** se elige una copia en la que el tercer libro tiene como autor "Autor 123"
- **THEN** se avisa indicando el libro (posición y título) y que el autor no puede contener cifras, y los datos no cambian

#### Scenario: Referencias inconsistentes
- **WHEN** se elige una copia con un libro que apunta a una saga que no está en el fichero, dos libros con el mismo orden en una saga, dos elementos con el mismo identificador o un libro con dos lecturas en curso
- **THEN** se rechaza explicando el problema y los datos no cambian

#### Scenario: Copia de una versión antigua
- **WHEN** se elige una copia válida con una versión anterior del formato para la que existe migración
- **THEN** se acepta y se importa convertida a la versión actual

### Requirement: Confirmar antes de reemplazar
Si el fichero es válido, la página SHALL pedir confirmación indicando cuántos libros y sagas hay ahora en el dispositivo, cuántos trae el fichero, que los actuales se reemplazarán y que antes se descargará un respaldo. Si se cancela, nada SHALL cambiar ni descargarse.

#### Scenario: Mensaje de confirmación
- **WHEN** hay 5 libros y 2 sagas y se elige una copia válida con 40 libros y 6 sagas
- **THEN** se pide confirmar que se reemplazarán los 5 libros y 2 sagas actuales por los 40 libros y 6 sagas del fichero, y que antes se descargará un respaldo

#### Scenario: Cancelar
- **WHEN** se cancela la confirmación
- **THEN** no se descarga ningún respaldo y los datos no cambian

### Requirement: Respaldo automático antes de importar
Tras confirmar, y antes de reemplazar, la página SHALL descargar un respaldo con todos los datos actuales en el mismo formato de copia, llamado `mis-libros-respaldo-AAAA-MM-DD-HHMMSS.json` con la fecha y hora locales, con segundos para que dos respaldos seguidos no se sobrescriban. Si el dispositivo no tiene libros ni sagas, SHALL omitir el respaldo. Si no se pueden leer los datos actuales para el respaldo, SHALL cancelar la importación sin cambiar nada.

#### Scenario: Respaldo descargado
- **WHEN** hay datos y se confirma la importación a las 21:05:00 del 2026-12-23
- **THEN** se descarga `mis-libros-respaldo-2026-12-23-210500.json` con los datos de antes de importar, y después se reemplazan

#### Scenario: Sin datos que respaldar
- **WHEN** el dispositivo no tiene libros ni sagas y se confirma la importación
- **THEN** no se descarga ningún respaldo y se importan los datos del fichero

#### Scenario: Restaurar el respaldo
- **WHEN** se importa el fichero de respaldo descargado antes de una importación
- **THEN** los datos vuelven a ser exactamente los de antes de aquella importación

#### Scenario: Dos importaciones seguidas
- **WHEN** se importan dos copias en el mismo minuto
- **THEN** cada importación descarga su respaldo con un nombre distinto

#### Scenario: No se pueden leer los datos para el respaldo
- **WHEN** se confirma la importación y el dispositivo no permite leer los datos actuales
- **THEN** se avisa de que no se pudo hacer el respaldo, no se importa y los datos no cambian

### Requirement: Reemplazo completo y de una sola vez
Importar SHALL dejar en el dispositivo exactamente los libros, lecturas y sagas del fichero, sin conservar ninguno de los anteriores, y SHALL hacerlo de una sola vez: si no se puede guardar, los datos anteriores SHALL quedar intactos y la página SHALL avisar. Tras importar, las listas SHALL mostrar los datos nuevos y un aviso con cuántos libros y sagas se importaron.

#### Scenario: Importar con éxito
- **WHEN** se confirma la importación de una copia con 40 libros y 6 sagas
- **THEN** las listas muestran esos 40 libros y 6 sagas, ninguno de los anteriores, y se avisa de que se importaron 40 libros y 6 sagas

#### Scenario: Los datos importados se conservan
- **WHEN** después de importar se recarga la página
- **THEN** se muestran los datos importados

#### Scenario: Fallo al guardar
- **WHEN** se confirma la importación y el dispositivo no permite guardar
- **THEN** se avisa de que no se pudo importar y al recargar siguen los datos anteriores completos

#### Scenario: Seguir usando la app tras importar
- **WHEN** después de importar se añade una lectura a un libro importado
- **THEN** la lectura se guarda en ese libro con las mismas reglas que cualquier otra
