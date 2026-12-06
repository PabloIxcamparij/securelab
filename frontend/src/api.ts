// Cliente de la API. La sesión viaja en una cookie HttpOnly: el frontend nunca maneja tokens.

export type Role = 'estudiante' | 'docente' | 'administrador';
export type LabMode = 'vulnerable' | 'secure';

export interface User {
  id: number;
  email: string;
  displayName: string;
  role: Role;
  teacherId: number | null;
}

export interface StudentTracking {
  studentId: number;
  email: string;
  displayName: string;
  progress: ProgressRow[];
}

export interface ModuleSummary {
  key: string;
  title: string;
  summary: string;
  owasp: { id: string; name: string; url: string };
  enabled: boolean;
  completed: boolean;
}

export interface ModuleDetail extends Omit<ModuleSummary, 'enabled' | 'completed'> {
  theory: { description: string; impact: string[]; prevention: string[] };
  code: { language: string; vulnerable: string; secure: string };
  input: { label: string; placeholder: string; samples: Array<{ label: string; value: string; description: string }> };
  lab: { actingUser?: { username: string }; ownInvoiceIds?: number[] } | null;
}

export interface LabRunResult {
  mode: LabMode;
  countsForProgress: boolean;
  exploited: boolean;
  blocked: boolean;
  summary: string;
  httpStatus?: number;
  operation?: string;
  rows?: Array<Record<string, unknown>>;
  error?: string;
  html?: string;
  renderUrl?: string;
  data?: unknown;
}

export interface ProgressRow {
  userId: number;
  moduleKey: string;
  vulnerableRunAt: string | null;
  secureRunAt: string | null;
  comparedAt: string | null;
  theoryViewedAt: string | null;
  completedAt: string | null;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? 'Error inesperado');
  return data as T;
}

export const api = {
  me: () => request<{ user: User }>('GET', '/auth/me'),
  
  login: (email: string, password: string) => request<{ user: User }>('POST', '/auth/login', { email, password }),
  
  register: (displayName: string, email: string, password: string) =>
    request<{ user: User }>('POST', '/auth/register', { displayName, email, password }),
  
  logout: () => request<void>('POST', '/auth/logout'),

  modules: () => request<{ modules: ModuleSummary[] }>('GET', '/modules'),
  module: (key: string) => request<{ module: ModuleDetail }>('GET', `/modules/${encodeURIComponent(key)}`),
  theoryViewed: (key: string) => request<{ progress: ProgressRow }>('POST', `/modules/${encodeURIComponent(key)}/theory-viewed`),

  // Rutas de laboratorios
  run: (key: string, mode: LabMode, input: string) =>
    request<{
      result: LabRunResult;
      progress: ProgressRow | null;
    }>(
      'POST',
      `/labs/${encodeURIComponent(key)}/run`,
      { mode, input }
    ),

  compare: (key: string, input: string) =>
    request<{
      vulnerable: LabRunResult;
      secure: LabRunResult;
      progress: ProgressRow | null;
    }>(
      'POST',
      `/labs/${encodeURIComponent(key)}/compare`,
      { input }
    ),


  // Rutas de administración
  progress: () => request<{ total: number; completed: number; progress: ProgressRow[] }>('GET', '/progress'),

  allProgress: () =>
    request<{
      total: number;
      students: StudentTracking[];
    }>('GET', '/progress/all'),

  assignTeacher: (
    studentId: number,
    teacherId: number | null
  ) =>
    request<{ user: User }>(
      'PATCH',
      `/admin/users/${studentId}/teacher`,
      { teacherId }
    ),

  resetLabs: () => request<{ ok: boolean; resetSandboxes: number; usersPreserved: boolean }>('POST', '/admin/labs/reset', { confirm: true }),
  toggleModule: (key: string, enabled: boolean) => request('PATCH', `/admin/modules/${encodeURIComponent(key)}`, { enabled }),
  users: () => request<{ users: Array<User & { createdAt: string }> }>('GET', '/admin/users'),
  audit: () =>
    request<{ entries: Array<{ id: number; userId: number | null; action: string; detail: Record<string, unknown>; ip?: string; createdAt: string }> }>(
      'GET',
      '/admin/audit',
    ),
};
