// Catálogo, contenido educativo y ejecución de laboratorios (RF-03 a RF-08, CU-03 a CU-07).
import { Router, type NextFunction, type Request, type Response } from 'express';
import { HttpError } from '../domain.js';
import type { LabDefinition, LabRunResult } from '../labs/types.js';
import { asObject, validateMode } from '../validation.js';
import type { AppContext } from '../app.js';

export function moduleRoutes(ctx: AppContext): Router {
  const { repo, labs } = ctx;
  const router = Router();

  async function getEnabledLab(key: string): Promise<LabDefinition> {
    const lab = labs.get(key);
    if (!lab) throw new HttpError(404, 'El módulo solicitado no existe.', 'not_found');
    const row = (await repo.listModules()).find((m) => m.key === key);
    if (!row?.enabled) throw new HttpError(503, 'El módulo no está disponible en este momento.', 'module_disabled');
    return lab;
  }

  router.get('/', async (req, res) => {
    const [rows, progress] = await Promise.all([repo.listModules(), repo.getProgress(req.user!.id)]);
    const modules = [...labs.values()].map((lab) => {
      const row = rows.find((r) => r.key === lab.key);
      const p = progress.find((x) => x.moduleKey === lab.key);
      return {
        key: lab.key,
        title: lab.title,
        summary: lab.summary,
        owasp: lab.owasp,
        enabled: row?.enabled ?? false,
        completed: Boolean(p?.completedAt),
      };
    });
    res.json({ modules });
  });

  router.get('/:key', async (req, res) => {
    const lab = await getEnabledLab(String(req.params.key));
    const { createState: _a, run: _b, disposeState: _c, snapshot: _d, registerRoutes: _e, ...publicInfo } = lab;
    const state = ctx.sandboxes.get(req.user!.id, lab);
    res.json({ module: { ...publicInfo, lab: lab.snapshot?.(state) ?? null } });
  });

  router.post('/:key/theory-viewed', async (req, res) => {
    const lab = await getEnabledLab(String(req.params.key));
    const progress = await repo.markProgress(req.user!.id, lab.key, 'theory');
    res.json({ progress });
  });

  return router;
}

export function labRoutes(ctx: AppContext): Router {
  const { repo, labs, sandboxes } = ctx;
  const router = Router();

  function readInput(req: Request): string {
    const body = asObject(req.body);
    if (typeof body.input !== 'string') throw new HttpError(400, 'El campo "input" es obligatorio.', 'validation');
    if (body.input.length > 4000) throw new HttpError(413, 'La entrada es demasiado grande.', 'too_large');
    return body.input;
  }

  async function lab(key: string): Promise<LabDefinition> {
    const def = labs.get(key);
    if (!def) throw new HttpError(404, 'El laboratorio no existe.', 'not_found');
    const row = (await repo.listModules()).find((m) => m.key === key);
    if (!row?.enabled) throw new HttpError(503, 'El módulo no está disponible en este momento.', 'module_disabled');
    return def;
  }

  /** Aísla fallos (RNF-09): un error dentro de un laboratorio no afecta al resto de la API. */
  function safeRun(
    def: LabDefinition,
    userId: number,
    mode: 'vulnerable' | 'secure',
    input: string
  ): LabRunResult {

    try {

      return def.run(
        sandboxes.get(userId, def),
        mode,
        input
      );

    } catch (err) {

      sandboxes.reset({
        userId,
        labKey: def.key
      });

      return {
        mode,
        countsForProgress: false,
        exploited: false,
        blocked: false,
        httpStatus: 500,
        summary: 'El laboratorio falló y se restableció su entorno.',
        error: (err as Error).message
      };

    }
  }

  // Rutas específicas de cada laboratorio (p. ej. /api/labs/xss/page)
  for (const def of labs.values()) {
    if (!def.registerRoutes) continue;
    const sub = Router();
    sub.use(async (_req: Request, _res: Response, next: NextFunction) => {
      await lab(def.key);
      next();
    });
    def.registerRoutes(sub, { getState: (userId) => sandboxes.get(userId, def) });
    router.use(`/${def.key}`, sub);
  }


  /**
   * Ruta para ejecutar un laboratorio en modo vulnerable o seguro. La entrada del usuario se pasa en el cuerpo de la petición como JSON:
   * {
   *   "input": "entrada del usuario",
   *   "mode": "vulnerable" | "secure"
   * }
   * 
   * La interfaz pueda comparar el resultado de ambos modos con la misma entrada.
   */

  router.post('/:key/run', async (req, res) => {

    const def = await lab(String(req.params.key));
    const mode = validateMode(asObject(req.body).mode);
    const userId = req.user!.id;

    const result = safeRun(
      def,
      userId,
      mode,
      readInput(req)
    );

    const progress = result.countsForProgress === true

      ? await repo.markProgress(
        userId,
        def.key,
        mode === 'vulnerable' ? 'vulnerable' : 'secure'
      )

      : (await repo.getProgress(userId))
        .find(p => p.moduleKey === def.key) ?? null;

    res.json({
      result,
      progress
    });

  });

  /**
   * Ruta para comparar el resultado de ejecutar un laboratorio en modo vulnerable y seguro con la misma entrada. La entrada del usuario se pasa en el cuerpo de la petición como JSON:
   * 
   */

  router.post('/:key/compare', async (req, res) => {

    const def = await lab(String(req.params.key));
    const input = readInput(req);
    const userId = req.user!.id;

    const vulnerable = safeRun(
      def,
      userId,
      'vulnerable',
      input
    );

    const secure = safeRun(
      def,
      userId,
      'secure',
      input
    );

    // Registrar el escenario vulnerable si fue válido.
    if (vulnerable.countsForProgress === true) {

      await repo.markProgress(
        userId,
        def.key,
        'vulnerable'
      );

    }

    // Registrar el escenario seguro si fue válido.
    if (secure.countsForProgress === true) {

      await repo.markProgress(
        userId,
        def.key,
        'secure'
      );

    }

    // Acreditar la comparación únicamente si ambos fueron válidos.
    if (
      vulnerable.countsForProgress === true &&
      secure.countsForProgress === true
    ) {

      await repo.markProgress(
        userId,
        def.key,
        'compared'
      );

    }

    const progress = (await repo.getProgress(userId))
      .find(p => p.moduleKey === def.key) ?? null;

    res.json({
      vulnerable,
      secure,
      progress
    });

  });

  return router;
}
