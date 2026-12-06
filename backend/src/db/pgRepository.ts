// Repositorio del núcleo sobre PostgreSQL. TODAS las consultas son parametrizadas ($1, $2…):
// los valores del usuario nunca se concatenan al texto SQL.
import pg from 'pg';
import {
  DuplicateError,
  type AuditEntry,
  type AuditRow,
  type ModuleRow,
  type ProgressRow,
  type ProgressStep,
  type Repository,
  type Role,
  type User,
  type UserWithHash,
  type StudentTracking,
  type SessionRecord,
} from '../domain.js';

// Lista de permitidos: el nombre de columna sale de este mapa fijo, nunca de la petición.
const STEP_COLUMN: Record<ProgressStep, string> = {
  vulnerable: 'vulnerable_run_at',
  secure: 'secure_run_at',
  compared: 'compared_at',
  theory: 'theory_viewed_at',
};

type Row = Record<string, unknown>;
const iso = (v: unknown): string | null => (v == null ? null : new Date(v as string).toISOString());


/*
to Use para el seguimiento de estudiantes, se requiere que el repositorio devuelva la información de cada estudiante junto con su progreso en los módulos. Esto permite a los docentes monitorear y evaluar el desempeño de sus estudiantes en tiempo real.
*/

const toUser = (r: Row): User => ({
  id: Number(r.id),
  email: String(r.email),
  displayName: String(r.display_name),
  role: r.role as Role,
  createdAt: iso(r.created_at)!,
  teacherId: r.teacher_id == null
    ? null
    : Number(r.teacher_id),
});

const toProgress = (r: Row): ProgressRow => ({
  userId: Number(r.user_id),
  moduleKey: String(r.module_key),
  vulnerableRunAt: iso(r.vulnerable_run_at),
  secureRunAt: iso(r.secure_run_at),
  comparedAt: iso(r.compared_at),
  theoryViewedAt: iso(r.theory_viewed_at),
  completedAt: iso(r.completed_at),
});

// 
export class PgRepository implements Repository {
  constructor(private pool: pg.Pool) { }


  // ============================================================
  // GESTIÓN DE SESIONES
  // ============================================================

  async createSession(session: SessionRecord): Promise<void> {

    await this.pool.query(
      `INSERT INTO sessions (
      id,
      user_id,
      expires_at
    )
    VALUES ($1, $2, $3)`,
      [
        session.id,
        session.userId,
        session.expiresAt,
      ]
    );
  }

  async findSessionUser(
    sessionId: string,
    userId: number
  ): Promise<User | null> {

    const { rows } = await this.pool.query(
      `SELECT
        u.id,
        u.email,
        u.display_name,
        u.role,
        u.created_at,
        u.teacher_id
     FROM sessions s
     INNER JOIN users u
        ON u.id = s.user_id
     WHERE s.id = $1
       AND s.user_id = $2
       AND s.revoked_at IS NULL
       AND s.expires_at > now()`,
      [sessionId, userId]
    );

    return rows[0]
      ? toUser(rows[0])
      : null;
  }

  async revokeSession(
    sessionId: string,
    userId: number
  ): Promise<boolean> {

    const result = await this.pool.query(
      `UPDATE sessions
     SET revoked_at = now()
     WHERE id = $1
       AND user_id = $2
       AND revoked_at IS NULL
       AND expires_at > now()`,
      [sessionId, userId]
    );

    return (result.rowCount ?? 0) > 0;
  }

  /*
  Metodo para asignar un docente a un estudiante.
  Se asegura de que el estudiante exista y tenga el rol correcto, y que el docente exista y
  tenga el rol correcto si se proporciona un ID de docente.
  Devuelve el usuario actualizado o null si no se pudo realizar la asignación.
  */

