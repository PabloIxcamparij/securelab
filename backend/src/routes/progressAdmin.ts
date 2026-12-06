// Progreso (RF-10, RF-11, CU-09) y funciones administrativas (RF-09, CU-08).
import { Router } from 'express';
import { HttpError } from '../domain.js';
import { requireRole } from '../middleware.js';
import { asObject } from '../validation.js';
import type { AppContext } from '../app.js';

export function progressRoutes(ctx: AppContext): Router {
  const { repo, labs } = ctx;
  const router = Router();

  // Cada usuario solo puede consultar su propio progreso: el id sale de la sesión, no de la URL.
  router.get('/', async (req, res) => {
    const rows = await repo.getProgress(req.user!.id);
    res.json({ total: labs.size, completed: rows.filter((r) => r.completedAt).length, progress: rows });
  });

  // Seguimiento docente (Tabla I: los docentes observan el progreso de los estudiantes).
  router.get(
    '/all',
    requireRole(repo, 'docente', 'administrador'),
    async (req, res) => {

      const user = req.user!;

      const teacherId =
        user.role === 'administrador'
          ? null
          : user.id;

      const students = await repo.getStudentTracking(teacherId);

      res.json({
        total: labs.size,
        students,
      });
    }
  );

  return router;
}

export function adminRoutes(ctx: AppContext): Router {
  const { repo, labs, sandboxes } = ctx;
  const router = Router();
  router.use(requireRole(repo, 'administrador'));

  router.post('/labs/reset', async (req, res) => {
    const body = asObject(req.body);
    if (body.confirm !== true) throw new HttpError(400, 'Debe confirmar la operación (confirm: true).', 'confirmation_required');
    let userId: number | undefined;
    if (body.userId !== undefined) {
      if (!Number.isInteger(body.userId)) throw new HttpError(400, 'userId debe ser un entero.', 'validation');
      userId = body.userId as number;
    }
    const before = (await repo.listUsers()).length;
    const resetCount = sandboxes.reset({ userId });
    await repo.audit({ userId: req.user!.id, action: 'admin.labs.reset', detail: { scope: userId ?? 'todos', sandboxes: resetCount }, ip: req.ip });
    const after = (await repo.listUsers()).length;
    res.json({ ok: true, resetSandboxes: resetCount, usersPreserved: before === after });
  });

  router.patch('/modules/:key', async (req, res) => {
    const key = String(req.params.key);
    if (!labs.has(key)) throw new HttpError(404, 'El módulo no existe.', 'not_found');
    const enabled = asObject(req.body).enabled;
    if (typeof enabled !== 'boolean') throw new HttpError(400, 'enabled debe ser booleano.', 'validation');
    const row = await repo.setModuleEnabled(key, enabled);
    await repo.audit({ userId: req.user!.id, action: 'admin.module.toggle', detail: { key, enabled }, ip: req.ip });
    res.json({ module: row });
  });

  router.get('/users', async (_req, res) => {
    res.json({ users: await repo.listUsers() });
  });

  router.get('/audit', async (_req, res) => {
    res.json({ entries: await repo.listAudit(100) });
  });


  // Ruta para asignar un docente a un estudiante. Solo accesible por administradores.

  router.patch('/users/:studentId/teacher', async (req, res) => {

    const studentId = Number(req.params.studentId);
    const teacherId = asObject(req.body).teacherId;

    if (
      !Number.isInteger(studentId) ||
      studentId <= 0 ||
      studentId > 2147483647
    ) {
      throw new HttpError(
        400,
        'Identificador de estudiante inválido.',
        'validation'
      );
    }

    if (
      teacherId !== null &&
      (
        typeof teacherId !== 'number' ||
        !Number.isInteger(teacherId) ||
        teacherId <= 0 ||
        teacherId > 2147483647
      )
    ) {
      throw new HttpError(
        400,
        'Identificador de docente inválido.',
        'validation'
      );
    }

    const student = await repo.assignTeacher(
      studentId,
      teacherId
    );

    if (!student) {
      throw new HttpError(
        400,
        'El estudiante o docente indicado no es válido.',
        'invalid_assignment'
      );
    }

    await repo.audit({
      userId: req.user!.id,
      action: 'admin.student.assign_teacher',
      detail: {
        studentId,
        teacherId,
      },
      ip: req.ip,
    });

    res.json({ user: student });
  });

  return router;
}
