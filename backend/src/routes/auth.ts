// Registro, inicio y cierre de sesión (RF-01, RF-02, CU-01, CU-02).
import { Router } from 'express';
import { DuplicateError, HttpError } from '../domain.js';
import { getDummyHash, hashPassword, verifyPassword } from '../security/password.js';
import { rateLimit } from '../security/rateLimit.js';
import { clearSessionCookie, createSessionToken, sessionCookie } from '../security/session.js';
import { asObject, requireString, validateDisplayName, validateEmail, validateNewPassword } from '../validation.js';
import type { AppContext } from '../app.js';

export function authRoutes(ctx: AppContext): Router {
  const { repo, config } = ctx;
  const router = Router();
  const secureCookie = config.env === 'production';

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    key: (req) => `${req.ip}|${String(asObject(req.body).email ?? '').toLowerCase()}`,
    message: 'Demasiados intentos de inicio de sesión. Espere 15 minutos.',
  });
  // Holgado para que un grupo completo pueda registrarse desde la misma red de la universidad.
  const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 100, message: 'Demasiados registros desde esta red.' });
  ctx.limiters.push(loginLimiter, registerLimiter);

  router.post('/register', registerLimiter, async (req, res) => {
    const body = asObject(req.body);
    const email = validateEmail(body);
    const displayName = validateDisplayName(body);
    const password = validateNewPassword(body, email);
    const passwordHash = await hashPassword(password, config.scryptN);
    try {
      // El registro público siempre crea estudiantes: nadie puede auto-asignarse otro rol.
      const user = await repo.createUser({ email, displayName, passwordHash, role: 'estudiante', teacherId: null });
      await repo.audit({ userId: user.id, action: 'auth.register', ip: req.ip });
      res.status(201).json({ user });
    } catch (err) {
      if (err instanceof DuplicateError) throw new HttpError(409, 'Ya existe una cuenta con ese correo.', 'duplicate');
      throw err;
    }
  });

  router.post('/login', loginLimiter, async (req, res) => {
    const body = asObject(req.body);
    const email = requireString(body, 'email', { max: 254, label: 'correo' }).toLowerCase();
    const password = requireString(body, 'password', { max: 128, label: 'contraseña', trim: false });
    const found = await repo.findUserByEmail(email);
    // Se verifica contra un hash ficticio si el usuario no existe: mismo tiempo de respuesta.
    const ok = await verifyPassword(password, found?.passwordHash ?? (await getDummyHash(config.scryptN)));
    if (!found || !ok) {
      await repo.audit({ userId: found?.id ?? null, action: 'auth.login.failure', detail: { email }, ip: req.ip });
      throw new HttpError(401, 'Correo o contraseña incorrectos.', 'bad_credentials');
    }
    const token = createSessionToken({ sub: found.id, role: found.role }, config.sessionSecret, config.sessionTtlMinutes);
    res.setHeader('Set-Cookie', sessionCookie(token, config.sessionTtlMinutes * 60, secureCookie));
    await repo.audit({ userId: found.id, action: 'auth.login.success', ip: req.ip });
    const { passwordHash: _omit, ...user } = found;
    res.json({ user });
  });

  router.post('/logout', async (req, res) => {
    res.setHeader('Set-Cookie', clearSessionCookie(secureCookie));
    res.status(204).end();
  });

  return router;
}
