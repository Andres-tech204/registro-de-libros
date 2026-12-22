## Why

Hoy se puede crear un libro o una saga cuyo título, autor o nombre son solo números («123»), porque basta con que el texto no esté vacío. Además, cuando la API rechaza un campo que la página no muestra (por ejemplo `status`, si la página abierta es anterior al historial de lecturas), el aviso dice solo «Campo no reconocido» sin decir cuál.

## What Changes

- Título de libro y nombre de saga: se admiten cifras y signos, pero SHALL contener al menos una letra (pasa «Fahrenheit 451», se rechaza «123»).
- Autor de libro y de saga: SHALL contener al menos una letra y ninguna cifra. Se admiten signos como puntos, comas, apóstrofos o guiones («J. R. R. Tolkien», «O'Brien»).
- Las reglas valen al crear y al actualizar (API y cliente en memoria). Un valor rechazado responde 400 con el detalle en ese campo.
- El detalle de un campo no reconocido SHALL nombrar el campo en su mensaje.
- La página SHALL nombrar el campo en cada error que no pueda mostrar junto a un campo del formulario. Ante un campo no reconocido, SHALL sugerir recargar la página.
- **BREAKING** (menor): un libro o saga con título, autor o nombre sin letras, o un autor con cifras, ya no se acepta.

## Capabilities

### New Capabilities
<!-- ninguna -->

### Modified Capabilities
- `book-catalog`: nueva regla de contenido para `title` y `author`, y mensaje de campo no reconocido con el nombre del campo.
- `saga-catalog`: nueva regla de contenido para `name` y `author`.
- `web-ui`: los errores que no van junto a un campo nombran el campo.

## Impact

- `src/http/schemas.ts`, `src/http/zod-errors.ts`.
- `web/src/ui/errors.ts`, `web/src/ui/forms.ts`.
- Tests de esquemas, API, contrato de clientes y página. README (reglas de validación).
- Se añade como requisitos nuevos (ADDED) para no chocar con `add-reading-history`, que modifica «Validación» de `book-catalog` y aún no está archivado.
