import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { accessLab } from '../../src/labs/access.lab.js';
import { SandboxManager } from '../../src/labs/sandboxes.js';
import { sqliLab } from '../../src/labs/sqli.lab.js';
import { escapeHtml, renderPage, xssLab } from '../../src/labs/xss.lab.js';

const TAUTOLOGY = "' OR 1=1 --";
const UNION = "' UNION SELECT id, username, password, role FROM lab_users --";

describe('Laboratorio de inyección SQL (RF-04, CU-04)', () => {
  test('búsqueda legítima devuelve el mismo resultado en ambos modos', () => {
    const s = sqliLab.createState();
    const v = sqliLab.run(s, 'vulnerable', 'mouse');
    const q = sqliLab.run(s, 'secure', 'mouse');
    assert.deepEqual(v.rows, q.rows);
    assert.equal(v.rows?.length, 1);
    assert.equal(v.exploited, false);
  });

  test('tautología: el modo vulnerable expone productos ocultos; el seguro no', () => {
    const s = sqliLab.createState();
    const v = sqliLab.run(s, 'vulnerable', TAUTOLOGY);
    assert.equal(v.exploited, true);
    assert.equal(v.rows?.length, 6);
    assert.ok(v.rows?.some((r) => String(r.name).includes('Prototipo interno')));
    const q = sqliLab.run(s, 'secure', TAUTOLOGY);
    assert.equal(q.exploited, false);
    assert.equal(q.rows?.length, 0);
  });

  test('UNION: el modo vulnerable filtra credenciales ficticias; el seguro las trata como texto', () => {
    const s = sqliLab.createState();
    const v = sqliLab.run(s, 'vulnerable', UNION);
    assert.equal(v.exploited, true);
    assert.ok(v.rows?.some((r) => r.name === 'admin.ficticio'));
    const q = sqliLab.run(s, 'secure', UNION);
    assert.equal(q.exploited, false);
    assert.ok(!JSON.stringify(q.rows).includes('Ficticio#'));
  });

  test('error de sintaxis: solo el modo vulnerable revela el error interno', () => {
    const s = sqliLab.createState();
    const v = sqliLab.run(s, 'vulnerable', "'");
    assert.equal(v.httpStatus, 500);
    assert.ok(v.error);
    const q = sqliLab.run(s, 'secure', "'");
    assert.equal(q.httpStatus, 200);
    assert.equal(q.error, undefined);
  });

  test('modo seguro valida longitud y escapa comodines LIKE', () => {
    const s = sqliLab.createState();
    assert.equal(sqliLab.run(s, 'secure', 'x'.repeat(61)).httpStatus, 400);
    assert.equal(sqliLab.run(s, 'secure', '%').rows?.length, 0, '% se busca de forma literal');
  });

  test('la base del laboratorio es de solo lectura: consultas apiladas no destruyen datos', () => {
    const s = sqliLab.createState();
    sqliLab.run(s, 'vulnerable', "'; DROP TABLE products; --");
    assert.equal(sqliLab.run(s, 'secure', '').rows?.length, 4);
  });
});

