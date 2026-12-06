// Pruebas de integración y de seguridad sobre la API real (HTTP). Los casos se identifican con
// el código CP-xx usado en la sección XIII del artículo.
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import type { LabDefinition } from '../../src/labs/types.js';
import { hashPassword } from '../../src/security/password.js';
import { startServer, TEST_PASSWORD, type TestServer } from '../helpers.js';

import {
  createSessionToken
} from '../../src/security/session.js';

let srv: TestServer;
before(async () => {
  srv = await startServer();
});
after(async () => srv.close());
beforeEach(() => srv.ctx.limiters.forEach((l) => l.reset()));

describe('Autenticación (RF-01, RF-02)', () => {
  test('CP-01 registro válido crea un estudiante y nunca guarda la contraseña en texto plano', async () => {
    const c = srv.client();
    const r = await c.post('/api/auth/register', { email: 'nuevo@fidelitas.ac.cr', displayName: 'Nuevo Estudiante', password: 'Clave larga y segura' });
    assert.equal(r.status, 201);
    assert.equal(r.body.user.role, 'estudiante');
    assert.equal(r.body.user.passwordHash, undefined);
    const stored = await srv.repo.findUserByEmail('nuevo@fidelitas.ac.cr');
    assert.match(stored!.passwordHash, /^scrypt\$/);
    assert.ok(!stored!.passwordHash.includes('Clave larga y segura'));
  });

  test('CP-02 registro duplicado o con datos inválidos es rechazado', async () => {
    const c = srv.client();
    const body = { email: 'dup@fidelitas.ac.cr', displayName: 'Dup', password: 'Clave larga y segura' };
    assert.equal((await c.post('/api/auth/register', body)).status, 201);
    const dup = await c.post('/api/auth/register', body);
    assert.equal(dup.status, 409);
    assert.equal((await c.post('/api/auth/register', { ...body, email: 'malo' })).status, 400);
    assert.equal((await c.post('/api/auth/register', { ...body, email: 'x@fidelitas.ac.cr', password: 'corta' })).status, 400);
  });

  test('CP-03 el registro no permite auto-asignarse el rol de administrador', async () => {
    const r = await srv.client().post('/api/auth/register', {
      email: 'escalada@fidelitas.ac.cr', displayName: 'Escalada', password: 'Clave larga y segura', role: 'administrador',
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.user.role, 'estudiante');
  });

  test('CP-04 inicio de sesión correcto emite cookie HttpOnly y SameSite=Strict', async () => {
    await srv.repo.createUser({ email: 'login@fidelitas.ac.cr', displayName: 'Login', role: 'estudiante', passwordHash: await hashPassword(TEST_PASSWORD, 2 ** 12), teacherId: null });
    const c = srv.client();
    const r = await c.login('LOGIN@fidelitas.ac.cr');
    assert.equal(r.status, 200);
    const cookie = r.headers.get('set-cookie')!;
    assert.match(cookie, /sl_session=/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
    const me = await c.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, 'login@fidelitas.ac.cr');
    await c.post('/api/auth/logout');
    assert.equal((await c.get('/api/auth/me')).status, 401);
  });

  test('CP-05 credenciales incorrectas: mismo mensaje genérico exista o no la cuenta', async () => {
    const c = srv.client();
    const a = await c.login('login@fidelitas.ac.cr', 'incorrecta-123');
    const b = await c.login('noexiste@fidelitas.ac.cr', 'incorrecta-123');
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.body.error, b.body.error);
  });

  test('CP-06 fuerza bruta: el sexto intento fallido seguido recibe 429', async () => {
    const c = srv.client();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await c.login('victima@fidelitas.ac.cr', `intento-${i}-xxxx`)).status);
    assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429]);
  });

  test('CP-07 una cookie de sesión falsificada no da acceso', async () => {
    const c = srv.client();
    c.cookie = 'sl_session=' + Buffer.from(JSON.stringify({ sub: 1, role: 'administrador', exp: 9999999999 })).toString('base64url') + '.firma-falsa';
    assert.equal((await c.get('/api/auth/me')).status, 401);
  });
});

