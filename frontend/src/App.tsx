import { useEffect } from 'react';
import { useAuth } from './auth';
import { Layout } from './components/Layout';
import { Alert, Spinner } from './components/ui';
import { AdminPage } from './pages/AdminPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { ModulePage } from './pages/ModulePage';
import { ProgressPage, TrackingPage } from './pages/ProgressPages';
import { useRouter } from './router';

export function App() {
  const { user, loading } = useAuth();
  const { path, navigate } = useRouter();
  const publicPage = path === '/login' || path === '/registro';

  useEffect(() => {
    if (loading) return;
    if (!user && !publicPage) navigate('/login');
    if (user && publicPage) navigate('/');
  }, [user, loading, publicPage, navigate]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Spinner />
      </div>
    );
  }
  if (!user) return path === '/registro' ? <RegisterPage /> : <LoginPage />;

  // Los controles visuales por rol son solo comodidad: la API vuelve a verificar cada permiso.
  const forbidden = <Alert tone="error">No tiene permisos para ver esta sección.</Alert>;
  let page;
  const moduleMatch = path.match(/^\/modulos\/([a-z0-9-]+)$/);
  if (moduleMatch) page = <ModulePage moduleKey={moduleMatch[1]} />;
  else if (path === '/progreso') page = <ProgressPage />;
  else if (path === '/seguimiento') page = user.role === 'estudiante' ? forbidden : <TrackingPage />;
  else if (path === '/admin') page = user.role === 'administrador' ? <AdminPage /> : forbidden;
  else page = <DashboardPage />;

  return <Layout>{page}</Layout>;
}
