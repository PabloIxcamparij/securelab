// Composición de la API REST (capa de aplicación de la arquitectura de tres capas).
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import express, { type Express } from 'express';
import type { AppConfig } from './config.js';
import type { Repository } from './domain.js';
import { defaultLabs } from './labs/index.js';
import { SandboxManager } from './labs/sandboxes.js';
import type { LabDefinition } from './labs/types.js';
import { authenticate, errorHandler, notFound, originCheck } from './middleware.js';
import { authRoutes } from './routes/auth.js';
import { labRoutes, moduleRoutes } from './routes/modules.js';
import { adminRoutes, progressRoutes } from './routes/progressAdmin.js';
import { securityHeaders } from './security/headers.js';
import { rateLimit } from './security/rateLimit.js';

import {
  parseCookies,
  SESSION_COOKIE,
  verifySessionToken
} from './security/session.js';

export interface AppContext {
  repo: Repository;
  config: AppConfig;
  labs: Map<string, LabDefinition>;
  sandboxes: SandboxManager;
  limiters: Array<{ reset: () => void }>;
}

export async function createApp(opts: {
  repo: Repository;
  config: AppConfig;
  labs?: LabDefinition<any>[];
  frontendDist?: string;
}): Promise<{ app: Express; ctx: AppContext }> {
  const labList = opts.labs ?? defaultLabs;
  const ctx: AppContext = {
    repo: opts.repo,
    config: opts.config,
    labs: new Map(labList.map((l) => [l.key, l])),
    sandboxes: new SandboxManager(),
    limiters: [],
  };
  // El catálogo persistente se sincroniza con los laboratorios registrados.
  await ctx.repo.syncModules(labList.map((l) => ({ key: l.key, title: l.title, owaspRef: l.owasp.id })));

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', false);
  app.use(securityHeaders(opts.config.env === 'production'));
  app.use(express.json({ limit: '16kb' }));
  app.use('/api', originCheck(opts.config));

  // Límite por sesión (o por IP si no hay sesión): en un aula todos comparten la IP del NAT
  // institucional, así que limitar solo por IP bloquearía al grupo completo.
  // Limitación por usuario con token verificado o por dirección IP.
  // Una cookie inválida nunca genera un identificador independiente.
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,

    key: (req) => {

      const token = parseCookies(
        req.headers.cookie
      )[SESSION_COOKIE];

      const claims = verifySessionToken(
        token,
        ctx.config.sessionSecret
      );

      const identity = claims
        ? `user:${claims.sub}`
        : `ip:${req.ip ?? 'unknown'}`;

      // El cierre de sesión dispone de un contador independiente.
      const isLogout =
        req.method === 'POST' &&
        req.path === '/auth/logout';

      return isLogout
        ? `logout:${identity}`
        : identity;
    },

    message: 'Demasiadas solicitudes. Intente nuevamente en unos segundos.'
  });

  ctx.limiters.push(apiLimiter);
  app.use('/api', apiLimiter);

  // Procesamiento y validación de solicitudes.
  app.use(express.json({ limit: '16kb' }));
  app.use('/api', originCheck(opts.config));

  app.get('/api/health', async (_req, res) => {
    const db = await ctx.repo.ping();
    res.status(db ? 200 : 503).json({ status: db ? 'ok' : 'degraded', database: db, labs: ctx.labs.size });
  });

  const auth = authenticate(ctx.repo, ctx.config);
  app.use('/api/auth', authRoutes(ctx));
  app.get('/api/auth/me', auth, (req, res) => {
    res.json({ user: req.user });
  });
  app.use('/api/modules', auth, moduleRoutes(ctx));
  app.use('/api/labs', auth, labRoutes(ctx));
  app.use('/api/progress', auth, progressRoutes(ctx));
  app.use('/api/admin', auth, adminRoutes(ctx));
  app.use('/api', notFound);

  // En producción el mismo servidor entrega el frontend compilado (un solo origen HTTPS).
  const dist = opts.frontendDist ? resolve(opts.frontendDist) : undefined;
  if (dist && existsSync(dist)) {
    app.use(express.static(dist, { index: 'index.html', maxAge: '1h' }));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(resolve(dist, 'index.html'));
    });
  }

  app.use(errorHandler(opts.config));
  return { app, ctx };
}