describe('Autorización por rol (RN-02)', () => {
  test('CP-08 sin sesión, toda ruta protegida responde 401', async () => {
    const c = srv.client();
    for (const path of ['/api/modules', '/api/progress', '/api/admin/users', '/api/labs/xss/page']) {
      assert.equal((await c.get(path)).status, 401, path);
    }
  });

  test('CP-09 un estudiante no puede usar funciones administrativas ni docentes (403) y queda en bitácora', async () => {
    const est = await srv.createUser('est9@fidelitas.ac.cr', 'estudiante');
    assert.equal((await est.post('/api/admin/labs/reset', { confirm: true })).status, 403);
    assert.equal((await est.get('/api/admin/users')).status, 403);
    assert.equal((await est.get('/api/progress/all')).status, 403);
    const audit = await srv.repo.listAudit(20);
    assert.ok(audit.some((a) => a.action === 'authz.denied'));
  });

  test('CP-10 el docente solo consulta sus estudiantes', async () => {

    const admin = await srv.createUser(
      'admin10@fidelitas.ac.cr', 'administrador'
    );

    const doc = await srv.createUser(
      'doc10@fidelitas.ac.cr', 'docente'
    );

    const doc2 = await srv.createUser(
      'doc11@fidelitas.ac.cr', 'docente'
    );

    await srv.createUser(
      'est10@fidelitas.ac.cr', 'estudiante'
    );

    await srv.createUser(
      'est11@fidelitas.ac.cr', 'estudiante'
    );

    const teacher = await srv.repo.findUserByEmail(
      'doc10@fidelitas.ac.cr'
    );

    const teacher2 = await srv.repo.findUserByEmail(
      'doc11@fidelitas.ac.cr'
    );

    const student = await srv.repo.findUserByEmail(
      'est10@fidelitas.ac.cr'
    );

    const student2 = await srv.repo.findUserByEmail(
      'est11@fidelitas.ac.cr'
    );

    assert.equal(
      (await admin.patch(
        `/api/admin/users/${student!.id}/teacher`,
        { teacherId: teacher!.id }
      )).status,
      200
    );

    assert.equal(
      (await admin.patch(
        `/api/admin/users/${student2!.id}/teacher`,
        { teacherId: teacher2!.id }
      )).status,
      200
    );

    const result = await doc.get('/api/progress/all');

    assert.equal(result.status, 200);

    assert.deepEqual(
      result.body.students.map(
        (s: { studentId: number }) => s.studentId
      ),
      [student!.id]
    );

    const result2 = await doc2.get('/api/progress/all');

    assert.deepEqual(
      result2.body.students.map(
        (s: { studentId: number }) => s.studentId
      ),
      [student2!.id]
    );

    assert.equal(
      (await doc.patch(
        `/api/admin/users/${student2!.id}/teacher`,
        { teacherId: teacher!.id }
      )).status,
      403
    );

    assert.equal(
      (await doc.post(
        '/api/admin/labs/reset',
        { confirm: true }
      )).status,
      403
    );
  });
});

