# installable-app Specification

## Purpose

Permite instalar la página como app en el teléfono o el ordenador, abrirla y usarla sin conexión, avisar cuando hay una versión nueva y publicarla en una subcarpeta (como GitHub Pages) o usarla por HTTP en la red local.

## Requirements

### Requirement: Instalable como app
La página SHALL enlazar un manifiesto de aplicación web con nombre "Mis libros y sagas", nombre corto "Mis libros", idioma español, modo de pantalla `standalone`, colores de tema y de fondo, y un icono de un libro en SVG y en PNG de 192×192 y 512×512 píxeles (al menos uno utilizable como icono adaptable, `maskable`). El navegador SHALL poder ofrecer instalarla cuando se sirve por HTTPS o desde `localhost`.

#### Scenario: Manifiesto válido
- **WHEN** se descarga el manifiesto enlazado desde la página
- **THEN** contiene el nombre, el nombre corto, `display: standalone`, `start_url` y `scope` relativos, y los iconos indicados, y cada icono responde 200 con el tamaño declarado

### Requirement: Funciona sin conexión
Tras abrirse una vez con conexión, la app SHALL abrirse y funcionar por completo sin conexión: la página, sus scripts, estilos, manifiesto e iconos SHALL servirse desde la copia guardada en el dispositivo. Las rutas de la API y `/docs` no SHALL guardarse para uso sin conexión.

#### Scenario: Abrir sin red
- **WHEN** se abre la app una vez con conexión, se desconecta la red y se vuelve a abrir
- **THEN** la página carga, muestra los datos guardados y permite crear, editar y borrar

### Requirement: Aviso de versión nueva
Cuando haya una versión nueva de la app disponible, la página SHALL mostrar el aviso «Hay una versión nueva» con un botón «Actualizar». La versión nueva no SHALL activarse sola mientras la página está abierta. Al pulsar «Actualizar», la página SHALL recargarse con la versión nueva, sin perder los datos guardados. Cada publicación con cambios en los ficheros de la app SHALL contar como versión nueva.

#### Scenario: Se publica una versión nueva
- **WHEN** la app está abierta y se ha publicado una versión con cambios
- **THEN** aparece «Hay una versión nueva» con el botón «Actualizar», y la página sigue funcionando con la versión anterior hasta pulsarlo

#### Scenario: Actualizar
- **WHEN** se pulsa «Actualizar»
- **THEN** la página se recarga con la versión nueva y los libros y sagas siguen ahí

#### Scenario: Sin cambios
- **WHEN** se vuelve a publicar la app sin cambios en sus ficheros
- **THEN** no aparece ningún aviso

### Requirement: Publicable en una subcarpeta
Todos los recursos de la app (scripts, estilos, manifiesto, iconos y service worker) SHALL referenciarse con rutas relativas, de modo que la misma compilación funcione servida en la raíz de un dominio o en una subcarpeta como `https://usuario.github.io/repo/`.

#### Scenario: Servida en una subcarpeta
- **WHEN** se sirve la compilación de la app bajo `/repo/` y se abre `/repo/`
- **THEN** todos sus recursos responden 200, se registra el service worker con ámbito `/repo/` y la app funciona

#### Scenario: Sin rutas absolutas
- **WHEN** se inspeccionan `index.html`, el manifiesto y el service worker compilados
- **THEN** ninguna referencia a recursos propios empieza por `/` ni incluye un host

### Requirement: Uso por HTTP en la red local
Abierta por HTTP sin cifrar desde otro dispositivo de la red local (por ejemplo `http://192.168.1.10:3000`), la app SHALL permitir igualmente crear, editar y borrar con los datos guardados en ese dispositivo, aunque no se pueda instalar ni usar sin conexión.

#### Scenario: Crear un libro desde el móvil por la red local
- **WHEN** se abre la app por HTTP con la IP del ordenador y se crea un libro
- **THEN** el libro se crea y se guarda en el móvil
