import type { ModuleDetail, ProgressRow } from '../api';
import { Link } from '../router';
import { StepChecklist } from './StepChecklist';

export function ModuleHeader({ mod, progress }: { mod: ModuleDetail; progress: ProgressRow | null }) {
  return (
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
  );
}
