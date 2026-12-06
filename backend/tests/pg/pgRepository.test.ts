// Pruebas contra PostgreSQL real. Requiere DATABASE_URL apuntando a una base DE PRUEBAS:
//   DATABASE_URL=postgresql://.../securelab_test npm run test:pg
// Cada prueba recrea el esquema, así que nunca la ejecute contra la base de producción.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import pg from 'pg';
import { PgRepository } from '../../src/db/pgRepository.js';
import { repositoryContract } from '../repositoryContract.js';
import { startServer } from '../helpers.js';

import {
  getTestDatabaseUrl,
  assertTestDatabase
} from '../testDataBase.ts';


const url = getTestDatabaseUrl();

const pool = new pg.Pool({ connectionString: url });
const schema = readFileSync(new URL('../../src/db/schema.sql', import.meta.url), 'utf8');

async function freshRepo(): Promise<PgRepository> {

  const client = await pool.connect();

  try {

    await assertTestDatabase(client);

    await client.query('BEGIN');

    await client.query('SET LOCAL search_path TO public');


    /*
    * Eliminar todas las tablas existentes y recrear el esquema desde cero. Esto asegura que cada prueba comience con un estado limpio.
    * Se utiliza 'SET LOCAL search_path TO public' para asegurarse de que las operaciones se realicen en el esquema público.
    * Se utiliza 'BEGIN' y 'COMMIT' para envolver las operaciones en una transacción, lo que permite revertir los cambios si ocurre algún error.
    * Se utiliza 'DROP TABLE IF EXISTS' para eliminar las tablas si existen, evitando errores si la tabla no existe.
    * Se utiliza 'client.query(schema)' para ejecutar el script SQL que crea el esquema de la base de datos.
    * Finalmente, se devuelve una nueva instancia de PgRepository utilizando el pool de conexiones.
    */

    await client.query(`
  DROP TABLE IF EXISTS
    public.sessions,
    public.audit_log,
    public.module_progress,
    public.modules,
    public.users
`);

    await client.query(schema);

    await client.query('COMMIT');

    return new PgRepository(pool);

  } catch (error) {

    await client.query('ROLLBACK').catch(() => { });

    throw error;

  } finally {

    client.release();

  }
}

after(async () => pool.end());

repositoryContract('postgresql', freshRepo);

test('[postgresql] restricciones del esquema: rol válido y correo en minúsculas', async () => {
  await freshRepo();
  await assert.rejects(pool.query("INSERT INTO users (email, display_name, password_hash, role) VALUES ('x@y.cr','X','h','root')"));
  await assert.rejects(pool.query("INSERT INTO users (email, display_name, password_hash, role) VALUES ('X@Y.CR','X','h','estudiante')"));
});

test('[postgresql] un valor malicioso se almacena como texto gracias a los parámetros', async () => {
  const repo = await freshRepo();
  const evil = "x'); drop table users; --@test.cr";
  await repo.createUser({ email: evil, displayName: 'Evil', passwordHash: 'h', role: 'estudiante', teacherId: null });
  assert.equal((await repo.findUserByEmail(evil))?.email, evil);
  assert.equal((await repo.listUsers()).length, 1, 'la tabla users sigue existiendo');
});

test('[postgresql] flujo completo por HTTP: registro, laboratorio, progreso y bitácora', async () => {
  const repo = await freshRepo();
  const srv = await startServer({ repo });
  try {
    const c = srv.client();
    assert.equal((await c.post('/api/auth/register', { email: 'pg@fidelitas.ac.cr', displayName: 'Prueba PG', password: 'Clave larga y segura' })).status, 201);
    assert.equal((await c.login('pg@fidelitas.ac.cr', 'Clave larga y segura')).status, 200);
    await c.post('/api/labs/sqli/compare', { input: "' OR 1=1 --" });
    await c.post('/api/modules/sqli/theory-viewed');
    const p = await c.get('/api/progress');
    assert.equal(p.body.completed, 1);
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM audit_log WHERE action = 'auth.login.success'");
    assert.equal(Number(rows[0].n), 1);
    const health = await c.get('/api/health');
    assert.equal(health.body.database, true);
  } finally {
    await srv.close();
  }
});
