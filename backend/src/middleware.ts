// Middlewares de autenticación, autorización por rol, CSRF y manejo de errores.
import type { NextFunction, Request, Response } from 'express';
import type { AppConfig } from './config.js';
import { HttpError, type Repository, type Role } from './domain.js';
import { parseCookies, SESSION_COOKIE, verifySessionToken } from './security/session.js';

/**
 * Verifica la firma, vigencia y estado de la sesión.
 * El rol se recupera del repositorio.
 */
export function authenticate(
  repo: Repository,
  config: AppConfig
) {

  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ) => {

    const token = parseCookies(
      req.headers.cookie
    )[SESSION_COOKIE];

    const claims = verifySessionToken(
      token,
      config.sessionSecret
    );

    if (!claims) {
      return next(
        new HttpError(
          401,
          'Debe iniciar sesión.',
          'unauthenticated'
        )
      );
    }

    const user = await repo.findSessionUser(
      claims.sid,
      claims.sub
    );

    if (!user) {
      return next(
        new HttpError(
          401,
          'La sesión ha expirado o ya no es válida.',
          'unauthenticated'
        )
      );
    }

    req.user = user;

    next();
  };
}

/** Autorización en el servidor (RN-02). Deniega por defecto y registra el intento en la bitácora. */
export function requireRole(repo: Repository, ...roles: Role[]) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    if (req.user && roles.includes(req.user.role)) return next();
    await repo.audit({ userId: req.user?.id ?? null, action: 'authz.denied', detail: { path: req.originalUrl, method: req.method }, ip: req.ip });
    next(new HttpError(403, 'No tiene permisos para esta acción.', 'forbidden'));
  };
}

/**
 * Defensa CSRF complementaria a SameSite=Strict: en métodos que modifican estado, si el
 * navegador envía Origin, debe coincidir con el origen de la aplicación.
 */
export function originCheck(config: AppConfig) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.headers.origin;
    if (!origin) return next();
    const host = req.headers.host;
    const allowed = origin === config.appOrigin || (host && (origin === `http://${host}` || origin === `https://${host}`));
    if (!allowed) return next(new HttpError(403, 'Origen no permitido.', 'bad_origin'));
    next();
  };
}

export function notFound(_req: Request, _res: Response, next: NextFunction) {
  next(new HttpError(404, 'Recurso no encontrado.', 'not_found'));
}

/**
 * Manejador de errores: el cliente recibe mensajes genéricos; el detalle técnico solo va al
 * registro del servidor (A02:2025 — evitar mensajes de error detallados).
 */
export function errorHandler(config: AppConfig) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return (err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    const e = err as { status?: number; statusCode?: number; type?: string };
    const status = e.status ?? e.statusCode;
    if (status === 400 && e.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'El cuerpo de la solicitud no es JSON válido.', code: 'bad_json' });
      return;
    }
    if (status === 413) {
      res.status(413).json({ error: 'La solicitud es demasiado grande.', code: 'too_large' });
      return;
    }
    if (config.env !== 'test') console.error(`[error] ${req.method} ${req.originalUrl}`, err);
    res.status(500).json({ error: 'Ocurrió un error interno.', code: 'internal' });
  };
}
