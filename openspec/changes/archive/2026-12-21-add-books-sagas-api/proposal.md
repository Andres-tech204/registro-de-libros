# Proposal

## Why

Quiero llevar un registro personal de los libros que leo, estoy leyendo o quiero leer, incluyendo las sagas a las que pertenecen y en qué orden se leen. Hoy no existe nada en el repositorio: este cambio define desde cero una API REST pequeña, con reglas de negocio claras (nota según estado, orden dentro de la saga, libros independientes), que sirva de base antes de pensar en persistencia real.

## What Changes

- Nuevo servicio HTTP en Node.js + TypeScript que expone una API REST JSON.
- Almacenamiento **en memoria** (los datos se pierden al reiniciar el proceso).
- CRUD completo de **libros**: título y autor obligatorios; año, estado (`leido` / `leyendo` / `por_leer`), nota y marca de "independiente" opcionales.
- Reglas de **nota y estado**: la nota (entero 1–10) solo puede existir con estado `leido`; al salir de `leido` se borra automáticamente; se puede pasar a `leido` y poner nota en la misma petición; `leido` sin nota es válido.
- Marca de **independiente**: un libro independiente no puede asignarse a una saga (409); un libro que ya está en una saga no puede marcarse independiente (409); la marca se puede quitar siempre.
- CRUD completo de **sagas** (nombre y autor). Al borrar una saga, sus libros quedan sin saga y sin orden (no se borran).
- **Pertenencia a saga** mediante endpoints dedicados: asignar, cambiar de saga y sacar de la saga. Un libro pertenece como máximo a una saga; el orden es obligatorio, numérico (admite decimales), mayor que 0 y único dentro de la saga. Al sacarlo, pierde el orden. Asignar la misma saga y orden que ya tiene, o sacar de su saga un libro que no está en ninguna, responde 409 sin cambios.
- Listado de libros de una saga ordenado por `order` ascendente.
- Convención de errores: 400 datos inválidos, 404 recurso inexistente, 409 conflicto de reglas de negocio.

Fuera de alcance: usuarios, autenticación, base de datos real, interfaz web.

## Capabilities

### New Capabilities
- `book-catalog`: gestión de libros (CRUD), validación de campos, reglas de estado y nota, y la marca de libro independiente.
- `saga-catalog`: gestión de sagas (CRUD), listado ordenado de los libros de una saga y efecto del borrado de una saga sobre sus libros.
- `saga-membership`: asignar un libro a una saga, cambiarlo de saga y sacarlo, con las reglas de orden (obligatorio, > 0, decimal, único por saga) e interacción con la marca de independiente.

### Modified Capabilities
<!-- Ninguna: no hay specs existentes en el proyecto. -->

## Impact

- Proyecto nuevo (greenfield): se añaden `package.json`, configuración de TypeScript, código fuente en `src/` y tests.
- Nuevas dependencias de runtime y desarrollo (framework HTTP, validación, TypeScript, runner de tests); se fijan en `design.md`.
- API pública nueva bajo `/books` y `/sagas`; no hay consumidores existentes, así que no hay cambios incompatibles.
