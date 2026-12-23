# Design

## Context

- Los datos de la página viven en un único registro de IndexedDB `{ formatVersion, books, sagas }` (ver `add-pwa-offline`). `stored-data.ts` ya tiene `FORMAT_VERSION`, `MIGRATIONS` y `migrate()`, que rechaza datos dañados o de una versión más nueva.
- `LocalLibraryClient` hace cada operación bajo una cola propia más un Web Lock entre pestañas: carga, aplica la operación sobre un `InMemoryStore` temporal y guarda.
- Las reglas de los datos están repartidas: forma y textos en los esquemas Zod de `src/http/schemas.ts` (título, autor, año, nota 1–10, reseña ≤ 10 000, fechas reales); reglas de conjunto en los servicios (lectura en curso sin nota ni reseña, fin ≥ inicio, una sola lectura en curso, libro independiente sin saga, orden único por saga).
- La interfaz (`web/src/ui/`) no puede tocar el almacenamiento ni importar implementaciones concretas del cliente (`test/ui-isolation.test.ts`); recibe sus dependencias en `mountApp(root, deps)`, como `confirm`.

## Goals / Non-Goals

**Goals:**
- Un único formato de fichero para exportar, para el respaldo automático y para importar.
- Validar el fichero completo antes de tocar nada, con mensajes que digan qué falla y dónde.
- Reemplazo atómico y bajo el mismo cerrojo que el resto de operaciones.
- Probar todo el flujo de la interfaz sin un navegador real (descarga, elección de fichero y confirmación inyectadas).

**Non-Goals:**
- Combinar datos, copias periódicas o en la nube, otros formatos (ver proposal.md).
- Añadir exportar o importar al contrato `LibraryClient`: el cliente HTTP no lo necesita.

## Decisions

### 1. Formato del fichero
```json
{ "app": "mis-libros", "formatVersion": 1, "exportedAt": "2026-12-23T21:05:00.000Z", "books": [...], "sagas": [...] }
```
Es lo mismo que se guarda en IndexedDB más `app` y `exportedAt`, con sangría de 2 espacios para que se pueda leer. `app` permite distinguir una copia de cualquier otro JSON. `exportedAt` es informativo y no se valida más allá de ser texto opcional.

*Alternativa descartada:* un formato propio distinto del almacenado. Obligaría a mantener dos conversiones; reutilizar la versión y las migraciones del almacenamiento hace que una copia antigua se lea igual que unos datos antiguos guardados.

### 2. Validación en dos pasos, en `src/client/backup.ts`
1. **Sobre:** JSON válido → objeto con `app === "mis-libros"` → `formatVersion` entero ≥ 1 y ≤ `FORMAT_VERSION` → migraciones con `MIGRATIONS` hasta la versión actual. Los errores de esta fase son mensajes generales («no es una copia de Mis libros», «es de una versión más nueva»).
2. **Datos:** un esquema Zod estricto del modelo guardado (`Book` con `readings`, `Saga`) que reutiliza las mismas piezas de texto, año, nota, fecha y reseña que la API. Para ello se exportan desde `src/http/schemas.ts`, que ya no depende de Express y funciona en el navegador (lo comprueba `test/portability.test.ts`); la API los sigue usando igual. Después, reglas de conjunto:
   - identificadores únicos entre libros, entre sagas y entre las lecturas de cada libro;
   - `sagaId` apunta a una saga del fichero; `sagaId` y `order` van juntos; un libro independiente no tiene saga; el orden es único dentro de cada saga;
   - lecturas: `finishedAt` ⇒ terminada; sin terminar ⇒ sin nota ni reseña; fin ≥ inicio; como mucho una en curso por libro.

Los mensajes nombran el elemento: «Libro 3 («Dune»): el autor no puede contener cifras», «Saga 2 («Mistborn»): …», «Libro 7 («Emma»), lectura 2: …». Se muestran como mucho 5 problemas y «y N más».

`status` y `rating` del libro y el orden de sus lecturas son datos derivados: al importar se recalculan con `sortReadings` y `summarize` en vez de validarlos. Para un fichero exportado por la app el resultado es idéntico (la ida y vuelta es exacta); para uno editado a mano, se corrige solo en lugar de rechazarlo.

*Alternativa descartada:* reconstruir los datos llamando a las operaciones del cliente (crear saga, crear libro, añadir lecturas…). Cambiaría los identificadores y no permitiría restaurar exactamente.

