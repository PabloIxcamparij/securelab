// Pruebas de contrato del repositorio: se ejecutan igual sobre MemoryRepository y PgRepository,
// garantizando que ambas implementaciones cumplen las mismas reglas.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DuplicateError, type Repository } from '../src/domain.js';


export function repositoryContract(name: string, makeRepo: () => Promise<Repository>) {
  const mods = [
    { key: 'sqli', title: 'Inyección SQL', owaspRef: 'A05:2025' },
    { key: 'xss', title: 'XSS', owaspRef: 'A05:2025' },
  ];
  

  test(`[${name}] crea usuarios y rechaza correos duplicados`, async () => {
    const repo = await makeRepo();
    const u = await repo.createUser({ email: 'ana@test.cr', displayName: 'Ana', passwordHash: 'scrypt$x', role: 'estudiante', teacherId: null });
    assert.equal(u.email, 'ana@test.cr');
    assert.equal(u.role, 'estudiante');
    assert.ok(!('passwordHash' in u), 'el usuario público no expone el hash');
    await assert.rejects(
      repo.createUser({ email: 'ana@test.cr', displayName: 'Otra', passwordHash: 'scrypt$y', role: 'estudiante', teacherId: null }),
      DuplicateError,
    );
    const found = await repo.findUserByEmail('ana@test.cr');
    assert.equal(found?.passwordHash, 'scrypt$x');
    assert.equal((await repo.findUserById(u.id))?.displayName, 'Ana');
    assert.equal(await repo.findUserById(999999), null);
  });

  test(`[${name}] RN-06: el módulo se completa solo con los cuatro pasos`, async () => {
    const repo = await makeRepo();
    await repo.syncModules(mods);
    const u = await repo.createUser({ email: 'beto@test.cr', displayName: 'Beto', passwordHash: 'h', role: 'estudiante', teacherId: null });
    let p = await repo.markProgress(u.id, 'sqli', 'vulnerable');
    assert.equal(p.completedAt, null);
    p = await repo.markProgress(u.id, 'sqli', 'secure');
    p = await repo.markProgress(u.id, 'sqli', 'compared');
    assert.equal(p.completedAt, null, 'sin teoría no se completa');
    p = await repo.markProgress(u.id, 'sqli', 'theory');
    assert.ok(p.completedAt, 'con los cuatro pasos queda completado');
    const first = p.completedAt;
    p = await repo.markProgress(u.id, 'sqli', 'vulnerable');
    assert.equal(p.completedAt, first, 'repetir pasos no altera la fecha de finalización');
    const rows = await repo.getProgress(u.id);
    assert.equal(rows.length, 1);
  });

  test(`[${name}] el progreso queda asociado a cada cuenta`, async () => {
    const repo = await makeRepo();
    await repo.syncModules(mods);
    const a = await repo.createUser({ email: 'c1@test.cr', displayName: 'C1', passwordHash: 'h', role: 'estudiante', teacherId: null });
    const b = await repo.createUser({ email: 'c2@test.cr', displayName: 'C2', passwordHash: 'h', role: 'estudiante', teacherId: null });
    await repo.markProgress(a.id, 'xss', 'theory');
    assert.equal((await repo.getProgress(a.id)).length, 1);
    assert.equal((await repo.getProgress(b.id)).length, 0);
    const all = await repo.getStudentTracking(null);

    assert.ok(all.some((r) => r.email === 'c1@test.cr'));
  });

  test(`[${name}] catálogo: sincroniza y habilita/deshabilita módulos`, async () => {
    const repo = await makeRepo();
    await repo.syncModules(mods);
    await repo.syncModules(mods); // idempotente
    assert.equal((await repo.listModules()).length, 2);
    const off = await repo.setModuleEnabled('xss', false);
    assert.equal(off?.enabled, false);
    await repo.syncModules(mods);
    assert.equal((await repo.listModules()).find((m) => m.key === 'xss')?.enabled, false, 'sincronizar no reactiva un módulo deshabilitado');
    assert.equal(await repo.setModuleEnabled('inexistente', true), null);
  });

  test(`[${name}] bitácora guarda acciones con detalle estructurado`, async () => {
    const repo = await makeRepo();
    await repo.audit({ userId: null, action: 'auth.login.failure', detail: { email: "x'@test.cr" }, ip: '127.0.0.1' });
    const [row] = await repo.listAudit(5);
    assert.equal(row.action, 'auth.login.failure');
    assert.equal((row.detail as { email: string }).email, "x'@test.cr");
    assert.equal(row.userId, null);
  });
}
