# Tasks

## 1. Dominio portable y dependencias

- [x] 1.1 Sustituir `randomUUID` de `node:crypto` por `globalThis.crypto.randomUUID()` en `src/domain`, y añadir un test que falle si `src/domain`, `src/store`, `src/client` o `src/http/schemas.ts` importan módulos `node:*`; verificar que el test falla antes del cambio, pasa después y que `npm test` sigue verde
- [x] 1.2 Instalar como dependencias de desarrollo `esbuild@0.28.x`, `happy-dom` y `@testing-library/dom`; verificar `npm audit` en 0 y que el test de entorno de Node sigue pasando

## 2. Cliente de datos (spec `library-client`)

- [x] 2.1 Crear `src/client/library-client.ts` con la interfaz `LibraryClient`, los tipos de entrada y `ClientError`, y la batería de contrato `test/client/contract.ts` con todos los escenarios de la spec; verificar que typecheck pasa
- [x] 2.2 Implementar `MemoryLibraryClient` (esquemas Zod, servicios del dominio, traducción de errores igual que `errorHandler`, copias de los objetos devueltos); verificar que supera la batería de contrato
- [x] 2.3 Implementar `HttpLibraryClient` (URLs relativas, traducción de errores de la API y `NETWORK_ERROR`); verificar que supera la batería de contrato contra la app en un puerto aleatorio y el test de `NETWORK_ERROR` con un puerto cerrado

## 3. Empaquetado y página servida

- [x] 3.1 Crear `web/` (`index.html`, `styles.css`, `tsconfig.json` con DOM, `src/main.ts` mínimo), `scripts/build-web.mjs` y `scripts/dev.mjs`; actualizar los scripts `build`, `dev`, `typecheck` y la configuración de Biome para incluir `web/`; verificar que `npm run build` genera `dist/web/{index.html,app.js,styles.css}` y que typecheck y lint pasan
- [x] 3.2 Servir `dist/web` en `/` desde `createApp` (después de la API y `/docs`, antes de `notFoundHandler`, con 404 explicativo si falta el build) y compilar la página en un `globalSetup` de Vitest; verificar con Supertest "Abrir la página" y "Sin recursos externos", y que `/docs`, `/openapi.json` y la API no cambian

## 4. Interfaz (spec `web-ui`)

- [x] 4.1 Implementar `mountApp(root, { client, confirm })` con las secciones Libros y Sagas, listas, estados vacíos y zona de avisos; verificar con tests happy-dom "Listas vacías" y el test de aislamiento (sin `fetch`, `XMLHttpRequest`, `localStorage` ni `indexedDB` en `web/src/ui`)
- [x] 4.2 Formulario de libro para crear y editar (nota solo con "Leído", obligatorios, cancelar, envío mínimo al editar, errores por campo); verificar con tests los escenarios de "Añadir un libro con un formulario" y "Editar un libro"
- [x] 4.3 Formulario de saga para crear y editar, y lista de libros de cada saga en orden con su número; verificar con tests los escenarios de "Crear, renombrar y ver sagas"
- [x] 4.4 Panel "Añadir libros" con selección por clic, orden propuesto editable, independientes deshabilitados, aviso de otra saga y resultado por libro; verificar con tests todos los escenarios de "Añadir libros a una saga con un clic"
- [x] 4.5 Acciones "Sacar de la saga" y cambiar orden; borrado de libros y sagas con confirmación; mensajes de error comprensibles y aviso de conexión; verificar con tests los escenarios de "Sacar un libro de su saga o cambiar su orden", "Borrar eligiendo de la lista con confirmación" y "Mensajes de error comprensibles"
- [x] 4.6 Arrancar la interfaz completa con `MemoryLibraryClient` en lugar del HTTP en un test; verificar "Cambio de implementación sin tocar la interfaz"

## 5. Documentación y comprobación final

- [x] 5.1 Actualizar `README.md` (uso de la página en `/`, scripts, arquitectura del cliente y cómo se sustituirá en la PWA) y añadir a `docs/deuda-tecnica.md` lo que queda para la PWA; verificar que los comandos del README funcionan tal como están escritos
- [x] 5.2 Comprobación de integración: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` y `npm audit` sin errores; arrancar con `npm start` en un puerto libre y pedir al usuario que recorra en el navegador, también en una ventana estrecha tipo móvil: añadir dos libros, crear una saga, añadirlos con un clic, cambiar un orden, sacar uno y borrar un libro y la saga con confirmación

## 6. Correcciones de la revisión final

- [x] 6.1 Al pasar un libro con nota de "Leído" a otro estado, avisar de que la nota se borrará al guardar y recuperarla si se vuelve a "Leído"; verificar con el test del escenario "Cambiar de \"Leído\" por error", escrito antes y fallando
- [x] 6.2 Si los datos no se pueden cargar al abrir, mostrar solo el aviso con "Reintentar", sin listas vacías; verificar con el test del escenario "Servidor no disponible al abrir la página", escrito antes y fallando
- [x] 6.3 Corregir en el diseño y el README la ruta prevista para la PWA (dominio síncrono frente a IndexedDB asíncrono) y anotar en `docs/deuda-tecnica.md` los hallazgos de severidad baja y nit (DT-21 a DT-33)

## Workflow follow-up

- Archivar el cambio cuando la implementación esté revisada.
