import { useState } from 'react';
import type { ModuleDetail } from '../api';
import { lessonFor } from './learning';

// React renders every token as text; snippets are never evaluated or inserted as HTML.
function highlight(line: string) {
  return line.split(/(\/\/.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:const|let|return|if|function|async|await|true|false|null|new)\b|\b\d+\b)/g).map((token, i) => {
    const color = token.startsWith('//') ? 'text-slate-400' : /^["']/.test(token) ? 'text-emerald-300' : /^(const|let|return|if|function|async|await|true|false|null|new)$/.test(token) ? 'text-violet-300' : /^\d+$/.test(token) ? 'text-amber-300' : 'text-slate-100';
    return <span key={i} className={color}>{token}</span>;
  });
}

function CodePane({ code, secure, pattern, explanation }: { code: string; secure: boolean; pattern?: RegExp; explanation?: string }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [copyStatus, setCopyStatus] = useState('');
  const lines = code.split('\n');
  async function copy() {
    try { await navigator.clipboard.writeText(code); setCopyStatus('Código copiado'); }
    catch { setCopyStatus('No se pudo copiar. Selecciona el código manualmente.'); }
  }
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3"><h3 className={`text-sm font-semibold ${secure ? 'text-emerald-700' : 'text-red-700'}`}>{secure ? 'Versión segura' : 'Versión vulnerable'}</h3><button type="button" onClick={copy} className="rounded border border-slate-300 px-3 py-1 text-xs hover:bg-slate-50">Copiar código</button></div>
      {copyStatus && <p role="status" className="px-3 pb-2 text-xs text-slate-600">{copyStatus}</p>}
      <div className="overflow-x-auto bg-slate-900 py-3 text-xs"><div className="min-w-max font-mono">{lines.map((line, i) => <div key={i} className={`flex items-start ${selected === i ? 'bg-slate-700' : pattern?.test(line) ? secure ? 'bg-emerald-950' : 'bg-red-950' : ''}`}><button type="button" aria-label={`Seleccionar línea ${i + 1}`} aria-pressed={selected === i} onClick={() => setSelected(selected === i ? null : i)} className="w-10 shrink-0 select-none px-2 py-1 text-right text-slate-400 hover:text-white">{i + 1}</button><code className="whitespace-pre py-1 pr-4">{highlight(line || ' ')}</code></div>)}</div></div>
      <div className="p-3 text-xs text-slate-600" aria-live="polite">{selected === null ? 'Selecciona un número de línea para inspeccionarla.' : `Línea ${selected + 1}: ${pattern?.test(lines[selected] ?? '') ? (explanation ?? 'relacionada con el concepto seleccionado.') : 'parte del contexto del fragmento.'}`}</div>
    </section>
  );
}

export function CodeTab({ mod }: { mod: ModuleDetail }) {
  const [active, setActive] = useState(0);
  const lesson = lessonFor(mod.key);
  const note = lesson?.notes[active] ?? lesson?.notes[0];
  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold">Explora las diferencias</h2><p className="mt-1 text-sm text-slate-600">Selecciona un concepto para resaltar las líneas relacionadas en ambos fragmentos. Las explicaciones son didácticas; los fragmentos provienen de la API.</p>
        {lesson && <div className="mt-3 flex flex-wrap gap-2">{lesson.notes.map((n, i) => <button key={n.title} type="button" aria-pressed={active === i} onClick={() => setActive(i)} className={`rounded-lg border px-3 py-2 text-xs font-medium ${active === i ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 hover:bg-slate-50'}`}>{n.title}</button>)}</div>}
        {note && <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><p className="rounded-lg bg-red-50 p-3 text-red-800"><b>Vulnerable:</b> {note.vulnerable}</p><p className="rounded-lg bg-emerald-50 p-3 text-emerald-800"><b>Seguro:</b> {note.secure}</p></div>}
      </section>
      <div className="grid gap-4 lg:grid-cols-2"><CodePane key={`${mod.key}-v`} code={mod.code.vulnerable} secure={false} pattern={note?.v} explanation={note?.vulnerable} /><CodePane key={`${mod.key}-s`} code={mod.code.secure} secure pattern={note?.s} explanation={note?.secure} /></div>
      <p className="text-xs text-slate-500">El resaltado de sintaxis y de conceptos es orientativo, basado en patrones de texto; no ejecuta ni analiza semánticamente el código.</p>
    </div>
  );
}
