import type { LabRunResult } from '../api';
import { explainResult } from './resultCases';

export function ResultExplanation({ moduleKey, result, input, sampleLabel }: { moduleKey: string; result: LabRunResult; input: string; sampleLabel?: string }) {
  const explanation = explainResult(moduleKey, result, input, sampleLabel);
  const sections = [
    ['¿Qué ocurrió?', `${result.summary} ${explanation.evidence}`],
    ['¿Por qué ocurrió?', explanation.reason],
    ['¿Cómo se previene?', explanation.prevention],
    ['¿Qué debes observar?', explanation.observation],
  ];
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Comprende el resultado</h3>
        <h4 className="mt-1 text-base font-semibold text-slate-900">{explanation.title}</h4>
        <p className="mt-1 text-xs text-slate-600">{sampleLabel ?? 'Entrada personalizada'} · Modo {result.mode === 'secure' ? 'seguro' : 'vulnerable'}</p>
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="mb-1 text-xs font-medium text-slate-500">Entrada ejecutada</div>
        <code className="block whitespace-pre-wrap break-all text-xs text-slate-800">{input || '(vacía)'}</code>
      </div>
      {sections.map(([title, body]) => (
        <details key={title} open className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
          <summary className="cursor-pointer font-semibold text-slate-800">{title}</summary>
          <p className="mt-2 leading-relaxed text-slate-700">{body}</p>
        </details>
      ))}
    </section>
  );
}
