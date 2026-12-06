// Validación de entradas en el servidor (OWASP ASVS 5.0, V1/V2). Se usan listas de
// permitidos y límites de longitud; nunca se confía en la validación del frontend.
import { HttpError } from './domain.js';

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

export function asObject(body: unknown): Record<string, unknown> {
  if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>;
  return {};
}

export function requireString(
  obj: Record<string, unknown>,
  field: string,
  opts: { min?: number; max: number; label?: string; trim?: boolean },
): string {
  const label = opts.label ?? field;
  const raw = obj[field];
  if (typeof raw !== 'string') throw new HttpError(400, `El campo "${label}" es obligatorio.`, 'validation');
  const value = opts.trim === false ? raw : raw.trim();
  if (value.length < (opts.min ?? 1)) throw new HttpError(400, `El campo "${label}" debe tener al menos ${opts.min ?? 1} caracteres.`, 'validation');
  if (value.length > opts.max) throw new HttpError(400, `El campo "${label}" admite como máximo ${opts.max} caracteres.`, 'validation');
  return value;
}

export function validateEmail(obj: Record<string, unknown>): string {
  const email = requireString(obj, 'email', { max: 254, label: 'correo' }).toLowerCase();
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'El correo no tiene un formato válido.', 'validation');
  return email;
}

/** Política alineada con ASVS 5.0: longitud mínima, sin reglas de composición, sin truncar. */
export function validateNewPassword(obj: Record<string, unknown>, email: string): string {
  const pwd = requireString(obj, 'password', { min: 10, max: 128, label: 'contraseña', trim: false });
  const lower = pwd.toLowerCase();
  const local = email.split('@')[0];
  if (lower === email || (local.length >= 4 && lower.includes(local)) || COMMON_PASSWORDS.has(lower)) {
    throw new HttpError(400, 'La contraseña es demasiado predecible. Elija otra.', 'validation');
  }
  return pwd;
}

export function validateDisplayName(obj: Record<string, unknown>): string {
  const name = requireString(obj, 'displayName', { min: 2, max: 60, label: 'nombre' });
  if (!/^[\p{L}\p{M}\s'.-]+$/u.test(name)) throw new HttpError(400, 'El nombre solo admite letras, espacios y . \' -', 'validation');
  return name;
}

export function validateMode(value: unknown): 'vulnerable' | 'secure' {
  if (value === 'vulnerable' || value === 'secure') return value;
  throw new HttpError(400, 'El modo debe ser "vulnerable" o "secure".', 'validation');
}

const COMMON_PASSWORDS = new Set([
  '1234567890', '12345678910', 'qwertyuiop', 'password123', 'contraseña', 'contrasena123',
  'administrador', 'adminadmin', 'passw0rd123', 'iloveyou123', '0987654321', 'qwerty12345',
]);