  async assignTeacher(
    studentId: number,
    teacherId: number | null
  ): Promise<User | null> {

    const { rows } = await this.pool.query(
      `UPDATE users AS student
     SET teacher_id = $2::integer
     WHERE student.id = $1
       AND student.role = 'estudiante'
       AND (
         $2::integer IS NULL
         OR EXISTS (
           SELECT 1
           FROM users AS teacher
           WHERE teacher.id = $2
             AND teacher.role = 'docente'
         )
       )
     RETURNING id, email, display_name,
               role, created_at, teacher_id`,
      [studentId, teacherId]
    );

    return rows[0] ? toUser(rows[0]) : null;
  }

  /*
  Se mejora el seguimiento. Para que un docente pueda ver el progreso de unicamnete sus estudiantes,
  se requiere que el repositorio devuelva la información de cada estudiante junto con su progreso en los módulos.
  Esto permite a los docentes monitorear y evaluar el desempeño de sus estudiantes en tiempo real.
  */

  async getStudentTracking(
    teacherId: number | null
  ): Promise<StudentTracking[]> {

    const { rows } = await this.pool.query(
      `SELECT u.id AS student_id,
            u.email,
            u.display_name,
            p.*
     FROM users u
     LEFT JOIN module_progress p
       ON p.user_id = u.id
     WHERE u.role = 'estudiante'
       AND (
         $1::integer IS NULL
         OR u.teacher_id = $1
       )
     ORDER BY u.display_name, u.id, p.module_key`,
      [teacherId]
    );

    const students = new Map<number, StudentTracking>();

    for (const row of rows) {
      const studentId = Number(row.student_id);

      let student = students.get(studentId);

      if (!student) {
        student = {
          studentId,
          email: String(row.email),
          displayName: String(row.display_name),
          progress: [],
        };

        students.set(studentId, student);
      }

      if (row.module_key != null) {
        student.progress.push(toProgress(row));
      }
    }



    return [...students.values()];
  }


  static fromUrl(url: string): PgRepository {
    const needsSsl = /sslmode=require/.test(url) || /neon\.tech/.test(url);
    return new PgRepository(new pg.Pool({ connectionString: url, max: 10, ssl: needsSsl ? { rejectUnauthorized: true } : undefined }));
  }

  async close(): Promise<void> {
    await this.pool.end();
  }



  async createUser(input: { email: string; displayName: string; passwordHash: string; role: Role; teacherId: number | null }): Promise<User> {
    try {
      const { rows } = await this.pool.query(
        `INSERT INTO users (email, display_name, password_hash, role, teacher_id) VALUES ($1, $2, $3, $4, $5)
         RETURNING id, email, display_name, role, created_at`,
        [input.email, input.displayName, input.passwordHash, input.role, input.teacherId ?? null],
      );
      return toUser(rows[0]);
    } catch (err) {
      if ((err as { code?: string }).code === '23505') throw new DuplicateError('email');
      throw err;
    }
  }

  async findUserByEmail(email: string): Promise<UserWithHash | null> {
    const { rows } = await this.pool.query(
      'SELECT id, email, display_name, role, created_at, password_hash FROM users WHERE email = $1',
      [email],
    );
    return rows[0] ? { ...toUser(rows[0]), passwordHash: String(rows[0].password_hash) } : null;
  }

  async findUserById(id: number): Promise<User | null> {
    const { rows } = await this.pool.query('SELECT id, email, display_name, role, created_at FROM users WHERE id = $1', [id]);
    return rows[0] ? toUser(rows[0]) : null;
  }

  async listUsers(): Promise<User[]> {
    const { rows } = await this.pool.query(
      `SELECT id, email, display_name, role,
            created_at, teacher_id
     FROM users
     ORDER BY id`
    );

    return rows.map(toUser);
  }

