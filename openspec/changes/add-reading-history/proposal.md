# Proposal

## Why

La aplicación se va a usar como diario de lectura: el objetivo es tener registro de qué se ha leído, cuándo y qué pareció, para no repetir libros y, más adelante, poder pedir recomendaciones. Hoy un libro solo guarda un estado y una nota, y empezar a releerlo **borra la nota anterior** (`book-service.ts`, requisito "Salir del estado leído borra la nota"), así que las relecturas destruyen información. Conviene cambiarlo ahora, antes de convertir la página en PWA, para que el almacenamiento en el dispositivo nazca ya con este modelo y no haya que migrarlo después.

## What Changes

- Nuevo concepto **lectura**: un libro tiene un historial de lecturas, cada una con fecha de inicio, fecha de fin, nota y reseña propias. Releer un libro **añade** una lectura nueva; nunca borra ni reemplaza las anteriores.
- La reseña y la nota de cada lectura se pueden corregir en cualquier momento. Una lectura se puede borrar (con confirmación en la página) por si se creó por error.
- Para registrar libros leídos hace tiempo se permite una lectura ya terminada **sin fecha exacta**.
- Solo puede haber una lectura en curso por libro.
- **BREAKING** El estado del libro (`por_leer`, `leyendo`, `leido`) pasa a **calcularse** a partir de sus lecturas y la nota del libro pasa a ser la **nota actual**: la de la lectura terminada más reciente que tenga nota. `status` y `rating` dejan de aceptarse en `POST /books` y `PATCH /books/{id}` (400 por campo no reconocido).
- **BREAKING** Se eliminan los requisitos "La nota solo existe con estado leído" y "Salir del estado leído borra la nota": las reglas equivalentes pasan a las lecturas.
- La representación de un libro incluye el array `readings` con su historial.
- Nuevas operaciones de la API: `POST /books/{id}/readings`, `PATCH /books/{id}/readings/{readingId}` y `DELETE /books/{id}/readings/{readingId}`, documentadas en Swagger; nuevo código de error 409 `READING_IN_PROGRESS`.
- El cliente de datos (`LibraryClient`) añade las operaciones de lecturas, en sus implementaciones HTTP y en memoria.
- La página: el formulario de libro deja de tener estado y nota; se añade "Ya lo leí" / "Empezar a leer" al crear; cada libro muestra su historial con "Empezar a leer" / "Releer", "Terminar" (pide fecha, nota y reseña), "Editar" y "Borrar" por lectura.

Fuera de alcance: lecturas abandonadas, búsqueda, aviso de libros duplicados, estadísticas, recomendaciones y la propia PWA (cambios posteriores).

## Capabilities

### New Capabilities
- `reading-history`: historial de lecturas de un libro (registrar, terminar, corregir y borrar lecturas) y cómo determina el estado y la nota actual del libro.

### Modified Capabilities
- `book-catalog`: la representación del libro incluye `readings`; `status` y `rating` pasan a ser calculados y de solo lectura; se eliminan las reglas de nota por estado y el borrado de nota al salir de "leído".
- `library-client`: nuevas operaciones de lecturas y el código de error `READING_IN_PROGRESS`.
- `web-ui`: formularios de libro sin estado ni nota, alta con lectura inicial e historial de lecturas por libro.
- `api-docs`: tres operaciones nuevas (16 en total), esquemas de libro y lectura actualizados y respuestas de error de las lecturas.

## Impact

- **Código:** `src/domain` (tipos `Book`/`Reading`, servicio de lecturas, cálculo de estado y nota), `src/http` (esquemas Zod, rutas de lecturas, `openapi.ts`), `src/client` (contrato, HTTP, memoria), `web/src/ui` (formularios, historial, textos de error).
- **API:** cambio incompatible para quien envíe `status` o `rating` a `/books`. Solo la usa el propio autor y los datos viven en memoria, así que no hay datos que migrar.
- **Tests:** se reescriben los de estado y nota de libros; nuevos tests de dominio, API, contrato del cliente, OpenAPI y página.
- **Documentación:** `README.md` (campos, reglas, ejemplos curl, página web) y `docs/deuda-tecnica.md`.
- **Dependencias:** ninguna nueva.