describe('Catálogo y contenido (RF-03, RF-08)', () => {
  test('CP-11 el catálogo lista los tres módulos con su referencia OWASP', async () => {
    const c = await srv.createUser('cat@fidelitas.ac.cr', 'estudiante');
    const r = await c.get('/api/modules');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.modules.map((m: { key: string }) => m.key), ['sqli', 'xss', 'access']);
    assert.ok(r.body.modules.every((m: { owasp: { id: string } }) => /^A0\d:2025$/.test(m.owasp.id)));
  });

  test('CP-12 cada módulo incluye descripción, impacto, prevención y código vulnerable vs seguro', async () => {
    const c = await srv.createUser('teo@fidelitas.ac.cr', 'estudiante');
    for (const key of ['sqli', 'xss', 'access']) {
      const { body } = await c.get(`/api/modules/${key}`);
      assert.ok(body.module.theory.description.length > 50);
      assert.ok(body.module.theory.impact.length >= 3);
      assert.ok(body.module.theory.prevention.length >= 3);
      assert.equal(body.module.run, undefined, 'no expone funciones internas');
    }
    assert.equal((await c.get('/api/modules/inexistente')).status, 404);
  });

  test('CP-13 módulo deshabilitado: 503 sin afectar a los demás (CU-03 flujo alterno)', async () => {
    const admin = await srv.createUser('adm13@fidelitas.ac.cr', 'administrador');
    const est = await srv.createUser('est13@fidelitas.ac.cr', 'estudiante');
    assert.equal((await admin.patch('/api/admin/modules/xss', { enabled: false })).status, 200);
    assert.equal((await est.get('/api/modules/xss')).status, 503);
    assert.equal((await est.post('/api/labs/xss/run', { mode: 'vulnerable', input: 'hola' })).status, 503);
    assert.equal((await est.post('/api/labs/sqli/run', { mode: 'secure', input: 'mouse' })).status, 200);
    await admin.patch('/api/admin/modules/xss', { enabled: true });
  });
});

describe('Simulaciones a través de la API (RF-04 a RF-07)', () => {
  test('CP-14 SQLi: el modo vulnerable filtra datos; el seguro no', async () => {
    const c = await srv.createUser('sqli@fidelitas.ac.cr', 'estudiante');
    const v = await c.post('/api/labs/sqli/run', { mode: 'vulnerable', input: "' UNION SELECT id, username, password, role FROM lab_users --" });
    assert.equal(v.body.result.exploited, true);
    const s = await c.post('/api/labs/sqli/run', { mode: 'secure', input: "' UNION SELECT id, username, password, role FROM lab_users --" });
    assert.equal(s.body.result.exploited, false);
  });

  test('CP-15 XSS: escenarios independientes, sandbox y codificación segura', async () => {

    const c = await srv.createUser(
      'xss@fidelitas.ac.cr',
      'estudiante'
    );

    const input = '<script>alert(1)</script>';

    // Ejecutar únicamente el modo vulnerable.
    await c.post('/api/labs/xss/run', {
      mode: 'vulnerable',
      input,
    });

    const vuln = await c.get(
      '/api/labs/xss/page?mode=vulnerable'
    );

    assert.equal(vuln.status, 200);

    assert.match(
      vuln.headers.get('content-security-policy')!,
      /^sandbox allow-scripts allow-modals;/
    );

    assert.match(
      vuln.headers.get('content-security-policy')!,
      /default-src 'none'/
    );

    assert.ok(vuln.text.includes(input));

    // El escenario seguro no debe contener el comentario.
    const safeBefore = await c.get(
      '/api/labs/xss/page?mode=secure'
    );

    assert.equal(safeBefore.status, 200);
    assert.ok(!safeBefore.text.includes('alert(1)'));

    // Ejecutar independientemente el modo seguro.
    await c.post('/api/labs/xss/run', {
      mode: 'secure',
      input,
    });

    const safe = await c.get(
      '/api/labs/xss/page?mode=secure'
    );

    assert.match(
      safe.headers.get('content-security-policy')!,
      /^sandbox;/
    );

    assert.ok(!safe.text.includes(input));
    assert.ok(safe.text.includes('&#60;script&#62;'));

    // La comparación debe publicar una vez en cada escenario.
    const comparison = await c.post('/api/labs/xss/compare', {
      input: 'Comentario comparativo',
    });

    assert.equal(comparison.status, 200);

    for (const mode of ['vulnerable', 'secure']) {

      const page = await c.get(
        `/api/labs/xss/page?mode=${mode}`
      );

      assert.equal(page.status, 200);

      const occurrences =
        page.text.match(/Comentario comparativo/g) ?? [];

      assert.equal(occurrences.length, 1);
    }
  });

  test('CP-16 control de acceso: 200 indebido en modo vulnerable, 403 en modo seguro', async () => {
    const c = await srv.createUser('idor@fidelitas.ac.cr', 'estudiante');
    const v = await c.post('/api/labs/access/run', { mode: 'vulnerable', input: '6' });
    assert.equal(v.body.result.httpStatus, 200);
    assert.equal(v.body.result.exploited, true);
    const s = await c.post('/api/labs/access/run', { mode: 'secure', input: '6' });
    assert.equal(s.body.result.httpStatus, 403);
  });

  test('CP-17 comparar ejecuta ambos modos con la misma entrada (RF-07)', async () => {
    const c = await srv.createUser('cmp@fidelitas.ac.cr', 'estudiante');
    const r = await c.post('/api/labs/sqli/compare', { input: "' OR 1=1 --" });
    assert.equal(r.status, 200);
    assert.equal(r.body.vulnerable.exploited, true);
    assert.equal(r.body.secure.exploited, false);
  });

  test('CP-18 entradas inválidas en la API de laboratorios devuelven 400', async () => {
    const c = await srv.createUser('val@fidelitas.ac.cr', 'estudiante');
    assert.equal((await c.post('/api/labs/sqli/run', { mode: 'root', input: 'x' })).status, 400);
    assert.equal((await c.post('/api/labs/sqli/run', { mode: 'secure' })).status, 400);
    assert.equal((await c.post('/api/labs/nada/run', { mode: 'secure', input: 'x' })).status, 404);
  });
});

