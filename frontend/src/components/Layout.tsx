import type { ReactNode } from 'react';
import { useAuth } from '../auth';
import { Link, useRouter } from '../router';

const ROLE_LABEL = { estudiante: 'Estudiante', docente: 'Docente', administrador: 'Administrador' } as const;

export function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { path, navigate } = useRouter();
  const links = [
    { to: '/', label: 'Módulos' },
    { to: '/progreso', label: 'Mi progreso' },
    ...(user && user.role !== 'estudiante' ? [{ to: '/seguimiento', label: 'Seguimiento' }] : []),
    ...(user?.role === 'administrador' ? [{ to: '/admin', label: 'Administración' }] : []),
  ];
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
          <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-900 text-sm text-white">SL</span>
            <span>SecureLab</span>
          </Link>
          <nav className="flex items-center gap-1">
            {links.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className={`rounded-lg px-3 py-1.5 text-sm ${path === l.to ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          {user && (
            <div className="flex items-center gap-3 text-sm">
              <div className="text-right leading-tight">
                <div className="font-medium">{user.displayName}</div>
                <div className="text-xs text-slate-500">{ROLE_LABEL[user.role]}</div>
              </div>
              <button
                onClick={async () => {
                  await logout();
                  navigate('/login');
                }}
                className="rounded-lg px-3 py-1.5 text-slate-600 ring-1 ring-slate-300 hover:bg-slate-100"
              >
                Salir
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
      <footer className="mx-auto max-w-6xl px-6 pb-8 text-xs text-slate-400">
        Entorno educativo con datos ficticios. Las simulaciones se ejecutan en espacios aislados por usuario. · SC-935 Universidad Fidélitas
      </footer>
    </div>
  );
}
