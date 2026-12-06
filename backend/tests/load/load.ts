// Prueba de carga para RNF-05: 35 usuarios concurrentes ejecutan el recorrido típico de una
// sesión de práctica. Usa el costo real de scrypt (N=2^15). Ejecutar: npm run test:load
// Con DATABASE_URL usa PostgreSQL; sin ella, el repositorio en memoria.
import { PgRepository } from '../../src/db/pgRepository.js';
import type { Repository } from '../../src/domain.js';
import { hashPassword } from '../../src/security/password.js';
import { startServer, type TestClient } from '../helpers.js';

import pg from 'pg';

import {
  getTestDatabaseUrl,
  assertTestDatabase
} from '../testDataBase.js';


const USERS = Number(process.env.LOAD_USERS ?? 35);
const ROUNDS = Number(process.env.LOAD_ROUNDS ?? 3);
const LIMIT_MS = 5000;
const N = 2 ** 15;

/**
 * Carga concurrente de usuarios para RNF-05.
 * Cada usuario inicia sesión y realiza varias operaciones típicas de práctica.
 * 
 */

let repo: Repository | undefined;

if (process.env.TEST_DATABASE_URL?.trim()) {

  const url = getTestDatabaseUrl();

  const pool = new pg.Pool({
    connectionString: url
  });

  try {

    await assertTestDatabase(pool);

    repo = new PgRepository(pool);

  } catch (error) {

    await pool.end();

    throw error;

  }
}

/** */


const srv = await startServer({ repo, config: { scryptN: N } });
const password = 'Carga-Concurrente-2026';
const hash = await hashPassword(password, N);
const stamp = Date.now();
for (let i = 0; i < USERS; i++) {
  await srv.repo.createUser({ email: `carga${i}-${stamp}@fidelitas.ac.cr`, displayName: `Carga ${i}`, role: 'estudiante', passwordHash: hash, teacherId: null });
}

const samples: Record<string, number[]> = {};
let errors = 0;

async function timed(op: string, fn: () => Promise<{ status: number }>) {
  const t0 = performance.now();
  const r = await fn();
  const ms = performance.now() - t0;
  (samples[op] ??= []).push(ms);
  if (r.status >= 400) errors += 1;
}

async function session(i: number) {
  const c: TestClient = srv.client();
  await timed('POST /auth/login', () => c.login(`carga${i}-${stamp}@fidelitas.ac.cr`, password));
  for (let round = 0; round < ROUNDS; round++) {
    await timed('GET /modules', () => c.get('/api/modules'));
    await timed('GET /modules/:key', () => c.get('/api/modules/sqli'));
    await timed('POST /labs/sqli/run', () => c.post('/api/labs/sqli/run', { mode: 'vulnerable', input: "' OR 1=1 --" }));
    await timed('POST /labs/sqli/compare', () => c.post('/api/labs/sqli/compare', { input: "' UNION SELECT id, username, password, role FROM lab_users --" }));
    await timed('POST /labs/xss/run', () => c.post('/api/labs/xss/run', { mode: 'secure', input: '<script>alert(1)</script>' }));
    await timed('GET /labs/xss/page', () => c.get('/api/labs/xss/page?mode=vulnerable'));
    await timed('POST /labs/access/compare', () => c.post('/api/labs/access/compare', { input: '4' }));
    await timed('GET /progress', () => c.get('/api/progress'));
  }
}

const pct = (arr: number[], p: number) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)];
};

const t0 = performance.now();
await Promise.all(Array.from({ length: USERS }, (_, i) => session(i)));
const total = performance.now() - t0;

const all = Object.values(samples).flat();
console.log(`\nRNF-05 — ${USERS} usuarios concurrentes, ${ROUNDS} rondas, repositorio: ${repo ? 'PostgreSQL' : 'memoria'}`);
console.log(`Solicitudes: ${all.length} | errores: ${errors} | duración total: ${(total / 1000).toFixed(2)} s\n`);
console.log('Operación'.padEnd(28), 'n'.padStart(5), 'p50 ms'.padStart(9), 'p95 ms'.padStart(9), 'máx ms'.padStart(9));
for (const [op, arr] of Object.entries(samples)) {
  console.log(op.padEnd(28), String(arr.length).padStart(5), pct(arr, 50).toFixed(1).padStart(9), pct(arr, 95).toFixed(1).padStart(9), Math.max(...arr).toFixed(1).padStart(9));
}
console.log('TOTAL'.padEnd(28), String(all.length).padStart(5), pct(all, 50).toFixed(1).padStart(9), pct(all, 95).toFixed(1).padStart(9), Math.max(...all).toFixed(1).padStart(9));
const max = Math.max(...all);
console.log(`\nResultado: ${max < LIMIT_MS && errors === 0 ? 'CUMPLE' : 'NO CUMPLE'} (máximo ${max.toFixed(0)} ms, límite ${LIMIT_MS} ms)`);
await srv.close();
if (repo instanceof PgRepository) await repo.close();
process.exit(max < LIMIT_MS && errors === 0 ? 0 : 1);
