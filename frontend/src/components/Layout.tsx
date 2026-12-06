import { useState, type ReactNode } from 'react';
import { useAuth } from '../auth';
import { Link, useRouter } from '../router';

const ROLE_LABEL = {
  estudiante: 'Estudiante',
  docente: 'Docente',
  administrador: 'Administrador',
} as const;

export function Layout({ children }: { children: ReactNode }) {

  const { user, logout } = useAuth();
  const { path } = useRouter();

  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  // ============================================================
  // NAVEGACIÓN SEGÚN EL ROL DEL USUARIO
  // ============================================================

  const links = [
    { to: '/', label: 'Módulos' },

    { to: '/progreso', label: 'Mi progreso' },

    ...(user && user.role !== 'estudiante'
      ? [{ to: '/seguimiento', label: 'Seguimiento' }]
      : []),

    ...(user?.role === 'administrador'
      ? [{ to: '/admin', label: 'Administración' }]
      : []),
  ];

  // Determinar la sección activa.
  function isActive(to: string): boolean {

    if (to === '/') {
      return path === '/' || path.startsWith('/modulos/');
    }

    return path === to || path.startsWith(`${to}/`);
  }

  // ============================================================
  // CIERRE DE SESIÓN
  // ============================================================

  async function handleLogout() {

    if (loggingOut) return;

    setLoggingOut(true);
    setLogoutError('');

    try {

      await logout();

    } catch (error) {

      setLogoutError(
        error instanceof Error
          ? error.message
          : 'No fue posible cerrar la sesión. Intente nuevamente.'
      );

    } finally {

      setLoggingOut(false);
    }
  }

  // ============================================================
  // INTERFAZ
  // ============================================================

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">

      {/* Encabezado principal */}
      <header className="border-b border-slate-200 bg-white">

        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6">

          {/* Identidad de SecureLab */}
          <Link
            to="/"
            className="order-1 flex shrink-0 items-center gap-2 font-semibold tracking-tight"
          >
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-900 text-sm text-white">
              SL
            </span>

            <span>SecureLab</span>
          </Link>

          {/* Navegación principal */}
          {user && (
            <nav
              aria-label="Navegación principal"
              className="order-3 flex w-full items-center gap-1 overflow-x-auto lg:order-2 lg:w-auto"
            >
              {links.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`
                    whitespace-nowrap rounded-lg px-3 py-2
                    text-sm font-medium transition-colors
                    ${
                      isActive(link.to)
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }
                  `}
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          )}

          {/* Información del usuario y cierre de sesión */}
          {user && (
            <div className="order-2 flex min-w-0 items-center gap-3 text-sm lg:order-3">

              <div className="min-w-0 text-right leading-tight">

                <div
                  className="max-w-24 truncate font-medium sm:max-w-40"
                  title={user.displayName}
                >
                  {user.displayName}
                </div>

                <div className="text-xs text-slate-500">
                  {ROLE_LABEL[user.role]}
                </div>

              </div>

              <div className="hidden h-8 w-px bg-slate-200 sm:block" />

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                aria-busy={loggingOut}
                className="
                  shrink-0 whitespace-nowrap rounded-lg
                  border border-slate-300 px-3 py-2
                  text-sm font-medium text-slate-600
                  transition-colors
                  hover:border-red-200
                  hover:bg-red-50
                  hover:text-red-700
                  disabled:cursor-not-allowed
                  disabled:opacity-50
                "
              >
                {loggingOut ? 'Saliendo...' : 'Salir'}
              </button>

            </div>
          )}

        </div>
      </header>

      {/* Mensaje de error durante el cierre de sesión */}
      {logoutError && (
        <div
          role="alert"
          className="mx-auto mt-4 w-full max-w-6xl px-4 sm:px-6"
        >
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            No se pudo cerrar la sesión: {logoutError}
          </div>
        </div>
      )}

      {/* Contenido principal */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>

      {/* Pie de página */}
      <footer className="border-t border-slate-200 bg-white">

        <div className="mx-auto max-w-6xl px-4 py-5 text-xs leading-relaxed text-slate-400 sm:px-6">
          Entorno educativo con datos ficticios. Las simulaciones se
          ejecutan en espacios aislados por usuario.
          {' · '}
          SC-935 Universidad Fidélitas
        </div>

      </footer>

    </div>
  );
}