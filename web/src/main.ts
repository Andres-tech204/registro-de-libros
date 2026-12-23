import { IndexedDbStorage } from '../../src/client/indexeddb-storage.js';
import { LocalLibraryClient } from '../../src/client/local-client.js';
import { registerServiceWorker } from './pwa.js';
import { mountApp } from './ui/app.js';

/** true en la compilación de producción; false en npm run dev (sin service worker). */
declare const __PWA_ENABLED__: boolean;

/** Descarga un fichero de texto con un enlace temporal. */
function download(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  // Se libera después, cuando el navegador ya ha empezado la descarga.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Pide un fichero .json con un selector temporal; null si se cancela. */
function pickFile(): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      file.text().then((text) => resolve({ name: file.name, text }), reject);
    });
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

const root = document.getElementById('app');
if (root) {
  // Único punto que decide de dónde salen los datos: el propio dispositivo (IndexedDB).
  // Para volver a usar la API del servidor bastaría con HttpLibraryClient.
  const client = new LocalLibraryClient(new IndexedDbStorage());
  const app = mountApp(root, {
    client,
    confirm: (message) => window.confirm(message),
    backup: client,
    download,
    pickFile,
  });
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
