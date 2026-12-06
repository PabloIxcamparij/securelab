// Registro, inicio y cierre de sesión (RF-01, RF-02, CU-01, CU-02).
import { Router } from 'express';
import { DuplicateError, HttpError } from '../domain.js';
import { getDummyHash, hashPassword, verifyPassword } from '../security/password.js';
import { rateLimit } from '../security/rateLimit.js';
import { asObject, requireString, validateDisplayName, validateEmail, validateNewPassword } from '../validation.js';
import type { AppContext } from '../app.js';
import {
  clearSessionCookie,
  createSessionToken,
  sessionCookie,
  parseCookies,
  SESSION_COOKIE,
  verifySessionToken,
} from '../security/session.js';


export function authRoutes(ctx: AppContext): Router {
  const { repo, config } = ctx;
  const router = Router();
  const secureCookie = config.env === 'production';

  // ============================================================
  // LIMITACIÓN DE SOLICITUDES
  // ============================================================

  // Límite general de inicio de sesión por dirección IP.
  // Impide evadir el límite individual cambiando de correo.
  // Permite el acceso de un grupo completo desde una red compartida.
  const loginIpLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    key: (req) => req.ip ?? 'unknown',
    message: 'Demasiados intentos de inicio de sesión desde esta red. Espere 15 minutos.',
  });

  // Límite individual por combinación de IP y correo electrónico.
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,

    key: (req) => {
      const rawEmail = asObject(req.body).email;

      const normalizedEmail =
        typeof rawEmail === 'string'
          ? rawEmail.trim().toLowerCase()
          : '';

      const email =
        normalizedEmail.length > 0 &&
          normalizedEmail.length <= 254
          ? normalizedEmail
          : 'invalid-email';

      return `${req.ip ?? 'unknown'}|${email}`;
    },

    message: 'Demasiados intentos de inicio de sesión. Espere 15 minutos.',
  });

  // Límite de registros por dirección IP.
  // Permite registrar un grupo completo desde la red universitaria.
  const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 100,
    key: (req) => req.ip ?? 'unknown',
    message: 'Demasiados registros desde esta red.',
  });

  // Registro centralizado de limitadores para su gestión y pruebas.
  ctx.limiters.push(
    loginIpLimiter,
    loginLimiter,
    registerLimiter
  );

  // ============================================================
  // REGISTRO DE USUARIOS
  // ============================================================

  router.post('/register', registerLimiter, async (req, res) => {
    const body = asObject(req.body);
    const email = validateEmail(body);
    const displayName = validateDisplayName(body);
    const password = validateNewPassword(body, email);
    const passwordHash = await hashPassword(password, config.scryptN);

    try {
      // El registro público siempre crea estudiantes.
      // Nadie puede autoasignarse otro rol.
      const user = await repo.createUser({
        email,
        displayName,
        passwordHash,
        role: 'estudiante',
        teacherId: null,
      });

      await repo.audit({
        userId: user.id,
        action: 'auth.register',
        ip: req.ip,
      });

      res.status(201).json({ user });

    } catch (err) {
      if (err instanceof DuplicateError) {
        throw new HttpError(
          409,
          'Ya existe una cuenta con ese correo.',
          'duplicate'
        );
      }

      throw err;
    }
  });

  // ============================================================
  // INICIO DE SESIÓN
  // ============================================================

  router.post(
    '/login',
    loginIpLimiter,
    loginLimiter,
    async (req, res) => {

      const body = asObject(req.body);

      const email = requireString(body, 'email', {
        max: 254,
        label: 'correo',
      }).trim().toLowerCase();

      const password = requireString(body, 'password', {
        max: 128,
        label: 'contraseña',
        trim: false,
      });

      const found = await repo.findUserByEmail(email);

      const ok = await verifyPassword(
        password,
        found?.passwordHash ??
        (await getDummyHash(config.scryptN))
      );

      if (!found || !ok) {

        await repo.audit({
          userId: found?.id ?? null,
          action: 'auth.login.failure',
          detail: { email },
          ip: req.ip,
        });

        throw new HttpError(
          401,
          'Correo o contraseña incorrectos.',
          'bad_credentials'
        );
      }

      // Generar un token con identificador único de sesión.
      const token = createSessionToken(
        {
          sub: found.id,
          role: found.role,
        },
        config.sessionSecret,
        config.sessionTtlMinutes
      );

      const claims = verifySessionToken(
        token,
        config.sessionSecret
      );

      if (!claims) {
        throw new HttpError(
          500,
          'No fue posible generar la sesión.',
          'session_error'
        );
      }

      // Registrar la sesión antes de entregar la cookie.
      await repo.createSession({
        id: claims.sid,
        userId: found.id,
        expiresAt: new Date(
          claims.exp * 1000
        ).toISOString(),
      });

      await repo.audit({
        userId: found.id,
        action: 'auth.login.success',
        ip: req.ip,
      });

      res.setHeader(
        'Set-Cookie',
        sessionCookie(
          token,
          config.sessionTtlMinutes * 60,
          secureCookie
        )
      );

      const { passwordHash: _omit, ...user } = found;

      res.json({ user });
    }
  );

  // ============================================================
  // CIERRE DE SESIÓN
  // ============================================================

  router.post('/logout', async (req, res) => {

    const token = parseCookies(
      req.headers.cookie
    )[SESSION_COOKIE];

    const claims = verifySessionToken(
      token,
      config.sessionSecret
    );

    if (claims) {

      // Revocar exclusivamente la sesión actual.
      const revoked = await repo.revokeSession(
        claims.sid,
        claims.sub
      );

      if (revoked) {

        await repo.audit({
          userId: claims.sub,
          action: 'auth.logout',
          ip: req.ip,
        });

      }
    }

    // Eliminar la cookie incluso si ya había vencido
    // o la sesión había sido revocada anteriormente.
    res.setHeader(
      'Set-Cookie',
      clearSessionCookie(secureCookie)
    );

    res.status(204).end();
  });

  return router;
}