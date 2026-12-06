// Tipos del dominio compartidos por repositorios, servicios y rutas.

export const ROLES = ['estudiante', 'docente', 'administrador'] as const;
export type Role = (typeof ROLES)[number];

export interface User {
  id: number;
  email: string;
  displayName: string;
  role: Role;
  createdAt: string;
  teacherId: number | null;
}

export interface UserWithHash extends User {
  passwordHash: string;
}

export interface ModuleRow {
  key: string;
  title: string;
  owaspRef: string;
  enabled: boolean;
}

/** Pasos que exige la regla de negocio RN-06 para dar un módulo por completado. */
export const PROGRESS_STEPS = ['vulnerable', 'secure', 'compared', 'theory'] as const;
export type ProgressStep = (typeof PROGRESS_STEPS)[number];

export interface ProgressRow {
  userId: number;
  moduleKey: string;
  vulnerableRunAt: string | null;
  secureRunAt: string | null;
  comparedAt: string | null;
  theoryViewedAt: string | null;
  completedAt: string | null;
}

/*
 * Seguimiento de estudiantes. Para que un docente pueda ver el progreso de sus estudiantes,
se requiere que el repositorio devuelva la información de cada estudiante junto con su progreso en los módulos.
Esto permite a los docentes monitorear y evaluar el desempeño de sus estudiantes en tiempo real.
 */

export interface StudentTracking {
  studentId: number;
  email: string;
  displayName: string;
  progress: ProgressRow[];
}

export interface AuditEntry {
  userId: number | null;
  action: string;
  detail?: Record<string, unknown>;
  ip?: string;
}

export interface AuditRow extends AuditEntry {
  id: number;
  createdAt: string;
}

export class DuplicateError extends Error { }

/** Errores controlados que la API puede mostrar al cliente sin filtrar detalles internos. */
export class HttpError extends Error {
  constructor(public status: number, message: string, public code = 'error') {
    super(message);
  }
}

export interface SessionRecord {
  id: string;
  userId: number;
  expiresAt: string;
}

export interface Repository {
  createUser(input: { email: string; displayName: string; passwordHash: string; role: Role; teacherId: number | null }): Promise<User>;
  findUserByEmail(email: string): Promise<UserWithHash | null>;
  findUserById(id: number): Promise<User | null>;
  listUsers(): Promise<User[]>;
  syncModules(mods: Array<{ key: string; title: string; owaspRef: string }>): Promise<void>;
  listModules(): Promise<ModuleRow[]>;
  setModuleEnabled(key: string, enabled: boolean): Promise<ModuleRow | null>;
  markProgress(userId: number, moduleKey: string, step: ProgressStep): Promise<ProgressRow>;
  getProgress(userId: number): Promise<ProgressRow[]>;

  assignTeacher(
    studentId: number,
    teacherId: number | null
  ): Promise<User | null>;

  getStudentTracking(
    teacherId: number | null
  ): Promise<StudentTracking[]>;

  // Gestión de sesiones.
  createSession(session: SessionRecord): Promise<void>;

  findSessionUser(
    sessionId: string,
    userId: number
  ): Promise<User | null>;

  revokeSession(
    sessionId: string,
    userId: number
  ): Promise<boolean>;


  audit(entry: AuditEntry): Promise<void>;
  listAudit(limit: number): Promise<AuditRow[]>;
  ping(): Promise<boolean>;
}


