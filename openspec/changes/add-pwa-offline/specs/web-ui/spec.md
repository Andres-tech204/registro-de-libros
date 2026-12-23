## ADDED Requirements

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
