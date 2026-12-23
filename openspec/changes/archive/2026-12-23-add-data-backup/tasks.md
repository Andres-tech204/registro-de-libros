# Tasks

## 1. Reglas compartidas

- [x] 1.1 Extraer de `src/http/schemas.ts` a un módulo sin dependencias de Express las piezas de texto (título/nombre, autor), año, nota, fecha y reseña, y hacer que la API las reutilice. Verificar: los tests de la API pasan sin cambiar ningún mensaje esperado

## 2. Formato y validación de la copia

- [x] 2.1 Crear `src/client/backup.ts` con `BACKUP_APP`, la interfaz `LibraryBackup`, `serializeBackup(data, now)` (objeto `app`, `formatVersion`, `exportedAt`, `books`, `sagas`, con sangría de 2) y los nombres `backupFileName(date)` y `safetyBackupFileName(date)` con fecha y hora locales. Verificar: tests de contenido y de nombres con fechas fijas (incluido un cambio de día a medianoche)
- [x] 2.2 `parseBackup(text)`: fase de sobre (no JSON, no es de la app, versión inválida, más nueva, migración desde versiones antiguas con `MIGRATIONS`). Verificar: tests con texto no JSON, JSON de otra app, versión 0, versión más nueva y una migración de prueba inyectada
- [x] 2.3 `parseBackup(text)`: esquema estricto de libros, lecturas y sagas con las reglas compartidas, y mensajes que nombran el elemento («Libro 3 («Dune»): …», «…, lectura 2: …»), limitados a 5 más «y N más». Verificar: un test por regla (textos, año, nota, fechas, reseña, campos de más o de menos) comprobando el mensaje
- [x] 2.4 `parseBackup(text)`: reglas de conjunto (identificadores únicos, saga existente, `sagaId`/`order` juntos, independiente sin saga, orden único por saga, reglas de lecturas y una sola en curso) y recálculo de `status`, `rating` y orden de las lecturas. Verificar: tests de cada regla y test de que un fichero con estado o nota incoherentes se importa corregido
- [x] 2.5 Ida y vuelta: datos con sagas, libros independientes, varias lecturas y caracteres especiales → `serializeBackup` → `parseBackup` devuelve exactamente los mismos datos y orden. Verificar: test

## 3. Cliente local

- [x] 3.1 `LocalLibraryClient.exportData()` y `replaceData(data)` bajo la cola y el cerrojo; `replaceData` hace una única escritura. Verificar: tests sobre fake-indexeddb de que reemplaza todo, que tras un fallo de guardado los datos anteriores siguen intactos, que se serializa con otras operaciones en curso y que después se pueden seguir añadiendo lecturas a libros importados

## 4. Interfaz

- [x] 4.1 `AppDeps` con `backup?`, `download`, `pickFile` y `now` opcionales; apartado «Copia de seguridad» con texto y los botones «Exportar copia» e «Importar copia», solo si hay `backup` y los datos se cargaron. Verificar: tests de que aparece, de que no aparece sin `backup` ni en los avisos de datos ilegibles o más nuevos, y de que cabe a 360 px sin desplazamiento horizontal
- [x] 4.2 Exportar: descarga `mis-libros-AAAA-MM-DD.json` con todos los datos; aviso si falla la lectura y sin descarga. Verificar: tests con `download` falso
- [x] 4.3 Importar: elegir fichero → validar → aviso con el problema, o confirmación con los recuentos actuales y del fichero → respaldo (si hay datos) → reemplazo → recargar listas y aviso de éxito. Botones desactivados mientras dura. Verificar: tests del orden de las llamadas (respaldo antes que reemplazo), cancelar en el selector y en la confirmación sin cambios ni descargas, sin datos no hay respaldo, fallo al leer para el respaldo cancela, fallo al guardar deja los datos anteriores y avisa
- [x] 4.4 Conectar en `web/src/main.ts` el cliente local como `backup` y las implementaciones de navegador de `download` (Blob + `<a download>`) y `pickFile` (`<input type="file">`). Verificar: `test/ui-isolation.test.ts` sigue pasando y typecheck limpio

## 5. Documentación

- [x] 5.1 README: sección de copia de seguridad (exportar, importar, respaldo automático, cómo pasar los datos a otro teléfono o a la versión publicada, aviso de que el fichero no está cifrado y recomendación de exportar a mano en iPhone) y quitar el aviso de «sin copia de seguridad». Verificar: revisión del texto
- [x] 5.2 `docs/deuda-tecnica.md`: DT-37 resuelta en lo que toca a la copia (queda la recomendación de instalar en iOS) y nueva entrada por la ventana entre respaldo y reemplazo con varias pestañas. Verificar: revisión del texto

## 6. Verificación

- [x] 6.1 typecheck, lint, test, build y `npm audit` sin errores
- [x] 6.2 Navegador real (Edge sin interfaz, compilación de producción): exportar descarga el fichero; importar un fichero inválido avisa sin cambios; importar uno válido descarga antes el respaldo, reemplaza y se conserva al recargar; importar el respaldo devuelve los datos anteriores
