import { useEffect, useState } from 'react';
import { api, ApiError, type ModuleSummary, type User } from '../api';
import { Alert, Badge, Button, Card } from '../components/ui';

type AuditEntry = Awaited<ReturnType<typeof api.audit>>['entries'][number];

export function AdminPage() {
  const [modules, setModules] = useState<ModuleSummary[]>([]);
  const [users, setUsers] = useState<Array<User & { createdAt: string }>>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const teachers = users.filter(
    u => u.role === 'docente'
  );

  const load = () => {
    api.modules().then((r) => setModules(r.modules));
    api.users().then((r) => setUsers(r.users));
    api.audit().then((r) => setAudit(r.entries));
  };
  useEffect(load, []);

  async function reset() {
    setConfirming(false);
    try {
      const r = await api.resetLabs();
      setMessage({ tone: 'success', text: `Escenarios restablecidos (${r.resetSandboxes} entornos). Cuentas y progreso conservados.` });
      load();
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof ApiError ? e.message : 'No se pudo restablecer. Los datos de prueba no se modificaron.' });
    }
  }

  async function assign(
    studentId: number,
    teacherId: number | null
  ) {
    try {
      const result = await api.assignTeacher(
        studentId,
        teacherId
      );

      setUsers(current =>
        current.map(u =>
          u.id === studentId
            ? { ...u, ...result.user }
            : u
        )
      );

      setMessage({
        tone: 'success',
        text: 'Asignación actualizada correctamente.',
      });

      api.audit().then(r => setAudit(r.entries));

    } catch (e) {
      setMessage({
        tone: 'error',
        text: e instanceof ApiError
          ? e.message
          : 'No se pudo actualizar la asignación.',
      });
    }
  }

  async function toggle(m: ModuleSummary) {
    await api.toggleModule(m.key, !m.enabled);
    load();
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Administración</h1>

      {message && <Alert tone={message.tone}>{message.text}</Alert>}

      {/* Panel de uso del admisnistrador para restablecer escenarios de prueba y habilitar o deshabilitar módulos. */}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Restablecer escenarios de prueba</h2>
          <p className="mt-1 text-sm text-slate-600">
            Devuelve los datos ficticios de todos los laboratorios a su estado inicial. No elimina cuentas ni registros de progreso.
          </p>
          {confirming ? (
            <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
              <p className="mb-3 text-amber-900">¿Confirma que desea restablecer todos los escenarios?</p>
              <div className="flex gap-2">
                <Button variant="danger" onClick={reset}>
                  Sí, restablecer
                </Button>
                <Button variant="secondary" onClick={() => setConfirming(false)}>
                  Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <Button className="mt-4" variant="danger" onClick={() => setConfirming(true)}>
              Restablecer escenarios
            </Button>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 font-semibold">Disponibilidad de módulos</h2>
          <ul className="space-y-2">
            {modules.map((m) => (
              <li key={m.key} className="flex items-center justify-between text-sm">
                <span>{m.title}</span>
                <Button variant={m.enabled ? 'secondary' : 'primary'} onClick={() => toggle(m)} className="px-3 py-1">
                  {m.enabled ? 'Deshabilitar' : 'Habilitar'}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      </div>




      <Card className="overflow-x-auto p-0">
        <h2 className="px-5 pt-4 font-semibold">Usuarios ({users.length})</h2>
        <table className="mt-3 w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-5 py-2 font-medium">Nombre</th>
              <th className="px-5 py-2 font-medium">Correo</th>
              <th className="px-5 py-2 font-medium">Rol</th>
              <th className="px-5 py-2 font-medium">Docente asignado</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-slate-100">
                <td className="px-5 py-2">{u.displayName}</td>
                <td className="px-5 py-2 text-slate-600">{u.email}</td>
                <td className="px-5 py-2">
                  <Badge tone={u.role === 'administrador' ? 'red' : u.role === 'docente' ? 'blue' : 'slate'}>{u.role}</Badge>
                </td>

                <td className="px-5 py-2">

                  {u.role === 'estudiante' ? (

                    <select
                      aria-label={`Docente de ${u.email}`}
                      className="rounded-lg border border-slate-300
                 bg-white px-3 py-2 text-sm"
                      value={u.teacherId ?? ''}
                      onChange={(e) =>
                        assign(
                          u.id,
                          e.target.value === ''
                            ? null
                            : Number(e.target.value)
                        )
                      }
                    >

                      <option value="">
                        Sin asignar
                      </option>

                      {teachers.map(teacher => (
                        <option
                          key={teacher.id}
                          value={teacher.id}
                        >
                          {teacher.displayName} ({teacher.email})
                        </option>
                      ))}

                    </select>

                  ) : '—'}

                </td>

              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/*
      Tabla Bitacora
      Seguimmientos de los accesos
      */}

      <Card className="overflow-x-auto p-0">
        <h2 className="px-5 pt-4 font-semibold">Bitácora (últimos 100 eventos)</h2>
        <table className="mt-3 w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-5 py-2 font-medium">Fecha</th>
              <th className="px-5 py-2 font-medium">Acción</th>
              <th className="px-5 py-2 font-medium">Usuario</th>
              <th className="px-5 py-2 font-medium">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {audit.map((a) => (
              <tr key={a.id} className="border-t border-slate-100">
                <td className="px-5 py-1.5 whitespace-nowrap">{new Date(a.createdAt).toLocaleString('es-CR')}</td>
                <td className="px-5 py-1.5 font-mono">{a.action}</td>
                <td className="px-5 py-1.5">{a.userId ?? '—'}</td>
                <td className="px-5 py-1.5 font-mono text-slate-500">{JSON.stringify(a.detail)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>



    </div>
  );
}
