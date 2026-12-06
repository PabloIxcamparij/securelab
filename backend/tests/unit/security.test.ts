import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { HttpError } from '../../src/domain.js';
import { hashPassword, verifyPassword } from '../../src/security/password.js';
import { createSessionToken, parseCookies, sessionCookie, verifySessionToken } from '../../src/security/session.js';
import { validateDisplayName, validateEmail, validateMode, validateNewPassword } from '../../src/validation.js';

const SECRET = 'k'.repeat(48);

describe('Almacenamiento de contraseñas (RNF-02)', () => {
  test('el hash usa scrypt, no contiene la contraseña y se verifica', async () => {
    const hash = await hashPassword('Clave-Muy-Segura-1', 2 ** 12);
    assert.match(hash, /^scrypt\$4096\$8\$3\$[\w-]+\$[\w-]+$/);
    assert.ok(!hash.includes('Clave-Muy-Segura-1'));
    assert.equal(await verifyPassword('Clave-Muy-Segura-1', hash), true);
    assert.equal(await verifyPassword('clave-muy-segura-1', hash), false);
  });

  test('dos hashes de la misma contraseña son distintos (sal aleatoria)', async () => {
    const [a, b] = await Promise.all([hashPassword('Repetida-12345', 2 ** 12), hashPassword('Repetida-12345', 2 ** 12)]);
    assert.notEqual(a, b);
  });

  test('un hash con formato inválido nunca valida', async () => {
    assert.equal(await verifyPassword('x', 'md5$abc'), false);
    assert.equal(await verifyPassword('x', ''), false);
  });
});

describe('Sesiones firmadas', () => {
  test('token válido se verifica y conserva el usuario y rol', () => {
    const t = createSessionToken({ sub: 7, role: 'docente' }, SECRET, 10);
    const c = verifySessionToken(t, SECRET);
    assert.equal(c?.sub, 7);
    assert.equal(c?.role, 'docente');
  });

  test('token alterado (escalada de rol) es rechazado', () => {
    const t = createSessionToken({ sub: 7, role: 'estudiante' }, SECRET, 10);
    const [, sig] = t.split('.');
    const forged = Buffer.from(JSON.stringify({ sub: 7, role: 'administrador', exp: 9999999999 })).toString('base64url');
    assert.equal(verifySessionToken(`${forged}.${sig}`, SECRET), null);
    assert.equal(verifySessionToken(t, 'otro-secreto'.repeat(4)), null);
  });

  test('token expirado es rechazado', () => {
    const t = createSessionToken({ sub: 1, role: 'estudiante' }, SECRET, -1);
    assert.equal(verifySessionToken(t, SECRET), null);
  });

  test('la cookie es HttpOnly, SameSite=Strict y Secure en producción', () => {
    const c = sessionCookie('abc', 60, true);
    assert.match(c, /HttpOnly/);
    assert.match(c, /SameSite=Strict/);
    assert.match(c, /Secure/);
    assert.deepEqual(parseCookies('a=1; sl_session=xyz'), { a: '1', sl_session: 'xyz' });
  });
});

describe('Validación de entradas', () => {
  test('correo: acepta válidos y rechaza inválidos', () => {
    assert.equal(validateEmail({ email: '  Ana@Fidelitas.ac.cr ' }), 'ana@fidelitas.ac.cr');
    for (const bad of ['sin-arroba', 'a@b', '<script>@x.com', "x' OR 1=1@x.com", '']) {
      assert.throws(() => validateEmail({ email: bad }), HttpError, bad);
    }
  });

  test('contraseña: longitud 10–128 y no predecible', () => {
    assert.equal(validateNewPassword({ password: 'Una frase larga 2026' }, 'ana@x.com'), 'Una frase larga 2026');
    assert.throws(() => validateNewPassword({ password: 'corta' }, 'ana@x.com'), HttpError);
    assert.throws(() => validateNewPassword({ password: 'a'.repeat(129) }, 'ana@x.com'), HttpError);
    assert.throws(() => validateNewPassword({ password: 'anita-1234567' }, 'anita@x.com'), HttpError);
    assert.throws(() => validateNewPassword({ password: 'password123' }, 'z@x.com'), HttpError);
  });

  test('nombre: solo letras y signos permitidos', () => {
    assert.equal(validateDisplayName({ displayName: 'María José O\'Neil' }), "María José O'Neil");
    assert.throws(() => validateDisplayName({ displayName: '<img src=x>' }), HttpError);
  });

  test('modo: solo vulnerable o secure', () => {
    assert.equal(validateMode('secure'), 'secure');
    assert.throws(() => validateMode('admin'), HttpError);
  });
});
