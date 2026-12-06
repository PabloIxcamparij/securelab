import type { ModuleDetail } from '../api';
import { Badge, Card } from './ui';

export function TheoryTab({ mod }: { mod: ModuleDetail }) {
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
