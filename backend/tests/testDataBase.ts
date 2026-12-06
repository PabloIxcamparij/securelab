import type { Pool } from 'pg';
import '../src/config.js';

const TEST_DATABASE_NAME = 'securelab_test';

function parseDatabaseUrl(value: string, variable: string): URL {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new Error(`${variable} no contiene una URL válida.`);
  }

  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname ||
    !url.username
  ) {
    throw new Error(`${variable} no es una conexión PostgreSQL válida.`);
  }

  // Impide parámetros que puedan sobrescribir el destino de conexión.
  const allowedParams = new Set([
    'sslmode',
    'channel_binding',
    'uselibpqcompat'
  ]);

  for (const key of url.searchParams.keys()) {
    if (!allowedParams.has(key)) {
      throw new Error(`Parámetro no permitido en ${variable}: ${key}`);
    }
  }

  return url;
}

function normalizeHost(url: URL): string {
  return url.hostname
    .toLowerCase()
    .replace(/-pooler(?=\.)/, '');
}

export function getTestDatabaseUrl(
  testUrl = process.env.TEST_DATABASE_URL,
  mainUrl = process.env.DATABASE_URL
): string {

  if (!testUrl?.trim()) {
    throw new Error(
      'Pruebas bloqueadas: TEST_DATABASE_URL no está configurado.'
    );
  }

  if (!mainUrl?.trim()) {
    throw new Error(
      'Pruebas bloqueadas: no se puede verificar DATABASE_URL.'
    );
  }

  const testing = parseDatabaseUrl(testUrl, 'TEST_DATABASE_URL');
  const main = parseDatabaseUrl(mainUrl, 'DATABASE_URL');

  if (normalizeHost(testing) === normalizeHost(main)) {
    throw new Error(
      'Pruebas bloqueadas: ambos entornos utilizan el mismo endpoint.'
    );
  }

  if (testing.pathname !== `/${TEST_DATABASE_NAME}`) {
    throw new Error(
      `Pruebas bloqueadas: la base debe llamarse ${TEST_DATABASE_NAME}.`
    );
  }

  return testUrl;
}

export async function assertTestDatabase(
  connection: Pick<Pool, 'query'>
): Promise<void> {

  const { rows } = await connection.query(
    'SELECT current_database() AS database'
  );

  if (rows[0]?.database !== TEST_DATABASE_NAME) {
    throw new Error(
      'Operación bloqueada: PostgreSQL no está conectado a la base de pruebas.'
    );
  }
}