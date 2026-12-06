// Utilidades de prueba: levanta la API real en un puerto efímero y ofrece un cliente HTTP
// con manejo de cookies, igual que lo haría un navegador.
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp, type AppContext } from '../src/app.js';
import { loadConfig, type AppConfig } from '../src/config.js';
import { MemoryRepository } from '../src/db/memoryRepository.js';
import type { Repository, Role } from '../src/domain.js';
import type { LabDefinition } from '../src/labs/types.js';
import { hashPassword } from '../src/security/password.js';

export const TEST_PASSWORD = 'Prueba-Segura-2026';

export function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return loadConfig({ env: 'test', sessionSecret: 's'.repeat(48), scryptN: 2 ** 12, ...overrides });
}

export interface TestServer {
  baseUrl: string;
  ctx: AppContext;
  repo: Repository;
  close(): Promise<void>;
  client(): TestClient;
  createUser(email: string, role: Role, displayName?: string): Promise<TestClient>;
}

export interface TestResponse<T = any> {
  status: number;
  headers: Headers;
  body: T;
  text: string;
}

export class TestClient {
  cookie = '';
  constructor(private baseUrl: string) {}

  async request<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<TestResponse<T>> {
    const res = await fetch(this.baseUrl + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(this.cookie ? { Cookie: this.cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const pair = setCookie.split(';')[0];
      this.cookie = pair.endsWith('=') ? '' : pair;
    }
    const text = await res.text();
    let parsed: any = text;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      /* respuesta HTML */
    }
    return { status: res.status, headers: res.headers, body: parsed, text };
  }

  get<T = any>(path: string) {
    return this.request<T>('GET', path);
  }
  post<T = any>(path: string, body?: unknown, headers?: Record<string, string>) {
    return this.request<T>('POST', path, body ?? {}, headers);
  }
  patch<T = any>(path: string, body?: unknown) {
    return this.request<T>('PATCH', path, body ?? {});
  }
  async login(email: string, password = TEST_PASSWORD) {
    return this.post('/api/auth/login', { email, password });
  }
}

export async function startServer(opts: { repo?: Repository; labs?: LabDefinition<any>[]; config?: Partial<AppConfig> } = {}): Promise<TestServer> {
  const repo = opts.repo ?? new MemoryRepository();
  const config = testConfig(opts.config);
  const { app, ctx } = await createApp({ repo, config, labs: opts.labs });
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    baseUrl,
    ctx,
    repo,
    close: () => new Promise((r) => server.close(() => r())),
    client: () => new TestClient(baseUrl),
    async createUser(email, role, displayName = 'Usuario Prueba') {
      await repo.createUser({ email, role, displayName, passwordHash: await hashPassword(TEST_PASSWORD, config.scryptN) });
      const c = new TestClient(baseUrl);
      const res = await c.login(email);
      if (res.status !== 200) throw new Error(`No se pudo iniciar sesión como ${email}: ${res.status}`);
      return c;
    },
  };
}