### 3. Exportar y reemplazar en el cliente local, fuera de `LibraryClient`
`LocalLibraryClient` gana dos métodos que no están en el contrato común:
- `exportData(): Promise<StoreData>`: lee bajo el cerrojo.
- `replaceData(data: StoreData): Promise<void>`: bajo el cerrojo, guarda los datos de una vez con `storage.save`, que ya es una única escritura atómica de IndexedDB.

La interfaz no los conoce directamente: `AppDeps` gana una dependencia opcional `backup` con una interfaz pequeña definida en `src/client/backup.ts`:
```ts
interface LibraryBackup {
  exportData(): Promise<StoreData>;
  replaceData(data: StoreData): Promise<void>;
}
```
Si `backup` no se pasa (por ejemplo, con el cliente HTTP), el apartado no se muestra.

### 4. Dependencias del navegador inyectadas en la interfaz
`AppDeps` gana:
- `download(fileName, text)`: en `main.ts`, un `Blob` + enlace `<a download>` temporal y `URL.revokeObjectURL` después.
- `pickFile(): Promise<{ name: string; text: string } | null>`: en `main.ts`, un `<input type="file" accept=".json,application/json">` temporal; `null` si se cancela.
- `now(): Date` para los nombres de fichero (los tests fijan la hora). Las fechas de los nombres usan la hora local, como `today`.

Así los tests de `web/test/` comprueban qué se descarga y en qué orden sin navegador, y `ui-isolation` sigue pasando.

### 5. Orden del flujo de importación
```
elegir fichero --> leer y validar (sin tocar nada) --x--> aviso con el problema
                         |
                         v
           confirm(«Se reemplazarán 5 libros y 2 sagas por 40 y 6…»)  --no--> nada
                         | sí
                         v
           exportData() --falla--> aviso, no se importa
                         |
              hay datos? --sí--> download(respaldo)
                         |
                         v
           replaceData(fichero) --falla--> aviso, datos anteriores intactos
                         |
                         v
           recargar listas + aviso «Se importaron 40 libros y 6 sagas»
```
Los recuentos de la confirmación se toman de una lectura previa a confirmar; el respaldo se hace con una lectura nueva justo después, para no respaldar datos viejos si otra pestaña cambió algo mientras el diálogo estaba abierto.

Entre la lectura del respaldo y el reemplazo podría colarse una operación de otra pestaña, que se perdería sin respaldo. Es un caso muy improbable en una app personal; ver riesgos.

### 6. Avisos en el apartado
Los errores y el resultado se muestran dentro del apartado «Copia de seguridad», con `role="status"` para el éxito y `role="alert"` para los errores, igual que los avisos de los formularios. Mientras se importa, los dos botones quedan desactivados para evitar dobles pulsaciones.

## Risks / Trade-offs

- **[El navegador puede no completar la descarga del respaldo (iOS en modo app instalada, permisos de descargas)]** → La app no puede saber si el fichero llegó a guardarse. Mitigación: el texto de confirmación dice que se descargará un respaldo; el README recomienda exportar a mano antes de importar en iPhone, y se verifica el comportamiento al publicar en GitHub Pages.
- **[Una operación de otra pestaña entre el respaldo y el reemplazo se pierde]** → Ventana de milisegundos con dos pestañas abiertas a la vez. Se acepta; se documenta en la deuda técnica.
- **[Ficheros grandes]** → Unos miles de libros son pocos MB de JSON; se leen y validan en memoria sin problema. No se pone límite.
- **[Mover las piezas de validación de `src/http/schemas.ts`]** → Podría cambiar sin querer los mensajes de la API. Mitigación: los tests actuales de la API cubren esos mensajes y deben seguir pasando sin cambios.
- **[Los datos de la copia no están cifrados]** → Son títulos, notas y reseñas personales en un fichero normal. Se acepta; el README lo menciona.

## Cambios durante la implementación

- **Nombre del respaldo con segundos** (`…-HHMMSS.json`): en la prueba con Edge, dos importaciones en el mismo minuto dieron el mismo nombre y el segundo respaldo sobrescribió al primero.
- **El selector de fichero queda fuera del bloqueo de los botones**: no todos los navegadores avisan cuando se cancela, y los botones se quedarían desactivados.
- **Las piezas de validación no se movieron de módulo** (ver decisión 2).

## Migration Plan

No hay migración de datos: el formato guardado no cambia (`FORMAT_VERSION` sigue en 1). Desplegar es publicar la nueva versión; el aviso «Hay una versión nueva» la trae a los dispositivos instalados.
