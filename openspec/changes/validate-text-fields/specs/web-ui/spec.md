## ADDED Requirements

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
