import type { ModuleDetail } from '../api';
import { Badge, Card } from './ui';
import { theoryContent } from './theoryContent';

export function TheoryTab({ mod }: { mod: ModuleDetail }) {
  const content = theoryContent[mod.key];
  return (
    <div className="space-y-5 text-sm leading-relaxed text-slate-700">
      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Badge tone="blue">OWASP {mod.owasp.id}</Badge>
          <span className="text-slate-600">{mod.owasp.name}</span>
        </div>
        <h2 className="mb-2 text-lg font-semibold text-slate-900">¿En qué consiste?</h2>
        <p>{mod.theory.description}</p>
        {content && <p className="mt-4 rounded-lg border border-sky-100 bg-sky-50 p-3 text-sky-900">{content.principle}</p>}
      </Card>
      {content && <>
        <Card>
          <h2 className="mb-3 text-base font-semibold text-slate-900">¿Cómo funciona?</h2>
          <ol className="space-y-3">
            {content.steps.map((step, i) => <li key={step} className="flex items-start gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 font-semibold text-slate-700">{i + 1}</span><span>{step}</span></li>)}
          </ol>
          <div className="mt-5 border-t border-slate-200 pt-4">
            <h3 className="mb-3 font-semibold text-slate-900">Principales variantes</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {content.variants.map(v => <div key={v.name} className="rounded-lg border border-slate-200 bg-slate-50 p-3"><h4 className="mb-1 font-semibold text-slate-900">{v.name}</h4><p>{v.text}</p></div>)}
            </div>
          </div>
        </Card>
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <h2 className="mb-4 text-base font-semibold text-slate-900">Historia y evolución</h2>
            <ol className="space-y-4 border-l-2 border-slate-200 pl-4">
              {content.history.map(h => <li key={h.year}><span className="font-semibold text-sky-800">{h.year}</span><p className="mt-1">{h.text}</p></li>)}
            </ol>
          </Card>
          <Card>
            <div className="mb-3 flex flex-wrap items-center gap-2"><h2 className="text-base font-semibold text-slate-900">¿Sigue siendo relevante?</h2><Badge tone="amber">Sí</Badge></div>
            <p>{content.relevance}</p>
            <div className="my-4 rounded-lg border border-slate-200 bg-slate-50 p-3"><p className="font-semibold text-slate-900">{content.ranking}</p><p className="mt-1 text-xs text-slate-500">Clasificaciones de las ediciones indicadas, no porcentajes de incidencia ni mediciones de SecureLab.</p></div>
            <h3 className="mb-2 font-semibold text-slate-900">Dónde puede aparecer</h3>
            <ul className="list-disc space-y-1 pl-5">{content.contexts.map(c => <li key={c}>{c}</li>)}</ul>
          </Card>
        </div>
      </>}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card><h2 className="mb-2 text-base font-semibold text-red-700">Impacto</h2><ul className="list-disc space-y-2 pl-5">{mod.theory.impact.map(i => <li key={i}>{i}</li>)}</ul></Card>
        <Card><h2 className="mb-2 text-base font-semibold text-emerald-700">Prevención</h2><ul className="list-disc space-y-2 pl-5">{mod.theory.prevention.map(i => <li key={i}>{i}</li>)}</ul></Card>
      </div>
      {content && <Card><h2 className="mb-2 text-base font-semibold text-slate-900">Llévalo al laboratorio</h2><p>{content.takeaway}</p></Card>}
      <Card>
        <h2 className="mb-2 text-base font-semibold text-slate-900">Referencias y lectura adicional</h2>
        <ul className="space-y-2">
          {(content?.sources ?? [{label:'OWASP Top 10:2025',url:mod.owasp.url}]).map(s => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="text-sky-700 underline underline-offset-2 hover:text-sky-900">{s.label} ↗</a></li>)}
        </ul>
      </Card>
    </div>
  );
}
