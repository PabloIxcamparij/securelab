// Limitador de solicitudes de ventana fija, en memoria. Protege login y registro contra
// fuerza bruta y relleno de credenciales (el vector inicial más frecuente según el DBIR 2025).
import type { Request, Response, NextFunction } from 'express';

interface Bucket {
  count: number;
  resetAt: number;
}

export function rateLimit(opts: { windowMs: number; max: number; key?: (req: Request) => string; message?: string }) {
  const buckets = new Map<string, Bucket>();
  const keyOf = opts.key ?? ((req: Request) => req.ip ?? 'unknown');
  const middleware = (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = keyOf(req);
    let b = buckets.get(key);
    if (!b || b.resetAt <= now) {
      b = { count: 0, resetAt: now + opts.windowMs };
      buckets.set(key, b);
    }
    b.count += 1;
    if (buckets.size > 10_000) {
      for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
    }
    if (b.count > opts.max) {
      res.setHeader('Retry-After', String(Math.ceil((b.resetAt - now) / 1000)));
      res.status(429).json({ error: opts.message ?? 'Demasiadas solicitudes. Intente más tarde.', code: 'rate_limited' });
      return;
    }
    next();
  };
  middleware.reset = () => buckets.clear();
  return middleware;
}
