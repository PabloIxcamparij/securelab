// Implementación en memoria del repositorio. Se usa en las pruebas automatizadas y para
// ejecutar la demo sin base de datos (DATABASE_URL vacío). Respeta el mismo contrato.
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
} from '../domain.js';

const FIELD: Record<ProgressStep, keyof ProgressRow> = {
  vulnerable: 'vulnerableRunAt',
  secure: 'secureRunAt',
  compared: 'comparedAt',
  theory: 'theoryViewedAt',
};


export class MemoryRepository implements Repository {
  private users: UserWithHash[] = [];
  private modules = new Map<string, ModuleRow>();
  private progress = new Map<string, ProgressRow>();
  private auditRows: AuditRow[] = [];

  async createUser(input: { email: string; displayName: string; passwordHash: string; role: Role }): Promise<User> {
    if (this.users.some((u) => u.email === input.email)) throw new DuplicateError('email');

    const user: UserWithHash = {
      id: this.users.length + 1,
      createdAt: new Date().toISOString(),
      ...input,
      teacherId: null,
    };

    this.users.push(user);
    const { passwordHash: _omit, ...pub } = user;
    return pub;
  }

  async findUserByEmail(email: string): Promise<UserWithHash | null> {
    return this.users.find((u) => u.email === email) ?? null;
  }

  async assignTeacher(
    studentId: number,
    teacherId: number | null
  ): Promise<User | null> {

    const student = this.users.find(
      u => u.id === studentId && u.role === 'estudiante'
    );

    if (!student) return null;

    if (teacherId !== null) {
      const teacher = this.users.find(
        u => u.id === teacherId && u.role === 'docente'
      );

      if (!teacher) return null;
    }

    student.teacherId = teacherId;

    return this.findUserById(studentId);
  }

  async getStudentTracking(
    teacherId: number | null
  ): Promise<StudentTracking[]> {

    const students = this.users.filter(
      u => u.role === 'estudiante' &&
        (teacherId === null || u.teacherId === teacherId)
    );

    return Promise.all(
      students.map(async student => ({
        studentId: student.id,
        email: student.email,
        displayName: student.displayName,
        progress: await this.getProgress(student.id),
      }))
    );
  }

  async findUserById(id: number): Promise<User | null> {
    const u = this.users.find((x) => x.id === id);
    if (!u) return null;
    const { passwordHash: _omit, ...pub } = u;
    return pub;
  }

  async listUsers(): Promise<User[]> {
    return this.users.map(({ passwordHash: _omit, ...pub }) => pub);
  }

  async syncModules(mods: Array<{ key: string; title: string; owaspRef: string }>): Promise<void> {
    for (const m of mods) this.modules.set(m.key, { ...m, enabled: this.modules.get(m.key)?.enabled ?? true });
  }

  async listModules(): Promise<ModuleRow[]> {
    return [...this.modules.values()].sort((a, b) => a.key.localeCompare(b.key));
  }

  async setModuleEnabled(key: string, enabled: boolean): Promise<ModuleRow | null> {
    const m = this.modules.get(key);
    if (!m) return null;
    m.enabled = enabled;
    return { ...m };
  }

  async markProgress(userId: number, moduleKey: string, step: ProgressStep): Promise<ProgressRow> {
    const id = `${userId}:${moduleKey}`;
    const row: ProgressRow = this.progress.get(id) ?? {
      userId, moduleKey, vulnerableRunAt: null, secureRunAt: null, comparedAt: null, theoryViewedAt: null, completedAt: null,
    };
    const field = FIELD[step];
    if (!row[field]) (row[field] as string) = new Date().toISOString();
    if (!row.completedAt && row.vulnerableRunAt && row.secureRunAt && row.comparedAt && row.theoryViewedAt) {
      row.completedAt = new Date().toISOString();
    }
    this.progress.set(id, row);
    return { ...row };
  }

  async getProgress(userId: number): Promise<ProgressRow[]> {
    return [...this.progress.values()].filter((p) => p.userId === userId).map((p) => ({ ...p }));
  }

  async getAllProgress(): Promise<Array<ProgressRow & { email: string; displayName: string }>> {
    return [...this.progress.values()].map((p) => {
      const u = this.users.find((x) => x.id === p.userId)!;
      return { ...p, email: u.email, displayName: u.displayName };
    });
  }

  async audit(entry: AuditEntry): Promise<void> {
    this.auditRows.push({ id: this.auditRows.length + 1, createdAt: new Date().toISOString(), ...entry });
  }

  async listAudit(limit: number): Promise<AuditRow[]> {
    return this.auditRows.slice(-limit).reverse();
  }

  async ping(): Promise<boolean> {
    return true;
  }
}
