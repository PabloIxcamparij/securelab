// Almacenamiento de contraseñas (RNF-02, CU-01).
// Se usa scrypt, función de derivación de claves con costo de memoria recomendada por la
// OWASP Password Storage Cheat Sheet. Parámetros: N=2^15, r=8, p=3 (aprox. 32 MiB por cálculo).
// Formato almacenado: scrypt$N$r$p$salt(base64url)$hash(base64url)
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const KEYLEN = 32;
const R = 8;
const P = 3;

function scrypt(password: string, salt: Buffer, opts: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password.normalize('NFKC'), salt, KEYLEN, opts, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string, N = 2 ** 15): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, { N, r: R, p: P, maxmem: 256 * N * R + 1024 * 1024 });
  return ['scrypt', N, R, P, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const N = Number(n);
  const expected = Buffer.from(hashB64, 'base64url');
  const key = await scrypt(password, Buffer.from(saltB64, 'base64url'), {
    N,
    r: Number(r),
    p: Number(p),
    maxmem: 256 * N * Number(r) + 1024 * 1024,
  });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** Hash ficticio usado cuando el correo no existe, para que el tiempo de respuesta no revele cuentas. */
let dummyHash: string | null = null;
export async function getDummyHash(N: number): Promise<string> {
  dummyHash ??= await hashPassword(randomBytes(12).toString('hex'), N);
  return dummyHash;
}
