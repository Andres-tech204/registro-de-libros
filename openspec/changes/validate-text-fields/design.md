## Context

`title`, `author` y `name` se validan con `requiredText` en `src/http/schemas.ts`: string no vacío tras recortar. Los mismos esquemas los usan la API y `MemoryLibraryClient`. La página ya pinta cada detalle de validación junto a su campo (`showErrorIn`). Los detalles sin campo en el formulario van al aviso general, pero solo con su mensaje, sin decir de qué campo son.

## Goals / Non-Goals

**Goals:** rechazar textos sin letras y autores con cifras; que todo error nombre su campo.

**Non-Goals:** validar el año (ya es entero); validar en la página antes de enviar (el servidor ya devuelve el detalle por campo y la página lo pinta junto al campo); evitar la caché del navegador.

## Decisions

1. **«Letra» es cualquier letra Unicode (`\p{L}`)** y «cifra» es `\p{Nd}`. Así pasan acentos, ñ y otros alfabetos.
2. **Título y nombre de saga admiten cifras**, porque hay títulos reales con números («Fahrenheit 451», «2001: Una odisea del espacio»). Como consecuencia, un título sin ninguna letra, como «1984», no se puede guardar; se acepta como contrapartida de rechazar «123».
3. **El autor no admite cifras.** Los signos (`. , ' - ’` etc.) sí.
4. **Un error por causa.** El texto vacío solo da «no puede estar vacío» (`abort: true` en `min`), sin añadir además el error de «al menos una letra».
5. **Mensaje de campo no reconocido:** `El campo «X» no se reconoce`, con `field: X`, igual que hasta ahora.
6. **Etiquetas en la página:** un mapa `FIELD_LABELS` (title → Título, author → Autor, year → Año, name → Nombre, status → Estado, rating → Nota…). En el aviso general, cada detalle sin campo visible se muestra como `Etiqueta: mensaje`. Si el campo no está en el mapa, se usa su nombre técnico. Si algún detalle es un campo no reconocido, se añade «Recarga la página por si está desactualizada.».

## Risks / Trade-offs

- [Un título solo con cifras («1984») no se puede guardar] → Se puede escribir «Mil novecientos ochenta y cuatro» o «1984 (novela)». Queda anotado en la deuda técnica.
