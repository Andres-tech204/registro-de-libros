// @vitest-environment happy-dom
import { waitFor, within } from '@testing-library/dom';
import { describe, expect, it } from 'vitest';
import { registerServiceWorker, type WorkerContainer, type WorkerRegistration } from '../src/pwa.js';
import { mount, press } from './harness.js';

/** navigator.serviceWorker simulado. */
function fakeWorkers(options: { controller: boolean; waiting?: boolean }) {
  const posted: unknown[] = [];
  const listeners = { controllerchange: [] as (() => void)[], updatefound: [] as (() => void)[], statechange: [] as (() => void)[] };
  const installing = {
    state: 'installing',
    addEventListener: (_type: 'statechange', listener: () => void) => listeners.statechange.push(listener),
  };
  const waitingWorker = { postMessage: (message: unknown) => posted.push(message) };
  const registration: WorkerRegistration & { waiting: typeof waitingWorker | null; installing: typeof installing | null } = {
    waiting: options.waiting ? waitingWorker : null,
    installing: null,
    addEventListener: (_type, listener) => listeners.updatefound.push(listener),
    update: async () => undefined,
  };
  const container: WorkerContainer & { controller: unknown } = {
    controller: options.controller ? {} : null,
    register: async (url) => {
      expect(url).toBe('./sw.js');
      return registration;
    },
    addEventListener: (_type, listener) => listeners.controllerchange.push(listener),
  };
  return {
    container,
    posted,
    /** Simula que se descarga e instala una versión nueva. */
    installNewVersion() {
      registration.installing = installing;
      for (const l of listeners.updatefound) l();
      installing.state = 'installed';
      registration.waiting = waitingWorker;
      for (const l of listeners.statechange) l();
    },
    /** El worker nuevo toma el control. */
    activate() {
      container.controller = {};
      for (const l of listeners.controllerchange) l();
    },
  };
}

async function start(workers: ReturnType<typeof fakeWorkers>) {
  const notices: (() => void)[] = [];
  let reloads = 0;
  let visible: () => void = () => undefined;
  await registerServiceWorker({
    container: workers.container,
    notifyUpdate: (apply) => notices.push(apply),
    reload: () => reloads++,
    onVisible: (listener) => {
      visible = listener;
    },
  });
  return { notices, reloads: () => reloads, visible: () => visible() };
}

describe('registro del service worker', () => {
  it('primera instalación: ni aviso ni recarga', async () => {
    const workers = fakeWorkers({ controller: false });
    const run = await start(workers);
    workers.installNewVersion();
    workers.activate();
    expect(run.notices).toHaveLength(0);
    expect(run.reloads()).toBe(0);
  });

  it('Se publica una versión nueva: avisa y no se activa sola', async () => {
    const workers = fakeWorkers({ controller: true });
    const run = await start(workers);
    expect(run.notices).toHaveLength(0);
    workers.installNewVersion();
    expect(run.notices).toHaveLength(1);
    expect(workers.posted).toEqual([]);
    expect(run.reloads()).toBe(0);
  });

  it('versión nueva ya esperando al abrir: avisa', async () => {
    const run = await start(fakeWorkers({ controller: true, waiting: true }));
    expect(run.notices).toHaveLength(1);
  });

  it('Actualizar: activa la versión en espera y recarga una sola vez', async () => {
    const workers = fakeWorkers({ controller: true });
    const run = await start(workers);
    workers.installNewVersion();
    run.notices[0]?.();
    expect(workers.posted).toEqual([{ type: 'SKIP_WAITING' }]);
    workers.activate();
    workers.activate();
    expect(run.reloads()).toBe(1);
  });

  it('al volver a la pestaña busca versiones nuevas', async () => {
    const workers = fakeWorkers({ controller: true });
    let updates = 0;
    const registration = await workers.container.register('./sw.js');
    registration.update = async () => void updates++;
    const run = await start(workers);
    run.visible();
    expect(updates).toBe(1);
  });
});

describe('aviso de versión nueva en la página', () => {
  it('muestra «Hay una versión nueva» con «Actualizar», que llama a la acción una vez', async () => {
    const t = await mount();
    expect(within(t.root).queryByRole('status')).toBeNull();
    let applied = 0;
    t.app.notifyUpdate(() => applied++);
    const banner = within(t.root).getByRole('status');
    expect(banner.textContent).toContain('Hay una versión nueva');
    press(banner, 'Actualizar');
    press(banner, 'Actualizar');
    expect(applied).toBe(1);
    // La página sigue funcionando con la versión anterior mientras tanto.
    await waitFor(() => expect(within(t.booksSection()).getByRole('form', { name: 'Añadir libro' })).toBeTruthy());
  });
});