describe('Aislamiento y resiliencia (RNF-01, RNF-03, RNF-09)', () => {
  test('CP-19 el ataque de un usuario no es visible para otro usuario', async () => {
    const a = await srv.createUser('iso-a@fidelitas.ac.cr', 'estudiante');
    const b = await srv.createUser('iso-b@fidelitas.ac.cr', 'estudiante');
    await a.post('/api/labs/xss/run', { mode: 'vulnerable', input: '<script>robo()</script>' });
    const pageB = await b.get('/api/labs/xss/page?mode=vulnerable');
    assert.ok(!pageB.text.includes('robo()'));
  });

  test('CP-20 la inyección SQL no alcanza el núcleo: cuentas intactas tras los ataques', async () => {
    const c = await srv.createUser('core@fidelitas.ac.cr', 'estudiante');
    const before = (await srv.repo.listUsers()).length;
    for (const p of ["'; DROP TABLE users; --", "' UNION SELECT 1, email, password_hash, role FROM users --", "' OR 1=1 --"]) {
      const r = await c.post('/api/labs/sqli/run', { mode: 'vulnerable', input: p });
      assert.ok(!JSON.stringify(r.body).includes('scrypt$'), 'nunca aparecen hashes reales');
    }
    assert.equal((await srv.repo.listUsers()).length, before);
    assert.equal((await c.get('/api/auth/me')).status, 200);
  });

  test('CP-21 un fallo dentro de un laboratorio no interrumpe la API ni los otros módulos', async () => {
    const broken: LabDefinition = {
      key: 'roto', title: 'Laboratorio defectuoso', owasp: { id: 'A10:2025', name: 'x', url: 'https://owasp.org' }, summary: 's',
      theory: { description: 'd', impact: [], prevention: [] }, code: { language: 'js', vulnerable: '', secure: '' },
      input: { label: 'l', placeholder: 'p', samples: [] },
      createState: () => ({}),
      run: () => {
        throw new Error('fallo simulado');
      },
    };
    const { sqliLab } = await import('../../src/labs/sqli.lab.js');
    const s2 = await startServer({ labs: [sqliLab, broken] });
    try {
      const c = await s2.createUser('r@fidelitas.ac.cr', 'estudiante');
      const r = await c.post('/api/labs/roto/run', { mode: 'vulnerable', input: 'x' });
      assert.equal(r.status, 200);
      assert.equal(r.body.result.httpStatus, 500);
      assert.equal((await c.post('/api/labs/sqli/run', { mode: 'secure', input: 'mouse' })).status, 200);
      assert.equal((await c.get('/api/auth/me')).status, 200);
      assert.equal(r.body.result.countsForProgress, false);
      assert.equal(r.body.progress, null);
    } finally {
      await s2.close();
    }
  });
});