  async syncModules(mods: Array<{ key: string; title: string; owaspRef: string }>): Promise<void> {
    for (const m of mods) {
      await this.pool.query(
        `INSERT INTO modules (key, title, owasp_ref) VALUES ($1, $2, $3)
         ON CONFLICT (key) DO UPDATE SET title = EXCLUDED.title, owasp_ref = EXCLUDED.owasp_ref`,
        [m.key, m.title, m.owaspRef],
      );
    }
  }

  async listModules(): Promise<ModuleRow[]> {
    const { rows } = await this.pool.query('SELECT key, title, owasp_ref, enabled FROM modules ORDER BY key');
    return rows.map((r: Row) => ({ key: String(r.key), title: String(r.title), owaspRef: String(r.owasp_ref), enabled: r.enabled === true || r.enabled === 't' }));
  }

  async setModuleEnabled(key: string, enabled: boolean): Promise<ModuleRow | null> {
    const { rows } = await this.pool.query(
      'UPDATE modules SET enabled = $2 WHERE key = $1 RETURNING key, title, owasp_ref, enabled',
      [key, enabled],
    );
    const r = rows[0];
    return r ? { key: String(r.key), title: String(r.title), owaspRef: String(r.owasp_ref), enabled: r.enabled === true || r.enabled === 't' } : null;
  }

  async markProgress(userId: number, moduleKey: string, step: ProgressStep): Promise<ProgressRow> {
    const col = STEP_COLUMN[step];
    if (!col) throw new Error('Paso de progreso no válido');
    await this.pool.query(
      `INSERT INTO module_progress (user_id, module_key, ${col}) VALUES ($1, $2, now())
       ON CONFLICT (user_id, module_key) DO UPDATE SET ${col} = COALESCE(module_progress.${col}, now())`,
      [userId, moduleKey],
    );
    // RN-06: se completa solo cuando existen los cuatro pasos.
    const { rows } = await this.pool.query(
      `UPDATE module_progress
          SET completed_at = COALESCE(completed_at, CASE WHEN vulnerable_run_at IS NOT NULL AND secure_run_at IS NOT NULL
                                                          AND compared_at IS NOT NULL AND theory_viewed_at IS NOT NULL
                                                         THEN now() END)
        WHERE user_id = $1 AND module_key = $2
        RETURNING *`,
      [userId, moduleKey],
    );
    return toProgress(rows[0]);
  }

  async getProgress(userId: number): Promise<ProgressRow[]> {
    const { rows } = await this.pool.query('SELECT * FROM module_progress WHERE user_id = $1 ORDER BY module_key', [userId]);
    return rows.map(toProgress);
  }

  async getAllProgress(): Promise<Array<ProgressRow & { email: string; displayName: string }>> {
    const { rows } = await this.pool.query(
      `SELECT p.*, u.email, u.display_name FROM module_progress p JOIN users u ON u.id = p.user_id
        ORDER BY u.display_name, p.module_key`,
    );
    return rows.map((r: Row) => ({ ...toProgress(r), email: String(r.email), displayName: String(r.display_name) }));
  }

  async audit(entry: AuditEntry): Promise<void> {
    await this.pool.query('INSERT INTO audit_log (user_id, action, detail, ip) VALUES ($1, $2, $3, $4)', [
      entry.userId,
      entry.action,
      JSON.stringify(entry.detail ?? {}),
      entry.ip ?? null,
    ]);
  }

  async listAudit(limit: number): Promise<AuditRow[]> {
    const { rows } = await this.pool.query(
      'SELECT id, user_id, action, detail, ip, created_at FROM audit_log ORDER BY id DESC LIMIT $1',
      [limit],
    );
    return rows.map((r: Row) => ({
      id: Number(r.id),
      userId: r.user_id == null ? null : Number(r.user_id),
      action: String(r.action),
      detail: (typeof r.detail === 'string' ? JSON.parse(r.detail) : r.detail) as Record<string, unknown>,
      ip: r.ip == null ? undefined : String(r.ip),
      createdAt: iso(r.created_at)!,
    }));
  }

  async ping(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }
}
