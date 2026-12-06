import { useEffect, useState } from 'react';
import { api, type ModuleSummary } from '../api';
import { Alert, Badge, Card, Spinner } from '../components/ui';
import { Link } from '../router';

const ICON: Record<string, string> = { sqli: 'SQL', xss: '</>', access: 'ID' };

export function DashboardPage() {
  const [modules, setModules] = useState<ModuleSummary[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.modules().then((r) => setModules(r.modules)).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Módulos de vulnerabilidades</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          Cada módulo muestra el mismo escenario en dos versiones: una vulnerable y una corregida. Ejecute ambas, compárelas y
          revise la teoría para completar el módulo.
        </p>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {!modules && !error && <Spinner />}
      <div className="grid gap-5 md:grid-cols-3">
        {modules?.map((m) => {
          const body = (
            <Card className={`h-full transition ${m.enabled ? 'hover:-translate-y-0.5 hover:shadow-md' : 'opacity-60'}`}>
              <div className="mb-4 flex items-start justify-between">
                <span className="grid h-11 w-11 place-items-center rounded-lg bg-slate-900 font-mono text-xs font-bold text-white">{ICON[m.key] ?? '?'}</span>
                {m.completed ? <Badge tone="green">Completado</Badge> : m.enabled ? <Badge>Pendiente</Badge> : <Badge tone="amber">No disponible</Badge>}
              </div>
              <h2 className="font-semibold">{m.title}</h2>
              <p className="mt-1 text-sm text-slate-600">{m.summary}</p>
              <div className="mt-4 text-xs text-slate-500">
                OWASP {m.owasp.id} · {m.owasp.name}
              </div>
            </Card>
          );
          return m.enabled ? (
            <Link key={m.key} to={`/modulos/${m.key}`} className="block">
              {body}
            </Link>
          ) : (
            <div key={m.key}>{body}</div>
          );
        })}
      </div>
    </div>
  );
}
