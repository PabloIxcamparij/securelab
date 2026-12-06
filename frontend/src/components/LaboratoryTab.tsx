import type { LabMode, LabRunResult, ModuleDetail } from '../api';
import type { LabComparison } from '../hooks/useModule';
import { Alert, Button, Card, Spinner } from './ui';
import { ResultPanel } from './ResultPanel';

interface LaboratoryTabProps {
  mod: ModuleDetail;
  moduleKey: string;
  mode: LabMode;
  setMode: (mode: LabMode) => void;
  input: string;
  executedInput: string;
  setInput: (input: string) => void;
  result: LabRunResult | null;
  comparison: LabComparison | null;
  error: string;
  busy: boolean;
  run: () => Promise<void>;
  compare: () => Promise<void>;
}

export function LaboratoryTab({
  mod, moduleKey, mode, setMode, input, setInput, executedInput,
  result, comparison, error, busy, run, compare,
}: LaboratoryTabProps) {
  return (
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
      {result && <ResultPanel result={result} moduleKey={moduleKey} input={executedInput} sampleLabel={mod.input.samples.find(s => s.value === executedInput)?.label} />}
      {comparison && (
        <div className="grid gap-4 lg:grid-cols-2">
          <ResultPanel result={comparison.vulnerable} moduleKey={moduleKey} input={executedInput} sampleLabel={mod.input.samples.find(s => s.value === executedInput)?.label} />
          <ResultPanel result={comparison.secure} moduleKey={moduleKey} input={executedInput} sampleLabel={mod.input.samples.find(s => s.value === executedInput)?.label} />
        </div>
      )}
    </div>
  );
}