describe('Progreso y restablecimiento (RF-09 a RF-11, RN-06)', () => {
  test('CP-22 el módulo se completa solo tras vulnerable + seguro + comparación + teoría', async () => {
    const c = await srv.createUser('prog@fidelitas.ac.cr', 'estudiante');
    await c.post('/api/labs/access/run', { mode: 'vulnerable', input: '4' });
    await c.post('/api/labs/access/run', { mode: 'secure', input: '4' });
    let p = await c.get('/api/progress');
    assert.equal(p.body.completed, 0);
    await c.post('/api/labs/access/compare', { input: '4' });
    p = await c.get('/api/progress');
    assert.equal(p.body.completed, 0, 'falta la teoría');
    await c.post('/api/modules/access/theory-viewed');
    p = await c.get('/api/progress');
    assert.equal(p.body.completed, 1);
    assert.equal(p.body.total, 3);
  });

  test('CP-23 el progreso es individual: otro usuario no ve ni altera el ajeno', async () => {
    const otro = await srv.createUser('otro23@fidelitas.ac.cr', 'estudiante');
    const p = await otro.get('/api/progress?userId=1');
    assert.equal(p.body.completed, 0);
    assert.ok(p.body.progress.every((r: { userId: number }) => r.userId !== 1));
  });

  test('CP-24 el restablecimiento exige confirmación, restaura datos de prueba y conserva cuentas y progreso', async () => {
    const admin = await srv.createUser('adm24@fidelitas.ac.cr', 'administrador');
    const est = await srv.createUser('est24@fidelitas.ac.cr', 'estudiante');
    await est.post('/api/labs/xss/run', { mode: 'vulnerable', input: '<b>marca-24</b>' });
    await est.post('/api/modules/xss/theory-viewed');
    const usersBefore = (await srv.repo.listUsers()).length;
    assert.equal((await admin.post('/api/admin/labs/reset', {})).status, 400, 'sin confirmación');
    const r = await admin.post('/api/admin/labs/reset', { confirm: true });
    assert.equal(r.status, 200);
    assert.ok(r.body.resetSandboxes > 0);
    assert.equal(r.body.usersPreserved, true);
    assert.equal((await srv.repo.listUsers()).length, usersBefore);
    const page = await est.get('/api/labs/xss/page?mode=vulnerable');
    assert.ok(!page.text.includes('marca-24'), 'el escenario volvió a su estado inicial');
    const prog = await est.get('/api/progress');
    assert.ok(prog.body.progress.some((p: { theoryViewedAt: string | null }) => p.theoryViewedAt), 'progreso conservado');
    assert.ok((await srv.repo.listAudit(50)).some((a) => a.action === 'admin.labs.reset'));
  });

  test('CP-29 las simulaciones inválidas no acreditan progreso', async () => {

    const c = await srv.createUser(
      'prog29@fidelitas.ac.cr',
      'estudiante'
    );

    const r = await c.post('/api/labs/xss/compare', {
      input: ''
    });

    assert.equal(r.status, 200);

    assert.equal(
      r.body.vulnerable.countsForProgress,
      false
    );

    assert.equal(
      r.body.secure.countsForProgress,
      false
    );

    assert.equal(r.body.progress, null);

    await c.post('/api/modules/xss/theory-viewed');

    const p = await c.get('/api/progress');

    assert.equal(p.body.completed, 0);

    const progress = p.body.progress.find(
      (p: { moduleKey: string }) => p.moduleKey === 'xss'
    );

    assert.equal(progress.vulnerableRunAt, null);
    assert.equal(progress.secureRunAt, null);
    assert.equal(progress.comparedAt, null);
    assert.equal(progress.completedAt, null);

  });

  test('CP-30 un ataque neutralizado acredita progreso', async () => {

    const c = await srv.createUser(
      'prog30@fidelitas.ac.cr',
      'estudiante'
    );

    const r = await c.post('/api/labs/access/compare', {
      input: '4'
    });

    assert.equal(r.status, 200);

    assert.equal(r.body.vulnerable.countsForProgress, true);
    assert.equal(r.body.secure.countsForProgress, true);
    assert.equal(r.body.secure.httpStatus, 403);

    assert.ok(r.body.progress.vulnerableRunAt);
    assert.ok(r.body.progress.secureRunAt);
    assert.ok(r.body.progress.comparedAt);

    assert.equal(r.body.progress.completedAt, null);

    await c.post('/api/modules/access/theory-viewed');

    const p = await c.get('/api/progress');

    assert.equal(p.body.completed, 1);

  });

  test('CP-31 una comparación incompleta no acredita ambos escenarios', async () => {

    const c = await srv.createUser(
      'prog31@fidelitas.ac.cr',
      'estudiante'
    );

    const r = await c.post('/api/labs/xss/compare', {
      input: 'a'.repeat(281)
    });

    assert.equal(r.body.vulnerable.countsForProgress, true);
    assert.equal(r.body.secure.countsForProgress, false);

    assert.ok(r.body.progress.vulnerableRunAt);
    assert.equal(r.body.progress.secureRunAt, null);
    assert.equal(r.body.progress.comparedAt, null);
    assert.equal(r.body.progress.completedAt, null);

  });

});

