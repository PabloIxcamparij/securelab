// Tokens de sesión firmados con HMAC-SHA256 y transportados en una cookie HttpOnly.
// Al no ser accesible desde JavaScript, un XSS no puede leer la sesión (defensa en profundidad).
import {
  createHmac,
  timingSafeEqual,
  randomUUID
} from 'node:crypto';

import { ROLES, type Role } from '../domain.js';

export interface SessionClaims {
  sid: string; // Identificador único de sesión.
  sub: number; // Identificador del usuario.
  role: Role;
  exp: number; // Vencimiento en segundos desde epoch.
}

export const SESSION_COOKIE = 'sl_session';

function sign(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

export function createSessionToken(
  claims: Omit<SessionClaims, 'exp' | 'sid'>,
  secret: string,
  ttlMinutes: number
): string {

  const payload: SessionClaims = {
    ...claims,
    sid: randomUUID(),
    exp: Math.floor(Date.now() / 1000) + ttlMinutes * 60,
  };

  const body = Buffer
    .from(JSON.stringify(payload))
    .toString('base64url');

  return `${body}.${sign(body, secret)}`;
}


export function verifySessionToken(
  token: string | undefined,
  secret: string
): SessionClaims | null {

  if (!token) return null;

  const parts = token.split('.');

  if (parts.length !== 2) return null;

  const [body, sig] = parts;

  if (!body || !sig) return null;

  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(sig);

  if (
    expected.length !== given.length ||
    !timingSafeEqual(expected, given)
  ) {
    return null;
  }

  try {

    const claims = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as SessionClaims;

    if (!claims || typeof claims !== 'object') return null;

    // Validar el identificador UUID de la sesión.
    if (
      typeof claims.sid !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(claims.sid)
    ) {
      return null;
    }

    // Validar el identificador del usuario.
    if (
      !Number.isSafeInteger(claims.sub) ||
      claims.sub <= 0
    ) {
      return null;
    }

    // Validar el rol.
    if (!ROLES.includes(claims.role)) {
      return null;
    }

    // Validar el vencimiento.
    if (
      !Number.isSafeInteger(claims.exp) ||
      claims.exp * 1000 <= Date.now()
    ) {
      return null;
    }

    return claims;

  } catch {
    return null;
  }
}
export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function sessionCookie(token: string, maxAgeSeconds: number, secure: boolean): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSeconds}`,
    secure ? 'Secure' : '',
  ]
    .filter(Boolean)
    .join('; ');
}

export function clearSessionCookie(secure: boolean): string {
  return sessionCookie('', 0, secure);
}
