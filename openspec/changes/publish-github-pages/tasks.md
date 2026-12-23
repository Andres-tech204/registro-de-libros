# Tasks

## 1. Flujo de GitHub Actions

- [x] 1.1 Crear `.github/workflows/pages.yml` con los disparadores `push` a `main`, `pull_request` hacia `main` y `workflow_dispatch`, y el trabajo `check` (checkout, Node desde `.nvmrc` con caché de npm, `npm ci`, typecheck, lint, test, build y subida de `dist/web` como artefacto de Pages). Verificar: el YAML es válido (se analiza sin errores) y los comandos coinciden con los scripts de `package.json`
- [x] 1.2 Añadir el trabajo `deploy` (`needs: check`, solo en push a `main` o lanzado a mano sobre `main`, entorno `github-pages`, `actions/deploy-pages`), permisos mínimos por trabajo y la concurrencia de la decisión 4. Verificar: revisión del fichero contra cada requisito de `web-publishing` (pull request y otras ramas no publican; fallo en `check` impide `deploy`)
- [x] 1.3 Comprobar en local que `npm ci && npm run typecheck && npm run lint && npm test && npm run build` termina sin errores partiendo de una instalación limpia, y que `dist/web` contiene solo la página (sin `server.js`, código fuente ni tests). Verificar: salida de los comandos y listado de `dist/web`

## 2. Documentación

- [x] 2.1 README: sección «Publicar en GitHub Pages» con la activación única (*Settings → Pages → Source: GitHub Actions*, repositorio público), qué hace el flujo en push, pull request y a mano, dónde ver el resultado (pestaña *Actions*) y cómo relanzarlo. Verificar: revisión del texto
- [x] 2.2 README: dirección de la app, cómo instalarla en Android (Chrome) y iPhone (Safari), aviso de que sus datos son distintos de los de `localhost` y cómo pasarlos con «Exportar copia» / «Importar copia». Sustituir el paso 3 de «Subir el repositorio a GitHub» que anuncia este cambio. Verificar: revisión del texto

## 3. Verificación en GitHub

- [ ] 3.1 Hacer push a `main` y comprobar que el flujo pasa en Linux; si algún test falla solo allí, corregirlo. Verificar: ejecución en verde en la pestaña *Actions* (requiere que el usuario haya activado Pages)
- [ ] 3.2 Abrir `https://andres-tech204.github.io/registro-de-libros/` y comprobar que responde la página, se registra el service worker, el manifiesto es instalable y `/registro-de-libros/docs` no existe. Verificar: comprobación en navegador real