describe('Configuración segura (A02:2025)', () => {
  test('CP-25 encabezados de seguridad presentes y sin X-Powered-By', async () => {
    const r = await srv.client().get('/api/health');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-security-policy')!, /default-src 'self'/);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.equal(r.headers.get('x-powered-by'), null);
  });

  test('CP-26 errores genéricos: JSON malformado, cuerpo excesivo y rutas inexistentes', async () => {
    const c = srv.client();
    const bad = await c.request('POST', '/api/auth/login', '{"email": ', {});
    assert.equal(bad.status, 400);
    assert.ok(!bad.text.includes('at '), 'sin trazas de pila');
    const big = await c.post('/api/auth/register', { email: 'a@b.cr', displayName: 'x', password: 'x'.repeat(20000) });
    assert.equal(big.status, 413);
    assert.equal((await c.get('/api/no-existe')).status, 404);
  });

  test('CP-27 peticiones que modifican estado desde otro origen son rechazadas (CSRF)', async () => {
    const c = await srv.createUser('csrf@fidelitas.ac.cr', 'estudiante');
    const r = await c.post('/api/labs/sqli/run', { mode: 'secure', input: 'x' }, { Origin: 'https://sitio-malicioso.example' });
    assert.equal(r.status, 403);
  });
});

describe('Extensibilidad (RNF-10)', () => {
  test('CP-28 un módulo nuevo se agrega sin modificar los existentes', async () => {
    const { defaultLabs } = await import('../../src/labs/index.js');
    const demo: LabDefinition<{ n: number }> = {
      key: 'demo', title: 'Módulo de prueba', owasp: { id: 'A07:2025', name: 'Authentication Failures', url: 'https://owasp.org/Top10/2025/' },
      summary: 'Módulo agregado para verificar RNF-10', theory: { description: 'd', impact: ['i'], prevention: ['p'] },
      code: { language: 'js', vulnerable: '❌', secure: '✅' }, input: { label: 'x', placeholder: 'x', samples: [] },
      createState: () => ({ n: 0 }),
      run: (s, mode, input) => ({ mode, exploited: mode === 'vulnerable', blocked: mode === 'secure', summary: `${input}:${++s.n}`, countsForProgress: true }),
    };
    const s2 = await startServer({ labs: [...defaultLabs, demo] });
    try {
      const c = await s2.createUser('ext@fidelitas.ac.cr', 'estudiante');
      const keys = (await c.get('/api/modules')).body.modules.map((m: { key: string }) => m.key);
      assert.deepEqual(keys, ['sqli', 'xss', 'access', 'demo']);
      const r = await c.post('/api/labs/demo/compare', { input: 'ok' });
      assert.equal(r.body.vulnerable.exploited, true);
      assert.equal(r.body.secure.exploited, false);
      assert.equal((await c.post('/api/labs/sqli/run', { mode: 'secure', input: 'mouse' })).body.result.rows.length, 1);
    } finally {
      await s2.close();
    }
  });
});

