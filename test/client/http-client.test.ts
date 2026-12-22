import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { HttpLibraryClient } from '../../src/client/http-client.js';
import { ClientError } from '../../src/client/library-client.js';
import { runClientContract } from './contract.js';

const servers: Server[] = [];
afterAll(() => Promise.all(servers.map((s) => new Promise((resolve) => s.close(resolve)))));

/** Arranca una app con datos vacíos en un puerto libre. */
async function startServer(): Promise<string> {
  const server = createApp().listen(0, '127.0.0.1');
  servers.push(server);
  await new Promise((resolve) => server.once('listening', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

runClientContract('HttpLibraryClient', async () => new HttpLibraryClient({ baseUrl: await startServer() }));

describe('HttpLibraryClient: específico de HTTP', () => {
  it('usa URLs relativas al origen por defecto', async () => {
    const calls: string[] = [];
    const fakeFetch = (async (url: string) => {
      calls.push(url);
      return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as unknown as typeof fetch;
    const client = new HttpLibraryClient({ fetch: fakeFetch });
    await client.listBooks();
    await client.listSagaBooks('a/b');
    expect(calls).toEqual(['/books', '/sagas/a%2Fb/books']);
  });

  it('NETWORK_ERROR cuando el servidor no responde', async () => {
    const base = await startServer();
    const server = servers.pop();
    await new Promise((resolve) => server?.close(resolve));
    const error = await new HttpLibraryClient({ baseUrl: base }).listBooks().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ClientError);
    expect((error as ClientError).code).toBe('NETWORK_ERROR');
    expect((error as ClientError).message).toMatch(/No se pudo conectar/);
  });

  it('UNKNOWN_ERROR con un mensaje legible si la respuesta de error no es JSON', async () => {
    const fakeFetch = (async () => new Response('<html>Bad gateway</html>', { status: 502 })) as unknown as typeof fetch;
    const error = await new HttpLibraryClient({ fetch: fakeFetch }).listBooks().catch((e: unknown) => e);
    expect(error).toMatchObject({ code: 'UNKNOWN_ERROR', message: expect.stringContaining('502') });
  });
});
