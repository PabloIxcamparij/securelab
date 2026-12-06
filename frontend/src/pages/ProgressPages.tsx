import { useEffect, useState } from 'react';
import { api, type ModuleSummary, type ProgressRow, type StudentTracking,} from '../api';
import { Alert, Badge, Card, Spinner } from '../components/ui';
import { Link } from '../router';



const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('es-CR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

export function ProgressPage() {
  const [data, setData] = useState<{ total: number; completed: number; progress: ProgressRow[] } | null>(null);
  const [modules, setModules] = useState<ModuleSummary[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.progress(), api.modules()])
      .then(([p, m]) => {
        setData(p);
        setModules(m.modules);
      })
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Spinner />;

  



  
  const pct = data.total ? Math.round((data.completed / data.total) * 100) : 0;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Mi progreso</h1>
      <Card>
        <div className="flex items-end justify-between">
          <div>
            <div className="text-3xl font-semibold">
              {data.completed} / {data.total}
            </div>
            <div className="text-sm text-slate-500">módulos completados</div>
          </div>
          <div className="text-sm font-medium text-slate-600">{pct}%</div>
        </div>
        <div className="mt-3 h-2 rounded-full bg-slate-100">
          <div className="h-2 rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </Card>
      {data.progress.length === 0 && <Alert tone="info">Todavía no hay avances registrados. Empiece por cualquier módulo del catálogo.</Alert>}
      <div className="grid gap-4 md:grid-cols-3">
        {modules.map((m) => {
          const p = data.progress.find((x) => x.moduleKey === m.key);
          return (
            <Card key={m.key}>
              <div className="mb-2 flex items-center justify-between">
                <Link to={`/modulos/${m.key}`} className="font-medium hover:underline">
                  {m.title}
                </Link>
                {p?.completedAt ? <Badge tone="green">Completado</Badge> : <Badge>En curso</Badge>}
              </div>
              <dl className="grid grid-cols-2 gap-y-1 text-xs text-slate-600">
                <dt>Modo vulnerable</dt>
                <dd>{fmt(p?.vulnerableRunAt ?? null)}</dd>
                <dt>Modo seguro</dt>
                <dd>{fmt(p?.secureRunAt ?? null)}</dd>
                <dt>Comparación</dt>
                <dd>{fmt(p?.comparedAt ?? null)}</dd>
                <dt>Teoría</dt>
                <dd>{fmt(p?.theoryViewedAt ?? null)}</dd>
              </dl>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

type TrackingPage = ProgressRow & { email: string; displayName: string };

  export function TrackingPage() {

  const [students, setStudents] =
    useState<StudentTracking[] | null>(null);

  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    api.allProgress()
      .then(r => {
        setStudents(r.students);
        setTotal(r.total);
      })
      .catch(e => setError(e.message));
  }, []);

  if (error) {
    return <Alert tone="error">{error}</Alert>;
  }

  if (!students) return <Spinner />;

  return (
    <div className="space-y-6">

      <h1 className="text-2xl font-semibold tracking-tight">
        Seguimiento de estudiantes
      </h1>

      <p className="text-sm text-slate-600">
        Estudiantes disponibles: {students.length}
      </p>

      <Card className="overflow-x-auto p-0">

        <table className="w-full text-left text-sm">

          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2">Estudiante</th>
              <th className="px-4 py-2">Correo</th>
              <th className="px-4 py-2">Completados</th>
              <th className="px-4 py-2">Módulos</th>
            </tr>
          </thead>

          <tbody>

            {students.map(student => (

              <tr
                key={student.studentId}
                className="border-t border-slate-100"
              >

                <td className="px-4 py-2 font-medium">
                  {student.displayName}
                </td>

                <td className="px-4 py-2 text-slate-600">
                  {student.email}
                </td>

                <td className="px-4 py-2">
                  {
                    student.progress.filter(
                      p => p.completedAt
                    ).length
                  } / {total}
                </td>

                <td className="px-4 py-2">

                  <div className="flex flex-wrap gap-1">

                    {student.progress.map(p => (
                      <Badge
                        key={p.moduleKey}
                        tone={p.completedAt ? 'green' : 'slate'}
                      >
                        {p.moduleKey}
                      </Badge>
                    ))}

                    {student.progress.length === 0 && (
                      <Badge>Sin actividad</Badge>
                    )}

                  </div>

                </td>

              </tr>

            ))}

            {students.length === 0 && (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-6 text-center text-slate-500"
                >
                  No hay estudiantes disponibles para seguimiento.
                </td>
              </tr>
            )}

          </tbody>

        </table>

      </Card>

    </div>
  );
}