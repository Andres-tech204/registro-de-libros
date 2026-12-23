// Registro del service worker y aviso de versión nueva. Fuera de ui/: usa la API del navegador.

/** Lo que se usa de navigator.serviceWorker (se sustituye en los tests). */
export interface WorkerContainer {
  readonly controller: unknown;
  register(url: string): Promise<WorkerRegistration>;
  addEventListener(type: 'controllerchange', listener: () => void): void;
}

export interface WorkerRegistration {
  readonly waiting: { postMessage(message: unknown): void } | null;
  readonly installing: { readonly state: string; addEventListener(type: 'statechange', listener: () => void): void } | null;
  addEventListener(type: 'updatefound', listener: () => void): void;
  update(): Promise<unknown>;
}

export interface PwaOptions {
  container: WorkerContainer;
  /** Muestra el aviso; `apply` activa la versión nueva. */
  notifyUpdate(apply: () => void): void;
  /** Recarga la página (location.reload). */
  reload(): void;
  /** Se llama cuando la pestaña vuelve a estar visible, para buscar versiones nuevas. */
  onVisible(listener: () => void): void;
}

/**
 * Registra ./sw.js. Si hay una versión nueva esperando, avisa; al pulsar «Actualizar» la activa
 * y recarga una sola vez. En la primera instalación (sin controller previo) no avisa ni recarga.
 */
export async function registerServiceWorker(options: PwaOptions): Promise<void> {
  const { container } = options;
  const hadController = Boolean(container.controller);
  let reloading = false;
  container.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    options.reload();
  });

  const registration = await container.register('./sw.js');
  const offer = () => {
    const waiting = registration.waiting;
    if (waiting && container.controller) options.notifyUpdate(() => waiting.postMessage({ type: 'SKIP_WAITING' }));
  };
  offer();
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed') offer();
    });
  });
  options.onVisible(() => {
    registration.update().catch(() => undefined);
  });
}
