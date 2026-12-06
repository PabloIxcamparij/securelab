import type { LabRunResult } from '../api';
import { Alert, Badge, Card, CodeBlock } from './ui';
import { RowsTable } from './RowsTable';
import { ResultExplanation } from './ResultExplanation';

export function ResultPanel({ result, moduleKey, input, sampleLabel }: { result: LabRunResult; moduleKey: string; input: string; sampleLabel?: string }) {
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
      <ResultExplanation moduleKey={moduleKey} result={result} input={input} sampleLabel={sampleLabel} />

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