describe('Limitación de solicitudes', () => {

  test('CP-32 las cookies falsas y las IP declaradas por el cliente no evaden el límite', async () => {

    const c = srv.client();

    for (let i = 0; i < 300; i++) {

      c.cookie = `sl_session=falsa-${i}`;

      const r = await c.request(
        'GET',
        '/api/auth/me',
        undefined,
        {
          'X-Forwarded-For': `192.0.2.${(i % 254) + 1}`
        }
      );

      assert.equal(r.status, 401);
    }

    c.cookie = '';

    const r = await c.get('/api/auth/me');

    assert.equal(r.status, 429);
    assert.equal(r.body.code, 'rate_limited');
    assert.ok(Number(r.headers.get('retry-after')) > 0);

  });


  test('CP-33 el límite pertenece al usuario y no al token de sesión', async () => {

    const email = 'limit33@fidelitas.ac.cr';

    const a = await srv.createUser(
      email,
      'estudiante'
    );

    const b = await srv.createUser(
      'limit34@fidelitas.ac.cr',
      'estudiante'
    );

    const user = await srv.repo.findUserByEmail(email);

    assert.ok(user);

    // Segundo token legítimo de la misma cuenta.
    const secondToken = createSessionToken(
      {
        sub: user.id,
        role: user.role
      },
      srv.ctx.config.sessionSecret,
      srv.ctx.config.sessionTtlMinutes + 1
    );

    const secondSession = srv.client();

    assert.equal(
      (await secondSession.login(email)).status,
      200
    );

    assert.notEqual(
      a.cookie,
      secondSession.cookie
    );
    for (let i = 0; i < 300; i++) {

      const r = await a.get('/api/auth/me');

      assert.equal(r.status, 200);

    }

    // La primera sesión agotó el límite.
    assert.equal(
      (await a.get('/api/auth/me')).status,
      429
    );

    // Otro token de la misma cuenta comparte el límite.
    assert.equal(
      (await secondSession.get('/api/auth/me')).status,
      429
    );

    // Otro usuario conserva su propio límite.
    assert.equal(
      (await b.get('/api/auth/me')).status,
      200
    );

  });


  test('CP-34 el inicio de sesión tiene un límite general por IP', async () => {

    const c = srv.client();

    for (let i = 0; i < 100; i++) {

      const r = await c.post('/api/auth/login', {
        email: `intento${i}@fidelitas.ac.cr`
      });

      // Solicitud incompleta: no contiene contraseña.
      assert.equal(r.status, 400);

    }

    const r = await c.post('/api/auth/login', {
      email: 'otro@fidelitas.ac.cr',
      password: 'Clave-incorrecta-2026'
    });

    assert.equal(r.status, 429);
    assert.equal(r.body.code, 'rate_limited');

  });


  test('CP-35 el correo se normaliza antes de contabilizar los intentos', async () => {

    const c = srv.client();

    const emails = [
      'victima@fidelitas.ac.cr',
      'VICTIMA@fidelitas.ac.cr',
      ' victima@fidelitas.ac.cr',
      'victima@fidelitas.ac.cr ',
      ' Victima@Fidelitas.ac.cr '
    ];

    for (const email of emails) {

      const r = await c.login(
        email,
        'Clave-incorrecta-2026'
      );

      assert.equal(r.status, 401);

    }

    const r = await c.login(
      'victima@fidelitas.ac.cr',
      'Clave-incorrecta-2026'
    );

    assert.equal(r.status, 429);

  });

});

