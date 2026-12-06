import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getTestDatabaseUrl } from '../testDataBase.js';

const MAIN =
  'postgresql://user:pass@ep-main.neon.tech/securelab';

const TEST =
  'postgresql://user:pass@ep-testing.neon.tech/securelab_test';

test('rechaza una conexión de prueba no configurada', () => {
  assert.throws(
    () => getTestDatabaseUrl('', MAIN),
    /TEST_DATABASE_URL no está configurado/
  );
});

test('rechaza la conexión a la base principal', () => {
  assert.throws(
    () => getTestDatabaseUrl(MAIN, MAIN),
    /mismo endpoint/
  );
});

test('rechaza el endpoint principal con pooling', () => {
  assert.throws(
    () => getTestDatabaseUrl(
      'postgresql://user:pass@ep-main-pooler.neon.tech/securelab_test',
      MAIN
    ),
    /mismo endpoint/
  );
});

test('rechaza una base con nombre incorrecto', () => {
  assert.throws(
    () => getTestDatabaseUrl(
      'postgresql://user:pass@ep-testing.neon.tech/otra_base',
      MAIN
    ),
    /la base debe llamarse/
  );
});

test('rechaza parámetros que sobrescriben la base', () => {
  assert.throws(
    () => getTestDatabaseUrl(
      `${TEST}?dbname=securelab`,
      MAIN
    ),
    /Parámetro no permitido/
  );
});

test('acepta una base de pruebas independiente', () => {
  assert.equal(
    getTestDatabaseUrl(TEST, MAIN),
    TEST
  );
});