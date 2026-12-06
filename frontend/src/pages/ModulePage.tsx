import { useEffect, useRef, useState } from 'react';
import { api, ApiError, type LabMode, type LabRunResult, type ModuleDetail, type ProgressRow } from '../api';
import { Alert, Badge, Button, Card, CodeBlock, Spinner } from '../components/ui';
import { Link } from '../router';

type Tab = 'laboratorio' | 'teoria' | 'codigo';

export function ModulePage({ moduleKey }: { moduleKey: string }) {
  const [mod, setMod] = useState<ModuleDetail | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('laboratorio');
  const [mode, setMode] = useState<LabMode>('vulnerable');
  const [input, setInput] = useState('');
  const [result, setResult] = useState<LabRunResult | null>(null);
  const [comparison, setComparison] = useState<{ vulnerable: LabRunResult; secure: LabRunResult } | null>(null);
  const [progress, setProgress] = useState<ProgressRow | null>(null);
  const [busy, setBusy] = useState(false);
  const theoryMarked = useRef(false);

  useEffect(() => {
    setMod(null);
    setError('');
    theoryMarked.current = false;
    api.module(moduleKey).then((r) => setMod(r.module)).catch((e) => setError(e.message));
    api.progress().then((r) => setProgress(r.progress.find((p) => p.moduleKey === moduleKey) ?? null)).catch(() => { });
  }, [moduleKey]);

  useEffect(() => {
    if (tab === 'teoria' && mod && !theoryMarked.current) {
      theoryMarked.current = true;
      api.theoryViewed(moduleKey).then((r) => setProgress(r.progress)).catch(() => { });
    }
  }, [tab, mod, moduleKey]);

  async function run() {
    setBusy(true);
    setError('');
    setComparison(null);
    try {
      const r = await api.run(moduleKey, mode, input);
      setResult(r.result);
      setProgress(r.progress);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error al ejecutar la simulación');
    } finally {
      setBusy(false);
    }
  }

  async function compare() {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const r = await api.compare(moduleKey, input);
      setComparison({ vulnerable: r.vulnerable, secure: r.secure });
      setProgress(r.progress);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error al comparar');
    } finally {
      setBusy(false);
    }
  }

  if (error && !mod) {
    return (
      <div className="space-y-4">
        <Alert tone="error">{error}</Alert>
        <Link to="/" className="text-sm underline">
          ← Volver al catálogo
        </Link>
      </div>
    );
  }
  if (!mod) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/" className="text-sm text-slate-500 hover:underline">
            ← Catálogo
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{mod.title}</h1>
          <p className="mt-1 text-sm text-slate-600">{mod.summary}</p>
        </div>
        <StepChecklist progress={progress} />
      </div>

      <div className="flex gap-1 border-b border-slate-200">
        {(
          [
            ['laboratorio', 'Laboratorio'],
            ['teoria', 'Teoría'],
            ['codigo', 'Código vulnerable vs. seguro'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'teoria' && <TheoryTab mod={mod} />}
      {tab === 'codigo' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 text-sm font-semibold text-red-700">Versión vulnerable</h3>
            <CodeBlock code={mod.code.vulnerable} tone="red" />
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-emerald-700">Versión segura</h3>
            <CodeBlock code={mod.code.secure} tone="green" />
          </div>
        </div>
      )}

      {tab === 'laboratorio' && (
        <div className="space-y-5">
          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label="Modo de ejecución">
                {(['vulnerable', 'secure'] as const).map((m) => (
                  <button
                    key={m}
                    role="radio"
                    aria-checked={mode === m}
                    onClick={() => setMode(m)}
                    className={`rounded-md px-4 py-1.5 text-sm font-medium ${mode === m ? (m === 'vulnerable' ? 'bg-red-600 text-white shadow' : 'bg-emerald-600 text-white shadow') : 'text-slate-600'
                      }`}
                  >
                    {m === 'vulnerable' ? 'Modo vulnerable' : 'Modo seguro'}
                  </button>
                ))}
              </div>
              {mod.lab?.actingUser && (
                <span className="text-xs text-slate-500">
                  Sesión simulada: <b>{mod.lab.actingUser.username}</b> · facturas propias: {mod.lab.ownInvoiceIds?.join(', ')}
                </span>
              )}
            </div>

            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="lab-input">
              {mod.input.label}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="lab-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={mod.input.placeholder}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
              <Button onClick={run} disabled={busy} variant={mode === 'vulnerable' ? 'danger' : 'primary'}>
                Ejecutar
              </Button>
              <Button onClick={compare} disabled={busy} variant="secondary">
                Comparar ambos modos
              </Button>
            </div>

            <div className="mt-4">
              <div className="mb-2 text-xs font-medium tracking-wide text-slate-500 uppercase">Entradas de prueba predefinidas</div>
              <div className="flex flex-wrap gap-2">
                {mod.input.samples.map((s) => (
                  <button
                    key={s.label}
                    title={s.description}
                    onClick={() => setInput(s.value)}
                    className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700 hover:border-slate-500"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </Card>

          {error && <Alert tone="error">{error}</Alert>}
          {busy && <Spinner />}
          {result && <ResultPanel result={result} moduleKey={moduleKey} />}
          {comparison && (
            <div className="grid gap-4 lg:grid-cols-2">
              <ResultPanel result={comparison.vulnerable} moduleKey={moduleKey} />
              <ResultPanel result={comparison.secure} moduleKey={moduleKey} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TheoryTab({ mod }: { mod: ModuleDetail }) {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-3">
        <div className="mb-2 flex items-center gap-2">
          <Badge tone="blue">OWASP {mod.owasp.id}</Badge>
          <span className="text-sm text-slate-600">{mod.owasp.name}</span>
        </div>
        <p className="text-sm leading-relaxed text-slate-700">{mod.theory.description}</p>
        <a href={mod.owasp.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-xs text-sky-700 underline">
          Referencia: OWASP Top 10:2025
        </a>
      </Card>
      <Card className="lg:col-span-1">
        <h3 className="mb-2 text-sm font-semibold text-red-700">Impacto</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          {mod.theory.impact.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </Card>
      <Card className="lg:col-span-2">
        <h3 className="mb-2 text-sm font-semibold text-emerald-700">Prevención</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          {mod.theory.prevention.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function StepChecklist({ progress }: { progress: ProgressRow | null }) {
  const steps = [
    ['Modo vulnerable', progress?.vulnerableRunAt],
    ['Modo seguro', progress?.secureRunAt],
    ['Comparación', progress?.comparedAt],
    ['Teoría', progress?.theoryViewedAt],
  ] as const;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3" aria-label="Pasos para completar el módulo">
      <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase">
        Progreso {progress?.completedAt && <Badge tone="green">Completado</Badge>}
      </div>
      <ul className="flex gap-3 text-xs">
        {steps.map(([label, done]) => (
          <li key={label} className={done ? 'text-emerald-700' : 'text-slate-400'}>
            {done ? '✔' : '○'} {label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ResultPanel({ result, moduleKey }: { result: LabRunResult; moduleKey: string }) {
  const tone = result.exploited ? 'border-red-300' : result.blocked ? 'border-emerald-300' : 'border-slate-200';
  return (
    <Card className={`space-y-3 border-2 ${tone}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={result.mode === 'vulnerable' ? 'red' : 'green'}>{result.mode === 'vulnerable' ? 'Vulnerable' : 'Seguro'}</Badge>
        {result.httpStatus && <Badge>HTTP {result.httpStatus}</Badge>}

        {result.exploited && (
          <Badge tone="red">
            Ataque exitoso
          </Badge>
        )}

        {result.blocked && result.countsForProgress && (
          <Badge tone="green">
            Ataque neutralizado
          </Badge>
        )}

        {!result.countsForProgress && (
          <Badge tone="amber">
            Actividad no acreditada
          </Badge>
        )}

      </div>

      <p className="text-sm text-slate-800">{result.summary}</p>

      {result.operation && (
        <div>
          <div className="mb-1 text-xs font-medium text-slate-500">{moduleKey === 'xss' ? 'HTML emitido por el servidor' : 'Operación ejecutada'}</div>
          <CodeBlock code={result.operation} />
        </div>
      )}

      {result.error && (
        <div>
          <div className="mb-1 text-xs font-medium text-red-600">Mensaje de error expuesto al cliente</div>
          <CodeBlock code={result.error} tone="red" />
        </div>
      )}

      {!result.countsForProgress && (
        <Alert tone="error">
          Esta ejecución no acredita progreso académico.
          Verifique los datos introducidos e intente nuevamente.
        </Alert>
      )}

      {result.rows && result.rows.length > 0 && <RowsTable rows={result.rows} />}
      {result.data !== undefined && <CodeBlock code={JSON.stringify(result.data, null, 2)} />}
      {result.renderUrl && (
        <div>
          <div className="mb-1 text-xs font-medium text-slate-500">Vista del navegador de otro visitante (aislada en sandbox)</div>
          <iframe
            key={result.renderUrl}
            title={`Foro en modo ${result.mode}`}
            src={result.renderUrl}
            sandbox={result.mode === 'vulnerable' ? 'allow-scripts allow-modals' : ''}
            className="h-80 w-full rounded-lg border border-slate-200 bg-white"
          />
        </div>
      )}
    </Card>
  );
}

function RowsTable({ rows }: { rows: Array<Record<string, unknown>> }) {
  const cols = Object.keys(rows[0]);
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full text-left text-xs">
        <thead className="bg-slate-50 text-slate-500">
          <tr>
            {cols.map((c) => (
              <th key={c} className="px-3 py-2 font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-slate-100">
              {cols.map((c) => (
                <td key={c} className="px-3 py-1.5 font-mono text-slate-800">
                  {String(r[c])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
