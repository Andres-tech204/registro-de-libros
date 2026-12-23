import { IndexedDbStorage } from '../../src/client/indexeddb-storage.js';
import { LocalLibraryClient } from '../../src/client/local-client.js';
import { registerServiceWorker } from './pwa.js';
import { mountApp } from './ui/app.js';

/** true en la compilación de producción; false en npm run dev (sin service worker). */
declare const __PWA_ENABLED__: boolean;

const root = document.getElementById('app');
if (root) {
  // Único punto que decide de dónde salen los datos: el propio dispositivo (IndexedDB).
  // Para volver a usar la API del servidor bastaría con HttpLibraryClient.
  const client = new LocalLibraryClient(new IndexedDbStorage());
  const app = mountApp(root, { client, confirm: (message) => window.confirm(message) });
  // Que el navegador no borre los datos por falta de espacio; si no lo concede, todo funciona igual.
  void navigator.storage?.persist?.().catch(() => undefined);

  if (__PWA_ENABLED__ && 'serviceWorker' in navigator) {
    void app.then((handle) =>
      registerServiceWorker({
        container: navigator.serviceWorker,
        notifyUpdate: (apply) => handle.notifyUpdate(apply),
        reload: () => window.location.reload(),
        onVisible: (listener) =>
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') listener();
          }),
      }).catch((error) => console.warn('No se pudo registrar el service worker', error)),
    );
  }
}