describe('Revocación de sesiones', () => {

  test('CP-36 un token revocado no puede reutilizarse', async () => {

    const c = await srv.createUser(
      'logout36@fidelitas.ac.cr',
      'estudiante'
    );

    const oldCookie = c.cookie;

    assert.ok(oldCookie);

    assert.equal(
      (await c.get('/api/auth/me')).status,
      200
    );

    const logout = await c.post('/api/auth/logout');

    assert.equal(logout.status, 204);

    assert.match(
      logout.headers.get('set-cookie') ?? '',
      /Max-Age=0/
    );

    assert.equal(c.cookie, '');

    // Intentar reutilizar la cookie anterior.
    c.cookie = oldCookie;

    assert.equal(
      (await c.get('/api/auth/me')).status,
      401
    );

    assert.equal(
      (await c.get('/api/modules')).status,
      401
    );

    assert.equal(
      (await c.get('/api/progress')).status,
      401
    );

    const audit = await srv.repo.listAudit(20);

    assert.ok(
      audit.some((a) => a.action === 'auth.logout')
    );
  });


  test('CP-37 cerrar una sesión no invalida las demás', async () => {

    const email = 'logout37@fidelitas.ac.cr';

    const a = await srv.createUser(
      email,
      'estudiante'
    );

    const b = srv.client();

    assert.equal(
      (await b.login(email)).status,
      200
    );

    assert.notEqual(a.cookie, b.cookie);

    const oldCookie = a.cookie;

    assert.equal(
      (await a.post('/api/auth/logout')).status,
      204
    );

    a.cookie = oldCookie;

    assert.equal(
      (await a.get('/api/auth/me')).status,
      401
    );

    // La segunda sesión permanece activa.
    assert.equal(
      (await b.get('/api/auth/me')).status,
      200
    );
  });


  test('CP-38 un token firmado sin sesión registrada es rechazado', async () => {

    const email = 'logout38@fidelitas.ac.cr';

    await srv.createUser(email, 'estudiante');

    const user = await srv.repo.findUserByEmail(email);

    assert.ok(user);

    const token = createSessionToken(
      {
        sub: user.id,
        role: user.role,
      },
      srv.ctx.config.sessionSecret,
      srv.ctx.config.sessionTtlMinutes
    );

    const c = srv.client();

    c.cookie = `sl_session=${token}`;

    assert.equal(
      (await c.get('/api/auth/me')).status,
      401
    );
  });


  test('CP-39 permite cerrar sesión después de alcanzar el límite de solicitudes', async () => {

    const c = await srv.createUser(
      'logout39@fidelitas.ac.cr',
      'estudiante'
    );

    for (let i = 0; i < 300; i++) {

      assert.equal(
        (await c.get('/api/auth/me')).status,
        200
      );
    }

    assert.equal(
      (await c.get('/api/auth/me')).status,
      429
    );

    // El cierre de sesión utiliza un contador independiente.
    assert.equal(
      (await c.post('/api/auth/logout')).status,
      204
    );

    // Repetir el cierre sin una sesión activa es válido.
    assert.equal(
      (await c.post('/api/auth/logout')).status,
      204
    );
  });

});
