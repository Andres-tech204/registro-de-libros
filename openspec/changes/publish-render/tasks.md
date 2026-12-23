# Tasks

## 1. Blueprint de Render

- [x] 1.1 Consultar la referencia actual de Blueprints de Render y crear `render.yaml` con el sitio estático `registro-de-libros`: rama `main`, auto-despliegue por commit, vistas previas desactivadas, comando de compilación con `npm ci --include=dev`, typecheck, lint, test y build encadenados, `staticPublishPath: ./dist/web`, `NODE_VERSION` igual a `.nvmrc` y cabeceras `Cache-Control: no-cache` para `/sw.js` e `/index.html` (y `/`). Verificar: el YAML se analiza sin errores y cada campo coincide con la referencia de Render
- [x] 1.2 Ejecutar en un clon limpio exactamente el comando de compilación del Blueprint y comprobar que termina sin errores y que `dist/web` contiene solo la página. Verificar: salida del comando y listado de `dist/web`

## 2. Documentación

- [x] 2.1 README: sección «Publicar en Render» con los pasos únicos (crear cuenta, autorizar el repositorio, *New → Blueprint*), qué ocurre en cada push a `main`, dónde ver si falló, cómo relanzar a mano (*Manual Deploy*) y la alternativa si GitHub no deja conectar Render. Verificar: revisión del texto
- [ ] 2.2 README: dirección de la app en la introducción y en «Instalar la app en el teléfono», y quitar «aún no está publicada». Verificar: revisión del texto tras conocer la dirección real
- [x] 2.3 `docs/deuda-tecnica.md`: anotar que no hay comprobación automática de pull requests mientras GitHub Actions no esté disponible. Verificar: revisión del texto

## 3. Verificación

- [ ] 3.1 Hacer push a `main`, crear el Blueprint en Render (lo hace el usuario) y comprobar que la primera publicación termina bien; si algún paso falla solo en Linux, corregirlo. Verificar: publicación «Live» en Render
- [ ] 3.2 Comprobar la dirección publicada: responde la página por HTTPS, se registra el service worker, el manifiesto es instalable, `sw.js` e `index.html` llevan `Cache-Control: no-cache` y `/docs`, `/books`, `/package.json` y `/app.js.map` no existen. Verificar: peticiones a la dirección y comprobación en navegador real
