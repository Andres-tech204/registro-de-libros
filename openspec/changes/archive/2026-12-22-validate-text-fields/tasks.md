## 1. API y cliente en memoria

- [x] 1.1 En `src/http/schemas.ts`, crear `titleText(field)` (al menos una letra) y `personText(field)` (al menos una letra y ninguna cifra); vacío da un solo error (`abort: true`). Usarlos en libros (`title`, `author`) y sagas (`name`, `author`), al crear y al actualizar
- [x] 1.2 En `src/http/zod-errors.ts`, mensaje `El campo «X» no se reconoce` para campos no reconocidos
- [x] 1.3 Tests de esquemas y de API (libros y sagas: solo números, cifras en autor, signos, título con cifras; `status` nombrado); revisar los datos de prueba que usen cifras en autores

## 2. Página

- [x] 2.1 En `web/src/ui/errors.ts`, `FIELD_LABELS` y mensaje `Etiqueta: mensaje` para los detalles sin campo en el formulario, más la sugerencia de recargar ante un campo no reconocido; usarlo en `userMessage` y en `showErrorIn`
- [x] 2.2 Tests de página: libro todo números, saga todo números, `status` no reconocido nombrado como «Estado»

## 3. Documentación y verificación

- [x] 3.1 README (reglas de título, autor y nombre) y deuda técnica (títulos sin letras como «1984»)
- [x] 3.2 typecheck, lint, test y build
