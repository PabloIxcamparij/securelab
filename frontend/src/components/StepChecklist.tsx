import type { ProgressRow } from '../api';
import { Badge } from './ui';

export function StepChecklist({ progress }: { progress: ProgressRow | null }) {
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
