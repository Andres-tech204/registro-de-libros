# Proposal

## Why

Desde `add-pwa-offline` la app guarda los libros, sagas y lecturas solo en el navegador del dispositivo. Si se borran los datos del navegador, se pierde o cambia el teléfono, o se instala la app desde otra dirección (por ejemplo, al publicarla en GitHub Pages), todo se pierde y no hay forma de pasarlo a otro sitio. Es lo único que falta para poder usar la app con datos reales (DT-37).

## What Changes

- Nuevo apartado «Copia de seguridad» al final de la página, con dos botones: «Exportar copia» e «Importar copia».
- **Exportar** descarga un fichero `mis-libros-AAAA-MM-DD.json` con todos los libros, sagas y lecturas, la versión del formato y la fecha de la copia. No cambia nada en el dispositivo.
- **Importar** lee un fichero elegido por el usuario y **reemplaza todo** lo que hay en el dispositivo:
  1. Comprueba el fichero entero antes de tocar nada: que es de esta app, que su versión se puede leer (las antiguas se migran; las más nuevas se rechazan) y que todos los datos cumplen las mismas reglas que al crearlos a mano. Si algo falla, explica qué y dónde, y no cambia nada.
  2. Pide confirmación indicando cuántos libros y sagas hay ahora y cuántos trae el fichero.
  3. Antes de reemplazar, descarga automáticamente un respaldo de los datos actuales (`mis-libros-respaldo-AAAA-MM-DD-HHMMSS.json`), por si el fichero era el equivocado. Si no hay datos, no descarga nada.
  4. Reemplaza los datos de una sola vez (o todo o nada) y vuelve a pintar las listas.
- El fichero de copia es el mismo formato que se importa, así que un respaldo automático se puede volver a importar.
- Documentación: README (cómo hacer y restaurar copias, y cómo pasar los datos a otro teléfono) y deuda técnica (DT-37).

Fuera de alcance:
- Combinar los datos del fichero con los actuales: importar siempre reemplaza.
- Copias automáticas periódicas, recordatorios de «hace tiempo que no haces copia» o copias en la nube.
- Exportar a otros formatos (CSV, Goodreads…) o importar de otras apps.
- Rescatar datos guardados que la app no puede leer (dañados o de una versión más nueva).
- Exportar o importar desde la API del servidor.

## Capabilities

### New Capabilities
- `data-backup`: exportar todos los datos del dispositivo a un fichero y restaurarlos desde un fichero, con validación completa, confirmación y respaldo automático previo.

### Modified Capabilities
<!-- Ninguna: la página gana un apartado nuevo, pero los requisitos existentes de web-ui, local-persistence y library-client no cambian. -->

## Impact

- `src/client/`: formato del fichero de copia y su validación completa (estructura, reglas de texto, fechas, notas, sagas y órdenes, lecturas, identificadores únicos), reutilizando la versión del formato y las migraciones de `stored-data.ts`; operación de «leer todo» y «reemplazar todo» del cliente local bajo el mismo cerrojo que el resto.
- `web/src/ui/`: apartado «Copia de seguridad», descarga del fichero, selector de fichero, confirmación y mensajes de error. La interfaz sigue sin tocar el almacenamiento directamente.
- `web/src/main.ts`: conecta la copia de seguridad con el cliente local.
- Tests nuevos para el formato, la validación, el reemplazo atómico y el flujo completo en la página.
- Sin dependencias nuevas.
