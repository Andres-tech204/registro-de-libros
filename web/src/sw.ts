// Service worker de la app: guarda sus ficheros para abrir sin conexión.
// La compilación sustituye __ASSETS__ (rutas relativas) y __VERSION__ (hash del contenido).

declare const __ASSETS__: string[];
declare const __VERSION__: string;

/** Lo mínimo del ámbito de un service worker que se usa aquí (sin la librería WebWorker). */
interface ExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}
interface FetchEvent extends ExtendableEvent {
  readonly request: Request;
  respondWith(response: Promise<Response>): void;
}
interface ServiceWorkerScope {
  readonly registration: { readonly scope: string };
  readonly clients: { claim(): Promise<void> };
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate', listener: (event: ExtendableEvent) => void): void;
  addEventListener(type: 'fetch', listener: (event: FetchEvent) => void): void;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
}

const sw = self as unknown as ServiceWorkerScope;
const PREFIX = 'mis-libros-';
const CACHE = `${PREFIX}${__VERSION__}`;
const scope = () => new URL(sw.registration.scope);
const assetUrls = () => new Set(__ASSETS__.map((path) => new URL(path, scope()).href));

sw.addEventListener('install', (event) => {
  // Sin skipWaiting: la versión nueva espera a que el usuario pulse «Actualizar».
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(__ASSETS__.map((path) => new URL(path, scope()).href))));
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => sw.clients.claim()),
  );
});

sw.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') void sw.skipWaiting();
});

sw.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const base = scope();
  if (url.origin !== base.origin) return;
  url.hash = '';
  url.search = '';
  // Navegaciones dentro de la app: siempre la página guardada (o la red si aún no está).
  if (request.mode === 'navigate' && url.pathname.startsWith(base.pathname)) {
    const index = new URL('index.html', base).href;
    event.respondWith(caches.match(index, { cacheName: CACHE }).then((cached) => cached ?? fetch(request)));
    return;
  }
  // Ficheros de la app: de la copia guardada. Lo demás (API, /docs…) va a la red sin tocarse.
  if (assetUrls().has(url.href)) {
    event.respondWith(caches.match(url.href, { cacheName: CACHE }).then((cached) => cached ?? fetch(request)));
  }
});