describe('Laboratorio XSS (RF-05, CU-05)', () => {
  const payloads = [
    "<script>alert('XSS')</script>",
    '<img src="x" onerror="alert(1)">',
    '<svg onload=alert(1)>',
    '<a href="javascript:alert(1)">clic</a>',
    '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  ];

  test('los cinco vectores se emiten como HTML activo en modo vulnerable', () => {
    for (const p of payloads) {
      const r = xssLab.run(xssLab.createState(), 'vulnerable', p);
      assert.equal(r.exploited, true, p);
    }
  });

  test('en modo seguro ningún vector produce HTML activo', () => {
    for (const p of payloads) {
      const r = xssLab.run(xssLab.createState(), 'secure', p);
      assert.equal(r.exploited, false, p);
      assert.equal(r.blocked, true, p);
      assert.ok(!r.html?.includes('<script'), p);
      assert.ok(!/<[a-z]/i.test(r.html!.replace(/<\/?(li|b)>/g, '')), `sin etiquetas del usuario: ${p}`);
    }
  });

  test('escapeHtml codifica los caracteres peligrosos', () => {
    assert.equal(escapeHtml(`<a href="x" onclick='y'>&`), '&#60;a href&#61;&#34;x&#34; onclick&#61;&#39;y&#39;&#62;&#38;');
  });

  test('los escenarios XSS mantienen comentarios independientes', () => {
    const s = xssLab.createState();

    const input = '<script>alert(1)</script>';

    // Publicar exclusivamente en el modo vulnerable.
    xssLab.run(s, 'vulnerable', input);

    assert.equal(s.vulnerable.comments.length, 3);
    assert.equal(s.secure.comments.length, 2);

    assert.ok(
      renderPage(s, 'vulnerable').includes(input)
    );

    assert.ok(
      !renderPage(s, 'secure').includes('alert(1)')
    );

    // Publicar la misma entrada en el modo seguro.
    xssLab.run(s, 'secure', input);

    assert.equal(s.vulnerable.comments.length, 3);
    assert.equal(s.secure.comments.length, 3);

    assert.ok(
      !renderPage(s, 'secure').includes(input)
    );

    assert.ok(
      renderPage(s, 'secure').includes('&#60;script&#62;')
    );

    // Publicar un comentario exclusivo del modo seguro.
    xssLab.run(s, 'secure', 'Comentario exclusivo seguro');

    assert.ok(
      !renderPage(s, 'vulnerable').includes(
        'Comentario exclusivo seguro'
      )
    );
  });

  test('valida entradas vacías y longitud máxima', () => {
    const s = xssLab.createState();
    assert.equal(xssLab.run(s, 'secure', '   ').httpStatus, 400);
    assert.equal(xssLab.run(s, 'secure', 'a'.repeat(281)).httpStatus, 400);
  });
});

describe('Laboratorio de control de acceso (RF-06, CU-06)', () => {
  test('recurso propio: 200 en ambos modos', () => {
    const s = accessLab.createState();
    for (const mode of ['vulnerable', 'secure'] as const) {
      const r = accessLab.run(s, mode, '1');
      assert.equal(r.httpStatus, 200);
      assert.equal(r.exploited, false);
    }
  });

  test('IDOR: el modo vulnerable entrega facturas ajenas; el seguro responde 403', () => {
    const s = accessLab.createState();
    for (const id of ['4', '5', '6']) {
      const v = accessLab.run(s, 'vulnerable', id);
      assert.equal(v.httpStatus, 200);
      assert.equal(v.exploited, true);
      const q = accessLab.run(s, 'secure', id);
      assert.equal(q.httpStatus, 403);
      assert.equal(q.blocked, true);
      assert.deepEqual(q.data, { error: 'Acceso denegado' });
    }
  });

  test('id inexistente: 404; id no numérico: 400', () => {
    const s = accessLab.createState();
    assert.equal(accessLab.run(s, 'secure', '99').httpStatus, 404);
    assert.equal(accessLab.run(s, 'vulnerable', '1 OR 1=1').httpStatus, 400);
  });
});

describe('Aislamiento de entornos (RNF-01, RN-04)', () => {
  test('cada usuario tiene su propio estado y el restablecimiento respeta el alcance', () => {
    const m = new SandboxManager();

    const a = m.get(1, xssLab);
    const b = m.get(2, xssLab);

    xssLab.run(a, 'vulnerable', '<script>alert(1)</script>');
    xssLab.run(a, 'secure', 'Comentario seguro');

    assert.equal(a.vulnerable.comments.length, 3);
    assert.equal(a.secure.comments.length, 3);

    assert.equal(b.vulnerable.comments.length, 2);
    assert.equal(b.secure.comments.length, 2);

    m.get(1, sqliLab);

    assert.equal(
      m.reset({ userId: 1, labKey: 'xss' }),
      1
    );

    const restored = m.get(1, xssLab);

    assert.equal(restored.vulnerable.comments.length, 2);
    assert.equal(restored.secure.comments.length, 2);

    assert.equal(m.get(2, xssLab).vulnerable.comments.length, 2);
    assert.equal(m.get(2, xssLab).secure.comments.length, 2);

    assert.equal(m.reset(), 3);
    assert.equal(m.size(), 0);
  });

  test('limita la cantidad de entornos en memoria', () => {
    const m = new SandboxManager({ maxEntries: 5 });
    for (let i = 0; i < 20; i++) m.get(i, accessLab);
    assert.ok(m.size() <= 5);
  });
});
